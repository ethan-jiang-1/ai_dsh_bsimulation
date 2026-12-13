import path from 'node:path'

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
  const endWord = (): void => {
    if (quoted || word !== '') words.push(word)
    word = ''
    quoted = false
  }
  const endStatement = (): void => {
    endWord()
    if (words.length > 0) statements.push(words)
    words = []
  }
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (quote !== '') {
      if (char === quote) quote = ''
      else word += char
      quoted = true
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      quoted = true
      continue
    }
    if (char === '\\' && index + 1 < command.length) {
      index += 1
      word += command[index] ?? ''
      continue
    }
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
    word += char
  }
  endStatement()
  return statements
}

const REDIRECT_TOKEN = /^(\d*)(>>?|<)(.*)$/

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
  'dd', 'touch', 'mkdir', 'rsync', 'unzip', 'patch', 'ed',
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
export function shellWriteTargets(command: string, baseDir: string): string[] {
  const targets: string[] = []
  let cwd = baseDir.replaceAll('\\', '/').replace(/\/+$/, '')
  const resolve = (target: string): string => path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
  for (const statement of shellStatements(command.replaceAll('\\', '/'))) {
    const head = (statement[0] ?? '').toLowerCase().replace(/^.*\//, '')
    if (head === 'cd') {
      const next = plainOperands(statement.slice(1))[0]
      if (next && !next.startsWith('-')) cwd = path.posix.normalize(next.startsWith('/') ? next : `${cwd}/${next}`)
      continue
    }
    // Every redirect target is a write; a `<` source is a read.
    for (let index = 0; index < statement.length; index += 1) {
      const match = REDIRECT_TOKEN.exec(statement[index] ?? '')
      if (!match) continue
      if ((match[2] ?? '').startsWith('<')) continue
      const inline = (match[3] ?? '').trim()
      const target = inline !== '' ? inline : (statement[index + 1] ?? '')
      if (target !== '' && !target.startsWith('&')) targets.push(resolve(target))
    }
    const args = statement.slice(1)
    // `bash -c '<script>'` runs another command; `node -e '<script>'` holds the
    // paths as literals. Both must contribute their writes (BUG-741 class).
    const script = shellScriptOf(head, args)
    if (script !== null && script !== command) {
      targets.push(...shellWriteTargets(script, cwd))
    }
    const inline = inlineScriptTargets(head, args, cwd)
    if (inline.length > 0) targets.push(...inline)
    const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
    if (operands.length === 0) continue
    if (DESTINATION_ONLY_HEADS.has(head)) {
      const destination = [...operands].reverse()[0]
      if (destination) targets.push(resolve(destination))
      continue
    }
    if (head === 'dd') {
      for (const operand of operands) {
        if (operand.startsWith('of=')) targets.push(resolve(operand.slice(3)))
      }
      continue
    }
    if (IN_PLACE_HEADS.has(head)) {
      const inPlace = args.some(arg => /^-[a-z]*i/.test(arg) || arg === '--in-place')
      const file = [...operands].reverse()[0]
      if (inPlace && file) targets.push(resolve(file))
      continue
    }
    if (INTERPRETER_HEADS.has(head)) {
      if (WRITE_PRIMITIVE.test(statement.join(' '))) {
        for (const operand of operands) targets.push(resolve(operand))
      }
      continue
    }
    if (WRITER_HEADS.has(head)) {
      for (const operand of operands) targets.push(resolve(operand))
    }
  }
  return targets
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
      if (char === quote) quote = ''
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === '\\' && index + 1 < command.length) {
      current += char + (command[index + 1] ?? '')
      index += 1
      continue
    }
    if (char === '|') {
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
  '|os\\.(?:system|remove|unlink|rename|replace|rmdir)|shutil\\.(?:copy|copy2|copyfile|move)',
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
