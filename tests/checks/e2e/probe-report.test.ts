import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { BOOT_WARNING_RE, formatFailureTimeline, isBootWarning, writeProbeReport } from '../../../probes/e2e/report.ts'

test('a probe report keeps a dated copy when the latest is overwritten', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-probe-report-'))
  const out = path.join(dir, 'turn.png')
  writeProbeReport(out, { startedAt: '2026-10-28T00:00:00.000Z', ok: true })
  writeProbeReport(out, { startedAt: '2026-10-28T00:00:01.000Z', ok: false })

  assert.equal((JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')) as { ok: boolean }).ok, false)
  const archived = fs.readdirSync(path.join(dir, 'reports')).sort()
  assert.equal(archived.length, 2)
  assert.ok(archived.some(name => name.startsWith('2026-10-28T00-00-00')))
  assert.ok(archived.some(name => name.startsWith('2026-10-28T00-00-01')))
})

test('dsh-page cleanup never deletes an explicit home parent and cleans on failure too', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.ts', import.meta.url), 'utf8')
  assert.match(source, /const temporaryRoot = !explicitHome\b/)
  assert.match(source, /if \(!temporaryRoot \|\| keep\) return/)
  assert.match(source, /process\.once\('exit', cleanupTemporaryRoot\)/)
  assert.doesNotMatch(source, /summary\.ok\)\s*\{[\s\S]{0,200}fs\.rmSync\(root/)
})

test('model-free page probes disable credential inheritance and keep the incognito env', () => {
  const dshPage = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.ts', import.meta.url), 'utf8')
  const shared = fs.readFileSync(new URL('../../../probes/e2e/shared.ts', import.meta.url), 'utf8')
  assert.match(dshPage, /BSIM_INHERIT_CREDENTIALS: '0'/)
  assert.match(shared, /BSIM_INHERIT_CREDENTIALS: '0'/)
  assert.match(shared, /DSH_HOME: dshHome, BSIM_INHERIT_CREDENTIALS: '0'/)
})

interface FailureTimelineInput {
  error?: string | null
  exceptions?: string[]
  bootWarnings?: string[]
  sseWarnings?: string[]
  consoleErrors?: string[]
  steps?: string[]
}

const formatTimeline = formatFailureTimeline as (input: FailureTimelineInput) => string[]

function defaultOut(relative: string): string {
  const source = fs.readFileSync(new URL(relative, import.meta.url), 'utf8')
  const found = /flag\('--out',\s*'([^']+)'\)/.exec(source)
  assert.ok(found?.[1], `${relative} has no default --out`)
  return path.posix.dirname(found[1])
}

test('the two page-replay wrappers own separate report directories', () => {
  const dshPage = defaultOut('../../../probes/e2e/dsh-page.ts')
  const decision = defaultOut('../../../probes/e2e/decision-signedin.ts')
  assert.notEqual(
    dshPage,
    decision,
    'two wrappers sharing one --out directory means one overwritable report.json for two verdicts',
  )
})

test('dsh-page refuses a report it did not just write', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.ts', import.meta.url), 'utf8')
  assert.match(source, /fs\.rmSync\(reportFile, \{ force: true \}\)/, 'a stale report must be removed before the run')
  assert.match(source, /staleReport/, 'the wrapper must name a report older than the run')
  assert.match(source, /fresh:/, 'freshness must be a reported check')
  assert.match(source, /dsh-page-reports/, 'the summary needs a dated copy, not only the latest file')
})

test('dsh-page opens a live session instead of the dead fixture session', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.ts', import.meta.url), 'utf8')
  assert.match(source, /'--new-session'/, 'the gate must create the live session the bind route accepts')
  assert.match(source, /'--no-session-click'/, 'clicking the fixture session proves only the empty state')
  assert.doesNotMatch(source, /'--session', SESSION_TITLE/, 'the dead fixture session must not be the one opened')
  assert.match(
    source,
    /'--expect', '完整决策简报\|Full Decision Brief\|FINAL'/,
    'the expectation must match the bilingual Full Decision Brief action across zh and en',
  )
})

test('page-replay supports the live-session path the gate needs', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/page-replay.ts', import.meta.url), 'utf8')
  assert.match(source, /const newSession = hasFlag\('--new-session'\)/, 'page-replay must accept --new-session')
  assert.match(source, /New session\|新建会话/, 'it must find the page button in either locale')
  assert.match(source, /needs no tab click/, 'a directly rendered document must not be reported as a missing tab')
  assert.match(source, /sseWarnings/, 'page-replay must capture SSE disconnect/resync console warnings')
  assert.match(source, /bootWarnings/, 'page-replay must capture DSH web boot: warning tripwires')
  const dshPage = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.ts', import.meta.url), 'utf8')
  assert.match(dshPage, /noPageErrors:/, 'dsh-page must enforce zero page exceptions')
  assert.match(dshPage, /noSseWarnings:/, 'dsh-page must enforce zero SSE disconnect/resync warnings')
  assert.match(dshPage, /noBootWarnings:/, 'dsh-page must enforce zero DSH web boot warnings')
  const domReplay = fs.readFileSync(new URL('../../../probes/e2e/dom-replay.ts', import.meta.url), 'utf8')
  assert.match(domReplay, /chromeSpawns:\s*1/, 'dom-replay must reuse a single Chrome process across all views')
  assert.match(domReplay, /elementFromPoint/, 'dom-replay must verify interactive controls via elementFromPoint occlusion probing')
})

test('DSH 0.2.2 web boot warning tripwire and failure timeline helper catch boot warnings and format diagnostics', () => {
  assert.equal(BOOT_WARNING_RE instanceof RegExp, true)
  assert.equal(isBootWarning('web boot: warning — plugin failed to activate'), true)
  assert.equal(isBootWarning('[client] Web Boot: Warning missing inject'), true)
  assert.equal(isBootWarning('ordinary info log'), false)
  const timeline = formatTimeline({
    error: 'panel never appeared',
    bootWarnings: ['web boot: warning — missing service'],
    sseWarnings: ['sse disconnect'],
    exceptions: ['TypeError: x'],
    steps: ['failed check: open Brief'],
  })
  assert.deepEqual(timeline, [
    'error: panel never appeared',
    'step: failed check: open Brief',
    'boot-warning: web boot: warning — missing service',
    'sse-warning: sse disconnect',
    'exception: TypeError: x',
  ])
  const shared = fs.readFileSync(new URL('../../../probes/e2e/shared.ts', import.meta.url), 'utf8')
  assert.match(shared, /isBootWarning/, 'the shared CDP session must wire the isBootWarning tripwire')
  for (const probePath of ['../../../probes/e2e/journey.ts', '../../../probes/e2e/session.ts']) {
    const src = fs.readFileSync(new URL(probePath, import.meta.url), 'utf8')
    assert.match(src, /bootWarnings/, `${probePath} must pass the boot-warning tripwire to the shared CDP session`)
    assert.match(src, /formatFailureTimeline/, `${probePath} must emit structured failureTimeline on failure`)
  }
})

test('session probe accepts hidden ui-agent-preset default and verifies session.agentPreset from session log', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/session.ts', import.meta.url), 'utf8')
  // When ui-agent-preset is disabled (default lead in cordis.patch.yml), readPresetSeat/selector returns absent
  // and session.mjs must NOT throw "Lead preset not found in the new-task seat" when no preset seat trigger exists.
  assert.match(source, /选择新任务使用的 Agent 预设/, 'session probe checks real vendor/dsh zh and en preset seat titles')
  assert.match(source, /presetSeatHidden|ui-agent-preset|seatTrigger/, 'session probe explicitly detects hidden preset seat')
  assert.match(source, /if\s*\(\s*opened\s*\)/, 'session probe only selects preset menu items when a visible preset seat actually opened')
  assert.match(source, /选择工作区/, 'session probe supports zh workspace picker aria-label alongside en')
  assert.match(source, /Completed in\|已完成，用时/, 'session probe detects turn completion under compact performanceUsage')
  assert.match(source, /\^Completed\$/, 'session probe recognizes standalone English Completed turn state')
  assert.match(source, /session\.agentPreset !== presetId/, 'session probe keeps mandatory session-log preset provenance check')
})

test('journey probe selectors match UX v8 commercial labels and title-anchored case cards', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/journey.ts', import.meta.url), 'utf8')
  // J1: guide matches 商业决策简报/Decision Brief/bizsim-cockpit; primary seg tabs are strictly 简报 + 过程 (no 设置).
  assert.match(source, /商业决策简报|Decision Brief/, 'journey probe accepts UX v8 guide label')
  assert.doesNotMatch(source, /for\s*\(const label of \['简报',\s*'过程',\s*'设置'\]\)/, 'J1 must not require retired 设置 segmented tab')
  // J2: 4-cue decluttered cards no longer carry 旧版/未就绪 pills.
  assert.doesNotMatch(source, /for\s*\(const label of \['旧版',\s*'未就绪',\s*'已阻塞'\]\)/, 'J2 must not require retired 旧版/未就绪 card pills')
  // openCase & J19: locate cards via [title="<slug>"] (since UX v8 moved slug to tooltip) and accept 完整决策简报/Full Decision Brief.
  assert.match(source, /\[title=/, 'journey probe locates UX v8 case cards via title tooltip attribute')
  assert.match(source, /完整决策简报|Full Decision Brief/, 'journey probe matches UX v8 Full Decision Brief link copy')
  // J6/J7/J12: align legacy notice, live in-progress not-ready card, and 开始新推演 button.
  assert.match(source, /历史早期案件/, 'J6 matches UX v8 legacy case notice')
  assert.match(source, /正在推进商业推演/, 'J7 matches UX v8 live in-progress not-ready brief card')
  assert.match(source, /开始新推演/, 'J12 clicks UX v8 Start simulation button')
  // Safety, secondary settings routing, & provenance assertions remain intact (R-037, G18, symlink containment, settings write/corrupt).
  assert.match(source, /推演设置/, 'focusSection routes settings through UX v8 secondary popover')
  assert.match(source, /\.bsim-hub-subbar/, 'focusSection returns from secondary settings view before switching primary tabs')
  assert.match(source, /no answer control/, 'R-037 read-only check preserved')
  assert.match(source, /symlink-final/, 'J9 symlink refusal preserved')
  assert.match(source, /unreadable:brief/, 'J17 G18 contract preserved')
  assert.match(source, /settings-write/, 'J13 settings persistence check preserved')
  assert.match(source, /corrupt settings survive a reload/, 'J15 corrupt settings preservation intact')
})
