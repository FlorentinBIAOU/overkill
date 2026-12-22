"""Serve an answer already paid for when the same request comes back.

Level N0, exact match. The key is a hash of the scope and of the WHOLE request:
model, instructions, conversation, settings. Change one character and it is
another question, paid for again. Python standard library only (SQLite).

What the code guarantees:
- `scope` is mandatory and part of the key: an answer stored for one scope is
  never served to another;
- `call` receives a copy of what was hashed: build the model call from it, and
  it answers the question that the key describes;
- a value JSON cannot write (bytes, set, date, object, NaN) raises before any
  call: pass a file's text or its hash. A number used as a field name becomes text;
- identical requests started together in this process make one call; two
  processes can still pay once each;
- an empty answer is not stored, and an exception stores nothing;
- if the store fails once open, the model is called and its answer is returned.
  A file that cannot be opened raises in the constructor.

The caller's part:
- `scope` comes from your server session (tenant, user), never from the
  request body. Use one shared scope only for answers anyone may read;
- whatever changes the answer goes in the request: today's date, the documents
  found, the stock level. The code cannot see what you leave out;
- `call` raises on a refusal or an answer cut short, or they get stored;
- `ttl_seconds` is how long you accept a stale answer. There is no default;
- for a "try again" button, call the model directly;
- answers are stored in clear. `forget(scope)` erases them and rewrites the
  file, not your backups; it raises if the file is busy: call it again. An
  answer still being written then is stored afterwards. An expired answer is
  overwritten at the next store, and traces can remain until `forget`.
"""

import hashlib
import json
import sqlite3
import threading
import time
from concurrent.futures import Future


class AnswerCache:
    def __init__(self, path, ttl_seconds, clock=time.time):
        if not ttl_seconds > 0:
            raise ValueError("ttl_seconds must be above zero")
        self.ttl, self.clock = ttl_seconds, clock
        self.lock, self.pending = threading.Lock(), {}
        self.db = sqlite3.connect(path, isolation_level=None, check_same_thread=False, timeout=5)
        self.db.execute("PRAGMA secure_delete = ON")  # expired answers are overwritten, not just unlinked
        self.db.execute("CREATE TABLE IF NOT EXISTS answer (key TEXT PRIMARY KEY, scope TEXT NOT NULL,"
                        " answer TEXT NOT NULL, stored_at REAL NOT NULL)")
        self.db.execute("CREATE INDEX IF NOT EXISTS answer_age ON answer (stored_at)")

    def ask(self, scope, request, call):
        if not isinstance(scope, str) or not scope.strip():
            raise ValueError("scope is required: say who may read this answer")
        # Sorted keys: the same request built in another order is the same request.
        text = json.dumps([scope, request], sort_keys=True, allow_nan=False)
        key = hashlib.sha256(text.encode()).hexdigest()
        with self.lock:
            leader = key not in self.pending
            shared = self.pending.setdefault(key, Future())
        if not leader:
            return _result(shared.result(), False, "an identical request was already under way")
        try:
            result = self._stored(key) or self._paid(key, scope, call(json.loads(text)[1]))
            shared.set_result(result["answer"])
            return result
        except BaseException as error:
            shared.set_exception(error)  # those who waited get the same error
            raise
        finally:
            with self.lock:
                del self.pending[key]

    def forget(self, scope):
        erased = self.db.execute("DELETE FROM answer WHERE scope = ?", (scope,)).rowcount
        self.db.execute("VACUUM")  # rewrites the file: a delete alone can leave text behind
        return erased

    def _stored(self, key):
        try:
            row = self.db.execute("SELECT answer, stored_at FROM answer WHERE key = ?", (key,)).fetchone()
        except sqlite3.Error:
            return None  # a broken store costs a call, not an outage
        if row and 0 <= self.clock() - row[1] < self.ttl:
            return _result(row[0], False, "the same request was answered before", int(self.clock() - row[1]))
        return None

    def _paid(self, key, scope, answer):
        if not isinstance(answer, str) or not answer.strip():
            return _result(answer, True, "new call, not stored: the answer is empty or not text")
        now = self.clock()
        try:
            self.db.execute("DELETE FROM answer WHERE stored_at <= ?", (now - self.ttl,))
            self.db.execute("INSERT OR REPLACE INTO answer VALUES (?, ?, ?, ?)", (key, scope, answer, now))
        except sqlite3.Error:
            return _result(answer, True, "new call, not stored: the store raised an error")
        return _result(answer, True, "new call, answer stored")


def _result(answer, paid, source, age_seconds=0):
    return {"answer": answer, "paid": paid, "source": source, "age_seconds": age_seconds}
