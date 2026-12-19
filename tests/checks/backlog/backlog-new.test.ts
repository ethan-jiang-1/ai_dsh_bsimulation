import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { localDate, repoRoot } from '../../../checks/gates/lib.ts'

const root = repoRoot()

function fixtureRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-backlog-new-'))
  fs.cpSync(path.join(root, 'checks'), path.join(tmp, 'checks'), { recursive: true })
  fs.cpSync(path.join(root, 'tools'), path.join(tmp, 'tools'), { recursive: true })
  fs.cpSync(path.join(root, 'probes/analyze'), path.join(tmp, 'probes/analyze'), { recursive: true })
  for (const pool of ['issues', 'bugs', 'research']) {
    fs.mkdirSync(path.join(tmp, '_backlog', pool), { recursive: true })
  }
  fs.writeFileSync(path.join(tmp, '_backlog/research/README.md'), `# research

| 名头 | 问题 | 消费者 | 材料 |
|---|---|---|---|
`, 'utf8')
  return tmp
}

function run(tmp: string, args: string[]): string {
  return execFileSync(process.execPath, ['tools/backlog/new.ts', ...args], {
    cwd: tmp,
    encoding: 'utf8',
  })
}

function onlyFile(dir: string, suffix = '.md'): string {
  const hit = fs.readdirSync(dir).filter(name => name.endsWith(suffix))[0]
  assert.ok(hit, `expected a ${suffix} file in ${dir}`)
  return hit
}

test('backlog:new scaffolds an issue with frontmatter and the ready sections', () => {
  const tmp = fixtureRepo()
  try {
    const out = run(tmp, ['issue', '--slug', 'demo', '--title', 'Demo issue', '--type', 'Task'])
    assert.match(out, /created _backlog\/issues\/\d{4}-\d{2}-\d{2}-demo\.md/)
    const name = onlyFile(path.join(tmp, '_backlog/issues'))
    const text = fs.readFileSync(path.join(tmp, '_backlog/issues', name), 'utf8')
    assert.match(text, /^status: 推敲中$/m)
    assert.match(text, /^opened: \d{4}-\d{2}-\d{2}$/m)
    assert.match(text, /^type: Task$/m)
    assert.match(text, /## 方案与取舍/)
    assert.match(text, /## 验收标准/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('backlog:new scaffolds a bug with a BUG-<NNN> id, severity, and fix:none', () => {
  const tmp = fixtureRepo()
  try {
    const out = run(tmp, ['bug', '--slug', 'crash', '--title', 'Crash', '--severity', 'P2'])
    assert.match(out, /created _backlog\/bugs\/BUG-001-crash\.md/)
    const name = onlyFile(path.join(tmp, '_backlog/bugs'))
    assert.equal(name, 'BUG-001-crash.md')
    const text = fs.readFileSync(path.join(tmp, '_backlog/bugs', name), 'utf8')
    assert.match(text, /^# BUG-001: Crash$/m)
    assert.match(text, /^status: 调查中$/m)
    assert.match(text, /^severity: P2$/m)
    assert.match(text, /^source: runtime$/m)
    assert.match(text, /^fix: none$/m)
    assert.match(text, /## 修好判据/)
    assert.match(text, /## 红绿证据/)
    assert.match(text, /```diff/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('backlog:new records --source on a bug and refuses an unknown source', () => {
  const tmp = fixtureRepo()
  try {
    run(tmp, ['bug', '--slug', 'contract-found', '--title', 'Contract found', '--severity', 'P1', '--source', 'contract'])
    const name = onlyFile(path.join(tmp, '_backlog/bugs'))
    const text = fs.readFileSync(path.join(tmp, '_backlog/bugs', name), 'utf8')
    assert.match(text, /^source: contract$/m)

    assert.throws(
      () => run(tmp, ['bug', '--slug', 'bad-source', '--title', 'Bad source', '--severity', 'P2', '--source', 'unknown']),
      (error: unknown) => {
        const stderr = error !== null && typeof error === 'object' && 'stderr' in error ? String(error.stderr) : ''
        return /--source must be one of runtime\|e2e\|contract\|audit\|toolchain\|gate/.test(stderr)
      },
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('backlog:new continues after the highest archived BUG id', () => {
  const tmp = fixtureRepo()
  try {
    const archive = path.join(tmp, '_backlog/_archive/bugs')
    fs.mkdirSync(archive, { recursive: true })
    fs.writeFileSync(path.join(archive, 'BUG-007-old.md'), '---\nstatus: 已修\n---\n# BUG-007: old\n')
    run(tmp, ['bug', '--slug', 'next', '--title', 'Next'])
    const name = onlyFile(path.join(tmp, '_backlog/bugs'))
    assert.equal(name, 'BUG-008-next.md')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('backlog:new scaffolds a research thread and appends its index row', () => {
  const tmp = fixtureRepo()
  try {
    run(tmp, ['research', '--slug', 'topic', '--title', 'Topic', '--question', 'why?', '--consumer', 'card-a'])
    const dirs = fs.readdirSync(path.join(tmp, '_backlog/research')).filter(name => name !== 'README.md')
    assert.equal(dirs.length, 1)
    const dir = dirs[0]
    assert.ok(dir)
    const title = fs.readFileSync(path.join(tmp, '_backlog/research', dir, 'README.md'), 'utf8')
    assert.match(title, /^status: 调研中$/m)
    assert.match(title, /> 问题：why\?/)
    assert.match(title, /> 消费者：card-a/)
    const index = fs.readFileSync(path.join(tmp, '_backlog/research/README.md'), 'utf8')
    assert.match(index, new RegExp(`${dir}\\/README\\.md`))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('backlog:new refuses a duplicate stem', () => {
  const tmp = fixtureRepo()
  try {
    run(tmp, ['issue', '--slug', 'demo'])
    assert.throws(
      () => run(tmp, ['issue', '--slug', 'demo']),
      (error: unknown) => {
        const stderr = error !== null && typeof error === 'object' && 'stderr' in error ? String(error.stderr) : ''
        return /already exists/.test(stderr)
      },
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('the card date is the local day, not the UTC day', () => {
  const local = { getFullYear: () => 2026, getMonth: () => 10, getDate: () => 13 }
  const formatLocalDate = localDate as (date?: { getFullYear: () => number; getMonth: () => number; getDate: () => number }) => string
  assert.equal(formatLocalDate(local), '2026-11-13')
  const script = "import { localDate } from './checks/gates/lib.ts';process.stdout.write(localDate(new Date('2026-11-12T20:25:00Z')))"
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: root,
    env: { ...process.env, TZ: 'Asia/Shanghai' },
    encoding: 'utf8',
  })
  assert.equal(out, '2026-11-13', 'a 04:25 Shanghai card keeps the local date')
})
