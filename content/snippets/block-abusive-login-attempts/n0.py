"""Block abusive login attempts without handing anyone a way to lock an account.

Level N0. Failures are counted three ways over a sliding window of 15 minutes:
- one account from one address: 5, then that pair is blocked;
- one address over many accounts: 20 different accounts, then it is blocked;
- one account from all addresses: 10, then a challenge is asked, never a block.
A known device is counted on its own, outside the last two. Python standard
library only.

Call `attempt` BEFORE checking the password: it counts the attempt as a failure
at once, so that requests sent together cannot all read the same count. Call
`succeeded` when the password turns out right.

The caller's part:
- `account` is the identifier your user lookup uses, `address` is the one your
  server saw: never a header the client can write. Behind your own proxy, take
  the value the proxy sets, or all your users share the proxy's address;
- `device` comes from a signed cookie that YOU issued after a successful login of
  this account and have just verified; otherwise leave it empty;
- "challenge" asks for a step the attacker cannot pass and the owner can, such
  as a link sent by e-mail. Treated as a refusal, it locks the owner out;
- once it is passed, call again with `challenge_passed=True`.

Limits: the counters live in one process and are lost on restart. Someone behind
the same address as the owner can block that pair. Behind an address blocked for
spraying, people without a known device wait too. Guessing spread over many
addresses still gets 10 tries per window on each account before the challenge.
An IPv6 address is counted by its /64 block.
"""

import ipaddress
import math
import re
import threading
import time
import unicodedata


class LoginGuard:
    def __init__(self, pair_limit=5, spray_limit=20, account_limit=10, window=900):
        self.pair_limit, self.spray_limit, self.account_limit = pair_limit, spray_limit, account_limit
        # seen: (kind, ...) -> {entry: time}
        self.window, self.calls, self.due, self.lock, self.seen = window, 0, 1000, threading.Lock(), {}

    def attempt(self, account, address, now=None, device=None, challenge_passed=False):
        name, place = _account(account), _address(address)
        if not name:
            return _answer("block", "no account name")
        now = time.monotonic() if now is None else now
        source = f"device {device}" if device else place
        pair = ("pair", name, source) if source else None
        spray = ("address", place) if place and not device else None
        total = None if device else ("account", name)
        with self.lock:
            self._sweep(now)
            for key, limit, why in (
                (pair, self.pair_limit, "too many failures from this device or address on this account"),
                (spray, self.spray_limit, "too many different accounts failed from this address"),
            ):
                held = self._live(key, now)
                if len(held) >= limit:
                    return _answer("block", why, min(held.values()) + self.window - now)
            if len(self._live(total, now)) >= self.account_limit and not challenge_passed:
                return _answer("challenge", "too many failures on this account")
            self.calls += 1
            for key, entry in ((pair, self.calls), (total, (source, self.calls)), (spray, name)):
                if key:
                    self.seen.setdefault(key, {})[entry] = now
        return _answer("allow", "under every limit" if source else "address not read, account count only")

    def succeeded(self, account, address, device=None):
        name, place = _account(account), _address(address)
        source = f"device {device}" if device else place
        with self.lock:
            self.seen.pop(("pair", name, source), None)
            if device:
                return
            self.seen.get(("address", place), {}).pop(name, None)
            total = self.seen.get(("account", name), {})
            mine = [entry for entry in total if entry[0] == source]
            # Without an address, only the latest attempt is known to be this one.
            for entry in mine if source else mine[-1:]:
                del total[entry]

    def _live(self, key, now):
        kept = {entry: at for entry, at in self.seen.get(key, {}).items() if now - at < self.window}
        if key in self.seen:
            self.seen[key] = kept
        return kept

    def _sweep(self, now):
        """Now and then, forget the keys whose every entry has expired."""
        self.due -= 1
        if self.due > 0:
            return
        for key in list(self.seen):
            if not self._live(key, now):
                del self.seen[key]
        self.due = max(1000, len(self.seen))


def _answer(action, reason, wait=0):
    return {"action": action, "reason": reason, "retry_after": math.ceil(wait)}


def _account(value):
    text = unicodedata.normalize("NFKC", value[:320]) if isinstance(value, str) else ""
    # Invisible format characters (zero width space, byte order mark) are dropped.
    return "".join(c for c in text if unicodedata.category(c) != "Cf").strip().lower()


def _address(value):
    """One IPv4 address, or one IPv6 /64 block; None when it cannot be read."""
    try:
        # A port is dropped: "203.0.113.4:5512" and "[2001:db8::1]:443" are common.
        with_port = re.match(r"^\[(.+)\](:[0-9]+)?$|^([0-9.]+):[0-9]+$", value.strip())
        text = (with_port[1] or with_port[3]) if with_port else value.strip()
        ip = ipaddress.ip_address(text.split("%")[0])
    except (AttributeError, TypeError, ValueError):
        return None
    if ip.version == 4:
        return str(ip)
    return str(ip.ipv4_mapped) if ip.ipv4_mapped else f"{int(ip) >> 64:016x}/64"
