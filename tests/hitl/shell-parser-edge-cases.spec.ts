import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  SHELL_EXPANSION_OVERFLOW_WORD,
  ansiCQuoteEnd,
  pythonModuleWriteInfo,
  shellCodeOnly,
  shellLiteralFileWrites,
  shellScriptFilesOfStatement,
  shellStageOutputText,
  shellStatements,
  shellWriteTargets,
} from '../../packages/bizsim-pack/src/lib/shell.ts'

test('shellStatements closes an unterminated heredoc at EOF and keeps a hanging opener literal', () => {
  assert.deepEqual(shellStatements('cat <<EOF\nbody without a delimiter'), [['cat', '<<EOF']])
  assert.deepEqual(shellStatements('cat <<'), [['cat', '<<']])
  assert.deepEqual(shellStatements('cat << EOF'), [['cat', '<<', 'EOF']])
})

test('unterminated substitutions stay literal while ANSI-C escapes inside a substitution decode', () => {
  assert.deepEqual(shellStatements('echo $(foo'), [['echo', '$(foo']])
  assert.deepEqual(shellStatements('echo `foo'), [['echo', '`foo']])
  assert.deepEqual(shellStatements("echo $(echo $'x')"), [['echo', "$(echo $'x')"]])
  assert.deepEqual(shellStatements("echo $'a\\cb'"), [['echo', 'a\x02']])
  assert.deepEqual(shellStatements("echo $'a\\q'"), [['echo', 'a\\q']])
  assert.equal(ansiCQuoteEnd("echo $'abc", 5), -1)
})

test('brace expansion handles numeric, padded, descending, and alphabetic ranges and stops at the budget', () => {
  assert.deepEqual(shellStatements('echo {1..3}'), [['echo', '1', '2', '3']])
  assert.deepEqual(shellStatements('echo {01..03}'), [['echo', '01', '02', '03']])
  assert.deepEqual(shellStatements('echo {3..1}'), [['echo', '3', '2', '1']])
  assert.deepEqual(shellStatements('echo {a..c}'), [['echo', 'a', 'b', 'c']])
  assert.deepEqual(shellStatements('echo {a..c..2}'), [['echo', 'a', 'c']])
  assert.deepEqual(shellStatements('echo {1..257}'), [['echo', SHELL_EXPANSION_OVERFLOW_WORD]])
  assert.deepEqual(shellStatements('echo {1..2..0}'), [['echo', '{1..2..0}']])
})

test('a quoted heredoc delimiter may contain an escaped quote and still blanks its body', () => {
  const command = 'cat <<"E\\"OF"\nbody secret\nE"OF\n'
  const code = shellCodeOnly(command)
  assert.equal(code.includes('body secret'), false)
  assert.match(code, /E"OF/)
})

test('python -m json.tool accepts the long and short indent forms and still names its output file', () => {
  const long = pythonModuleWriteInfo(['python3', '-m', 'json.tool', '--indent', '2', 'in.json', 'out.json'])
  const short = pythonModuleWriteInfo(['python3', '-m', 'json.tool', '-t', '2', 'in.json', 'out.json'])
  assert.equal(long?.moduleName, 'json.tool')
  assert.deepEqual(long?.targets, ['out.json'])
  assert.deepEqual(short?.targets, ['out.json'])
})

test('sort accepts an attached -o value while xxd without -r names no output target', () => {
  assert.deepEqual(shellWriteTargets('sort -oout.txt in.txt', '/tmp'), ['/tmp/out.txt'])
  assert.deepEqual(shellWriteTargets('xxd in.txt', '/tmp'), [])
  assert.deepEqual(shellWriteTargets('tar -c file.txt', '/tmp'), [])
})

test('printf and echo -e decode the complete control-escape set and leave unknown escapes literal', () => {
  const format = String.raw`printf 'A\tB\rC\aD\bE\fF\vG\eH\\I\x41L\101M\qN\xZZ'`
  assert.equal(
    shellStageOutputText(format, '/tmp'),
    'A\tB\rC\x07D\bE\fF\vG\x1bH\\IALAM\\qN\\xZZ',
  )
  assert.equal(shellStageOutputText(String.raw`echo -e 'a\tb\nc'`, '/tmp'), 'a\tb\nc')
})

test('a tee heredoc records the body and parameter expansion falls back to its literal input', () => {
  assert.deepEqual(
    [...shellLiteralFileWrites('tee out.txt <<EOF\nhello\nEOF', '/tmp')],
    [['/tmp/out.txt', 'hello']],
  )
  assert.deepEqual(
    [...shellLiteralFileWrites('echo ${X?} > out.txt', '/tmp')],
    [['/tmp/out.txt', '${X?}']],
  )
})

test('script-file operands cover long flags, attached short flags, value flags, and stdin redirection', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-shell-script-operands-'))
  const files = (statement: string[], raw: string): string[] =>
    shellScriptFilesOfStatement(statement, raw, cwd, cwd).map(file => path.basename(file.path))
  assert.deepEqual(files(['sed', '--file', 's.sed', 'in.txt'], 'sed --file s.sed in.txt'), ['s.sed'])
  assert.deepEqual(files(['sed', '-fs.sed', 'in.txt'], 'sed -fs.sed in.txt'), ['s.sed'])
  assert.deepEqual(files(['bash', '-o', 'pipefail', 's.sh'], 'bash -o pipefail s.sh'), ['s.sh'])
  assert.deepEqual(files(['node', '--require', 'preload.js', 'app.js'], 'node --require preload.js app.js'), ['app.js'])
  assert.deepEqual(files(['node'], 'node'), [])
  assert.deepEqual(files(['bash', '<', 's.sh'], 'bash < s.sh'), ['s.sh'])
  assert.deepEqual(files(['bash', '<s.sh'], 'bash <s.sh'), ['s.sh'])
})
