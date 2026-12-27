import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { RESIDENT_SURFACE_BUDGETS, surfaceOf } from '../../tools/evidence/surface.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { checkAssessment } from '../../packages/bizsim-pack/src/lib/gates/assessment.ts'
import { checkBasis } from '../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { checkSources } from '../../packages/bizsim-pack/src/lib/gates/sources.ts'
import { checkPev } from '../../packages/bizsim-pack/src/lib/gates/pev.ts'

const sha256File = (filePath: string): string => crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const preset = (role: string): string => fs.readFileSync(path.join(root, `packages/bizsim-pack/presets/${role}/preset.patch.yml`), 'utf8')

test('only the Lead has the web tool face', () => {
  assert.doesNotMatch(preset('analyst'), /dsh-tool-web/, 'analyst must request research through the Lead')
  assert.doesNotMatch(preset('critic'), /dsh-tool-web/, 'critic must request research through the Lead')
  assert.match(preset('lead'), /dsh-tool-web/, 'the Lead owns the approved batch')
})

test('the Basis authorization is an independent root-Lead Ask', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/basis/SKILL.md'), 'utf8')
  const authorize = skill.slice(skill.indexOf('Authorize the material basis'))
  assert.match(authorize, /ask_user_question/, 'authorization must be one independent native Ask')
  assert.match(authorize, /digest/i, 'the Ask must show the current Basis digest')
  assert.match(authorize, /material summary|材料摘要/i, 'the Ask must show a material summary')
  assert.match(authorize, /pending|timed out|timeout|未答|超时/i, 'a pending or timed-out answer writes no row')
  assert.doesNotMatch(skill, /H0 card|与 H0 合并|merge.*H0/i)
})

test('every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback', () => {
  const templatesRun = path.join(root, 'packages/bizsim-pack/scaffold/templates/run')
  const shipped = (rel: string): boolean => fs.existsSync(path.join(templatesRun, rel))
  const REFERENCE = /reference\/[A-Za-z0-9_./-]+/g

  // Every shipped model-visible surface that names a `reference/...` file.
  const surfaces: Array<{ where: string; text: string; preCase: boolean }> = []
  for (const role of ['lead', 'analyst', 'critic', 'panelist', 'validator']) {
    surfaces.push({ where: `presets/${role}/preset.patch.yml`, text: preset(role), preCase: role === 'lead' })
  }
  const presetsDir = path.join(root, 'packages/bizsim-pack/presets')
  for (const role of fs.readdirSync(presetsDir)) {
    const skillsDir = path.join(presetsDir, role, 'skills')
    if (!fs.existsSync(skillsDir)) continue
    for (const skill of fs.readdirSync(skillsDir)) {
      const file = path.join(skillsDir, skill, 'SKILL.md')
      if (fs.existsSync(file)) surfaces.push({ where: `presets/${role}/skills/${skill}/SKILL.md`, text: fs.readFileSync(file, 'utf8'), preCase: false })
    }
  }
  for (const name of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
    surfaces.push({ where: `scaffold/${name}`, text: fs.readFileSync(path.join(root, 'packages/bizsim-pack/scaffold', name), 'utf8'), preCase: false })
  }

  for (const surface of surfaces) {
    for (const line of surface.text.split('\n')) {
      for (const ref of line.match(REFERENCE) ?? []) {
        // The file must ship in the run templates `bsim init` copies into every case.
        assert.ok(shipped(ref), `${surface.where} names ${ref}, which is not shipped under scaffold/templates/run`)
        if (surface.preCase) {
          // H0 runs before any case exists: the same line must declare the
          // pointer as the run's file and name the pre-case fallback.
          assert.match(line, /建案后/, `${surface.where} must declare ${ref} as the run's file for after the case exists`)
          assert.match(line, /H0|start/, `${surface.where} must name the pre-case fallback for ${ref}`)
        }
      }
    }
  }
})

test('the start skill asks for missing BP material instead of scanning the filesystem', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  // The missing-material branch (BUG-326): a manifest BP whose body files are
  // absent must name what is missing, ask the human for the files or explicit
  // paths (free-text input), and forbid scanning the host tree.
  assert.match(skill, /manifest/i, 'the start skill needs the missing-manifest trigger')
  assert.match(skill, /list (exactly )?what\s+is\s+missing|lists?\s+what\s+is\s+missing/i, 'the branch must name the missing items')
  assert.match(skill, /ask the human to attach the files or paste explicit paths|ask the human for the files or (explicit )?paths/i)
  assert.match(skill, /never scan the host tree|do not (search|scan) the (filesystem|host tree)/i)
})

test('the Lead injects the case compass and keeps the custom skill root', () => {
  const lead = preset('lead')
  assert.match(lead, /instructionFileCandidates:/)
  assert.match(lead, /- CURRENT\.md/)
  assert.match(lead, /- AGENTS\.md/)
  assert.match(lead, /includeDefaultRoots: false/)
  assert.match(lead, /bundledSkillDir:/)
  assert.doesNotMatch(lead, /customSkillDirs:/)
  assert.match(lead, /tool-skill/)
})

test('every skill frontmatter description is valid plain YAML', () => {
  const presets = path.join(root, 'packages/bizsim-pack/presets')
  const skillFiles = []
  for (const role of fs.readdirSync(presets)) {
    const skills = path.join(presets, role, 'skills')
    if (!fs.existsSync(skills)) continue
    for (const skill of fs.readdirSync(skills)) {
      const file = path.join(skills, skill, 'SKILL.md')
      if (fs.existsSync(file)) skillFiles.push(file)
    }
  }
  assert.ok(skillFiles.length >= 10, 'expected every preset skill file')
  for (const file of skillFiles) {
    const text = fs.readFileSync(file, 'utf8')
    const match = text.match(/^description:\s*(.+)$/m)
    const desc = match?.[1]
    assert.ok(desc !== undefined, `${file} has no description`)
    // An unquoted `: ` in a plain scalar makes YAML read a second mapping and
    // the filesystem provider silently drops the whole skill from the catalog.
    assert.equal(desc.includes(': '), false, `${file} description has an unquoted colon`)
    assert.match(desc, /^Use /, `${file} description must start with "Use "`)
  }
})

test('every preset bundledSkillDir resolves to a real skill root', () => {
  const presets = path.join(root, 'packages/bizsim-pack/presets')
  for (const role of fs.readdirSync(presets)) {
    const file = path.join(presets, role, 'preset.patch.yml')
    if (!fs.existsSync(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    assert.match(text, /includeDefaultRoots: false/, `${role} must keep the default roots closed`)
    const match = text.match(/bundledSkillDir:\s*!!js\s+"([^"]+)"/)
    const expr = match?.[1]
    assert.ok(expr !== undefined, `${role} has no bundledSkillDir !!js expression`)

    // The expression is anchored at the profile root, not at the patch file:
    // the bundle layer mounts at <profile>/ and the pack installs under
    // <profile>/node_modules/. A package rename must update both sides.
    const packName = (JSON.parse(fs.readFileSync(path.join(root, 'packages/bizsim-pack/package.json'), 'utf8')) as { name: string }).name
    assert.ok(expr.includes(`node_modules/${packName}/`), `${role} skill root must sit under node_modules/${packName}`)

    // Simulate an installed profile: the pack sits at node_modules/dsh-bizsim-pack.
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-catalog-${role}-`))
    try {
      const installed = path.join(profile, 'node_modules/dsh-bizsim-pack')
      const skills = path.join(presets, role, 'skills')
      fs.cpSync(skills, path.join(installed, 'presets', role, 'skills'), { recursive: true })
      const baseUrl = pathToFileURL(path.join(profile, 'cordis.patch.yml')).href
      const resolveDir = vm.runInThisContext(`(function(baseUrl) { return (${expr}); })`) as (url: string) => string
      const resolved = resolveDir(baseUrl)
      assert.equal(path.basename(path.dirname(resolved)), role, `${role} resolved to ${resolved}`)
      assert.ok(fs.statSync(resolved).isDirectory(), `${role} bundled root is missing: ${resolved}`)
      const found = fs.readdirSync(resolved).filter(name => fs.existsSync(path.join(resolved, name, 'SKILL.md')))
      assert.ok(found.length > 0, `${role} bundled root has no SKILL.md`)
    } finally {
      fs.rmSync(profile, { recursive: true, force: true })
    }
  }
})

test('the Lead mounts four fixed role tools and no team rows', () => {
  const bundle = fs.readFileSync(path.join(root, 'packages/bizsim-pack/cordis.patch.yml'), 'utf8')
  assert.doesNotMatch(bundle, /id: agent-team/)
  assert.doesNotMatch(bundle, /id: tool-agent-team/)
  const lead = preset('lead')
  for (const role of ['analyst', 'critic', 'panelist', 'validator']) {
    assert.match(
      lead,
      new RegExp(`id: tool-subagent-${role}[\\s\\S]*?toolName: ${role}[\\s\\S]*?agentPreset: ${role}`),
      `the Lead must mount a fixed ${role} tool`,
    )
  }
  assert.doesNotMatch(lead, /allowedAgentPresets/, 'no model-selected preset fallback')
  assert.doesNotMatch(lead, /^\s*- id: tool-subagent\s*$/m, 'no generic subagent tool')
  assert.match(
    lead,
    /id: tool-subagent-control[\s\S]*?name: '@deepseek-ai\/dsh-tool-subagent-control'[\s\S]*?config:\n\s+interrupt: false/,
    'the Lead must mount tool-subagent-control with interrupt: false (DSH 0.2.2 main entry provides send_message, list_agents, wait_agent)',
  )
  assert.doesNotMatch(lead, /tool-subagent-list-agents|\/list-agents/, 'removed DSH 0.2.1 /list-agents subpath must not appear')
  assert.doesNotMatch(lead, /spawn_teammate/, 'the Lead prompt must not name a team tool')
})

test('every shipped brief carrier covers v9 and later', () => {
  const pack = path.join(root, 'packages/bizsim-pack')
  const walk = (dir: string): string[] => {
    const out: string[] = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) out.push(...walk(file))
      else if (/\.(md|ya?ml)$/.test(entry.name)) out.push(file)
    }
    return out
  }
  const carriers = [
    ...walk(path.join(pack, 'presets')),
    ...walk(path.join(pack, 'scaffold')),
  ]
  // The structure gate starts requiring DECISION.json at v9; an equality here
  // silently skips the brief workflow for a later schema. Scan every shipped
  // carrier, not just the two that happened to regress.
  for (const file of carriers) {
    assert.doesNotMatch(
      fs.readFileSync(file, 'utf8'),
      /run_schema_version\s*:\s*\d+\b/,
      `${path.relative(root, file)} pins the brief workflow to one schema`,
    )
  }
  assert.ok(
    carriers.some(file => /run_schema_version\s*>=\s*9|v9\+/.test(fs.readFileSync(file, 'utf8'))),
    'no shipped carrier states the v9+ brief workflow',
  )
  const bad = 'For a v9 case (`run_schema_version: 9`)'
  assert.throws(() =>{  assert.doesNotMatch(bad, /run_schema_version\s*:\s*\d+\b/) })
})

test('the candidate and deliver skills carry the set/retry/H2 contract', () => {
  const candidate = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md'), 'utf8')
  assert.match(candidate, /--candidates/, 'H1 confirmation records the complete set in one answer')
  assert.match(candidate, /unchanged comparison set|不变集合|原完整集合|exactly the same ids/, 'retry reconfirmation must keep membership unchanged')
  assert.match(candidate, /two retries|两次重试|两次 retry/, 'the per-candidate cap is stated')
  const deliver = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md'), 'utf8')
  assert.match(deliver, /validated/, 'candidate-route H2 is recorded only at validated')
  assert.match(deliver, /terminal-blocked|人工复核|另建新 case|new case/, 'exhaustion hands off to human review or a new case')
})

test('the simulate skill names the four PANEL.md sections', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md'), 'utf8')
  for (const heading of ['## Consensus', '## Dissent', '## Conditions', '## Unanswered']) {
    assert.match(skill, new RegExp(heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `simulate must name ${heading}`)
  }
})

test('presets define localized descriptions and avoid exposing internal worker presets without clear framing', () => {
  const expectedOrders = { lead: 0, analyst: 91, critic: 92, panelist: 93, validator: 94 }
  const jargon = /\b(?:PLAN|VALIDATE|PEV)\b|\b(?:lens|kill criteria|hooks|verdict)\b|work\s*文件/
  for (const [role, expectedOrder] of Object.entries(expectedOrders)) {
    const raw = preset(role)
    const orderMatch = raw.match(/^\s{8}order:\s*(\d+)\s*$/m)
    assert.ok(orderMatch, `${role} preset must declare explicit order under config`)
    assert.equal(Number(orderMatch[1]), expectedOrder, `${role} order must avoid DSH built-in 1..4 interleaving`)

    const descMatch = raw.match(/^\s{8}description:\s*(.+)\s*$/m)
    const rawDesc = descMatch?.[1]
    assert.ok(rawDesc !== undefined, `${role} preset must declare a user-facing description`)
    const desc = rawDesc.trim().replace(/^"(.*)"$/, '$1')
    assert.match(desc, /[A-Za-z]{3,}/, `${role} description must include English copy for non-ZH UIs`)
    assert.match(desc, /\p{Script=Han}/u, `${role} description must include Chinese copy for ZH UIs`)
    assert.doesNotMatch(desc, jargon, `${role} description must avoid internal workflow jargon`)
    if (role !== 'lead') {
      assert.match(desc, /Internal subagent/, `${role} description must mark internal subagent scope in English`)
      assert.match(desc, /内部子代理/, `${role} description must mark internal subagent scope in Chinese`)
    }
  }
})

test('assembled resident prompt surface stays within lead, total patch, and skill catalog byte ceilings', () => {
  const { sizes } = surfaceOf({ packRoot: path.join(root, 'packages/bizsim-pack') })
  const leadSize = (sizes.presets as Record<string, { patchBytes: number } | undefined>).lead
  assert.ok(leadSize, 'surface sizes must include lead preset')
  assert.ok(
    leadSize.patchBytes <= RESIDENT_SURFACE_BUDGETS.leadPatchBytes,
    `lead preset patchBytes (${leadSize.patchBytes}) exceeds resident budget ${RESIDENT_SURFACE_BUDGETS.leadPatchBytes}`,
  )
  assert.ok(
    sizes.totals.patchBytes <= RESIDENT_SURFACE_BUDGETS.totalPatchBytes,
    `total preset patchBytes (${sizes.totals.patchBytes}) exceeds resident budget ${RESIDENT_SURFACE_BUDGETS.totalPatchBytes}`,
  )
  assert.ok(
    sizes.totals.skillCatalogBytes <= RESIDENT_SURFACE_BUDGETS.skillCatalogBytes,
    `total skillCatalogBytes (${sizes.totals.skillCatalogBytes}) exceeds resident budget ${RESIDENT_SURFACE_BUDGETS.skillCatalogBytes}`,
  )
})

test('lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces', () => {
  const simulateSkill = fs.readFileSync(
    path.join(root, 'packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md'),
    'utf8',
  )
  const ops = fs.readFileSync(
    path.join(root, 'packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-HITL.md'),
    'utf8',
  )
  const targets: readonly (readonly [string, string])[] = [['simulate/SKILL.md', simulateSkill], ['OPERATIONS-HITL.md', ops]]
  for (const [label, text] of targets) {
    assert.match(text, /send_message.*one-way|one-way.*send_message|Lead-only.*send_message|children lack.*send_message/i, `${label} must clarify send_message is Lead-only/one-way`)
    assert.match(text, /sleep/i, `${label} must forbid bash sleep polling`)
    assert.match(text, /(lack|no).*bash|without.*shell|no shell/i, `${label} must state children lack bash shell`)
  }
  assert.match(simulateSkill, /route[\s\S]*VALIDATE|validator.*fix|ask.*validator/i)
})

test('the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout', () => {
  const lead = preset('lead')
  const row = lead.match(/- id: tool-ask-user\n[\s\S]*?timeout: ([^\n]+)/)
  const rawTimeout = row?.[1]?.trim()
  assert.ok(rawTimeout !== undefined, 'the Lead must configure tool-ask-user with a timeout row')
  const timeout = Number(rawTimeout)
  assert.ok(Number.isInteger(timeout) && timeout > 0, `the ask budget must be a finite positive budget, got ${rawTimeout}`)
  assert.match(lead, /mode: timed/, 'the ask tool must run in timed mode')
  assert.match(lead, /Ask 一律不传 `timeout`/, 'the persona must forbid per-call timeouts on asks')
  const start = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  assert.match(start, /Never pass `timeout` to `ask_user_question`/, 'the H0 skill must forbid per-call timeouts on asks')
})

test('candidate skill orders candidate_selection decide at reviewed before advance to candidates', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md'), 'utf8')
  const route = skill.slice(skill.indexOf('## Route'))
  const decideIdx = route.indexOf('candidate_selection')
  const advanceIdx = route.indexOf('advance <run> --to candidates')
  assert.ok(decideIdx !== -1 && advanceIdx !== -1, 'Route must mention both candidate_selection and advance --to candidates')
  assert.ok(decideIdx < advanceIdx, 'Route must record candidate_selection decide at reviewed before advance --to candidates')
})

test('PEV-C templates pev-validate skill and candidate skill align comparison_round and Execution Readiness Summary', () => {
  const candidate = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md'), 'utf8')
  assert.match(candidate, /Execution Readiness Summary\b/, 'candidate SKILL.md must use exact ## Execution Readiness Summary heading')
  const pevcPlan = fs.readFileSync(path.join(root, 'packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md'), 'utf8')
  const pevcValidate = fs.readFileSync(path.join(root, 'packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md'), 'utf8')
  const pevValidateSkill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md'), 'utf8')
  assert.match(pevcPlan, /^-\s*comparison_round:\s*</m, 'PEV-C PLAN.template.md must declare comparison_round header')
  assert.match(pevcValidate, /^-\s*comparison_round:\s*</m, 'PEV-C VALIDATE.template.md must declare comparison_round header')
  assert.match(pevValidateSkill, /comparison_round/, 'pev-validate SKILL.md must carry comparison_round forward into VALIDATE.md')
})

test('every worker preset declares instructionFileCandidates with AGENTS.md and CURRENT.md and panelist drops padding quotas', () => {
  for (const role of ['analyst', 'critic', 'panelist', 'validator']) {
    const raw = preset(role)
    assert.match(
      raw,
      /instructionFileCandidates:\s*\[AGENTS\.md,\s*CURRENT\.md\]/,
      `${role} preset must declare instructionFileCandidates: [AGENTS.md, CURRENT.md]`,
    )
  }
  const panelistPreset = preset('panelist')
  const panelistSkill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/panelist/skills/panel-review/SKILL.md'), 'utf8')
  assert.doesNotMatch(panelistPreset, /top_strengths（3）|top_risks（3）|must_answer（3）|kill_criteria（2）/)
  assert.match(panelistPreset, /各最多 3 条/)
  assert.match(panelistSkill, /at most 3 decision-impacting items/i)
  assert.match(panelistSkill, /no padding quota/i)
})

test('the start skill allows Stop / 补充材料 Recommended on unusable material and states the slug naming rule', () => {
  const start = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  assert.match(start, /Confirm option \(recommended first\)/i)
  assert.match(start, /Stop \/ 补充材料 `\(Recommended\)`/)
  assert.match(start, /slug names the decision object/i)
})

test('deliver skill requires explicit candidate flag for multi-member comparison sets and drops missing step 2b ref', () => {
  const deliver = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md'), 'utf8')
  assert.doesNotMatch(deliver, /step\s+2b\b/i, 'deliver SKILL.md must not cite missing step 2b')
  assert.doesNotMatch(deliver, /without a second `--candidate`/i, 'deliver SKILL.md must not advise omitting --candidate on multi-member sets')
  assert.match(deliver, /--candidate <id>/, 'deliver SKILL.md must document passing --candidate <id> for multi-member comparison sets')
})

test('synthesize skill specifies exact assessment DECISIONS columns required by checkAssessment', () => {
  const synth = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md'), 'utf8')
  for (const col of ['d-id', 'basis_refs', 'evidence_refs', 'plan_effect']) {
    assert.ok(synth.includes(col), `synthesize/SKILL.md must specify exact column ${col}`)
  }
  assert.doesNotMatch(synth, /\bbasis refs\b|\bevidence refs\b|\bplan effect\b/)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-synth-skill-'))
  try {
    const bp = path.join(tmp, 'bp.md')
    fs.writeFileSync(bp, '# BP\nRevenue 100 EUR.\n', 'utf8')
    const runDir = path.join(tmp, 'w/runs/case-synth')
    initRun({ runDir, bpPath: bp, runType: 'decision_review', language: 'en', question: 'Q?' })
    const bpSha = sha256File(path.join(runDir, 'input/BP.md'))
    fs.writeFileSync(
      path.join(runDir, 'basis/sources.json'),
      JSON.stringify({
        schema: 1,
        sources: [{ source_id: 'SRC-1', kind: 'bp', locator: 'input/BP.md', owner: 'user', sha256: bpSha, readiness: 'evidence_ready', sensitivity: 'internal' }],
      }, null, 2),
      'utf8',
    )
    fs.writeFileSync(
      path.join(runDir, 'assessment/ASSESSMENT.md'),
      '# Assessment\n\n## Core conclusion\n\nGo (D-001).\n\n## Key judgments\n\nD-001.\n\n## Risks\n\n- market\n\n## Human decisions needed\n\n- H1\n\n## Decision-brief boundary\n\n- pending\n',
      'utf8',
    )
    fs.writeFileSync(
      path.join(runDir, 'assessment/DECISIONS.md'),
      '# Decisions\n\n| d-id | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |\n|---|---|---|---|---|---|---|---|---|\n| D-001 | Demand holds | B-001 | SRC-1 | high | high | accepted | human:a | go |\n',
      'utf8',
    )
    const res = checkAssessment(runDir)
    assert.equal(res.ok, true, `expected checkAssessment pass: ${JSON.stringify(res.errors)}`)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('basis skill specifies frame_ref column in Basis Items and source_id in Sources matching checkBasis and checkSources', () => {
  const basisSkill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/basis/SKILL.md'), 'utf8')
  const schemaBlock = basisSkill.match(/```text\n([\s\S]*?)```/)?.[1] ?? ''
  assert.match(schemaBlock, /\bframe_ref\b/, 'basis/SKILL.md ## Basis Items schema block must include frame_ref')
  assert.match(basisSkill, /source_id/, 'basis/SKILL.md ## Sources rule must specify source_id')

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-basis-skill-'))
  try {
    const bp = path.join(tmp, 'bp.md')
    fs.writeFileSync(bp, '# BP\nRevenue 100 EUR.\n', 'utf8')
    const runDir = path.join(tmp, 'w/runs/case-basis')
    initRun({ runDir, bpPath: bp, runType: 'decision_review', language: 'en', question: 'Q?' })
    const bpSha = sha256File(path.join(runDir, 'input/BP.md'))
    const sources = [
      { source_id: 'SRC-1', kind: 'bp', locator: 'input/BP.md', owner: 'user', sha256: bpSha, readiness: 'evidence_ready', sensitivity: 'internal' },
    ]
    fs.writeFileSync(
      path.join(runDir, 'basis/BASIS.md'),
      `# Basis\n\n## Readiness Summary\n\n| readiness_class | basis_refs | safe_summary | route_or_revisit |\n|---|---|---|---|\n| core | B-001 | 100 EUR baseline | none |\n\n## Basis Items\n\n| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | frame_ref | route_or_revisit |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n| B-001 | bp_number | SRC-1 | fact | 100 | EUR | annual | decision_critical | base | usable | high | | none |\n\n## Sources\n\n| source_id | kind | locator | owner | sha256 | readiness | sensitivity |\n|---|---|---|---|---|---|---|\n| SRC-1 | bp | input/BP.md | user | ${bpSha} | evidence_ready | internal |\n\n## Coverage\n\n| item | requirement | state | route |\n|---|---|---|---|\n| rev | required | available | |\n`,
      'utf8',
    )
    fs.writeFileSync(
      path.join(runDir, 'basis/basis.json'),
      JSON.stringify({ items: [{ basis_id: 'B-001', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'fact', value: 100, unit: 'EUR', time_scope: 'annual', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'high', frame_ref: '', route_or_revisit: 'none' }] }, null, 2),
      'utf8',
    )
    fs.writeFileSync(path.join(runDir, 'basis/sources.json'), JSON.stringify({ schema: 1, sources }, null, 2), 'utf8')
    assert.equal(checkBasis(runDir).ok, true, `expected checkBasis pass: ${JSON.stringify(checkBasis(runDir).errors)}`)
    assert.equal(checkSources(runDir).ok, true, `expected checkSources pass: ${JSON.stringify(checkSources(runDir).errors)}`)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('PEV-C VALIDATE template pev-validate skill and validator preset include PLAN.md reference accepted by checkPev', () => {
  const valTplPath = path.join(root, 'packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md')
  const valTpl = fs.readFileSync(valTplPath, 'utf8')
  const pevSkill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md'), 'utf8')
  const validatorPatch = preset('validator')
  assert.match(valTpl, /PLAN\.md/, 'PEV-C VALIDATE.template.md must reference PLAN.md')
  assert.match(pevSkill, /VALIDATE\.md[\s\S]*PLAN\.md/m, 'pev-validate/SKILL.md must require PLAN.md in VALIDATE.md')
  assert.match(validatorPatch, /source_set[^\n]*PLAN\.md/i, 'validator preset must remind including PLAN.md in PEV-C VALIDATE.md')

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pevc-tpl-'))
  try {
    const bp = path.join(tmp, 'bp.md')
    fs.writeFileSync(bp, '# BP\nRevenue 100 EUR.\n', 'utf8')
    const runDir = path.join(tmp, 'w/runs/case-pevc')
    initRun({ runDir, bpPath: bp, runType: 'decision_review', language: 'en', question: 'Q?' })
    const stPath = path.join(runDir, 'state.json')
    const st = JSON.parse(fs.readFileSync(stPath, 'utf8')) as {
      phase: string
      active_candidate: string | null
      basis_digest: string
      iteration: number
    }
    st.phase = 'candidates'
    st.active_candidate = 'C1'
    st.basis_digest = 'b'.repeat(64)
    fs.writeFileSync(stPath, JSON.stringify(st, null, 2), 'utf8')
    fs.mkdirSync(path.join(runDir, 'pev/a/iter-1'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'pev/a/iter-1/PLAN.md'),
      `# PEV-A PLAN\n\n- source_iteration: ${st.iteration}\n- source_basis_digest: ${st.basis_digest}\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-001 | c | e | p |\n`,
      'utf8',
    )
    fs.writeFileSync(path.join(runDir, 'pev/a/iter-1/EXECUTE.md'), '# Exec\n\n- ok\n', 'utf8')
    fs.writeFileSync(
      path.join(runDir, 'pev/a/iter-1/VALIDATE.md'),
      `# VALIDATE\n\n- source_iteration: ${st.iteration}\n- source_basis_digest: ${st.basis_digest}\n- validated_by: validator\n\nvalidation_verdict: pass\n\n## Hook results\n\n| hook_id | result | evidence |\n|---|---|---|\n| H-001 | pass | basis/basis.json B-001 = 100 EUR |\n\n## Findings\n\n| finding_id | severity | basis_refs | required_action |\n|---|---|---|---|\n`,
      'utf8',
    )
    fs.writeFileSync(path.join(runDir, 'pev/a/iter-1/DISPOSITION.md'), '# Disp\n\n## Next\n\ndone\n', 'utf8')
    fs.mkdirSync(path.join(runDir, 'candidates/C1/pev/c/iter-1'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'candidates/C1/PLAN.md'),
      `# Plan\n\n- source_iteration: ${st.iteration}\n- source_basis_digest: ${st.basis_digest}\n`,
      'utf8',
    )
    const planSha = sha256File(path.join(runDir, 'candidates/C1/PLAN.md'))
    fs.writeFileSync(
      path.join(runDir, 'candidates/C1/pev/c/iter-1/PLAN.md'),
      `# PEV-C PLAN\n\n- source_iteration: ${st.iteration}\n- plan_digest: ${planSha}\n- comparison_round: 1\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-001 | c | e | p |\n`,
      'utf8',
    )
    fs.writeFileSync(path.join(runDir, 'candidates/C1/pev/c/iter-1/EXECUTE.md'), '# Exec\n\n- ok\n', 'utf8')
    const filled = valTpl
      .replaceAll('<candidate-id>', 'C1')
      .replaceAll('<n>', String(st.iteration))
      .replace('<64-hex>', planSha)
      .replace('pass | fail', 'pass')
      .replace('| H-001 |  |  |', '| H-001 | pass | candidates/C1/PLAN.md verified via bsim |')
    fs.writeFileSync(path.join(runDir, 'candidates/C1/pev/c/iter-1/VALIDATE.md'), filled, 'utf8')
    fs.writeFileSync(path.join(runDir, 'candidates/C1/pev/c/iter-1/DISPOSITION.md'), '# Disp\n\n## Next\n\ndone\n', 'utf8')
    const res = checkPev(runDir)
    assert.equal(res.ok, true, `expected checkPev pass: ${JSON.stringify(res.errors)}`)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
