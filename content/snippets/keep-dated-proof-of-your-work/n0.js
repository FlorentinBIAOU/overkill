/**
 * Get a dated proof of a file from a time-stamping authority, and check it later.
 *
 * Rung N0. OpenSSL computes the fingerprint (SHA-256) of the file, the authority
 * signs that fingerprint together with the time on its own clock (RFC 3161), and
 * the signed reply is the proof. The file itself never leaves the machine. Only
 * `stamp` uses the network: `checkProof` needs three files and nothing else.
 *
 * Keep three things together: the file exactly as it was, the proof, and the root
 * certificate of the authority. Lose one and nothing can be checked. Saving the
 * document again, even unchanged, or zipping the same folder twice, can produce
 * other bytes, which the proof does not cover: stamp the export you archive. A
 * folder is refused: zip it once, stamp the zip, keep that zip.
 *
 * What a proof says is narrow: these bytes existed at that time. It does not say
 * who wrote them, who asked, or how long they had existed before. A text copied
 * from someone else is confirmed just like your own.
 *
 * `checkProof` answers one of these. Only the first two carry a date:
 * - confirmed: the signature is valid today and covers this file.
 * - confirmed-as-of-then: it is valid at the date it carries, not today, for
 *   instance because a certificate has expired since. Whoever holds the key of an
 *   expired certificate could backdate, so stamp the file and its proof again
 *   before that happens.
 * - other-content: a valid proof, about other bytes than these.
 * - weak-fingerprint: a valid proof or not, built on SHA-1 or older, for which two
 *   files with the same fingerprint can be made. It is not checked further.
 * - not-verified: no valid signature leads to the root you gave, or the proof was
 *   requested without the certificate of its signer, which `stamp` asks for.
 * - proof-not-read: no date can be read in the proof file.
 *
 * Take `rootPath` from the authority itself, never from the person showing the
 * proof: anyone can run an authority and date a file as they please. On Debian and
 * Ubuntu, /etc/ssl/certs/ca-certificates.crt covers the default authority.
 * Revoked certificates are not looked up. Needs the `openssl` command, version 3.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TSA_URL = 'http://timestamp.digicert.com'; // plain HTTP: the reply is signed

async function post(url, query) {
  const response = await fetch(url, { method: 'POST', body: query, signal: AbortSignal.timeout(20_000),
    headers: { 'Content-Type': 'application/timestamp-query' } });
  if (!response.ok) throw new Error(`the authority answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function opensslTs(...args) {
  const run = spawnSync('openssl', ['ts', ...args], { encoding: 'latin1' });
  if (run.error) throw run.error;
  return [run.status === 0, run.stdout + run.stderr];
}

/** True when the file holds at least one byte. A missing file or a folder raises. */
function hasContent(path) {
  const source = openSync(path);
  try { return readSync(source, Buffer.alloc(1)) === 1; } finally { closeSync(source); }
}

export function checkProof(path, proofPath, rootPath) {
  [path, proofPath, rootPath].forEach(hasContent); // raises: nothing was checked
  const [, text] = opensslTs('-reply', '-in', proofPath, '-text');
  // The last match is the signed one: the status text printed above it is not signed.
  const date = [...text.matchAll(/Time stamp: (\w{3} +\d+) ([\d:]{8})(?:\.\d+)? (\d{4}) GMT/g)].at(-1);
  const hash = [...text.matchAll(/Hash Algorithm: (\S+)/g)].at(-1);
  if (!date || !hash) return { decision: 'proof-not-read', stampedAt: null };
  if (!/^sha(224|256|384|512|3-)/.test(hash[1])) return { decision: 'weak-fingerprint', stampedAt: null };
  const when = new Date(`${date[1]} ${date[3]} ${date[2]} GMT`);
  const verify = ['-verify', '-data', path, '-in', proofPath, '-CAfile', rootPath];
  const moments = [['confirmed', []], ['confirmed-as-of-then', ['-attime', String(when.getTime() / 1000)]]];
  for (const [decision, moment] of moments) {
    const [valid, output] = opensslTs(...verify, ...moment);
    if (valid) return { decision, stampedAt: when.toISOString().replace('.000', '') };
    if (output.includes('imprint mismatch')) return { decision: 'other-content', stampedAt: null };
  }
  return { decision: 'not-verified', stampedAt: null };
}

/** Return the proof to save next to the file, already checked, or why there is none. */
export async function stamp(path, rootPath, tsaUrl = TSA_URL, send = post) {
  if (!hasContent(path)) return { decision: 'empty-file', proof: null };
  const folder = mkdtempSync(join(tmpdir(), 'stamp-'));
  try {
    const [query, reply] = [join(folder, 'query.tsq'), join(folder, 'reply.tsr')];
    const [made, output] = opensslTs('-query', '-data', path, '-sha256', '-cert', '-out', query);
    if (!made) throw new Error(output);
    try {
      writeFileSync(reply, await send(tsaUrl, readFileSync(query)));
    } catch { // an outage leaves you without a proof: try again, or another authority
      return { decision: 'service-not-read', proof: null };
    }
    // Against the query, so that the reply is about this file and this very request.
    const [valid] = opensslTs('-verify', '-queryfile', query, '-in', reply, '-CAfile', rootPath);
    if (!valid) return { decision: 'reply-not-verified', proof: null };
    return { decision: 'stamped', proof: readFileSync(reply) };
  } finally {
    rmSync(folder, { recursive: true });
  }
}
