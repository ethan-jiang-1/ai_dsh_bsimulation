import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../helpers/paths.ts'

// Carrier-level proof for the kickoff briefing (issue 2026-12-09-kickoff-briefing-and-stage-spine, change A).
// Static prose checks prove the shipped carriers say the right thing; they say nothing about whether a model
// follows them — that needs live trajectories (`probe:trajectory`, n>=3), which this suite does not claim.
const START = at('packages/bizsim-pack/presets/lead/skills/start/SKILL.md')
const COMM = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md')
const COMM_ZH = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md')
const COMM_EN = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-EN.md')
const COMM_RULES = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-RULES.md')
const LEAD = at('packages/bizsim-pack/presets/lead/preset.patch.yml')

const STAGES_ZH = ['确认问题', '整理依据', '推演测算', '专家会审', '定案交付']
const STAGES_EN = ['Frame', 'Basis', 'Simulate', 'Review', 'Decide']
const PRE_CASE_BANNED = ['CURRENT.md', 'schema', 'fixture', 'H0/H1/H2', 'PEV', 'gate', '基座']

const read = (file: string): string => fs.readFileSync(file, 'utf8')

function fencedBlockAfter(text: string, heading: string): string {
  const start = text.indexOf(heading)
  assert.ok(start >= 0, `missing heading ${heading}`)
  const open = text.indexOf('```text', start)
  assert.ok(open >= 0, `no text block after ${heading}`)
  const close = text.indexOf('```', open + 7)
  assert.ok(close > open, `unterminated text block after ${heading}`)
  return text.slice(open + 7, close).trim()
}

test('the start skill opens with a human sentence and a kickoff briefing before the H0 card', () => {
  const start = read(START)
  const opening = start.indexOf('Opening line')
  const briefing = start.indexOf('Kickoff briefing')
  const h0Card = start.lastIndexOf('Ask one H0 card')
  const triage = start.indexOf('Triage')
  assert.ok(opening >= 0, 'start skill has no opening-line step')
  assert.ok(briefing > opening, 'start skill has no kickoff-briefing step after the opening line')
  assert.ok(h0Card > briefing, 'the kickoff briefing must come before the H0 card step')
  assert.ok(triage > opening && triage < briefing, 'triage questions sit between the opening line and the briefing')
  assert.match(start.slice(triage, briefing), /not decision cards/u, 'triage must be declared exempt from the first-card rule, so the order is explicit')
  for (const name of [...STAGES_ZH, STAGES_EN.join(' · ')]) {
    assert.ok(start.includes(name), `start skill does not name the stage ${name}`)
  }
  assert.match(start, /需要你/u, 'start skill does not mark which stages need the human')
  assert.match(start, /12 lines/u, 'start skill does not cap the briefing at 12 lines')
  for (const label of ['You decide', 'What I see first', 'needs you', 'Frame · Basis · Simulate · Review · Decide']) {
    assert.ok(start.includes(label), `a pre-case English run has no "${label}" in the start skill`)
  }
  assert.match(start, /Got it\./u, 'start skill has no English opening line')
})

test('the start skill puts findings before the card and bans internal words before the case exists', () => {
  const start = read(START)
  assert.match(start, /我先看到的/u, 'start skill does not require a findings line before the card')
  assert.match(start, /`header` 确认问题 \/ "Frame" \(never `H0`/u, 'start skill does not give the H0 card a plain-language header')
  // the ban is one sentence; every word must sit inside it, not merely appear somewhere in the skill
  const ban = start.slice(start.indexOf('Before the case exists never write'), start.indexOf('Read material'))
  assert.ok(ban.length > 0, 'start skill has no pre-case ban sentence')
  for (const word of PRE_CASE_BANNED) {
    assert.ok(ban.includes(word), `the pre-case ban sentence does not list "${word}"`)
  }
  assert.match(start, /first `todo_write`: the five stage names/iu, 'start skill does not seed the todo list with the five stages')
  assert.match(start, /推演依据/u, 'start skill does not pin the Basis word')
})

test('the communication reference carries the kickoff briefing in both languages within 12 lines', () => {
  const comm = read(COMM)
  const commEn = read(COMM_EN)
  const zh = fencedBlockAfter(comm, '## 0. 开场交底')
  const en = fencedBlockAfter(commEn, '### 8.0 Kickoff briefing')
  assert.ok(zh.split('\n').length <= 12, `Chinese kickoff briefing exceeds 12 lines (${zh.split('\n').length})`)
  assert.ok(en.split('\n').length <= 12, `English kickoff briefing exceeds 12 lines (${en.split('\n').length})`)
  for (const name of STAGES_ZH) assert.ok(zh.includes(name), `Chinese briefing misses stage ${name}`)
  for (const name of STAGES_EN) assert.ok(en.includes(name), `English briefing misses stage ${name}`)
  assert.match(zh, /需要你/u, 'Chinese briefing does not mark the human stages')
  assert.match(comm, /不写[^\n]*"基座"/u, 'the communication reference does not ban 基座')
  assert.match(en, /needs you/iu, 'English briefing does not mark the human stages')
})

test('the phase brief header counts the five stages, in both languages', () => {
  const commAll = [read(COMM), read(COMM_ZH), read(COMM_EN), read(COMM_RULES)].join('\n')
  assert.match(read(COMM_ZH), /【第 \d\/5 步 · [^】]+完成】/u, 'Chinese phase brief header is not n/5')
  assert.match(read(COMM_EN), /\[Step \d\/5 · [^\]]+ complete\]/u, 'English phase brief header is not n/5')
  assert.doesNotMatch(commAll, /\d\/6/u, 'a six-step count survived in the communication reference')
})

test('the Lead persona points at the kickoff briefing without breaking the resident budget', () => {
  const lead = read(LEAD)
  assert.match(lead, /开场交底/u, 'Lead persona does not point at the kickoff briefing')
})

test('stress_test route step wording uses finalize-or-stop / 继续定案/停 instead of adopt-or-stop / 采纳/停', () => {
  const start = read(START)
  const comm = read(COMM)
  const commEn = read(COMM_EN)
  assert.ok(start.includes('finalize-or-stop'), 'start/SKILL.md must say finalize-or-stop for stress_test')
  assert.ok(!start.includes('adopt-or-stop'), 'start/SKILL.md must not conflate stress_test finalize route with adopt-or-stop')
  assert.ok(comm.includes('继续定案/停'), 'COMMUNICATION.md must say 继续定案/停 for stress_test Chinese briefing')
  assert.ok(!comm.includes('只有"采纳/停"'), 'COMMUNICATION.md must not say 只有"采纳/停"')
  assert.ok(commEn.includes('finalize-or-stop'), 'COMMUNICATION-EN.md must say finalize-or-stop for stress_test English briefing')
  assert.ok(!commEn.includes('adopt-or-stop'), 'COMMUNICATION-EN.md must not say adopt-or-stop')
})

test('the start skill inspects manifest readability signals uniformly and discloses them in Step 4 before the H0 card', () => {
  const start = read(START)
  const step1 = start.slice(start.indexOf('1. **Read material**'), start.indexOf('1b. **Create the run goal'))
  const step4 = start.slice(start.indexOf('4. **Kickoff briefing**'), start.indexOf('5. **On confirm'))
  assert.ok(step1.length > 0 && step4.length > 0, 'start skill must keep Step 1 and Step 4 boundaries')
  for (const field of ['summary.rawOnly', 'files[].signals', 'files[].notices', 'warnings', 'bpTruncated', 'omittedFromBp']) {
    assert.ok(step1.includes(field), `Step 1 must inspect manifest field ${field} for both single-file and folder intake`)
  }
  assert.match(step1, /single-file.*folder|both/iu, 'Step 1 must apply the readability check to both single-file ingest and folder inbox')
  assert.match(step1, /extracted\/\*\.md/u, 'Step 1 must instruct reading omitted extracted/*.md directly when truncated')
  assert.match(step1, /never claim.*full|do not claim.*complete/iu, 'Step 1 must forbid claiming a full read on blind-spot/truncated/raw_only files')
  assert.match(step4, /readability receipt|读取回执/iu, 'Step 4 must require a plain-language readability receipt before the H0 card')
  assert.match(step4, /clean|完整读取/iu, 'Step 4 must include a positive clean-read confirmation when there are zero blind spots')
})
