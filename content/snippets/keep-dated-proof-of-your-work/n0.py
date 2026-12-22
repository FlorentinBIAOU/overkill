"""
Get a dated proof of a file from a time-stamping authority, and check it later.

Rung N0. OpenSSL computes the fingerprint (SHA-256) of the file, the authority
signs that fingerprint together with the time on its own clock (RFC 3161), and
the signed reply is the proof. The file itself never leaves the machine. Only
`stamp` uses the network: `check_proof` needs three files and nothing else.

Keep three things together: the file exactly as it was, the proof, and the root
certificate of the authority. Lose one and nothing can be checked. Saving the
document again, even unchanged, or zipping the same folder twice, can produce
other bytes, which the proof does not cover: stamp the export you archive. A
folder is refused: zip it once, stamp the zip, keep that zip.

What a proof says is narrow: these bytes existed at that time. It does not say
who wrote them, who asked, or how long they had existed before. A text copied
from someone else is confirmed just like your own.

`check_proof` answers one of these. Only the first two carry a date:
- confirmed: the signature is valid today and covers this file.
- confirmed-as-of-then: it is valid at the date it carries, not today, for
  instance because a certificate has expired since. Whoever holds the key of an
  expired certificate could backdate, so stamp the file and its proof again
  before that happens.
- other-content: a valid proof, about other bytes than these.
- weak-fingerprint: a valid proof or not, built on SHA-1 or older, for which two
  files with the same fingerprint can be made. It is not checked further.
- not-verified: no valid signature leads to the root you gave, or the proof was
  requested without the certificate of its signer, which `stamp` asks for.
- proof-not-read: no date can be read in the proof file.

Take `root_path` from the authority itself, never from the person showing the
proof: anyone can run an authority and date a file as they please. On Debian and
Ubuntu, /etc/ssl/certs/ca-certificates.crt covers the default authority.
Revoked certificates are not looked up. Needs the `openssl` command, version 3.
"""
import os
import re
import ssl
import subprocess
import tempfile
import urllib.request
from datetime import datetime, timezone

TSA_URL = "http://timestamp.digicert.com"  # plain HTTP: the reply is signed


def post(url, query):
    request = urllib.request.Request(url, query, {"Content-Type": "application/timestamp-query"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.read()


def openssl_ts(*arguments):
    run = subprocess.run(["openssl", "ts", *map(str, arguments)], capture_output=True)
    return run.returncode == 0, (run.stdout + run.stderr).decode("latin-1")


def check_proof(path, proof_path, root_path):
    for needed in (path, proof_path, root_path):
        open(needed, "rb").close()  # a missing file or a folder raises: nothing was checked
    _, text = openssl_ts("-reply", "-in", proof_path, "-text")
    # The last match is the signed one: the status text printed above it is not signed.
    dates = re.findall(r"Time stamp: (\w{3} +\d+ [\d:]{8})(?:\.\d+)? (\d{4} GMT)", text)
    hashes = re.findall(r"Hash Algorithm: (\S+)", text)
    if not dates or not hashes:
        return {"decision": "proof-not-read", "stamped_at": None}
    if not re.match(r"sha(224|256|384|512|3-)", hashes[-1]):
        return {"decision": "weak-fingerprint", "stamped_at": None}
    seconds = ssl.cert_time_to_seconds(" ".join(dates[-1]))
    verify = ["-verify", "-data", path, "-in", proof_path, "-CAfile", root_path]
    for decision, moment in (("confirmed", []), ("confirmed-as-of-then", ["-attime", seconds])):
        valid, output = openssl_ts(*verify, *moment)
        if valid:
            when = datetime.fromtimestamp(seconds, timezone.utc)
            return {"decision": decision, "stamped_at": when.strftime("%Y-%m-%dT%H:%M:%SZ")}
        if "imprint mismatch" in output:
            return {"decision": "other-content", "stamped_at": None}
    return {"decision": "not-verified", "stamped_at": None}


def stamp(path, root_path, tsa_url=TSA_URL, send=post):
    """Return the proof to save next to the file, already checked, or why there is none."""
    with open(path, "rb") as source:
        if not source.read(1):
            return {"decision": "empty-file", "proof": None}
    with tempfile.TemporaryDirectory() as folder:
        query, reply = os.path.join(folder, "query.tsq"), os.path.join(folder, "reply.tsr")
        made, output = openssl_ts("-query", "-data", path, "-sha256", "-cert", "-out", query)
        if not made:
            raise RuntimeError(output)
        try:
            with open(query, "rb") as request, open(reply, "wb") as answer:
                answer.write(send(tsa_url, request.read()))
        except Exception:  # an outage leaves you without a proof: try again, or another authority
            return {"decision": "service-not-read", "proof": None}
        # Against the query, so that the reply is about this file and this very request.
        valid, _ = openssl_ts("-verify", "-queryfile", query, "-in", reply, "-CAfile", root_path)
        if not valid:
            return {"decision": "reply-not-verified", "proof": None}
        with open(reply, "rb") as answer:
            return {"decision": "stamped", "proof": answer.read()}
