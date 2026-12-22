/**
 * Decide whether a change may skip human review: review is the default.
 *
 * Rung N0. It reads what `git diff --raw --numstat -z --no-renames --no-relative
 * --ignore-submodules=none base...head` prints. A change may skip only when every
 * file is a text document (.md, .markdown, .rst, .adoc, .txt), matches a pattern
 * your team wrote, is a plain file (no symlink, submodule or executable bit), and
 * the lines added and removed do not exceed the limit, 200 by default. Size never
 * lets a change through, it only holds one back: one line in an access check goes
 * to review. Touching a test does not count as proof either.
 *
 * Some names are kept for review whatever your patterns say, because such text
 * files can steer a build, a robot or an assistant: any folder whose name starts
 * with a dot (.github, .cursor), folders named requirements or prompts, CODEOWNERS,
 * CLAUDE.md, AGENTS.md, requirements files, runtime.txt, packages.txt,
 * CMakeLists.txt, robots.txt, licence files. That list is not complete, so list
 * folders (docs/**) rather than a whole extension: *.txt also lets through every
 * text file that one of your tools reads and that is not named here.
 *
 * In a pattern, * stays inside one folder, ** crosses folders, and a pattern
 * without / matches the file name at any depth. Exclusions are not supported: a
 * pattern that starts with !, ^, - or :! sends the whole change to review. To keep
 * one file under review, write narrower patterns that do not cover it.
 *
 * Only names, file types and line counts are read, never the text: a swapped
 * install command, account number or link in a listed document passes unseen, and
 * so does a document that your tests or your build execute. "nothing-checked"
 * means git printed nothing, which a failed command also does: skip on "can-skip"
 * only. Run this script and its patterns from the base branch, never from the
 * change under review. It approves and merges nothing.
 */
const TEXT = ['.md', '.markdown', '.rst', '.adoc', '.txt'];
const GUARDED_FOLDERS = /^(\..*|requirements|prompts)$/s;
const GUARDED_NAMES = new RegExp(
  '^(codeowners|(claude|agents|gemini)(\\.local|\\.override)?\\.md|skill\\.md|copilot-instructions\\.md'
  + '|.*requirements.*\\.txt|constraints.*\\.txt|(runtime|packages|cmakelists|robots)\\.txt'
  + '|llms.*\\.txt|licen[cs]e.*)$', 's');
const EXCLUSION = /^[\s\ufeff]*(:?[!^]|-|:\(.*exclude)/;
const COUNTS = /^(\d+|-)\t(\d+|-)\t(.+)$/s;
const WILD = { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' };

export function patternToRegex(pattern) {
  const normal = pattern.normalize('NFC');
  const parts = normal.replace(/^\/+/, '').split(/(\*\*\/|\*\*|\*|\?)/);
  const body = parts.map((part) => WILD[part] ?? part.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('');
  return new RegExp(`^${normal.includes('/') ? '' : '(?:.*/)?'}${body}$`);
}

/** One object per file, or null when the text is not the expected git output. */
function readDiff(output) {
  if (output && !output.endsWith('\0')) return null;
  const records = output.split('\0').slice(0, -1);
  const files = [];
  const counts = new Map();
  for (let i = 0; i < records.length; i += 1) {
    if (records[i].startsWith(':')) {
      const fields = records[i].slice(1).split(' ');
      const path = records[(i += 1)];
      if (fields.length !== 5 || /^[RC]/.test(fields[4]) || !path) return null;
      files.push({ status: fields[4], oldMode: fields[0], newMode: fields[1], path });
    } else {
      const found = COUNTS.exec(records[i]);
      if (!found) return null;
      counts.set(found[3], { added: found[1], deleted: found[2] });
    }
  }
  if (files.length !== counts.size || !files.every((f) => counts.has(f.path))) return null;
  return files.map((f) => ({ ...f, ...counts.get(f.path) }));
}

function whyReview({ status, oldMode, newMode, path, added }, skippable) {
  const normal = path.normalize('NFC');
  const folders = normal.toLowerCase().split('/');
  const name = folders.pop();
  if (folders.some((f) => GUARDED_FOLDERS.test(f)) || GUARDED_NAMES.test(name)) return 'guarded-name';
  if (!['A', 'M', 'D'].includes(status)) return 'unexpected-status';
  if (![oldMode, newMode].every((m) => m === '000000' || m === '100644')) return 'not-a-plain-file';
  if (!TEXT.some((end) => name.endsWith(end))) return 'not-a-text-document';
  if (!skippable.some((regex) => regex.test(normal))) return 'not-in-the-skip-list';
  if (added === '-') return 'lines-not-counted';
  return null;
}

export function decide(diffOutput, skipPatterns, maxLines = 200) {
  const files = readDiff(String(diffOutput));
  const patterns = [skipPatterns].flat();
  if (!files) {
    return { decision: 'review', files: 0, lines: 0, reasons: [{ path: null, reason: 'input-not-understood' }] };
  }
  const skippable = patterns.map(patternToRegex);
  const reasons = [];
  if (patterns.some((p) => EXCLUSION.test(p))) reasons.push({ path: null, reason: 'exclusion-not-supported' });
  let lines = 0;
  for (const file of files) {
    for (const n of [file.added, file.deleted]) if (n !== '-') lines += Number(n);
    const reason = whyReview(file, skippable);
    if (reason) reasons.push({ path: file.path, reason });
  }
  if (lines > maxLines) reasons.push({ path: null, reason: 'over-the-line-limit' });
  const decision = reasons.length ? 'review' : files.length ? 'can-skip' : 'nothing-checked';
  return { decision, files: files.length, lines, reasons };
}
