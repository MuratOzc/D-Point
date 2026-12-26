import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

const TITLE_MAX = 72, LINE_MAX = 100, FILE_MAX_MB = 20;
const TYPES = 'feat fix perf refactor test build ci docs style chore revert'.split(' ');
const SCOPES = 'core world content battle net view sound play menu dev server host tools art tests deps'.split(' ');
const NAMES = new Set('Tiger Panther Sherman Abrams Apache Mustang Saint Qasr Hvitdal Varnburg Porto Linux Windows Cloudflare Blender Python Node Vite React Turkish English German Russian American'.split(' '));
const EMPTY = new Set(('fix fixes fixed fixing update updates updated updating change changes changed changing wip misc stuff final test tests testing '
  + 'a an the some more minor small several various and or of for to in it this that all things bug bugs code files work').split(' '));
const FOOTER = /^(BREAKING[ -]CHANGE: |[A-Za-z]+(-[A-Za-z]+)+(: | #)|(Closes|Fixes|Resolves|Refs|See)(: | #))\S/i;
const EXAMPLE = 'Good example:\n\nfix(battle): stop tanks sliding on ice\n\nThe wheels kept turning after the brake was pressed.\n\nCloses #12';

export function titleFaults(title) {
  if (/^(Revert|Reapply) "/.test(title)) return [];
  const faults = [], length = [...title].length, [, type, scope, about] = /^([^\s():!]+)(?:\(([^()]*)\))?!?: (\S.*)$/u.exec(title) ?? [];
  if (length > TITLE_MAX) faults.push(`The first line has ${length} characters: ${TITLE_MAX} is the most.`);
  if (title.endsWith('.')) faults.push('The first line ends with a full stop: leave it out.');
  if (!type) return [...faults, 'The first line must read "type(scope): description"; the scope may be left out.'];
  if (!TYPES.includes(type)) faults.push(`"${type}" is not a type: use ${TYPES.join(', ')}.`);
  if (scope !== undefined && !SCOPES.includes(scope)) faults.push(`"${scope}" is not a scope: use ${SCOPES.join(', ')}, or none.`);
  if ((about.toLowerCase().match(/\p{L}+/gu) ?? []).every((w) => EMPTY.has(w))) faults.push('The description says nothing: name what changes in the game or the project.');
  const first = /^[\p{L}\p{N}]+/u.exec(about)?.[0] ?? '';
  if (/^\p{Lu}\p{Ll}*$/u.test(first) && !/^\p{Lu}[\p{Ll}]*-?\d/u.test(about) && !NAMES.has(first)) faults.push(`The description starts with a small letter; if "${first}" is a name, put another word before it.`);
  return faults;
}

export function messageFaults(message) {
  const lines = message.trimEnd().split(/\r?\n/), [title, second = ''] = lines;
  if (/^(Revert|Reapply) "/.test(title)) return [];
  const faults = titleFaults(title);
  if (second.trim()) faults.push('The second line is not empty: leave a blank line after the first.');
  lines.forEach((line, i) => {
    const n = [...line.replace(/https?:\/\/\S+/g, '')].length;
    if (i && n > LINE_MAX) faults.push(`Line ${i + 1} has ${n} characters: ${LINE_MAX} is the most, break it in two.`);
    if (i && /^breaking[ -]changes?\b/i.test(line) && !/^BREAKING[ -]CHANGE: \S/.test(line)) faults.push(`Line ${i + 1} must read "BREAKING CHANGE: what breaks".`);
  });
  const told = lines.slice(1).join('\n').split(/\n\s*\n/).some((part) => part.trim() && !FOOTER.test(part.trim()));
  if (/^(fix|perf)\b/.test(title) && !told) faults.push('A fix or perf needs a text below the first line: say what was wrong or slow.');
  return faults;
}

const git = (args, input) => execFileSync('git', args, { encoding: 'utf8', input, maxBuffer: 1e9, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });

function fileFaults(tree, listing) {
  const names = listing.split('\0').filter(Boolean);
  if (!names.length) return [];
  const sizes = git(['cat-file', '--batch-check=%(objectsize)'], names.map((n) => `${tree}:${n}\n`).join('')).trimEnd().split('\n');
  return names.flatMap((name, i) => {
    const bytes = Number(sizes[i]);
    if (Number.isNaN(bytes)) return [];
    if (name === 'host/appsettings.json') return [`${name} holds the passwords: it must never be committed.`];
    if (/\.zip$/i.test(name)) return [`${name} is a zip: packed files do not belong in the repository.`];
    return bytes > FILE_MAX_MB * 1e6 ? [`${name} has ${(bytes / 1e6).toFixed(1)} MB: ${FILE_MAX_MB} MB is the most.`] : [];
  });
}

function staged(file) {
  const merging = existsSync(git(['rev-parse', '--git-path', 'MERGE_HEAD']).trim());
  const message = readFileSync(file, 'utf8').split(/^# -+ >8 -+$/m)[0].replace(/^#.*\n?/gm, '').trimStart();
  return [...(merging ? [] : messageFaults(message)), ...fileFaults('', git(['diff', '--cached', '--name-only', '--no-renames', '-z']))];
}

function committed(range) {
  return git(['rev-list', '--reverse', '--parents', range]).split('\n').filter(Boolean).flatMap((line) => {
    const [id, ...parents] = line.split(' '), message = git(['log', '-1', '--format=%B', id]);
    const listing = git(['diff-tree', '--root', '-r', '-c', '--no-commit-id', '--name-only', '--no-renames', '-z', id]);
    return [...(parents.length > 1 ? [] : messageFaults(message)), ...fileFaults(id, listing)].map((f) => `${id.slice(0, 7)} "${message.split('\n')[0]}": ${f}`);
  });
}

if (basename(process.argv[1] ?? '') === 'commit-message.mjs') {
  const [what, range] = process.argv.slice(2), title = process.env.PR_TITLE, faults = what === '--range' ? committed(range) : staged(what);
  if (what === '--range' && title !== undefined) {
    const wrong = titleFaults(title);
    faults.push(...wrong.map((f) => `Pull request title "${title}": ${f}`));
    if (wrong.length) faults.push('After correcting the title, push again or close and reopen the pull request: a rerun still sees the old title.');
  }
  for (const f of faults) console.error(f);
  if (faults.length) console.error(`\n${EXAMPLE}`);
  process.exitCode = faults.length ? 1 : 0;
}
