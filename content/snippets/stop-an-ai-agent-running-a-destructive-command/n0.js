/**
 * Decide whether an agent's command may run unattended, from a list of what is allowed.
 *
 * Rung N0. A list of forbidden commands has to name every way of destroying
 * something, and a shell offers no end of them: another program, another quote,
 * a variable, an option nobody thought of. This file goes the other way. It names
 * the few commands the agent needs, with the options each may carry, and
 * everything else goes to a person: "ask" is the default, not the exception.
 *
 * Three choices do the work. The command must read as one plain command: an
 * operator, an expansion or an unclosed quote is enough to ask, so nothing here
 * tries to understand a shell. Options are listed too, because "pytest -q" runs
 * tests while "pytest --basetemp=src" empties a directory. And the answer carries
 * "argv", the exact list that was checked: run that list, without a shell, and
 * what was examined is what runs.
 *
 * What this cannot see is what a listed program does next. "npm test" runs
 * whatever package.json says, and the agent may have rewritten package.json. The
 * list decides what starts; only isolation — a container or a virtual machine
 * with nothing precious inside, a read-only database account — limits what a
 * started program can reach. This file does not provide it.
 *
 * Ordinary commands are stopped too: "npm test | tail -20" asks, because of the
 * pipe. Tell the agent to send one command per call.
 */

export const MAX_LENGTH = 4000;

// Each line: the words a command must start with, then the only options it may
// carry. Adapt it to your project, and read a program's manual before adding
// it: "sort" has -o, which overwrites a file, and "find" has -delete.
export const ALLOWED = [
  [['ls'], /^(?:-[1AFahlrtR]+)$/],
  [['cat'], /^(?:-n)$/],
  [['head'], /^(?:-n|-[0-9]+)$/],
  [['tail'], /^(?:-n|-[0-9]+)$/],
  [['wc'], /^(?:-[clw]+)$/],
  [['grep'], /^(?:-[EFcilnrvw]+|--include=[A-Za-z0-9.*_-]+)$/],
  [['find'], /^(?:-name|-iname|-type|-maxdepth)$/],
  [['git', 'status'], /^(?:-s|-sb|--short|--porcelain)$/],
  [['git', 'diff'], /^(?:--stat|--staged|--cached|--name-only)$/],
  [['git', 'log'], /^(?:--oneline|--stat|-n|-[0-9]+)$/],
  [['git', 'show'], /^(?:--stat|--name-only)$/],
  [['npm', 'test'], /^(?:--)$/],
  [['pytest'], /^(?:-[qvx]+|-k)$/],
];

// One piece of a word: a harmless character, a "~" that does not open the word,
// or a quoted run. Control characters are refused everywhere, and so is
// anything a shell would expand.
const PIECE =
  String.raw`(?:[^\x00-\x20\x7f"'\x60$\\;&|<>(){}\[\]*?#~]|(?<=[^\x00-\x20])~` +
  String.raw`|'[^'\x00-\x1f\x7f]*'|"[^"\x60$\\\x00-\x1f\x7f]*")`;
const PLAIN = new RegExp(String.raw`^(?:[ \t]|${PIECE})*$`, 'u');
const WORD = new RegExp(`${PIECE}+`, 'gu');

/**
 * Return { decision: 'allow' | 'ask', reason, argv }.
 *
 * "argv" is null unless the decision is "allow". Hand it to
 * execFile(argv[0], argv.slice(1)), never with the shell option.
 */
export function decide(command, allowed = ALLOWED) {
  if (typeof command !== 'string' || !/[^ \t]/.test(command)) {
    return answer('ask', 'there is no command to read');
  }
  if ([...command].length > MAX_LENGTH) {
    return answer('ask', `the command is longer than ${MAX_LENGTH} characters`);
  }
  if (!PLAIN.test(command)) {
    return answer('ask', 'not one plain command: operator, expansion, control character or open quote');
  }

  // Quotes are removed the way a shell would, so "r"m is read as rm.
  const argv = command.match(WORD).map((word) => word.replace(/'([^']*)'|"([^"]*)"/g, (_, a, b) => a ?? b));
  for (const [words, options] of allowed) {
    if (!words.every((word, i) => argv[i] === word)) continue;
    for (const argument of argv.slice(words.length)) {
      if (argument.startsWith('-') && !options.test(argument)) {
        return answer('ask', `this option is not on the list: ${argument}`);
      }
    }
    return answer('allow', 'the command and its options are on the list', argv);
  }
  return answer('ask', `this command is not on the list: ${argv.slice(0, 2).join(' ')}`);
}

const answer = (decision, reason, argv = null) => ({ decision, reason, argv });
