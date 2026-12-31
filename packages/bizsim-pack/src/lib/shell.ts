import fs from 'node:fs'
import path from 'node:path'
import { canonicalPath } from './paths.ts'
import { caseFiles } from './read.ts'
import { expandHome } from './setup-record.ts'

/** A brace boundary only splits a statement when it is its own word. */
function isBlockBoundary(command: string, index: number, char: string, word: string): boolean {
  if (word !== '') return false
  if (char === '{') return /\s/.test(command[index + 1] ?? '')
  if (char === '}') return command[index + 1] === undefined || /[\s;|&]/.test(command[index + 1] ?? '')
  return false
}

interface HeredocMarker {
  readonly delimiter: string
  readonly stripTabs: boolean
  readonly quoted?: boolean
  /** Statement that owned the operator when the tokenizer saw it. */
  readonly statementIndex?: number
}

/**
 * Walk one heredoc body from `from`, report each body line, and return the
 * index after its delimiter line (or the end of the command).
 */
function scanHeredocBody(
  command: string,
  from: number,
  heredoc: HeredocMarker,
  onBodyLine?: (start: number, end: number) => void,
): number {
  let cursor = from
  while (cursor <= command.length) {
    const newline = command.indexOf('\n', cursor)
    const lineEnd = newline < 0 ? command.length : newline
    let line = command.slice(cursor, lineEnd)
    if (heredoc.stripTabs) line = line.replace(/^\t+/, '')
    const next = newline < 0 ? command.length : newline + 1
    if (line === heredoc.delimiter) return next
    onBodyLine?.(cursor, lineEnd)
    cursor = next
    if (newline < 0) break
  }
  return cursor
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
export function shellStatements(
  command: string,
  onHeredoc?: (part: ShellHeredocPart, statementIndex: number) => void,
  onSubstitution?: (body: string, statementIndex: number) => void,
): string[][] {
  const statements: string[][] = []
  let words: string[] = []
  let word = ''
  let quoted = false
  let quote = ''
  /** Per-character quote marker: brace expansion only applies to unquoted syntax. */
  let wordQuoted: boolean[] = []
  let pendingHeredocs: HeredocMarker[] = []
  let waitingHeredocDelimiter: boolean | null = null
  const append = (text: string, isQuoted: boolean): void => {
    if (text === '') return
    word += text
    for (let i = 0; i < text.length; i += 1) wordQuoted.push(isQuoted)
  }

  const recordSubstitution = (start: number, end: number, bodyStart: number): void => {
    append(command.slice(start, end + 1), true)
    onSubstitution?.(command.slice(bodyStart, end).trim(), statements.length)
  }
  const parenSubstitution = (start: number): number | null => {
    const end = scanShellParenEnd(command, start + 1)
    if (end < 0) return null
    recordSubstitution(start, end, start + 2)
    return end
  }
  const backtickSubstitution = (start: number): number | null => {
    const end = scanShellBacktickEnd(command, start)
    if (end < 0) return null
    recordSubstitution(start, end, start + 1)
    return end
  }
  const endWord = (): void => {
    if (quoted || word !== '') {
      if (waitingHeredocDelimiter !== null) {
        pendingHeredocs.push({
          delimiter: word,
          stripTabs: waitingHeredocDelimiter,
          quoted: wordQuoted.some(Boolean),
          statementIndex: statements.length,
        })
        waitingHeredocDelimiter = null
      } else {
        const heredoc = unquotedHeredocOf(word, wordQuoted)
        if (heredoc !== null) {
          if (heredoc.delimiter === '') waitingHeredocDelimiter = heredoc.stripTabs
          else pendingHeredocs.push({ ...heredoc, statementIndex: statements.length })
        }
      }
      const expanded = expandBraces(word, wordQuoted)
      if (expanded === null) words.push(SHELL_EXPANSION_OVERFLOW_WORD)
      else for (const candidate of expanded) words.push(candidate)
    }
    word = ''
    quoted = false
    wordQuoted = []
  }
  const endStatement = (): void => {
    endWord()
    if (words.length > 0) statements.push(words)
    words = []
  }
  const skipHeredocBodies = (from: number): number => {
    let cursor = from
    for (const heredoc of pendingHeredocs) {
      let body = ''
      let first = true
      cursor = scanHeredocBody(command, cursor, heredoc, (start, end) => {
        if (!first) body += '\n'
        body += command.slice(start, end)
        first = false
      })
      onHeredoc?.({ body, quoted: heredoc.quoted === true }, heredoc.statementIndex ?? statements.length - 1)
    }
    pendingHeredocs = []
    return cursor
  }
  const consumeQuoted = (start: number): number => {
    const ch = command[start] ?? ''
    if (quote === '"' && ch === '$' && command[start + 1] === '(') {
      const end = parenSubstitution(start)
      if (end !== null) { quoted = true; return end }
    }
    if (quote === '"' && ch === '`') {
      const end = backtickSubstitution(start)
      if (end !== null) { quoted = true; return end }
    }
    const escaped = doubleQuotedEscapeAt(command, start, quote, ch)
    if (escaped !== null) {
      append(escaped.text, true)
      quoted = true
      return escaped.index
    }
    if (ch === quote) quote = ''
    else append(ch, true)
    quoted = true
    return start
  }
  const consumeQuoteStart = (start: number): number | null => {
    const ch = command[start] ?? ''
    if (ch === '$' && command[start + 1] === '"') {
      quote = '"'
      quoted = true
      return start + 1
    }
    if (ch === '$' && command[start + 1] === "'") {
      const ansiC = ansiCQuotedAt(command, start + 2)
      if (ansiC === null) return null
      append(ansiC.text, true)
      quoted = true
      return ansiC.index
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      quoted = true
      return start
    }
    if (ch === '\\' && start + 1 < command.length) {
      if (command[start + 1] === '\n') return start + 1
      append(command[start + 1] ?? '', true)
      return start + 1
    }
    return null
  }
  const consumeSubstitution = (start: number): number | null => {
    const ch = command[start] ?? ''
    if (ch === '$' && command[start + 1] === '(') {
      const end = parenSubstitution(start)
      if (end !== null) return end
    }
    if ((ch === '<' || ch === '>') && command[start + 1] === '(' && command[start - 1] !== ch) {
      const end = parenSubstitution(start)
      if (end !== null) return end
    }
    if (ch === '`') {
      const end = backtickSubstitution(start)
      if (end !== null) return end
    }
    return null
  }
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (quote !== '') {
      index = consumeQuoted(index)
      quoted = true
      continue
    }
    // A `#` at the start of a word is a comment to end of line; an apostrophe
    // there is not a quote and must not swallow the next statement (BUG-915).
    if (char === '#' && word === '' && !quoted) {
      const newline = command.indexOf('\n', index)
      if (newline < 0) break
      index = newline - 1
      continue
    }
    const quoteStart = consumeQuoteStart(index)
    if (quoteStart !== null) {
      index = quoteStart
      continue
    }
    const substitutionEnd = consumeSubstitution(index)
    if (substitutionEnd !== null) {
      index = substitutionEnd
      continue
    }
    if (char === '(') {
      if (word === '') {
        endStatement()
        continue
      }
    }
    if (char === ')') {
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
    if (char === '\n') {
      endStatement()
      if (pendingHeredocs.length > 0) index = skipHeredocBodies(index + 1) - 1
      continue
    }
    if (char === ';' || char === '&' || char === '|') {
      const doubled = (char === '&' && command[index + 1] === '&') || (char === '|' && command[index + 1] === '|')
      if (doubled) index += 1
      endStatement()
      continue
    }
    if (/\s/.test(char)) {
      endWord()
      continue
    }
    append(char, false)
  }
  endStatement()
  return statements
}

/** Index of the `)` that closes the `(` at `openIndex`, or -1. */
function scanShellParenEnd(command: string, openIndex: number): number {
  let depth = 1
  let quote = ''
  for (let index = openIndex + 1; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (quote === "'") {
      if (char === "'") quote = ''
      continue
    }
    if (quote === '"') {
      if (char === '\\') { index += 1; continue }
      if (char === '"') quote = ''
      continue
    }
    if (char === '\\') { index += 1; continue }
    if (char === '$' && command[index + 1] === "'") {
      const end = ansiCQuoteEnd(command, index)
      if (end >= 0) { index = end; continue }
    }
    if (char === "'" || char === '"') { quote = char; continue }
    if (char === '(') depth += 1
    else if (char === ')') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

/** Index of the backtick that closes the one at `openIndex`, or -1. */
function scanShellBacktickEnd(command: string, openIndex: number): number {
  for (let index = openIndex + 1; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (char === '\\') { index += 1; continue }
    if (char === '`') return index
  }
  return -1
}

/** A heredoc operator inside one word (`<<EOF`, `cat<<EOF`, `<<-EOF`). */
function unquotedHeredocOf(
  word: string,
  quoted: readonly boolean[],
): { readonly delimiter: string; readonly stripTabs: boolean; readonly quoted: boolean } | null {
  for (let index = 0; index + 1 < word.length; index += 1) {
    if (word[index] !== '<' || word[index + 1] !== '<' || quoted[index] || quoted[index + 1]) continue
    if (word[index + 2] === '<') { index += 2; continue }
    let cursor = index + 2
    let stripTabs = false
    if (word[cursor] === '-') { stripTabs = true; cursor += 1 }
    return { delimiter: word.slice(cursor), stripTabs, quoted: quoted.slice(cursor).some(Boolean) }
  }
  return null
}

/** Closing `}` for the unquoted `{` at `start`, or -1. */
function findClosingBrace(word: string, quoted: readonly boolean[], start: number): number {
  let depth = 0
  for (let index = start; index < word.length; index += 1) {
    if (quoted[index] === true) continue
    if (word[index] === '{') depth += 1
    else if (word[index] === '}') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

interface BraceAlternative {
  readonly text: string
  readonly quoted: boolean[]
}

const BRACE_SEQUENCE_LIMIT = 256
const BRACE_EXPANSION_LIMIT = 512
/** A word bash would expand beyond the guard's budget; a write naming it fails closed. */
const SHELL_EXPANSION_OVERFLOW_WORD = '$__BSIM_SHELL_EXPANSION_OVERFLOW__'

function braceSequence(body: string): BraceAlternative[] | 'overflow' | null {
  const numeric = /^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/.exec(body)
  if (numeric !== null) {
    const start = Number(numeric[1])
    const end = Number(numeric[2])
    const step = numeric[3] === undefined ? (start <= end ? 1 : -1) : Number(numeric[3])
    if (step === 0 || (end - start) * step < 0) return null
    const width = Math.max(String(numeric[1]).replace('-', '').length, String(numeric[2]).replace('-', '').length)
    const padded = /^-?0\d/.test(numeric[1] ?? '') || /^-?0\d/.test(numeric[2] ?? '')
    const out: BraceAlternative[] = []
    for (let value = start; step > 0 ? value <= end : value >= end; value += step) {
      if (out.length >= BRACE_SEQUENCE_LIMIT) return 'overflow'
      const text = padded ? String(value).padStart(width, '0') : String(value)
      out.push({ text, quoted: new Array<boolean>(text.length).fill(false) })
    }
    return out
  }
  const chars = /^([A-Za-z])\.\.([A-Za-z])(?:\.\.(-?\d+))?$/.exec(body)
  if (chars !== null) {
    const start = (chars[1] ?? '').charCodeAt(0)
    const end = (chars[2] ?? '').charCodeAt(0)
    const step = chars[3] === undefined ? (start <= end ? 1 : -1) : Number(chars[3])
    if (step === 0 || (end - start) * step < 0) return null
    const out: BraceAlternative[] = []
    for (let code = start; step > 0 ? code <= end : code >= end; code += step) {
      if (out.length >= BRACE_SEQUENCE_LIMIT) return 'overflow'
      const text = String.fromCharCode(code)
      out.push({ text, quoted: [false] })
    }
    return out
  }
  return null
}

function splitBraceBody(
  word: string,
  quoted: readonly boolean[],
  from: number,
  to: number,
): BraceAlternative[] | 'overflow' | null {
  let depth = 0
  const parts: BraceAlternative[] = []
  let partStart = from
  let hasComma = false
  for (let index = from; index < to; index += 1) {
    if (quoted[index] === true) continue
    const char = word[index]
    if (char === '{') depth += 1
    else if (char === '}') depth -= 1
    else if (char === ',' && depth === 0) {
      hasComma = true
      parts.push({ text: word.slice(partStart, index), quoted: quoted.slice(partStart, index) })
      partStart = index + 1
    }
  }
  if (hasComma) {
    parts.push({ text: word.slice(partStart, to), quoted: quoted.slice(partStart, to) })
    return parts
  }
  if (quoted.slice(from, to).some(Boolean)) return null
  return braceSequence(word.slice(from, to))
}

/**
 * Expand unquoted bash brace expressions (`{a,b}`, `{1..3}`) in one word.
 * Returns null when the expansion would exceed the budget: the caller then
 * fails closed rather than silently dropping candidates.
 */
function expandBraces(word: string, quoted: readonly boolean[]): string[] | null {
  for (let index = 0; index < word.length; index += 1) {
    if (word[index] !== '{' || quoted[index] === true) continue
    if (index > 0 && word[index - 1] === '$' && quoted[index - 1] !== true) {
      // `${...}` is parameter expansion, not brace expansion.
      const end = findClosingBrace(word, quoted, index)
      if (end >= 0) index = end
      continue
    }
    const end = findClosingBrace(word, quoted, index)
    if (end < 0) continue
    const alternatives = splitBraceBody(word, quoted, index + 1, end)
    if (alternatives === 'overflow') return null
    if (alternatives === null) {
      index = end
      continue
    }
    const out: string[] = []
    for (const alternative of alternatives) {
      const nextWord = word.slice(0, index) + alternative.text + word.slice(end + 1)
      const nextQuoted = [
        ...quoted.slice(0, index),
        ...alternative.quoted,
        ...quoted.slice(end + 1),
      ]
      const expanded = expandBraces(nextWord, nextQuoted)
      if (expanded === null) return null
      if (out.length + expanded.length > BRACE_EXPANSION_LIMIT) return null
      out.push(...expanded)
    }
    return out
  }
  return [word]
}

/** The delimiter word after a `<<`/`<<-` operator at `index`, quotes removed. */
function heredocDelimiterAt(
  command: string,
  index: number,
): { readonly delimiter: string; readonly stripTabs: boolean } | null {
  let cursor = index + 2
  let stripTabs = false
  if (command[cursor] === '-') { stripTabs = true; cursor += 1 }
  while (cursor < command.length && (command[cursor] === ' ' || command[cursor] === '\t')) cursor += 1
  let delimiter = ''
  let quote = ''
  while (cursor < command.length) {
    const char = command[cursor] ?? ''
    if (quote !== '') {
      if (char === quote) { quote = ''; cursor += 1; continue }
      if (quote === '"' && char === '\\' && cursor + 1 < command.length) {
        delimiter += command[cursor + 1] ?? ''
        cursor += 2
        continue
      }
      delimiter += char
      cursor += 1
      continue
    }
    if (char === "'" || char === '"') { quote = char; cursor += 1; continue }
    if (char === '\\' && cursor + 1 < command.length) {
      delimiter += command[cursor + 1] ?? ''
      cursor += 2
      continue
    }
    if (/[\s;|&<>()]/.test(char)) break
    delimiter += char
    cursor += 1
  }
  if (delimiter === '') return null
  return { delimiter, stripTabs }
}

/**
 * Blank comment tails and heredoc bodies so the sibling scanners
 * (`shellPipelines`, nested-substitution scanning) see only shell code.
 * The closing delimiter line is kept: `shellStatements` still needs it.
 */
function shellCodeOnly(command: string): string {
  const out = command.split('')
  let quote = ''
  let wordStart = true
  let pendingHeredocs: HeredocMarker[] = []
  const blank = (start: number, end: number): void => {
    for (let cursor = start; cursor < end; cursor += 1) out[cursor] = ' '
  }
  const consumeQuoted = (start: number): number => {
    const ch = command[start] ?? ''
    if (quote === '"' && ch === '\\' && start + 1 < command.length) return start + 1
    if (quote === '"' && ch === '$' && command[start + 1] === '(') {
      const end = scanShellParenEnd(command, start + 1)
      if (end >= 0) return end
    }
    if (ch === quote) quote = ''
    return start
  }
  const consumeQuoteStart = (start: number): number | null => {
    const ch = command[start] ?? ''
    if (ch === '$' && command[start + 1] === '"') { quote = '"'; return start + 1 }
    if (ch === '$' && command[start + 1] === "'") {
      const end = ansiCQuoteEnd(command, start)
      return end >= 0 ? end : null
    }
    if (ch === '"' || ch === "'") { quote = ch; return start }
    if (ch === '\\' && start + 1 < command.length) return start + 1
    return null
  }
  const consumeSubstitution = (start: number): number | null => {
    const ch = command[start] ?? ''
    if (ch === '$' && command[start + 1] === '(') {
      const end = scanShellParenEnd(command, start + 1)
      if (end >= 0) return end
    }
    if (ch === '`') {
      const end = scanShellBacktickEnd(command, start)
      if (end >= 0) return end
    }
    return null
  }
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (quote !== '') {
      index = consumeQuoted(index)
      continue
    }
    if (char === '#' && wordStart) {
      const newline = command.indexOf('\n', index)
      const end = newline < 0 ? command.length : newline
      blank(index, end)
      index = end - 1
      wordStart = true
      continue
    }
    const quoteStart = consumeQuoteStart(index)
    if (quoteStart !== null) {
      index = quoteStart
      wordStart = false
      continue
    }
    const substitutionEnd = consumeSubstitution(index)
    if (substitutionEnd !== null) {
      index = substitutionEnd
      wordStart = false
      continue
    }
    if (char === '<' && command[index - 1] !== '<' && command[index + 1] === '<' && command[index + 2] !== '<') {
      const heredoc = heredocDelimiterAt(command, index)
      if (heredoc !== null) pendingHeredocs.push(heredoc)
    }
    if (char === '\n') {
      wordStart = true
      if (pendingHeredocs.length > 0) {
        let cursor = index + 1
        for (const heredoc of pendingHeredocs) cursor = scanHeredocBody(command, cursor, heredoc, blank)
        pendingHeredocs = []
        index = cursor - 1
      }
      continue
    }
    wordStart = /\s/.test(char) || char === ';' || char === '&' || char === '(' || char === ')' || char === '<' || char === '>'
  }
  return out.join('')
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
function ansiCQuoteEnd(command: string, dollarIndex: number): number {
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
const WRAPPER_PREFIXES = new Set(['env', 'command', 'builtin', 'exec', 'sudo', 'time', 'nohup', 'nice', 'ionice', 'timeout', 'stdbuf', 'setsid'])
const WRAPPER_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
  env: new Set(['-u', '--unset', '-C', '--chdir', '-P']),
  stdbuf: new Set(['-i', '-o', '-e', '--input', '--output', '--error']),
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
const RECURSIVE_COPY_FLAG = /^-(?:[a-zA-Z]*[arR][a-zA-Z]*|-(?:archive|recursive))$/

function targetDirectoriesOf(args: readonly string[]): string[] {
  const dirs: string[] = []
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (arg === '--') break
    if (arg === '--target-directory' || arg === '--target-directory=') {
      dirs.push(args[index + 1] ?? '')
      index += 1
      continue
    }
    if (arg.startsWith('--target-directory=')) {
      dirs.push(arg.slice('--target-directory='.length))
      continue
    }
    if (/^-[a-zA-Z]*t$/.test(arg)) {
      dirs.push(args[index + 1] ?? '')
      index += 1
      continue
    }
    if (/^-[a-zA-Z]*t./.test(arg) && !arg.startsWith('--')) {
      dirs.push(arg.slice(arg.indexOf('t') + 1))
    }
  }
  return dirs
}

/** Extract explicit target directory from `-t dir`, `-tdir`, or `--target-directory=dir`. */
function targetDirectoryOf(args: readonly string[]): string {
  return targetDirectoriesOf(args).at(-1) ?? ''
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
function pythonModuleWriteInfo(args: readonly string[]): PythonModuleWriteInfo | null {
  const isInlineScript = args.some(arg => (
    (!arg.startsWith('--') && /^-[A-Za-z]*c/.test(arg))
    || arg === '--eval'
    || arg.startsWith('--eval=')
  ))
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
function sedUsesScriptFile(args: readonly string[]): boolean {
  return args.some(arg => arg === '-f' || /^-[a-zA-Z]*f$/.test(arg) || (arg.startsWith('-f') && !arg.startsWith('--')) || arg === '--file' || arg.startsWith('--file='))
}

const REDIRECT_TOKEN = /^(\d*)(>>?|<>|<)(.*)$/

/**
 * The statement's own operands, dropping each redirect operator and its target.
 *
 * @param words - one tokenized statement
 * @returns the operands a command would act on
 */
function plainOperands(words: readonly string[]): string[] {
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
function redirectTargets(statement: readonly string[]): string[] {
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
  baseDir: string,
  depth: number,
  unresolved: string[],
): void {
  const { head, args } = unwrapStatementHead(statement)
  const script = shellScriptOf(head, args)
  if (script !== null && script !== command) {
    const nested = shellWriteTargetsFrom(script, cwd, baseDir, depth + 1)
    targets.push(...nested.targets)
    unresolved.push(...nested.unresolved)
  }
  const hereStringAt = args.indexOf('<<<')
  if (hereStringAt >= 0) {
    const hereScript = args[hereStringAt + 1]
    if (hereScript !== undefined && hereScript !== command) {
      const nested = shellWriteTargetsFrom(hereScript, cwd, baseDir, depth + 1)
      targets.push(...nested.targets)
      unresolved.push(...nested.unresolved)
    }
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
  if (appendReadonlyOutputTargets(head, args, resolve, targets)) return
  if (head === 'curl') {
    appendOutputFlagTargets(args, ['-o', '--output'], resolve, targets)
    return
  }
  if (head === 'wget' || head === 'wget2') {
    appendOutputFlagTargets(args, ['-O', '--output-document'], resolve, targets)
    return
  }
  if (head === 'find') {
    appendFindDeleteTargets(args, resolve, targets, unresolved)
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
      for (const sedOut of sedWriteTargets(args, statement)) targets.push(resolve(sedOut))
    }
    return
  }
  if (AWK_SCRIPT_HEADS.has(head)) {
    appendAwkProgramTargets(args, command, resolve, targets)
    return
  }
  if (WRITER_HEADS.has(head)) {
    for (const operand of operands) targets.push(resolve(operand))
  }
}

/** `curl -o FILE` / `wget -O FILE` style output flags. */
function appendOutputFlagTargets(
  args: readonly string[],
  flags: readonly string[],
  resolve: (raw: string) => string,
  targets: string[],
): void {
  const short = flags.find(flag => flag.startsWith('-') && !flag.startsWith('--'))?.slice(1) ?? ''
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    const exact = flags.find(flag => arg === flag)
    if (exact !== undefined) {
      const value = args[index + 1]
      if (value !== undefined) targets.push(resolve(value))
      index += 1
      continue
    }
    const long = flags.find(flag => flag.startsWith('--') && arg.startsWith(`${flag}=`))
    if (long !== undefined) {
      targets.push(resolve(arg.slice(long.length + 1)))
      continue
    }
    if (short !== '' && /^-[A-Za-z]+/.test(arg) && arg.includes(short)) {
      // A bundled short flag (`curl -sSo FILE`, `wget -qO FILE`) still consumes
      // the value after the option letter.
      const at = arg.indexOf(short)
      const inline = arg.slice(at + 1)
      if (inline !== '') targets.push(resolve(inline))
      else if (args[index + 1] !== undefined) {
        targets.push(resolve(args[index + 1] ?? ''))
        index += 1
      }
    }
  }
}

/** `find ROOT -name NAME -delete` targets a literal file under ROOT. */
function appendFindDeleteTargets(
  args: readonly string[],
  resolve: (raw: string) => string,
  targets: string[],
  unresolved: string[],
): void {
  if (!args.includes('-delete')) return
  let cursor = 0
  // Skip leading find options (`-L`, `-H`, `-P`) before the root operands.
  while (cursor < args.length) {
    const arg = args[cursor] ?? ''
    if (arg === '' || arg === '!' || arg === '(' || arg === ')') break
    if (!arg.startsWith('-')) break
    cursor += 1
  }
  const roots: string[] = []
  for (; cursor < args.length; cursor += 1) {
    const arg = args[cursor] ?? ''
    if (arg === '' || arg.startsWith('-') || arg === '!' || arg === '(' || arg === ')') break
    roots.push(arg)
  }
  const nameIndex = args.findIndex(arg => arg === '-name' || arg === '-iname')
  const name = nameIndex >= 0 ? args[nameIndex + 1] : undefined
  if (name === undefined || name === '' || /[*?[]/.test(name)) {
    unresolved.push('<find-delete>')
    return
  }
  for (const root of roots) targets.push(resolve(path.posix.join(root, name)))
}

/** An inline awk program's `print > "file"` / `system(...)` targets. */
function appendAwkProgramTargets(
  args: readonly string[],
  command: string,
  resolve: (raw: string) => string,
  targets: string[],
): void {
  if (!/(?:print|printf)\b[^\n]*(?:>>?|\|)|\bsystem\s*\(|\|\s*getline/i.test(args.join(' '))) return
  for (const fragment of rawQuotedFragments(command)) {
    for (const literal of quotedPathLiterals(fragment)) targets.push(resolve(literal))
  }
}

function appendReadonlyOutputTargets(
  head: string,
  args: readonly string[],
  resolve: (raw: string) => string,
  targets: string[],
): boolean {
  if (head === 'sort' || head === 'base64') {
    for (const out of dashOOutputTargets(args)) targets.push(resolve(out))
    return true
  }
  if (head === 'uniq') {
    for (const out of uniqOutputTargets(args)) targets.push(resolve(out))
    return true
  }
  if (head === 'less' || head === 'more') {
    for (const out of lessOutputTargets(args)) targets.push(resolve(out))
    return true
  }
  if (head === 'xxd') {
    const out = xxdRevertOutput(args)
    if (out !== null) targets.push(resolve(out))
    return true
  }
  return false
}

function longPrefixOrShortOutputTargets(
  args: readonly string[],
  longPrefix: RegExp,
  shortValueRe: RegExp,
  shortAttachedRe: RegExp,
  extractAttached: (arg: string) => string,
): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '--') break
    if (longPrefix.test(arg)) {
      const eq = arg.indexOf('=')
      if (eq >= 0) out.push(arg.slice(eq + 1))
      else if (args[i + 1] !== undefined) {
        out.push(args[i + 1] ?? '')
        i += 1
      }
    } else if (!arg.startsWith('--') && shortValueRe.test(arg)) {
      if (args[i + 1] !== undefined) out.push(args[i + 1] ?? '')
      i += 1
    } else if (!arg.startsWith('--') && shortAttachedRe.test(arg)) {
      out.push(extractAttached(arg))
    }
  }
  return out
}

const OUTPUT_LONG_PREFIX = /^--o(?:u(?:t(?:p(?:u(?:t)?)?)?)?)?(?:=|$)/
const LESS_LOG_PREFIX = /^--(?:lo(?:g(?:-(?:f(?:i(?:l(?:e)?)?)?)?)?)?|LO(?:G(?:-(?:F(?:I(?:L(?:E)?)?)?)?)?)?)(?:=|$)/

/** Output targets passed via `-o`/`--output` (including unambiguous `--out*` prefixes; stops at `--`; shared by `sort` and `base64`). */
export function dashOOutputTargets(args: readonly string[]): string[] {
  return longPrefixOrShortOutputTargets(
    args,
    OUTPUT_LONG_PREFIX,
    /^-[a-zA-Z]*o$/,
    /^-[a-zA-Z]*o./,
    arg => arg.slice(arg.indexOf('o') + 1),
  )
}

const UNIQ_LONG_VALUE_PREFIX = /^--(?:skip-f(?:i(?:e(?:l(?:d(?:s)?)?)?)?)?|skip-c(?:h(?:a(?:r(?:s)?)?)?)?|check-c(?:h(?:a(?:r(?:s)?)?)?)?)$/

/** Output file operand (2nd positional argument) passed to `uniq`. */
export function uniqOutputTargets(args: readonly string[]): string[] {
  const operands: string[] = []
  let afterDoubleDash = false
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (!afterDoubleDash && arg === '--') { afterDoubleDash = true; continue }
    if (!afterDoubleDash && arg.startsWith('--')) {
      if (!arg.includes('=') && UNIQ_LONG_VALUE_PREFIX.test(arg)) i += 1
      continue
    }
    if (!afterDoubleDash && arg.startsWith('-') && arg.length > 1) {
      if (/[fsw]$/.test(arg)) i += 1
      continue
    }
    operands.push(arg)
  }
  const out = operands[1] ?? ''
  return out !== '' && out !== '-' ? [out] : []
}

/** Log output targets passed to `less`/`more` (`-o`, `-O`, `--log-f*`, `--LOG-F*`, including non-alpha short bundles like `-~o`). */
export function lessOutputTargets(args: readonly string[]): string[] {
  return longPrefixOrShortOutputTargets(
    args,
    LESS_LOG_PREFIX,
    /^-[^-]*[oO]$/,
    /^-[^-]*[oO]./,
    arg => arg.slice(arg.search(/[oO]/) + 1),
  )
}

function xxdRevertOutput(args: readonly string[]): string | null {
  if (!args.some(arg => /^-[a-zA-Z]*r/.test(arg))) return null
  const operands: string[] = []
  const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
  let afterDoubleDash = false
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (!afterDoubleDash && arg === '--') { afterDoubleDash = true; continue }
    if (!afterDoubleDash && valueFlags.has(arg)) { i += 1; continue }
    if (afterDoubleDash || arg === '-' || !arg.startsWith('-')) operands.push(arg)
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

export interface ShellWriteTargetScan {
  readonly targets: string[]
  /** Write positions that could not be resolved to a concrete path (fail closed). */
  readonly unresolved: string[]
}

export function scanShellWriteTargets(command: string, baseDir: string): ShellWriteTargetScan {
  return shellWriteTargetsFrom(command, baseDir, baseDir, 0)
}

export function shellWriteTargets(command: string, baseDir: string): string[] {
  return scanShellWriteTargets(command, baseDir).targets
}

/** Record `NAME=value` assignments from one statement so later expansions resolve them. */
function recordShellAssignments(
  statement: readonly string[],
  vars: Map<string, string>,
  expand: (text: string) => string,
): void {
  for (const word of statement) {
    const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(word)
    if (assignment?.[1] !== undefined) vars.set(assignment[1], expand(assignment[2] ?? ''))
  }
}

/** The normalized directory a `cd`/`pushd` statement moves to, or null. */
function shellCdTarget(args: readonly string[], cwd: string): string | null {
  const next = plainOperands(args).find(arg => !arg.startsWith('-'))
  if (next === undefined) return null
  return path.posix.normalize(next.startsWith('/') ? next : `${cwd}/${next}`)
}

function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: string, depth: number): ShellWriteTargetScan {
  const targets: string[] = []
  const unresolved: string[] = []
  if (depth > 4) return { targets, unresolved }
  let cwd = cwdStart.replaceAll('\\', '/').replace(/\/+$/, '')
  /** `NAME=value` seen earlier in this command, so `> "$f"` can be resolved. */
  const vars = new Map<string, string>()
  const expand = (text: string): string => expandShellWord(text, vars)
  const resolve = (raw: string): string => {
    const target = expandHome(expand(raw))
    return path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
  }
  // Subshell `(...)` scopes directory changes; fail closed on any subshell
  // containing `cd`/`pushd`/`popd` (including nested parens) instead of
  // emulating a stateful shell dir stack (`R-060`).
  const codeOnly = shellCodeOnly(command)
  const hasSubshellCd = /\([\s\S]*\b(?:cd|pushd|popd)\b[\s\S]*\)/.test(codeOnly)
  if (hasSubshellCd) {
    unresolved.push('<subshell-cd>')
  }
  const heredocParts = shellHeredocParts(command)
  const heredocCounts = new Map<number, number>()
  const substitutionsByStatement = new Map<number, string[]>()
  const statements = shellStatements(
    command,
    (_part, statementIndex) => {
      heredocCounts.set(statementIndex, (heredocCounts.get(statementIndex) ?? 0) + 1)
    },
    (body, statementIndex) => {
      if (body === '') return
      const list = substitutionsByStatement.get(statementIndex) ?? []
      list.push(body)
      substitutionsByStatement.set(statementIndex, list)
    },
  )
  let heredocIdx = 0
  // `ls <path> | xargs -I{} tee {}`: the path reaches the writer on stdin, so a
  // consumer stage adopts the paths named to its left (BUG-751).
  for (const stage of pipelineConsumers(command)) {
    for (const literal of stage.sources) targets.push(resolve(literal))
  }
  for (const [statementIndex, statement] of statements.entries()) {
    recordShellAssignments(statement, vars, expand)
    // The tokenizer reports the substitution bodies it actually saw, indexed by
    // statement — quote state and `cd dir && echo $(…)` cwd both stay exact.
    for (const body of substitutionsByStatement.get(statementIndex) ?? []) {
      const nested = shellWriteTargetsFrom(body, cwd, baseDir, depth + 1)
      targets.push(...nested.targets)
      unresolved.push(...nested.unresolved)
    }
    const stmtHeredocs = heredocCounts.get(statementIndex) ?? 0
    const stmtParts = heredocParts.slice(heredocIdx, heredocIdx + stmtHeredocs)
    const stmtBodies = stmtParts.map(part => part.body)
    heredocIdx += stmtHeredocs
    for (const part of stmtParts) {
      // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
      // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
      if (WRITE_PRIMITIVE.test(part.body)) {
        for (const literal of quotedPathLiterals(part.body)) targets.push(resolve(literal))
      }
      if (!part.quoted) {
        for (const body of shellHeredocSubstitutions(part.body)) {
          const nested = shellWriteTargetsFrom(body, cwd, baseDir, depth + 1)
          targets.push(...nested.targets)
          unresolved.push(...nested.unresolved)
        }
      }
    }
    // Every redirect target is a write (including on `cd . > out`); a `<` source is a read.
    for (const target of redirectTargets(statement)) targets.push(resolve(target))
    const { head, args } = unwrapStatementHead(statement)
    if (head === 'eval') {
      const evalScript = args.join(' ')
      if (evalScript !== '') {
        const nested = shellWriteTargetsFrom(evalScript, cwd, baseDir, depth + 1)
        targets.push(...nested.targets)
        unresolved.push(...nested.unresolved)
      }
      continue
    }
    if (SCRIPT_SHELL_HEADS.has(head) && stmtBodies.length > 0) {
      for (const body of stmtBodies) {
        const nested = shellWriteTargetsFrom(body, cwd, baseDir, depth + 1)
        targets.push(...nested.targets)
        unresolved.push(...nested.unresolved)
      }
    }
    if (head === 'cd' || head === 'pushd') {
      const firstOp = plainOperands(args)[0]
      if (hasSubshellCd) {
        unresolved.push('<subshell-cd>')
        continue
      }
      if (head === 'pushd') {
        unresolved.push('<pushd>')
        continue
      }
      if (firstOp === '-') {
        unresolved.push('<cd-prev>')
        continue
      }
      const next = shellCdTarget(args, cwd)
      if (next !== null) cwd = next
      continue
    }
    if (head === 'popd') {
      unresolved.push('<popd>')
      continue
    }
    appendStatementTargets(statement, command, cwd, resolve, targets, baseDir, depth, unresolved)
    for (const file of shellScriptFilesOfStatement(statement, command, cwd, baseDir, cwdStart)) {
      if (file.content === null) {
        // A script that exists (or sits outside the case) but cannot be read is a
        // write we cannot see, so fail closed instead of assuming it is harmless.
        if (!file.missing) unresolved.push(file.path)
        continue
      }
      if (/(?:^|\/)bin\/bsim(?:\.mjs|\.cmd)?$/i.test(file.path)) continue
      const nested = scriptContentWriteTargets(file.head, file.content, cwd, baseDir, depth)
      targets.push(...nested.targets)
      unresolved.push(...nested.unresolved)
    }
  }
  return { targets, unresolved }
}

/** The value bash computes for the expansions the guard can prove (`${x:-…}`, `$(echo …)`). */
function expandShellWord(text: string, vars: ReadonlyMap<string, string>): string {
  let out = ''
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? ''
    if (char === '\\') {
      out += char + (text[index + 1] ?? '')
      index += 1
      continue
    }
    if (char === '$' && text[index + 1] === '(') {
      const end = scanShellParenEnd(text, index + 1)
      if (end >= 0) {
        const value = shellCommandSubstitutionText(text.slice(index + 2, end), vars)
        out += value ?? text.slice(index, end + 1)
        index = end
        continue
      }
    }
    if (char === '`') {
      const end = scanShellBacktickEnd(text, index)
      if (end >= 0) {
        const value = shellCommandSubstitutionText(text.slice(index + 1, end), vars)
        out += value ?? text.slice(index, end + 1)
        index = end
        continue
      }
    }
    if (char === '$' && text[index + 1] === '{') {
      const end = findParameterExpansionEnd(text, index + 2)
      if (end >= 0) {
        const value = parameterExpansionValue(text.slice(index + 2, end), vars)
        out += value ?? text.slice(index, end + 1)
        index = end
        continue
      }
    }
    if (char === '$' && /[A-Za-z_]/.test(text[index + 1] ?? '')) {
      let end = index + 1
      while (end < text.length && /[A-Za-z0-9_]/.test(text[end] ?? '')) end += 1
      const name = text.slice(index + 1, end)
      out += vars.get(name) ?? text.slice(index, end)
      index = end - 1
      continue
    }
    out += char
  }
  return out
}

function findParameterExpansionEnd(text: string, start: number): number {
  let depth = 1
  for (let index = start; index < text.length; index += 1) {
    const char = text[index] ?? ''
    if (char === '\\') { index += 1; continue }
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

function parameterExpansionValue(inner: string, vars: ReadonlyMap<string, string>): string | null {
  const match = /^([A-Za-z_][A-Za-z0-9_]*)(?:(:?[-+=?])([\s\S]*))?$/.exec(inner)
  if (match === null) return null
  const name = match[1] ?? ''
  const operator = match[2]
  const argument = match[3] ?? ''
  const value = vars.get(name)
  if (operator === undefined) return value ?? null
  const colon = operator.startsWith(':')
  const op = operator.slice(colon ? 1 : 0)
  const condition = colon ? value !== undefined && value !== '' : value !== undefined
  if (op === '+') return condition ? expandShellWord(argument, vars) : ''
  if (op === '-') return condition ? (value ?? '') : expandShellWord(argument, vars)
  if (op === '=') return condition ? (value ?? '') : expandShellWord(argument, vars)
  return null
}

/** Decode the backslash escapes printf and `echo -e` interpret. */
function decodePrintfEscapes(text: string): string {
  let out = ''
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? ''
    if (char !== '\\') { out += char; continue }
    const next = text[index + 1]
    if (next === undefined) { out += '\\'; continue }
    index += 1
    if (next === 'n') out += '\n'
    else if (next === 't') out += '\t'
    else if (next === 'r') out += '\r'
    else if (next === 'a') out += '\x07'
    else if (next === 'b') out += '\b'
    else if (next === 'f') out += '\f'
    else if (next === 'v') out += '\v'
    else if (next === 'e' || next === 'E') out += '\x1b'
    else if (next === '\\') out += '\\'
    else if (next === "'") out += "'"
    else if (next === '"') out += '"'
    else if (next === 'x') {
      const match = /^[0-9a-fA-F]{1,2}/.exec(text.slice(index + 1))
      if (match === null) out += '\\x'
      else {
        out += String.fromCharCode(Number.parseInt(match[0], 16))
        index += match[0].length
      }
    } else if (next >= '0' && next <= '7') {
      const match = /^[0-7]{1,3}/.exec(text.slice(index))
      if (match === null) out += `\\${next}`
      else {
        out += String.fromCharCode(Number.parseInt(match[0], 8) & 0xff)
        index += match[0].length - 1
      }
    } else out += `\\${next}`
  }
  return out
}

/** The literal text `printf FORMAT [args]` prints, or null when the format is not modelled. */
function printfText(args: readonly string[]): string | null {
  let index = 0
  if (args[index] === '-v') index += 2
  if (args[index] === '--') index += 1
  const format = args[index]
  if (format === undefined) return null
  const values = args.slice(index + 1)
  const decoded = decodePrintfEscapes(format)
  let out = ''
  let valueIndex = 0
  let pass = 0
  do {
    pass += 1
    if (pass > 32) return null
    let consumed = false
    for (let cursor = 0; cursor < decoded.length; cursor += 1) {
      const char = decoded[cursor] ?? ''
      if (char !== '%') { out += char; continue }
      const spec = decoded[cursor + 1]
      if (spec === '%') { out += '%'; cursor += 1; continue }
      if (spec === 's' || spec === 'b') {
        const value = values[valueIndex] ?? ''
        valueIndex += 1
        consumed = true
        out += spec === 'b' ? decodePrintfEscapes(value) : value
        cursor += 1
        continue
      }
      return null
    }
    if (!consumed) break
  } while (valueIndex < values.length)
  return out
}

/** The literal text `echo ARGS` prints (without the trailing newline). */
function echoText(args: readonly string[]): string {
  let start = 0
  let interpret = false
  while (args[start] !== undefined && /^-[neE]+$/.test(args[start] ?? '')) {
    if (args[start]?.includes('e')) interpret = true
    start += 1
  }
  const joined = args.slice(start).join(' ')
  return interpret ? decodePrintfEscapes(joined) : joined
}

/** The text a simple command substitution yields (`$(echo panel)`), or null. */
function shellCommandSubstitutionText(body: string, vars: ReadonlyMap<string, string>): string | null {
  const statements = shellStatements(body)
  if (statements.length !== 1) return null
  const { head, args } = unwrapStatementHead(statements[0] ?? [])
  const expanded = plainOperands(args).map(arg => expandShellWord(arg, vars))
  if (head === 'echo') return echoText(expanded)
  if (head === 'printf') {
    const text = printfText(expanded)
    return text === null ? null : text.replace(/\n+$/, '')
  }
  return null
}

/** Literal files the command creates through a `printf`/`echo` redirect. */
function shellLiteralFileWrites(command: string, baseDir: string): Map<string, string> {
  const out = new Map<string, string>()
  let cwd = baseDir.replaceAll('\\', '/').replace(/\/+$/, '')
  const vars = new Map<string, string>()
  const heredocBodies = shellHeredocBodies(command)
  let heredocIndex = 0
  const record = (target: string, text: string): void => {
    const value = expandShellWord(target, vars)
    out.set(path.posix.normalize(value.startsWith('/') ? value : `${cwd}/${value}`), text)
  }
  for (const statement of shellStatements(command)) {
    recordShellAssignments(statement, vars, text => expandShellWord(text, vars))
    const heredocCount = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
    const bodies = heredocBodies.slice(heredocIndex, heredocIndex + heredocCount)
    heredocIndex += heredocCount
    const { head, args } = unwrapStatementHead(statement)
    if (head === 'cd' || head === 'pushd') {
      const next = shellCdTarget(args, cwd)
      if (next !== null) cwd = next
      continue
    }
    const expanded = plainOperands(args).map(arg => expandShellWord(arg, vars))
    const text = head === 'printf' ? printfText(expanded) : head === 'echo' ? echoText(expanded) : null
    if (text === null) {
      // `cat > s.sh <<EOF` / `tee s.sh <<EOF` write the heredoc body to the file.
      if ((head === 'cat' || head === 'tee') && bodies.length > 0) {
        for (const target of redirectTargets(statement)) record(target, bodies.join('\n'))
        if (head === 'tee') {
          for (const operand of expanded.filter(arg => !arg.startsWith('-'))) record(operand, bodies.join('\n'))
        }
      }
      continue
    }
    for (const target of redirectTargets(statement)) record(target, text)
  }
  // `printf … | tee work/s.sh` creates the file from the previous stage's stdout.
  const stages = shellPipelines(command)
  for (let index = 1; index < stages.length; index += 1) {
    const [first] = shellStatements(stages[index] ?? '')
    const { head, args } = unwrapStatementHead(first ?? [])
    if (head !== 'tee') continue
    const text = shellStageOutputText(stages[index - 1] ?? '', cwd)
    if (text === null) continue
    for (const operand of plainOperands(args).filter(arg => !arg.startsWith('-'))) record(operand, text)
  }
  return out
}

const SCRIPT_SHELL_HEADS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])
const SCRIPT_INTERPRETER_HEADS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
const AWK_SCRIPT_HEADS = new Set(['awk', 'gawk', 'mawk', 'nawk'])
/** The governed case CLI is not an arbitrary script: its subcommand decides. */
const CASE_CLI_SCRIPT_BASENAMES = new Set(['bsim', 'bsim.mjs', 'bsim.cmd'])
const INTERPRETER_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
  node: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import', '--input-type', '--conditions', '-C', '--env-file']),
  nodejs: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import', '--input-type', '--conditions', '-C', '--env-file']),
  deno: new Set(['--config', '--import-map', '--loader', '--location', '--ext', '--lock']),
  python: new Set(['-W', '-X']),
  python3: new Set(['-W', '-X']),
  perl: new Set(['-I', '-M', '-m']),
  ruby: new Set(['-I', '-r', '-C']),
  php: new Set(['-c', '-d', '-z']),
}
const INTERPRETER_PRELOAD_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
  node: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import']),
  nodejs: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import']),
  ruby: new Set(['-r']),
  perl: new Set(['-M', '-m']),
}
const SCRIPT_SIZE_BUDGET = 64 * 1024

function scriptFileFlagValues(operands: readonly string[], shortLetter: string, longName: string): string[] {
  const out: string[] = []
  for (let index = 0; index < operands.length; index += 1) {
    const arg = operands[index] ?? ''
    if (arg === `--${longName}`) {
      const value = operands[index + 1]
      if (value !== undefined) { out.push(value); index += 1 }
      continue
    }
    if (arg.startsWith(`--${longName}=`)) { out.push(arg.slice(longName.length + 3)); continue }
    if (arg.startsWith('--') || !arg.startsWith('-') || arg === '-') continue
    const at = arg.indexOf(shortLetter, 1)
    if (at < 0) continue
    if (at === arg.length - 1) {
      const value = operands[index + 1]
      if (value !== undefined) { out.push(value); index += 1 }
    } else out.push(arg.slice(at + 1))
  }
  return out
}

function shellFileOperand(operands: readonly string[]): string | null {
  for (let index = 0; index < operands.length; index += 1) {
    const arg = operands[index] ?? ''
    if (arg === '--') return operands[index + 1] ?? null
    if (arg === '-o' || arg === '+o' || arg === '-O' || arg === '+O' || arg === '--rcfile' || arg === '--init-file') {
      index += 1
      continue
    }
    if (arg.startsWith('--rcfile=') || arg.startsWith('--init-file=')) continue
    if (arg.startsWith('-') || arg.startsWith('+')) continue
    return arg === '-' ? null : arg
  }
  return null
}

function interpreterFileOperand(head: string, operands: readonly string[]): string | null {
  const valueFlags = INTERPRETER_VALUE_FLAGS[head] ?? new Set<string>()
  for (let index = 0; index < operands.length; index += 1) {
    const arg = operands[index] ?? ''
    if (arg === '--') return operands[index + 1] ?? null
    if (arg === '-') return null
    if (arg.startsWith('-')) {
      if (valueFlags.has(arg)) index += 1
      continue
    }
    return arg
  }
  return null
}

function inputRedirectPaths(args: readonly string[]): string[] {
  const out: string[] = []
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (arg.startsWith('<<')) continue
    const match = /^\d*<(.*)$/.exec(arg)
    if (match === null) continue
    const inline = (match[1] ?? '').trim()
    if (inline !== '') out.push(inline)
    else if (args[index + 1] !== undefined) {
      out.push(args[index + 1] ?? '')
      index += 1
    }
  }
  return out
}

/** Code loaded by an interpreter flag before the primary script (`node -r x.js`). */
function interpreterPreloadPaths(head: string, args: readonly string[]): string[] {
  const flags = INTERPRETER_PRELOAD_FLAGS[head]
  if (!flags) return []
  const out: string[] = []
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (flags.has(arg)) {
      const value = args[index + 1]
      if (value !== undefined) { out.push(value); index += 1 }
      continue
    }
    for (const flag of flags) {
      if (flag.startsWith('--') && arg.startsWith(`${flag}=`)) {
        out.push(arg.slice(flag.length + 1))
        break
      }
      if (!flag.startsWith('--') && arg.startsWith(flag) && arg.length > flag.length) {
        out.push(arg.slice(flag.length))
        break
      }
    }
  }
  return out
}

/** The script files a statement executes (`bash file`, `python3 file`, `sed -f`, `source`). */
function shellScriptPathsOf(head: string, args: readonly string[]): string[] {
  const operands = plainOperands(args)
  if (head === 'source' || head === '.') {
    const script = operands.find(arg => !arg.startsWith('-'))
    return script === undefined ? [] : [script]
  }
  if (SCRIPT_SHELL_HEADS.has(head)) {
    if (operands.some(arg => /^-[a-z]*c$/i.test(arg) || /^-command$/i.test(arg))) return []
    const script = shellFileOperand(operands)
    if (script !== null) return [script]
    return inputRedirectPaths(args)
  }
  if (head === 'sed' || AWK_SCRIPT_HEADS.has(head)) return scriptFileFlagValues(operands, 'f', 'file')
  if (SCRIPT_INTERPRETER_HEADS.has(head)) {
    const preloads = interpreterPreloadPaths(head, args)
    if (operands.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))) return preloads
    if (operands.some(arg => arg === '-m' || arg === '--module' || (/^-m./.test(arg) && !arg.startsWith('--')))) return preloads
    const script = interpreterFileOperand(head, operands)
    return [...new Set([...preloads, ...(script === null ? inputRedirectPaths(args) : [script])])]
  }
  return []
}

function readScriptFile(pathAbs: string, baseDir: string): { readonly content: string | null; readonly missing: boolean } {
  // Read through the contained case reader (CHARTER §12): the raw-fs gate
  // forbids direct fs reads in src/lib, and caseFiles.stat/read keep the same
  // containment, unreadable-is-not-missing, and size-budget classification.
  const files = caseFiles(baseDir)
  let stat: fs.Stats | null
  try {
    stat = files.stat(pathAbs)
  } catch {
    return { content: null, missing: false }
  }
  if (stat === null) return { content: null, missing: true }
  if (!stat.isFile() || stat.size > SCRIPT_SIZE_BUDGET) return { content: null, missing: false }
  try {
    return { content: files.read(pathAbs), missing: false }
  } catch {
    return { content: null, missing: false }
  }
}

export interface ShellScriptFile {
  readonly path: string
  readonly content: string | null
  readonly missing: boolean
  readonly head: string
  /** Extracted `sed` `w`/`W`/`s///w` destination targets per line when `head === 'sed'`. */
  readonly sedTargets?: readonly string[]
}

/**
 * Read the script files a statement executes. Content created earlier in the
 * same command (`printf '…' > work/s.sh; bash work/s.sh`) is recovered from the
 * command text because the file does not exist yet when the guard runs.
 */
function shellScriptFilesOfStatement(
  statement: readonly string[],
  command: string,
  cwd: string,
  baseDir: string,
  startCwd = cwd,
): ShellScriptFile[] {
  const { head, args } = unwrapStatementHead(statement)
  const paths = shellScriptPathsOf(head, args)
  if (paths.length === 0) return []
  // Process substitution is a runtime-generated script (bash <(…)): its text is
  // not a path the guard can read, so fail closed rather than treat it as missing.
  if (statement.some(word => word.includes('<(') || word.includes('>('))) {
    return [{ path: '<process-substitution>', content: null, missing: false, head }]
  }
  const createdRaw = shellLiteralFileWrites(command, startCwd)
  const created = new Map<string, string>()
  for (const [key, value] of createdRaw) created.set(canonicalPath(key), value)
  // Replay `NAME=value` assignments so `f=work/s.sh; bash $f` names the real
  // script file (review finding: raw operands were not expanded).
  const vars = new Map<string, string>()
  for (const st of shellStatements(command)) recordShellAssignments(st, vars, text => expandShellWord(text, vars))
  const files: ShellScriptFile[] = []
  for (const raw of paths) {
    const expandedRaw = expandShellWord(raw, vars)
    if (/[$`]/.test(expandedRaw)) {
      files.push({ path: expandedRaw, content: null, missing: false, head })
      continue
    }
    const pathAbs = path.posix.normalize(expandedRaw.startsWith('/') ? expandedRaw : `${cwd}/${expandedRaw}`)
    // The governed case CLI is not an arbitrary script: its subcommand decides,
    // and shellEgressDecision still reads the wrapper to prove it is canonical.
    if (CASE_CLI_SCRIPT_BASENAMES.has(path.posix.basename(pathAbs).toLowerCase()) && path.posix.basename(path.posix.dirname(pathAbs)) === 'bin') continue
    const literal = created.get(canonicalPath(pathAbs))
    if (literal !== undefined) {
      files.push({ path: pathAbs, content: literal, missing: false, head })
      continue
    }
    const read = readScriptFile(pathAbs, baseDir)
    files.push({ path: pathAbs, content: read.content, missing: read.missing, head })
  }
  return files
}

/** Write targets implied by an executed script body. */
function scriptContentWriteTargets(
  head: string,
  content: string,
  cwd: string,
  baseDir: string,
  depth: number,
): ShellWriteTargetScan {
  const targets: string[] = []
  const unresolved: string[] = []
  if (SCRIPT_SHELL_HEADS.has(head) || head === 'source' || head === '.') {
    return shellWriteTargetsFrom(content, cwd, baseDir, depth + 1)
  }
  if (SCRIPT_INTERPRETER_HEADS.has(head)) {
    targets.push(...inlineScriptTargets(head, ['-c', content], cwd))
    return { targets, unresolved }
  }
  if (head === 'sed') {
    for (const line of content.split('\n')) {
      for (const target of sedWriteTargets([line], [line])) {
        targets.push(path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`))
      }
    }
    return { targets, unresolved }
  }
  if (AWK_SCRIPT_HEADS.has(head)) {
    if (!/(?:print|printf)\b[^;}\n]*(?:>>?|\|)|\bsystem\s*\(|\|\s*getline/i.test(content)) return { targets, unresolved }
    for (const literal of quotedPathLiterals(content)) {
      targets.push(path.posix.normalize(literal.startsWith('/') ? literal : `${cwd}/${literal}`))
    }
  }
  return { targets, unresolved }
}

/** The text a pipeline stage writes to stdout for a simple `printf`/`echo`/`cat`. */
function shellStageOutputText(stage: string, cwd: string): string | null {
  const statements = shellStatements(stage)
  if (statements.length !== 1) return null
  const { head, args } = unwrapStatementHead(statements[0] ?? [])
  const operands = plainOperands(args)
  if (head === 'printf') return printfText(operands)
  if (head === 'echo') return echoText(operands)
  if (head === 'cat') {
    const files = operands.filter(arg => !arg.startsWith('-') && arg !== '-')
    if (files.length === 0) return null
    let out = ''
    for (const file of files) {
      const read = readScriptFile(path.posix.normalize(file.startsWith('/') ? file : `${cwd}/${file}`), cwd)
      if (read.content === null) return null
      out += read.content
    }
    return out
  }
  return null
}

/** Extract every destination file of `sed` `w`/`W` or `s///w` commands. */
function sedWriteTargets(args: readonly string[], words: readonly string[]): string[] {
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
    if (arg.startsWith('-e') && !arg.startsWith('--') && arg.length > 2) {
      candidates.push(arg.slice(2))
      continue
    }
    if (!arg.startsWith('-')) candidates.push(arg)
  }
  candidates.push(words.slice(1).join(' '))
  const found: string[] = []
  const seen = new Set<string>()
  const pushTarget = (value: string | undefined): void => {
    if (!value || seen.has(value)) return
    seen.add(value)
    found.push(value)
  }
  for (const script of candidates) {
    for (const broad of script.matchAll(/(?:^|[\s;}/])[wW]\s+([^\s;'"}]+)/g)) {
      pushTarget(broad[1])
    }
    for (const part of script.split(/[;\n]/)) {
      const sub = part.trim()
      if (!sub) continue
      // Substitute flag form: `s/pat/repl/[flags]w out` (handles `iw`, `gw`, `mw`, `ew`, etc.)
      const subPat = /^(?:\d+|\$|,|\/(?:\\\/|[^/])*\/|\s)*s(.)(?:\\.|(?!\1).)*\1(?:\\.|(?!\1).)*\1[A-Za-z0-9\s]*[wW]\s*([^\s;'"}]+)/
      const subMatch = subPat.exec(sub)
      if (subMatch?.[2]) { pushTarget(subMatch[2]); continue }
      // Address + w/W form (disallow leading command letters like `s/wood/`): `1wstate.json`, `/x/!w out`, `{w out}`
      const addrMatch = /^(?:\d+|\$|\.|,|\/(?:\\\/|[^/])*\/|!|\{|\s)*(?:w|W)\s*([^\s;'"}]+)/.exec(sub)
      if (addrMatch?.[1]) pushTarget(addrMatch[1])
    }
  }
  return found
}

interface ShellHeredocPart {
  readonly body: string
  /** True when the delimiter was quoted or escaped: bash expands nothing in the body. */
  readonly quoted: boolean
}

/**
 * Every heredoc body in one command, with whether bash expands it.
 *
 * The bodies come from the same tokenizer `shellStatements` uses, so comments,
 * quotes, ANSI-C delimiters (`$'EOF'`), `<<-` tab stripping and delimiter
 * matching agree with the command the shell will actually run.
 */
function shellHeredocParts(command: string): ShellHeredocPart[] {
  const parts: ShellHeredocPart[] = []
  shellStatements(command, part => parts.push(part))
  return parts
}

/** The bodies of every heredoc in one command, in order. */
function shellHeredocBodies(command: string): string[] {
  return shellHeredocParts(command).map(part => part.body)
}

/**
 * Command substitutions inside an unquoted heredoc body. Quotes are literal
 * text in a heredoc body, so only backslash escapes suppress expansion.
 */
function shellHeredocSubstitutions(body: string): string[] {
  const out: string[] = []
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index] ?? ''
    if (char === '\\') { index += 1; continue }
    if (char === '$' && body[index + 1] === '(') {
      const end = scanShellParenEnd(body, index + 1)
      if (end >= 0) {
        const text = body.slice(index + 2, end).trim()
        if (text !== '') out.push(text)
        index = end
        continue
      }
    }
    if (char === '`') {
      const end = scanShellBacktickEnd(body, index)
      if (end >= 0) {
        const text = body.slice(index + 1, end).trim()
        if (text !== '') out.push(text)
        index = end
      }
    }
  }
  return out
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

/** The contents of every single/double quoted fragment in raw shell text. */
function rawQuotedFragments(text: string): string[] {
  const out: string[] = []
  let index = 0
  while (index < text.length) {
    const char = text[index] ?? ''
    if (char !== "'" && char !== '"') {
      index += 1
      continue
    }
    let cursor = index + 1
    let value = ''
    while (cursor < text.length) {
      const next = text[cursor] ?? ''
      if (char === '"' && next === '\\' && cursor + 1 < text.length) {
        value += text[cursor + 1] ?? ''
        cursor += 2
        continue
      }
      if (next === char) break
      value += next
      cursor += 1
    }
    out.push(value)
    index = cursor + 1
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
function shellPipelines(command: string): string[] {
  // Comment tails and heredoc bodies are data, not code: blank them before
  // splitting so an apostrophe there cannot swallow the pipe (BUG-915).
  const code = shellCodeOnly(command)
  const stages: string[] = []
  let current = ''
  let quote = ''
  for (let index = 0; index < code.length; index += 1) {
    const char = code[index] ?? ''
    if (quote !== '') {
      current += char
      if (quote === '"' && char === '\\' && index + 1 < code.length) {
        current += code[index + 1] ?? ''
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
    if (char === '$' && code[index + 1] === "'") {
      const end = ansiCQuoteEnd(code, index)
      if (end >= 0) {
        current += code.slice(index, end + 1)
        index = end
        continue
      }
    }
    if (char === '\\' && index + 1 < code.length) {
      if (code[index + 1] === '\n') {
        index += 1
        continue
      }
      current += char + (code[index + 1] ?? '')
      index += 1
      continue
    }
    if (char === '|') {
      if (index > 0 && code[index - 1] === '>') {
        current += char
        continue
      }
      if (code[index + 1] === '|') {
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

/** The script a shell wrapper runs (`sh -c '<script>'`, `bash -ce '<script>'`, etc.), or null. */
function shellScriptOf(head: string, args: readonly string[]): string | null {
  const shells = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])
  if (!shells.has(head)) return null
  for (let index = 0; index < args.length - 1; index += 1) {
    const arg = args[index] ?? ''
    if (/^-(?=[a-z]*c)[a-z]+$/i.test(arg) || /^-command$/i.test(arg)) {
      return args[index + 1] === '--' ? (args[index + 2] ?? null) : (args[index + 1] ?? null)
    }
  }
  return null
}

const INLINE_INTERPRETERS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
const INLINE_WRITE = new RegExp([
  'writeFileSync|writeFile|writeTextFileSync|writeTextFile|appendFileSync|appendFile|unlinkSync|unlink',
  '|renameSync|rename|rmSync|rm\\(|truncateSync|truncate|execFileSync|execSync|exec\\(|spawn\\(|spawnSync',
  '|copyFileSync|copyFile|createWriteStream|write_text|write_bytes|json\\.dump',
  '|file_put_contents|fwrite|File\\.write',
  '|os\\.(?:system|remove|unlink|rename|replace|rmdir|mkfifo|mknod|symlink|link|chmod)|shutil\\.(?:copy|copy2|copyfile|move)',
  '|open\\s*\\([^)]*[\\u0027"][wax]|open\\s+[^,]+,\\s*[\\u0027"]>',
].join(''))

function inlineScriptBody(head: string, args: readonly string[]): string | null {
  if (head === 'deno' && args[0] === 'eval') return args.slice(1).join(' ')
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '--') break
    if (/^-(?:c|e|E|r)$/.test(arg) || /^--eval$/.test(arg)) return args[i + 1] ?? ''
    if (/^--eval=/.test(arg)) return arg.slice('--eval='.length)
    if (head === 'php' && arg.startsWith('-r') && arg.length > 2) return arg.slice(2)
    if ((head === 'perl' || head === 'ruby' || head === 'node' || head === 'nodejs' || head === 'python' || head === 'python3')
      && /^-[a-zA-Z]*[ceE].+/.test(arg) && !arg.startsWith('--')) {
      const m = /[ceE]([\s\S]+)$/.exec(arg)
      return m?.[1] ?? ''
    }
  }
  return null
}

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
  const script = inlineScriptBody(head, args)
  if (script === null || !INLINE_WRITE.test(script)) return []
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

interface RawShellWord {
  readonly text: string
  readonly unquotedDynamic: boolean
  readonly rawHasParenPair: boolean
}

const OPAQUE_META_BUILTINS = new Set(['alias', 'shopt', 'enable', 'function'])
const NAMEREF_BUILTINS = new Set(['declare', 'typeset', 'local'])
const REDIRECT_OP_TOKEN = /^\d*(?:<<?-?|>>?|<>|>&|<&|&>|>\||&>>)$/

function skipQuotedOpaque(
  code: string,
  start: number,
  quote: string,
): { readonly index: number; readonly text: string; readonly hit: boolean } {
  if (quote === "'") {
    const end = code.indexOf("'", start + 1)
    const sliceEnd = end < 0 ? code.length : end
    return { index: end < 0 ? code.length - 1 : end, text: code.slice(start + 1, sliceEnd), hit: false }
  }
  let text = ''
  for (let i = start + 1; i < code.length; i += 1) {
    const ch = code[i] ?? ''
    if (ch === '\\' && i + 1 < code.length) {
      const next = code[i + 1] ?? ''
      if (next !== '\n') text += next
      i += 1
      continue
    }
    if (ch === '$' && code[i + 1] === '{' && code[i + 2] === '!') return { index: i, text, hit: true }
    if (ch === '$' && code[i + 1] === '(') {
      const end = scanShellParenEnd(code, i + 1)
      if (end >= 0) {
        if (hasOpaqueShellMetasyntax(code.slice(i + 2, end))) return { index: end, text, hit: true }
        i = end
        continue
      }
    }
    if (ch === '`') {
      const end = scanShellBacktickEnd(code, i)
      if (end >= 0) {
        if (hasOpaqueShellMetasyntax(code.slice(i + 1, end))) return { index: end, text, hit: true }
        i = end
        continue
      }
    }
    if (ch === '"') return { index: i, text, hit: false }
    text += ch
  }
  return { index: code.length - 1, text, hit: false }
}

function consumeOpaqueOperator(
  code: string,
  index: number,
  state: {
    text: string
    unquotedDynamic: boolean
    hasWord: boolean
    rawHasParenPair: boolean
    words: RawShellWord[]
    flushWord: () => void
    flushStmt: () => void
  },
): number | null {
  const ch = code[index] ?? ''
  const next = code[index + 1] ?? ''
  if (ch === ';' || ch === '\n' || ch === '|' || ch === '&' || ch === '{' || ch === '}') {
    if (ch === '&' && next === '>') {
      state.flushWord()
      const op = code[index + 2] === '>' ? '&>>' : '&>'
      state.words.push({ text: op, unquotedDynamic: false, rawHasParenPair: false })
      return index + op.length - 1
    }
    state.flushStmt()
    return (ch === '|' && next === '|') || (ch === '&' && next === '&') ? index + 1 : index
  }
  if (ch === '(') {
    let cursor = index + 1
    while (cursor < code.length && (code[cursor] === ' ' || code[cursor] === '\t')) cursor += 1
    if (code[cursor] === ')') {
      if (state.hasWord) state.rawHasParenPair = true
      else state.words.push({ text: '()', unquotedDynamic: false, rawHasParenPair: true })
      return cursor
    }
    state.flushStmt()
    return index
  }
  if (ch === ')') { state.flushStmt(); return index }
  if (ch === ' ' || ch === '\t' || ch === '\r') { state.flushWord(); return index }
  if (ch === '>' || ch === '<') {
    const fd = /^\d+$/.test(state.text) ? state.text : ''
    if (fd === '') state.flushWord()
    else { state.text = ''; state.hasWord = false; state.unquotedDynamic = false; state.rawHasParenPair = false }
    const op = ch === '<' && next === '<' && code[index + 2] === '-'
      ? '<<-'
      : (next === ch || next === '>' || next === '&' || next === '|') ? `${ch}${next}` : ch
    state.words.push({ text: `${fd}${op}`, unquotedDynamic: false, rawHasParenPair: false })
    return index + op.length - 1
  }
  return null
}

/**
 * Scan `shellCodeOnly` into statement word lists while preserving decoded quoted
 * text for builtin/flag checks and flagging `<(`/ `>(` / `${!` / nested opaque code.
 */
function scanOpaqueStatements(code: string): { readonly hit: boolean; readonly statements: RawShellWord[][] } {
  const statements: RawShellWord[][] = []
  const state = {
    text: '',
    unquotedDynamic: false,
    hasWord: false,
    rawHasParenPair: false,
    words: [] as RawShellWord[],
    flushWord: (): void => {
      if (state.hasWord) {
        state.words.push({ text: state.text, unquotedDynamic: state.unquotedDynamic, rawHasParenPair: state.rawHasParenPair })
      }
      state.text = ''
      state.unquotedDynamic = false
      state.hasWord = false
      state.rawHasParenPair = false
    },
    flushStmt: (): void => {
      state.flushWord()
      if (state.words.length > 0) statements.push(state.words)
      state.words = []
    },
  }

  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i] ?? ''
    const next = code[i + 1] ?? ''
    if (ch === '\\' && next === '\n') { i += 1; continue }
    if (ch === '$' && next === "'") {
      const parsed = ansiCQuotedAt(code, i + 2)
      state.hasWord = true
      if (parsed) { state.text += parsed.text; i = parsed.index }
      else i = code.length - 1
      continue
    }
    if (ch === "'" || ch === '"') {
      const skipped = skipQuotedOpaque(code, i, ch)
      if (skipped.hit) return { hit: true, statements }
      state.hasWord = true
      state.text += skipped.text
      i = skipped.index
      continue
    }
    if (ch === '\\' && i + 1 < code.length) {
      state.hasWord = true
      state.text += next
      i += 1
      continue
    }
    if ((ch === '<' || ch === '>') && next === '(') return { hit: true, statements }
    if (ch === '$' && next === '{' && code[i + 2] === '!') return { hit: true, statements }
    const moved = consumeOpaqueOperator(code, i, state)
    if (moved !== null) { i = moved; continue }
    state.hasWord = true
    state.text += ch
    if (ch === '$' || ch === '`') state.unquotedDynamic = true
  }
  state.flushStmt()
  return { hit: false, statements }
}

function skipLeadingPrefix(words: readonly RawShellWord[]): number {
  let index = 0
  while (index < words.length) {
    const cur = words[index]
    if (!cur) break
    if (REDIRECT_OP_TOKEN.test(cur.text)) { index += 2; continue }
    if (ASSIGNMENT_TOKEN.test(cur.text) || CONTROL_KEYWORDS.has(cur.text.toLowerCase())) {
      index += 1
      continue
    }
    break
  }
  return index
}

function isOpaqueStatement(words: readonly RawShellWord[]): boolean {
  let index = skipLeadingPrefix(words)
  while (index < words.length) {
    const raw = words[index]
    if (!raw) break
    if (REDIRECT_OP_TOKEN.test(raw.text)) { index += 2; continue }
    const lower = raw.text.toLowerCase().replace(/^.*\//, '')
    if (!WRAPPER_PREFIXES.has(lower)) break
    if (lower === 'exec' && words.some(word => REDIRECT_OP_TOKEN.test(word.text))) return true
    index += 1
    const valueFlags = WRAPPER_VALUE_FLAGS[lower]
    while (index < words.length) {
      const tok = words[index]?.text ?? ''
      if (tok === '--') { index += 1; break }
      if (REDIRECT_OP_TOKEN.test(tok)) { index += 2; continue }
      if (valueFlags?.has(tok)) { index += 2; continue }
      if (tok.startsWith('-') || ASSIGNMENT_TOKEN.test(tok)) { index += 1; continue }
      if (lower === 'timeout' && /^\d+(?:\.\d+)?[smhd]?$/i.test(tok)) { index += 1; continue }
      break
    }
    while (index < words.length) {
      const tok = words[index]?.text ?? ''
      if (REDIRECT_OP_TOKEN.test(tok)) { index += 2; continue }
      if (ASSIGNMENT_TOKEN.test(tok)) { index += 1; continue }
      break
    }
  }
  const headWord = words[index]
  if (!headWord) return false
  const head = headWord.text.toLowerCase().replace(/^.*\//, '')
  if (headWord.unquotedDynamic) return true
  const validFnName = /^[A-Za-z0-9_.:@+-]+$/.test(headWord.text) && !headWord.text.startsWith('-')
  if (validFnName && (headWord.rawHasParenPair || (words[index + 1]?.rawHasParenPair === true && words[index + 1]?.text === '()'))) return true
  if (OPAQUE_META_BUILTINS.has(head)) return true
  const args = words.slice(index + 1).map(word => word.text)
  if ((head === 'read' || head === 'printf') && args.some(arg => /\[[^\]]*(?:\$\(|`)/.test(arg))) {
    return true
  }
  if (NAMEREF_BUILTINS.has(head)) {
    for (const arg of args) {
      if (arg === '--') break
      if (/^-[A-Za-z]*n[A-Za-z]*$/.test(arg)) return true
    }
  }
  return false
}

/**
 * True when a shell command uses opaque dynamic or metaprogramming Bash syntax
 * whose write targets cannot be decided soundly by static analysis (`R-060`).
 * Comments, single-quoted literals, and heredoc data bodies are ignored.
 *
 * @param command - raw shell command string
 */
export function hasOpaqueShellMetasyntax(command: string): boolean {
  if (command.trim() === '') return false
  const code = shellCodeOnly(command)
  const scanned = scanOpaqueStatements(code)
  if (scanned.hit) return true
  return scanned.statements.some(isOpaqueStatement)
}

/** Extract executable `$(…)`, `<(…)`, `>(…)`, and `` `…` `` bodies and replace them with `$__SUB__`. */
function scanNestedSubstitutions(command: string): { readonly bodies: string[]; readonly sanitized: string } {
  const bodies: string[] = []
  let sanitized = ''
  let quote = ''
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i] ?? ''
    if (quote === "'") {
      sanitized += ch
      if (ch === "'") quote = ''
      continue
    }
    if (quote === '' && ch === '$' && command[i + 1] === "'") {
      const end = ansiCQuoteEnd(command, i)
      if (end >= 0) {
        sanitized += command.slice(i, end + 1)
        i = end
        continue
      }
    }
    if (ch === '\\' && i + 1 < command.length) {
      sanitized += ch + (command[i + 1] ?? '')
      i += 1
      continue
    }
    if (ch === '"' || (ch === "'" && quote === '')) {
      quote = quote === ch ? '' : (quote === '' ? ch : quote)
      sanitized += ch
      continue
    }
    if ((ch === '$' || ch === '<' || ch === '>') && command[i + 1] === '(') {
      const end = scanShellParenEnd(command, i + 1)
      if (end > i + 1) {
        const body = command.slice(i + 2, end).trim()
        if (body !== '') bodies.push(body)
        sanitized += '$__SUB__'
        i = end
        continue
      }
    }
    if (ch === '`') {
      const end = scanShellBacktickEnd(command, i)
      if (end >= 0) {
        const body = command.slice(i + 1, end).trim()
        if (body !== '') bodies.push(body)
        sanitized += '$__SUB__'
        i = end
        continue
      }
    }
    sanitized += ch
  }
  return { bodies, sanitized }
}

/** A shell wrapper's script argument (`sh -c '<script>'`, `bash -ce '<script>'`, its flag variants, or `<<<`). */
function wrappedShellScript(words: readonly string[]): string | null {
  const { head, args } = unwrapStatementHead(words)
  if (!SCRIPT_SHELL_HEADS.has(head)) return null
  const inline = shellInlineCommand(head, args)
  if (inline !== null) return inline
  const hereString = args.indexOf('<<<')
  if (hereString >= 0) return args[hereString + 1] ?? null
  return null
}

const SHELL_VALUE_FLAGS = new Set(['-o', '+o', '-O', '+O', '--rcfile', '--init-file', '--emulate'])

/**
 * A shell's inline `-c` command, reading only option positions. A later
 * positional `-c` (for example `sh script.sh -c ...`) is script input, not a
 * shell option and must not be parsed as code.
 */
export function shellInlineCommand(head: string, args: readonly string[]): string | null {
  if (!SCRIPT_SHELL_HEADS.has(head)) return null
  let index = 0
  while (index < args.length) {
    const arg = args[index] ?? ''
    if (arg === '--') return null
    if ((!arg.startsWith('-') && !arg.startsWith('+')) || arg === '-' || arg === '+') return null
    if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(arg) || /^-command$/i.test(arg)) {
      return args[index + 1] === '--' ? (args[index + 2] ?? null) : (args[index + 1] ?? null)
    }
    if (head === 'fish' && arg === '-C') {
      index += 2
      continue
    }
    index += SHELL_VALUE_FLAGS.has(arg) ? 2 : 1
  }
  return null
}

/**
 * A script word whose value only exists at runtime (a command substitution
 * placeholder, a backtick, or a variable expansion anywhere in the script)
 * cannot be read statically, so the re-parsing channel fails closed instead of
 * trusting a read-only producer (`R-060`).
 */
function shellScriptIsDynamic(script: string): boolean {
  const trimmed = script.trim()
  if (trimmed === '') return false
  if (trimmed.includes('$__SUB__') || trimmed.includes('`')) return true
  return /\$(?:\{[^}]*\}|[A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$!-])/.test(trimmed)
}

/** `eval` (including behind `command`/`builtin`) joins its arguments into the script bash parses next. */
function evalScriptOf(words: readonly string[]): string | null {
  const { head, args } = unwrapStatementHead(words)
  if (head !== 'eval' || args.length === 0) return null
  return args.join(' ')
}

/** Keep only redirect tokens (and their targets) after the script has been analysed. */
function redirectOnlyWords(words: readonly string[]): string[] {
  const out: string[] = []
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? ''
    const match = /^\d*(>>?|<>|<)(.*)$/.exec(word)
    if (match === null) continue
    out.push(word)
    if ((match[2] ?? '').trim() === '' && words[index + 1] !== undefined) {
      out.push(words[index + 1] ?? '')
      index += 1
    }
  }
  return out
}

/** Parsed syntax view over one tokenized statement (no policy rules). */
export interface ShellStatementView {
  readonly words: readonly string[]
  readonly head: string
  readonly args: readonly string[]
  readonly operands: readonly string[]
  readonly redirectTargets: readonly string[]
  readonly targetDirectories: readonly string[]
  readonly recursiveCopy: boolean
  readonly sedUsesScriptFile: boolean
  readonly sedWriteTargets: readonly string[]
  readonly hasNestedSubstitution: boolean
}

/** Full syntax facts passed to `shellTouchesPath` predicates for one statement. */
export interface ShellStatementFacts extends ShellStatementView {
  readonly rawCommand: string
  readonly scriptFiles: readonly ShellScriptFile[]
  readonly withoutInputRedirects: ShellStatementView
}

/** Options controlling `shellTouchesPath` traversal and path matching. */
export interface ShellTouchesPathOptions {
  readonly cwd?: string
  readonly cases?: readonly string[]
  readonly matches: (
    statement: readonly string[],
    cwd: string,
    facts: ShellStatementFacts,
    recurse: (nestedCommand: string, nestedCwd?: string) => boolean,
  ) => boolean
  readonly matchesStage?: (stage: string, cwd: string) => boolean
}

function buildStatementView(words: readonly string[]): ShellStatementView {
  const { head, args } = unwrapStatementHead(words)
  return {
    words,
    head,
    args,
    operands: plainOperands(args),
    redirectTargets: redirectTargets(words),
    targetDirectories: targetDirectoriesOf(args),
    recursiveCopy: args.some(arg => RECURSIVE_COPY_FLAG.test(arg)),
    sedUsesScriptFile: sedUsesScriptFile(args),
    sedWriteTargets: head === 'sed' ? sedWriteTargets(args, words) : [],
    hasNestedSubstitution: scanNestedSubstitutions(words.join(' ')).bodies.length > 0,
  }
}

function buildStatementFacts(
  statement: readonly string[],
  rawCommand: string,
  curDir: string,
  cases: readonly string[],
  startCwd: string,
): ShellStatementFacts {
  const view = buildStatementView(statement)
  const withoutSources = statement.filter(word => !/^<?$/.test(word) && !/^\d*<$/.test(word))
  const scriptBase = cases.find(c => curDir === c || curDir.startsWith(`${c}${path.sep}`)) ?? cases[0] ?? curDir
  const scriptFiles = shellScriptFilesOfStatement(statement, rawCommand, curDir, scriptBase, startCwd).map(file => (
    file.head === 'sed' && file.content !== null
      ? { ...file, sedTargets: file.content.split('\n').flatMap(line => sedWriteTargets([line], [line])) }
      : file
  ))
  return {
    ...view,
    rawCommand,
    scriptFiles,
    withoutInputRedirects: buildStatementView(withoutSources),
  }
}

function stageHasDisallowedPipedInterpreter(stage: string, depth = 0): boolean {
  if (depth > 3) return true
  for (const body of scanNestedSubstitutions(stage).bodies) {
    if (stageHasDisallowedPipedInterpreter(body, depth + 1)) return true
  }
  for (const statement of shellStatements(stage)) {
    if (statement.some(w => path.posix.basename(w) === 'env')
      && statement.some(w => /^-[^-]*S/.test(w) || w.startsWith('--s'))) {
      return true
    }
    const wrapped = wrappedShellScript(statement) ?? evalScriptOf(statement)
    if (wrapped !== null) {
      if (stageHasDisallowedPipedInterpreter(wrapped, depth + 1)) return true
      continue
    }
    const { head, args } = unwrapStatementHead(statement)
    if (head === 'xargs' && plainOperands(args).some((tok) => {
      const base = path.posix.basename(tok).toLowerCase()
      return INTERPRETER_HEADS.has(base) || SCRIPT_SHELL_HEADS.has(base)
    })) {
      return true
    }
    if (!INTERPRETER_HEADS.has(head)) continue
    return true
  }
  return false
}

function pipelinesTouchPath(
  sanitized: string,
  normalized: string,
  curDir: string,
  cases: readonly string[],
  initialCwd: string,
  options: ShellTouchesPathOptions,
  recurse: (nestedCommand: string, nestedCwd?: string) => boolean,
): boolean {
  const stages = shellPipelines(sanitized)
  if (stages.length <= 1) return false
  const matchStage = options.matchesStage
  const namesMatched = matchStage
    ? stages.some(stage => matchStage(stage, curDir))
    : stages.some(stage => shellStatements(stage).some(stmt => (
      options.matches(stmt, curDir, buildStatementFacts(stmt, normalized, curDir, cases, initialCwd), recurse)
    )))
  const destructiveStage = stages.some((stage) => {
    const [first] = shellStatements(stage)
    const { head } = unwrapStatementHead(first ?? [])
    return head === 'xargs' || head === 'rm' || head === 'tee' || head === 'sed' || head === 'sh' || head === 'bash'
  })
  if (namesMatched && destructiveStage) return true
  // A shell or interpreter reading its script from a pipe executes the
  // producer's stdout as code; shells are reconstructed or fail closed
  // (BUG-913), while interpreters (including wrapped `sh -c 'node'` and
  // compound `{ true; node; }`) fail closed.
  for (let index = 1; index < stages.length; index += 1) {
    const stage = stages[index] ?? ''
    if (stageHasDisallowedPipedInterpreter(stage)) return true
    const [first] = shellStatements(stage)
    const { head } = unwrapStatementHead(first ?? [])
    if (!SCRIPT_SHELL_HEADS.has(head)) continue
    if (wrappedShellScript(first ?? []) !== null) continue
    if (index !== 1) return true
    const text = shellStageOutputText(stages[0] ?? '', curDir)
    if (text === null) return true
    if (recurse(text, curDir)) return true
  }
  return false
}

function shellTouchesPathFrom(
  command: string,
  options: ShellTouchesPathOptions,
  depth: number,
  initialCwd: string,
): boolean {
  if (depth > 3) return true
  if (hasOpaqueShellMetasyntax(command)) return true
  const cases = options.cases ?? []
  // `>|` is a clobber redirect; normalise it so the tokenizer cannot split it
  // into a redirect and a bare word.
  const normalized = command.replace(/>\|/g, '>')
  let curDir = initialCwd
  const recurse = (nested: string, nestedCwd = curDir): boolean => (
    shellTouchesPathFrom(nested, options, depth + 1, nestedCwd)
  )
  // Comment text and heredoc bodies are data; blanking them keeps their quotes
  // from desynchronising the substitution scanner (BUG-915).
  const { bodies, sanitized } = scanNestedSubstitutions(shellCodeOnly(normalized))
  for (const body of bodies) {
    if (recurse(body, curDir)) return true
  }
  const heredocParts = shellHeredocParts(normalized)
  let heredocIndex = 0
  const statements = shellStatements(sanitized)
  for (const statement of statements) {
    const script = wrappedShellScript(statement)
    let evalStmt = statement
    if (script !== null) {
      if (shellScriptIsDynamic(script)) return true
      if (recurse(script, curDir)) return true
      evalStmt = statement.map(word => (word === script ? '__SCRIPT__' : word))
    }
    const evalScript = evalScriptOf(evalStmt)
    if (evalScript !== null) {
      if (shellScriptIsDynamic(evalScript)) return true
      if (recurse(evalScript, curDir)) return true
      evalStmt = redirectOnlyWords(evalStmt)
    }
    // The tokenizer skips a heredoc body because it is data for the outer
    // command; when a shell reads its script from it (`sh <<EOF`), the body is
    // shell code and must be analysed like `sh -c` (BUG-915).
    const heredocCount = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
    if (heredocCount > 0) {
      const parts = heredocParts.slice(heredocIndex, heredocIndex + heredocCount)
      heredocIndex += heredocCount
      const { head: heredocHead } = unwrapStatementHead(statement)
      for (const part of parts) {
        // An unquoted heredoc body is expanded by bash: its command
        // substitutions run even though the body is not outer shell code.
        if (!part.quoted) {
          for (const body of shellHeredocSubstitutions(part.body)) {
            if (recurse(body, curDir)) return true
          }
        }
        if (SCRIPT_SHELL_HEADS.has(heredocHead) && script === null) {
          if (recurse(part.body, curDir)) return true
        }
      }
    }
    const { head, args } = unwrapStatementHead(evalStmt)
    if ((head === 'cd' || head === 'pushd') && curDir !== '') {
      const target = plainOperands(args).find(arg => !arg.startsWith('-'))
      if (target) curDir = canonicalPath(path.resolve(curDir, expandHome(target)))
      if (redirectTargets(evalStmt).length === 0) continue
    }
    const facts = buildStatementFacts(evalStmt, normalized, curDir, cases, initialCwd)
    if (options.matches(evalStmt, curDir, facts, recurse)) return true
  }
  // A pipeline hands the path to a consumer in another stage
  // (`ls human/ANSWERS.json | xargs rm`): a stage that names a matched path
  // feeding a stage that consumes stdin destructively is refused.
  return pipelinesTouchPath(sanitized, normalized, curDir, cases, initialCwd, options, recurse)
}

/**
 * Traverse a shell command (nested substitutions, heredocs, `sh -c`, `eval`,
 * `cd`/`pushd`, pipelines, and script files) and fail closed on opaque syntax
 * or depth overflow, delegating path policy to `options.matches` (`R-060`).
 */
export function shellTouchesPath(command: string, options: ShellTouchesPathOptions): boolean {
  return shellTouchesPathFrom(command, options, 0, options.cwd ?? '')
}
