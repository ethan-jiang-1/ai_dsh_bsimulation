import path from 'node:path'

/** A brace boundary only splits a statement when it is its own word. */
function isBlockBoundary(command: string, index: number, char: string, word: string): boolean {
  if (word !== '') return false
  if (char === '{') return /\s/.test(command[index + 1] ?? '')
  if (char === '}') return command[index + 1] === undefined || /[\s;|&]/.test(command[index + 1] ?? '')
  return false
}

/**
 * One shell command, tokenized into statements.
 *
 * The host pre-execute fence and the PEV tamper check must read a command the
 * way a shell does: quotes removed, `;`/`&&`/`||`/`|`/newlines splitting
 * statements, and a redirect operator kept as its own token. One reader, so a
 * `workdir` or a `cd` cannot hide a path from one consumer while another sees
 * it (BUG-732/741).
 *
 * @param command - the raw command text
 * @returns one word list per statement
 */
export function shellStatements(command: string): string[][] {
  const statements: string[][] = []
  let words: string[] = []
  let word = ''
  let quoted = false
  let quote = ''
  let parenSubstDepth = 0
  /** A NUL in an ANSI-C word truncates the word, as a C string does in bash. */
  let wordSealed = false
  const append = (text: string): void => {
    if (!wordSealed) word += text
  }
  const endWord = (): void => {
    if (quoted || word !== '') words.push(word)
    word = ''
    quoted = false
    wordSealed = false
  }
  const endStatement = (): void => {
    endWord()
    if (words.length > 0) statements.push(words)
    words = []
  }
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (quote !== '') {
      const escaped = doubleQuotedEscapeAt(command, index, quote, char)
      if (escaped !== null) {
        index = escaped.index
        append(escaped.text)
        quoted = true
        continue
      }
      if (char === quote) quote = ''
      else append(char)
      quoted = true
      continue
    }
    if (char === '$' && command[index + 1] === "'") {
      const ansiC = ansiCQuotedAt(command, index + 2)
      if (ansiC !== null) {
        append(ansiC.text)
        if (ansiC.truncated) wordSealed = true
        quoted = true
        index = ansiC.index
        continue
      }
    }
    if (char === '"' || char === "'") {
      quote = char
      quoted = true
      continue
    }
    if (char === '\\' && index + 1 < command.length) {
      // bash removes a backslash-newline pair before tokenization (line
      // continuation); keeping the newline inside the word hides `state.json`
      // from the write fence (BUG-891).
      if (command[index + 1] === '\n') {
        index += 1
        continue
      }
      index += 1
      append(command[index] ?? '')
      continue
    }
    const prev = index > 0 ? command[index - 1] : ''
    if (char === '(') {
      if (prev === '$' || prev === '<' || prev === '>') {
        parenSubstDepth += 1
        append(char)
        continue
      }
      if (word === '') {
        endStatement()
        continue
      }
    }
    if (char === ')') {
      if (parenSubstDepth > 0) {
        parenSubstDepth -= 1
        append(char)
        continue
      }
      endStatement()
      continue
    }
    if (isBlockBoundary(command, index, char, word)) {
      endStatement()
      continue
    }
    if (command.startsWith('<<<', index)) {
      endWord()
      words.push('<<<')
      index += 2
      continue
    }
    if (isRedirectionJoiner(command, index, char)) continue
    if (char === '\n' || char === ';' || char === '&' || char === '|') {
      const doubled = (char === '&' && command[index + 1] === '&') || (char === '|' && command[index + 1] === '|')
      if (doubled) index += 1
      endStatement()
      continue
    }
    if (/\s/.test(char)) {
      endWord()
      continue
    }
    append(char)
  }
  endStatement()
  return statements
}

/**
 * Decode the body of a bash ANSI-C word (`$'...'`), starting just after the
 * opening quote, and return the closing quote's index and the decoded text.
 *
 * Bash applies the C escapes here instead of treating the body as literal
 * text. The guard must see the same word bash will pass to the command:
 * `$'state\x2ejson'` names `state.json`. Unknown escapes keep their backslash,
 * `\u`/`\U` follow bash 4.2+, and a NUL truncates the word like a C string.
 */
const ANSI_C_SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  a: '\x07',
  b: '\b',
  e: '\x1b',
  E: '\x1b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
  '\\': '\\',
  "'": "'",
  '"': '"',
  '?': '?',
}

function ansiCOctalEscape(command: string, index: number): { readonly index: number; readonly code: number } {
  let digits = command[index] ?? ''
  while (digits.length < 3 && index + 1 < command.length) {
    const next = command[index + 1] ?? ''
    if (next < '0' || next > '7') break
    index += 1
    digits += next
  }
  return { index, code: Number.parseInt(digits, 8) & 0xff }
}

function ansiCHexEscape(
  command: string,
  index: number,
  escape: string,
): { readonly index: number; readonly code: number | null } {
  const limit = escape === 'x' ? 2 : escape === 'u' ? 4 : 8
  let digits = ''
  while (digits.length < limit && index + 1 < command.length && /[0-9a-fA-F]/.test(command[index + 1] ?? '')) {
    index += 1
    digits += command[index] ?? ''
  }
  return { index, code: digits === '' ? null : Number.parseInt(digits, 16) }
}

function ansiCQuotedAt(
  command: string,
  start: number,
): { readonly index: number; readonly text: string; readonly truncated: boolean } | null {
  let text = ''
  let truncated = false
  const append = (value: string): void => {
    if (!truncated) text += value
  }
  const appendCode = (code: number): void => {
    if (code === 0) truncated = true
    else append(String.fromCharCode(code))
  }
  for (let index = start; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (char === "'") return { index, text, truncated }
    if (char !== '\\') {
      append(char)
      continue
    }
    index += 1
    const escape = command[index]
    if (escape === undefined) return null
    const simple = Object.hasOwn(ANSI_C_SIMPLE_ESCAPES, escape) ? ANSI_C_SIMPLE_ESCAPES[escape] : undefined
    if (simple !== undefined) {
      append(simple)
      continue
    }
    if (escape === 'c' && index + 1 < command.length) {
      index += 1
      const control = command[index] ?? ''
      appendCode(control === '?' ? 0x7f : control.charCodeAt(0) & 0x1f)
      continue
    }
    if (escape >= '0' && escape <= '7') {
      const parsed = ansiCOctalEscape(command, index)
      index = parsed.index
      appendCode(parsed.code)
      continue
    }
    if (escape === 'x' || escape === 'u' || escape === 'U') {
      const parsed = ansiCHexEscape(command, index, escape)
      index = parsed.index
      if (parsed.code === null) append(`\\${escape}`)
      else appendCode(parsed.code)
      continue
    }
    // Bash leaves an unrecognised escape as its two literal characters.
    append(`\\${escape}`)
  }
  return null
}

/**
 * Index of the closing quote of the bash ANSI-C word starting at `$'` in
 * `command`, or -1 when it is unterminated. Other shell scanners use this to
 * skip the word, so an escaped quote inside it does not end a quote span.
 */
export function ansiCQuoteEnd(command: string, dollarIndex: number): number {
  const word = ansiCQuotedAt(command, dollarIndex + 2)
  return word === null ? -1 : word.index
}

function doubleQuotedEscapeAt(
  command: string,
  index: number,
  quote: string,
  char: string,
): { readonly index: number; readonly text: string } | null {
  if (quote !== '"' || char !== '\\' || index + 1 >= command.length) return null
  const next = command[index + 1] ?? ''
  if (next === '\n') return { index: index + 1, text: '' }
  const special = next === '"' || next === '\\' || next === '$' || next === '`'
  return { index: index + 1, text: special ? next : `\\${next}` }
}

function isRedirectionJoiner(command: string, index: number, char: string): boolean {
  if (char === '|') return index > 0 && command[index - 1] === '>'
  return char === '&' && (command[index + 1] === '>' || (index > 0 && command[index - 1] === '>'))
}

const ASSIGNMENT_TOKEN = /^[A-Za-z_][A-Za-z0-9_]*=/
const CONTROL_KEYWORDS = new Set(['if', 'elif', 'then', 'else', 'do', 'while', 'until', '!'])
const WRAPPER_PREFIXES = new Set(['env', 'command', 'builtin', 'exec', 'sudo', 'time', 'nohup', 'nice', 'ionice', 'timeout'])
const WRAPPER_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
  env: new Set(['-u', '--unset', '-C', '--chdir', '-P']),
  nice: new Set(['-n', '--adjustment']),
  timeout: new Set(['-k', '--kill-after', '-s', '--signal']),
  sudo: new Set(['-u', '--user', '-g', '--group', '-C', '--close-from', '-h', '--host', '-p', '--prompt']),
  ionice: new Set(['-c', '--class', '-n', '--classdata', '-p', '--pid', '-P', '--pgid', '-u', '--uid']),
}

/**
 * Unwrap leading environment assignments and command wrappers (`env -i`,
 * `nice -n 5`, `time -p`, `timeout 5`, etc.) to reveal the real head and args.
 *
 * @param words - one tokenized shell statement
 * @returns unwrapped lowercase command basename and its arguments
 */
export function unwrapStatementHead(words: readonly string[]): { head: string; args: readonly string[] } {
  let index = 0
  while (index < words.length) {
    const cur = words[index] ?? ''
    if (ASSIGNMENT_TOKEN.test(cur) || CONTROL_KEYWORDS.has(cur.toLowerCase())) {
      index += 1
      continue
    }
    break
  }
  let fallback: { head: string; args: readonly string[] } | null = null
  while (index < words.length) {
    const raw = words[index] ?? ''
    const base = raw.toLowerCase().replace(/^.*\//, '')
    if (!WRAPPER_PREFIXES.has(base)) break
    fallback = { head: base, args: words.slice(index + 1) }
    index += 1
    const valueFlags = WRAPPER_VALUE_FLAGS[base]
    while (index < words.length) {
      const tok = words[index] ?? ''
      if (tok === '--') { index += 1; break }
      if (valueFlags?.has(tok)) { index += 2; continue }
      if (tok.startsWith('-') || ASSIGNMENT_TOKEN.test(tok)) { index += 1; continue }
      if (base === 'timeout' && /^\d+(?:\.\d+)?[smhd]?$/i.test(tok)) { index += 1; continue }
      break
    }
    while (index < words.length && ASSIGNMENT_TOKEN.test(words[index] ?? '')) index += 1
  }
  if (index >= words.length && fallback) return fallback
  const head = (words[index] ?? '').toLowerCase().replace(/^.*\//, '')
  return { head, args: words.slice(index + 1) }
}

/** Matches short bundled recursive copy flags (`-a`, `-r`, `-R`, `-af`, `-rf`, `-rL`) and long equivalents. */
export const RECURSIVE_COPY_FLAG = /^-(?:[a-zA-Z]*[arR][a-zA-Z]*|-(?:archive|recursive))$/

/** Extract explicit target directory from `-t dir`, `-tdir`, or `--target-directory=dir`. */
export function targetDirectoryOf(args: readonly string[]): string {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (arg === '--target-directory' || arg === '--target-directory=') return args[index + 1] ?? ''
    if (arg.startsWith('--target-directory=')) return arg.slice('--target-directory='.length)
    if (/^-[a-zA-Z]*t$/.test(arg)) return args[index + 1] ?? ''
    if (/^-[a-zA-Z]*t./.test(arg) && !arg.startsWith('--')) return arg.slice(arg.indexOf('t') + 1)
  }
  return ''
}

/** Details of a `python -m <module>` invocation and its output targets. */
export interface PythonModuleWriteInfo {
  readonly moduleName: string
  readonly targets: string[]
  readonly hasExplicitWriteFlag: boolean
}

function modulePositionalOperands(afterModuleArgs: readonly string[]): string[] {
  const tokens = plainOperands(afterModuleArgs)
  const pos: string[] = []
  for (let i = 0; i < tokens.length; i += 1) {
    const arg = tokens[i] ?? ''
    if (arg === '--indent' || arg === '-t') {
      i += 1
      continue
    }
    // Preserve stdin sentinel `-` (`python3 -m json.tool - out.json`).
    if (arg !== '-' && arg.startsWith('-')) continue
    pos.push(arg)
  }
  return pos
}

/** Inspect `python`/`python3` `-m <module>` (including attached `-mmod`) write targets. */
export function pythonModuleWriteInfo(args: readonly string[]): PythonModuleWriteInfo | null {
  const isInlineScript = args.some(arg => arg === '-c' || arg === '--eval')
  if (isInlineScript) return null
  let moduleName = ''
  let afterModuleArgs: readonly string[] = []
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '-m' || arg === '--module') {
      moduleName = (args[i + 1] ?? '').toLowerCase()
      afterModuleArgs = args.slice(i + 2)
      break
    }
    if (arg.startsWith('-m') && !arg.startsWith('--') && arg.length > 2) {
      moduleName = arg.slice(2).toLowerCase()
      afterModuleArgs = args.slice(i + 1)
      break
    }
  }
  if (moduleName === '') return null
  const pos = modulePositionalOperands(afterModuleArgs)
  const hasExplicitWriteFlag = args.some(arg => /^--(?:output|out|write)(?:=|$)/.test(arg))
  if (moduleName === 'json.tool') {
    return { moduleName, targets: pos.slice(1), hasExplicitWriteFlag }
  }
  if ((moduleName === 'zipfile' || moduleName === 'tarfile')
    && args.some(arg => /^-(?:[a-zA-Z]*[caeu][a-zA-Z]*|-(?:create|append|extract))$/.test(arg))) {
    return { moduleName, targets: pos, hasExplicitWriteFlag }
  }
  return { moduleName, targets: [], hasExplicitWriteFlag }
}

/** True when a `sed` invocation reads commands from an external script file (`-f`/`--file`). */
export function sedUsesScriptFile(args: readonly string[]): boolean {
  return args.some(arg => arg === '-f' || /^-[a-zA-Z]*f$/.test(arg) || (arg.startsWith('-f') && !arg.startsWith('--')) || arg === '--file' || arg.startsWith('--file='))
}

const REDIRECT_TOKEN = /^(\d*)(>>?|<>|<)(.*)$/

/**
 * The statement's own operands, dropping each redirect operator and its target.
 *
 * @param words - one tokenized statement
 * @returns the operands a command would act on
 */
export function plainOperands(words: readonly string[]): string[] {
  const out: string[] = []
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? ''
    const match = REDIRECT_TOKEN.exec(word)
    if (!match) {
      out.push(word)
      continue
    }
    if ((match[3] ?? '').trim() === '') index += 1
  }
  return out
}

/** Heads whose operands are written; a read-only head contributes no target. */
const WRITER_HEADS = new Set([
  'cp', 'mv', 'ln', 'install', 'tee', 'rm', 'rmdir', 'unlink', 'truncate', 'chmod', 'chown',
  'dd', 'touch', 'mkdir', 'mkfifo', 'mknod', 'rsync', 'unzip', 'patch', 'ed',
  'bsdtar', 'gtar', 'cpio', 'pax', '7z', '7za', '7zz',
  // PowerShell cmdlets are writers too; `Set-Content <file> <text>` put the file
  // first, so every operand is a candidate target.
  'set-content', 'add-content', 'clear-content', 'out-file', 'tee-object', 'new-item',
  'copy-item', 'move-item', 'remove-item', 'set-item', 'rename-item', 'new-item',
])
const DESTINATION_ONLY_HEADS = new Set(['cp', 'ln', 'install'])
const IN_PLACE_HEADS = new Set(['sed', 'perl', 'ruby'])
const INTERPRETER_HEADS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
const WRITE_PRIMITIVE = new RegExp([
  'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
  '|write_text|write_bytes|json\\.dump',
  '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace)',
  '|open\\s*\\([^)]*[\\u0027"][wax+]',
].join(''))

/** Every redirect target in one statement: a `<` source is a read, `>&N` a descriptor. */
export function redirectTargets(statement: readonly string[]): string[] {
  const out: string[] = []
  for (let index = 0; index < statement.length; index += 1) {
    const match = REDIRECT_TOKEN.exec(statement[index] ?? '')
    if (!match) continue
    if ((match[2] ?? '') === '<') continue
    const inline = (match[3] ?? '').trim()
    const target = inline !== '' ? inline : (statement[index + 1] ?? '')
    if (target !== '' && !target.startsWith('&')) out.push(target)
  }
  return out
}

/**
 * Every path a shell statement writes, resolved against the statement's own
 * working directory (`cd <dir> && …`) or the caller's base.
 *
 * The head decides whether an operand is written: a read-only head (`cat`,
 * `grep`, `sed -n`) contributes nothing, so a `workdir` that makes a read look
 * like a bare relative path cannot be mistaken for a write (BUG-741).
 *
 * @param command - the raw command text
 * @param baseDir - the directory the command starts in
 * @returns absolute-ish candidate paths (POSIX separators, unresolved)
 */
function appendCopyDestinationTargets(
  head: string,
  args: readonly string[],
  operands: readonly string[],
  resolve: (raw: string) => string,
  targets: string[],
): boolean {
  const explicitDir = targetDirectoryOf(args)
  if (explicitDir !== '' && (DESTINATION_ONLY_HEADS.has(head) || head === 'mv')) {
    targets.push(resolve(explicitDir))
    for (const src of operands) targets.push(resolve(path.posix.join(explicitDir, path.posix.basename(src))))
    return true
  }
  if (!DESTINATION_ONLY_HEADS.has(head)) return false
  const destination = [...operands].reverse()[0]
  if (!destination) return true
  targets.push(resolve(destination))
  const looksLikeDir = destination === '.' || destination.endsWith('/') || destination.endsWith('/.')
    || !path.posix.basename(destination).includes('.')
  if (looksLikeDir || args.some(a => RECURSIVE_COPY_FLAG.test(a))) {
    for (const src of operands.slice(0, -1)) {
      targets.push(resolve(path.posix.join(destination, path.posix.basename(src))))
    }
  }
  return true
}

function appendStatementTargets(
  statement: readonly string[],
  command: string,
  cwd: string,
  resolve: (raw: string) => string,
  targets: string[],
): void {
  const { head, args } = unwrapStatementHead(statement)
  const script = shellScriptOf(head, args)
  if (script !== null && script !== command) targets.push(...shellWriteTargets(script, cwd))
  const hereStringAt = args.indexOf('<<<')
  if (hereStringAt >= 0) {
    const hereScript = args[hereStringAt + 1]
    if (hereScript !== undefined && hereScript !== command) targets.push(...shellWriteTargets(hereScript, cwd))
  }
  const inline = inlineScriptTargets(head, args, cwd)
  if (inline.length > 0) targets.push(...inline)
  if (INTERPRETER_HEADS.has(head)) {
    const pyInfo = pythonModuleWriteInfo(args)
    if (pyInfo) {
      for (const t of pyInfo.targets) targets.push(resolve(t))
      return
    }
    if (WRITE_PRIMITIVE.test(statement.join(' '))) {
      for (const operand of plainOperands(args).filter(op => !op.startsWith('-'))) targets.push(resolve(operand))
    }
    return
  }
  const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
  if (head === 'sort') {
    const out = sortOutputTarget(args)
    if (out !== null) targets.push(resolve(out))
    return
  }
  if (head === 'xxd') {
    const out = xxdRevertOutput(args)
    if (out !== null) targets.push(resolve(out))
    return
  }
  if (head === 'tar' || head === 'bsdtar' || head === 'gtar') {
    const out = tarCreateFile(args)
    if (out !== null) targets.push(resolve(out))
    return
  }
  if (appendCopyDestinationTargets(head, args, operands, resolve, targets)) return
  if (operands.length === 0) return
  if (head === 'dd') {
    for (const operand of operands) {
      if (operand.startsWith('of=')) targets.push(resolve(operand.slice(3)))
    }
    return
  }
  if (IN_PLACE_HEADS.has(head)) {
    const inPlace = args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
    if (inPlace) {
      for (const operand of operands) targets.push(resolve(operand))
    }
    if (head === 'sed') {
      const sedOut = sedWriteTarget(args, statement)
      if (sedOut) targets.push(resolve(sedOut))
    }
    return
  }
  if (WRITER_HEADS.has(head)) {
    for (const operand of operands) targets.push(resolve(operand))
  }
}

function sortOutputTarget(args: readonly string[]): string | null {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '-o' || arg === '--output') return args[i + 1] ?? null
    if (arg.startsWith('--output=')) return arg.slice('--output='.length)
    if (arg.startsWith('-') && !arg.startsWith('--') && arg.includes('o')) {
      const index = arg.indexOf('o')
      return index === arg.length - 1 ? (args[i + 1] ?? null) : arg.slice(index + 1)
    }
  }
  return null
}

function xxdRevertOutput(args: readonly string[]): string | null {
  if (!args.some(arg => /^-[a-zA-Z]*r/.test(arg))) return null
  const operands: string[] = []
  const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (valueFlags.has(arg)) { i += 1; continue }
    if (arg === '-' || !arg.startsWith('-')) operands.push(arg)
  }
  const out = operands[1] ?? ''
  return out !== '' && out !== '-' ? out : null
}

function tarCreateFile(args: readonly string[]): string | null {
  if (!args.some(arg => arg === '--create' || /^-[^-]*c/.test(arg))) return null
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '--file') return args[i + 1] ?? null
    if (arg.startsWith('--file=')) return arg.slice('--file='.length)
    if (/^-[^-]*f/.test(arg)) return args[i + 1] ?? null
  }
  return null
}

export function shellWriteTargets(command: string, baseDir: string): string[] {
  const targets: string[] = []
  let cwd = baseDir.replaceAll('\\', '/').replace(/\/+$/, '')
  /** `NAME=value` seen earlier in this command, so `> "$f"` can be resolved. */
  const vars = new Map<string, string>()
  const expand = (text: string): string => text.replace(
    /\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/g,
    (whole: string, braced?: string, bare?: string): string => vars.get(braced ?? bare ?? '') ?? whole,
  )
  const resolve = (raw: string): string => {
    const target = expand(raw)
    return path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
  }
  // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
  // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
  for (const body of heredocBodies(command)) {
    if (!WRITE_PRIMITIVE.test(body)) continue
    for (const literal of quotedPathLiterals(body)) targets.push(resolve(literal))
  }
  // `ls <path> | xargs -I{} tee {}`: the path reaches the writer on stdin, so a
  // consumer stage adopts the paths named to its left (BUG-751).
  for (const stage of pipelineConsumers(command)) {
    for (const literal of stage.sources) targets.push(resolve(literal))
  }
  for (const statement of shellStatements(command)) {
    for (const word of statement) {
      const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(word)
      if (assignment?.[1] !== undefined) vars.set(assignment[1], expand(assignment[2] ?? ''))
    }
    // Every redirect target is a write (including on `cd . > out`); a `<` source is a read.
    for (const target of redirectTargets(statement)) targets.push(resolve(target))
    const { head, args } = unwrapStatementHead(statement)
    if (head === 'cd' || head === 'pushd') {
      const next = plainOperands(args).find(arg => !arg.startsWith('-'))
      if (next) cwd = path.posix.normalize(next.startsWith('/') ? next : `${cwd}/${next}`)
      continue
    }
    appendStatementTargets(statement, command, cwd, resolve, targets)
  }
  return targets
}

/** Extract the destination file of a `sed` `w`/`W` or `s///w` command, if any. */
export function sedWriteTarget(args: readonly string[], words: readonly string[]): string | null {
  const candidates: string[] = []
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (arg === '-e' || arg === '--expression') {
      const expr = args[index + 1]
      if (expr) candidates.push(expr)
      index += 1
      continue
    }
    if (arg.startsWith('--expression=')) {
      candidates.push(arg.slice('--expression='.length))
      continue
    }
    if (!arg.startsWith('-')) candidates.push(arg)
  }
  candidates.push(words.slice(1).join(' '))
  for (const script of candidates) {
    const broad = /(?:^|[\s;}/])[wW]\s+([^\s;'"}]+)/.exec(script)
    if (broad?.[1]) return broad[1]
    for (const part of script.split(/[;\n]/)) {
      const sub = part.trim()
      if (!sub) continue
      // Substitute flag form: `s/pat/repl/[flags]w out` (handles `iw`, `gw`, `mw`, `ew`, etc.)
      const subPat = /^(?:\d+|\$|,|\/(?:\\\/|[^/])*\/|\s)*s(.)(?:\\.|(?!\1).)*\1(?:\\.|(?!\1).)*\1[A-Za-z0-9\s]*[wW]\s*([^\s;'"}]+)/
      const subMatch = subPat.exec(sub)
      if (subMatch?.[2]) return subMatch[2]
      // Address + w/W form (disallow leading command letters like `s/wood/`): `1wstate.json`, `/x/!w out`, `{w out}`
      const addrMatch = /^(?:\d+|\$|\.|,|\/(?:\\\/|[^/])*\/|!|\{|\s)*(?:w|W)\s*([^\s;'"}]+)/.exec(sub)
      if (addrMatch?.[1]) return addrMatch[1]
    }
  }
  return null
}

const HEREDOC_MARKER = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g

/** The bodies of every heredoc in one command, in order. */
function heredocBodies(command: string): string[] {
  const bodies: string[] = []
  const lines = command.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    HEREDOC_MARKER.lastIndex = 0
    const marker = HEREDOC_MARKER.exec(line)
    const delimiter = marker?.[2]
    if (delimiter === undefined) continue
    const body: string[] = []
    for (index += 1; index < lines.length; index += 1) {
      if ((lines[index] ?? '').trim() === delimiter) break
      body.push(lines[index] ?? '')
    }
    bodies.push(body.join('\n'))
  }
  return bodies
}

/** Path-shaped string literals in one script body. */
function quotedPathLiterals(text: string): string[] {
  const out: string[] = []
  for (const match of text.matchAll(/(['"])([^'"\n]+)\1/g)) {
    const value = match[2] ?? ''
    if (value !== '' && (value.includes('/') || /\.[A-Za-z0-9]+$/.test(value))) out.push(value)
  }
  return out
}

/** A stage that consumes stdin destructively, plus the paths named to its left. */
function pipelineConsumers(command: string): Array<{ readonly sources: string[] }> {
  const parts = command.split('\n').flatMap(line => line.split(/(?<!\|)\|(?!\|)/))
  if (parts.length < 2) return []
  const consumers: Array<{ readonly sources: string[] }> = []
  for (let index = 1; index < parts.length; index += 1) {
    const stage = (parts[index] ?? '').trim()
    const head = (stage.split(/\s+/)[0] ?? '').toLowerCase().replace(/^.*\//, '')
    // Only `xargs` consumes the path on stdin and then writes it. `sed -n`,
    // `tee work/copy.md`, `cp -t work` all read the path; treating them as
    // writers made a legitimate `cat VALIDATE.md | sed -n 1p` permanently
    // tamper-flagged, because the audit source is an immutable session log.
    if (head !== 'xargs') continue
    const sources = parts.slice(0, index).flatMap((part) => {
      // The tokenizer decodes ANSI-C words; their paths reach xargs like any other.
      const decoded = shellStatements(part).flatMap(words => words)
        .filter(word => word !== '' && !word.startsWith('-')
          && (word.includes('/') || /\.[A-Za-z0-9]+$/.test(word)))
      return quotedPathLiterals(part)
        .concat((part.match(/(?:^|\s)([^\s|;&'"]+\/[^\s|;&'"]*)/g) ?? []).map(token => token.trim()))
        .concat(decoded)
    })
    if (sources.length > 0) consumers.push({ sources })
  }
  return consumers
}

/**
 * Split one command into pipelines (single `|`) and return each stage's text.
 *
 * A pipeline hands stdout to the next stage, so a path named in one stage can be
 * consumed in another (`ls human/ANSWERS.json | xargs rm`). `||` is a statement
 * separator, not a pipe.
 *
 * @param command - the raw command text
 * @returns one string per pipeline stage (a plain command is one stage)
 */
export function shellPipelines(command: string): string[] {
  const stages: string[] = []
  let current = ''
  let quote = ''
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (quote !== '') {
      current += char
      if (quote === '"' && char === '\\' && index + 1 < command.length) {
        current += command[index + 1] ?? ''
        index += 1
        continue
      }
      if (char === quote) quote = ''
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === '$' && command[index + 1] === "'") {
      const end = ansiCQuoteEnd(command, index)
      if (end >= 0) {
        current += command.slice(index, end + 1)
        index = end
        continue
      }
    }
    if (char === '\\' && index + 1 < command.length) {
      if (command[index + 1] === '\n') {
        index += 1
        continue
      }
      current += char + (command[index + 1] ?? '')
      index += 1
      continue
    }
    if (char === '|') {
      if (index > 0 && command[index - 1] === '>') {
        current += char
        continue
      }
      if (command[index + 1] === '|') {
        current += '||'
        index += 1
        continue
      }
      stages.push(current)
      current = ''
      continue
    }
    current += char
  }
  stages.push(current)
  return stages.filter(stage => stage.trim() !== '')
}

/** The script a shell wrapper runs (`sh -c '<script>'`), or null. */
function shellScriptOf(head: string, args: readonly string[]): string | null {
  const shells = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])
  if (!shells.has(head)) return null
  for (let index = 0; index < args.length - 1; index += 1) {
    if (/^-[a-z]*c$/i.test(args[index] ?? '') || /^-command$/i.test(args[index] ?? '')) return args[index + 1] ?? null
  }
  return null
}

const INLINE_INTERPRETERS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
const INLINE_WRITE = new RegExp([
  'writeFileSync|writeFile|appendFileSync|appendFile|unlinkSync|unlink',
  '|renameSync|rename|rmSync|rm\\(|truncateSync|truncate|execFileSync|execSync|exec\\(|spawn\\(|spawnSync',
  '|copyFileSync|copyFile|createWriteStream|write_text|write_bytes|json\\.dump',
  '|os\\.(?:system|remove|unlink|rename|replace|rmdir|mkfifo|mknod|symlink|link|chmod)|shutil\\.(?:copy|copy2|copyfile|move)',
  '|open\\s*\\([^)]*[\\u0027"][wax]',
].join(''))

/**
 * Paths an inline script writes: its quoted literals, when the script holds a
 * write primitive. A literal is a path only if it has no whitespace and is not
 * a bare flag, which keeps the false-positive surface to strings that look like
 * files.
 *
 * @param head - the interpreter head
 * @param args - its arguments
 * @param cwd - the directory the statement starts in
 * @returns resolved candidate paths
 */
function inlineScriptTargets(head: string, args: readonly string[], cwd: string): string[] {
  if (!INLINE_INTERPRETERS.has(head)) return []
  const flagIndex = args.findIndex(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))
  if (flagIndex < 0) return []
  const script = args[flagIndex + 1] ?? ''
  if (!INLINE_WRITE.test(script)) return []
  const targets: string[] = []
  for (const match of script.matchAll(/['"]([^'"]+)['"]/g)) {
    const literal = (match[1] ?? '').trim()
    if (literal === '') continue
    // A command string (`os.system('rm -f <lane>/VALIDATE.md')`) is a sequence:
    // each path-looking token counts, and a bare file name resolves against the
    // statement's own directory.
    for (const token of literal.split(/\s+/)) {
      if (token === '' || token.startsWith('-')) continue
      if (!/[./]/.test(token)) continue
      targets.push(path.posix.normalize(token.startsWith('/') ? token : `${cwd}/${token}`))
    }
  }
  return targets
}
