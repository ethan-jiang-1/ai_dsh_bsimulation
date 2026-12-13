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
  const resolve = (target: string): string => (target.startsWith('/') ? target : `${cwd}/${target}`)
  for (const statement of shellStatements(command.replaceAll('\\', '/'))) {
    const head = (statement[0] ?? '').toLowerCase().replace(/^.*\//, '')
    if (head === 'cd') {
      const next = plainOperands(statement.slice(1))[0]
      if (next && !next.startsWith('-')) cwd = next.startsWith('/') ? next : `${cwd}/${next}`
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
