/**
 * Read a file for an agent only if it really is inside the one folder you opened.
 *
 * Rung N0. Comparing the text of a path with the text of the folder is not enough:
 * "..", a symbolic link or a sister folder with a longer name all lead elsewhere.
 * So the system resolves the path first, links and ".." included, the result is
 * compared with the resolved folder part by part, and that resolved path is what
 * gets opened. Files with a second name (a hard link) are refused too, because
 * such a name can point at content that also lives outside. Package managers and
 * local git clones create hard links, so expect refusals there.
 *
 * Everything inside the folder is readable, a ".env" or a token in ".git/config"
 * included: open a folder that holds no secret. "Does not resolve" and "leads
 * outside" let a caller learn whether a file exists outside, so log the reason and
 * send the agent the decision only.
 *
 * This function governs the reads that go through it, and nothing else. A program
 * the agent starts opens files on its own: what holds there is the operating
 * system, with a container or sandbox where only this folder is mounted. It also
 * assumes nothing changes the folder while it reads: a process that can swap a
 * directory for a link between the check and the opening can get past it (Linux
 * openat2 with RESOLVE_BENEATH closes that gap). Written for Linux; not tried on
 * Windows or macOS.
 */

import { closeSync, constants, fstatSync, openSync, readSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';

export const MAX_BYTES = 1_000_000;

/**
 * Return { decision: 'allow' | 'refuse', reason, path, content }.
 *
 * "folder" comes from your configuration, never from the agent. "requested" is
 * the agent's path, relative to the folder or absolute. "path" and "content"
 * (a Buffer) are null unless the decision is "allow".
 */
export function readInside(folder, requested, maxBytes = MAX_BYTES) {
  if (!folder || !statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('the allowed folder must be an existing directory');
  }
  const root = realpathSync.native(folder);
  if (typeof requested !== 'string' || !requested || requested.includes(String.fromCharCode(0))) {
    return refuse('there is no path to read');
  }
  let real;
  try {
    // No path.join: it would erase ".." before links are followed. The native
    // realpath asks the system, which reads them in the right order.
    real = realpathSync.native(isAbsolute(requested) ? requested : `${root}/${requested}`);
  } catch {
    return refuse('the path does not resolve to an existing file');
  }
  // relative() compares whole names: "/work-old" is not inside "/work".
  const inside = relative(root, real);
  if (inside === '..' || inside.startsWith('../')) return refuse('the path leads outside the folder');

  const content = Buffer.alloc(maxBytes + 1);
  let size = 0;
  try {
    // NONBLOCK: opening a named pipe must not hang the caller.
    const handle = openSync(real, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const info = fstatSync(handle);
      if (!info.isFile()) return refuse('this path is not a regular file');
      if (info.nlink > 1) return refuse('this file has more than one name (hard link)');
      let read;
      do {
        read = readSync(handle, content, size, content.length - size, null);
        size += read;
      } while (read > 0 && size < content.length);
    } finally {
      closeSync(handle);
    }
  } catch {
    return refuse('the system refused to open the file');
  }
  if (size > maxBytes) return refuse(`the file is larger than ${maxBytes} bytes`);
  return { decision: 'allow', reason: 'the file is inside the folder', path: real, content: Buffer.from(content.subarray(0, size)) };
}

const refuse = (reason) => ({ decision: 'refuse', reason, path: null, content: null });
