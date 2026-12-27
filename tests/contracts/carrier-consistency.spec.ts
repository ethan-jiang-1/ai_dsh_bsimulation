import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { init } from '../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { statusOf } from '../../packages/bizsim-pack/scripts/bsim/args.ts'
import { deriveCompass, nextAction } from '../../packages/bizsim-pack/src/lib/navigation.ts'
import { PHASES, TRANSITIONS, readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { BP } from '../helpers/paths.ts'
import { V9_FINAL_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/final.ts'
import { TABLES } from '../../packages/bizsim-pack/src/lib/gates/plan.ts'
import { FRAME_SECTIONS, FRAME_TABLES, FRAME_POSTURE_SECTION } from '../../packages/bizsim-pack/src/lib/gates/frame.ts'
import { PANEL_REPORTS } from '../../packages/bizsim-pack/src/lib/gates/panel.ts'
import { REQUIRED_COLUMNS, BASIS_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { GATES } from '../../packages/bizsim-pack/src/lib/check.ts'
import { COMMANDS } from '../../packages/bizsim-pack/scripts/bsim/cli.mjs'
import { BIZSIM_CASE_ENTRY_TOOL_NAME, BIZSIM_TYPED_TOOL_NAMES } from '../../packages/bizsim-pack/src/host/typed-tools.ts'
import { PROTECTED_WRITE_FILES, caseCliVerdict } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { parseDocument, findSection } from '../../packages/bizsim-pack/src/lib/document.ts'

/**
 * A machine-derived cross-carrier contract: the shipped Lead skills must name an
 * `advance --to <phase>` for every phase the state model can reach, every
 * scaffolded template must declare the exact sections its gate requires, all 5
 * presets enforce role tool isolation, and all 11 skills + scaffold manuals
 * reference only real registered CLI commands and gates. No per-bug regex here —
 * every constant is imported from its gate/state/CLI owner.
 */
const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const PRESETS_DIR = path.join(ROOT, 'packages/bizsim-pack/presets')
const LEAD_SKILLS = path.join(PRESETS_DIR, 'lead/skills')
const SCAFFOLD_DIR = path.join(ROOT, 'packages/bizsim-pack/scaffold')
const REGISTERED_COMMANDS = new Set([...Object.keys(COMMANDS as Record<string, unknown>), 'help'])
const REGISTERED_GATES = new Set(GATES)
const WORKER_ROLES = ['analyst', 'critic', 'panelist', 'validator']
const FORBIDDEN_WORKER_TOOLS = [
  'dsh-tool-bash',
  'dsh-tool-web',
  'dsh-tool-ask-user',
  'dsh-tool-present',
  'dsh-tool-goal',
  'dsh-tool-subagent',
  'dsh-tool-subagent-control',
]
const REPO_LEAK_RE = new RegExp(
  [
    String.raw`\b(?:openspec\/|_backlog\/|vendor\/dsh\b|checks\/gates\/|packages\/bizsim-pack\/)`,
    String.raw`\b(?:R-\d{3}|T-\d{3}|BUG-\d+|D\d{2,3})\b`,
    String.raw`\bcheck\.mjs\b`,
    String.raw`\.\/bin\/bsim\s+init\b`,
    String.raw`\bcomparisonSet\s*\(`,
    String.raw`\bthe decision-brief spec\b`,
  ].join('|'),
  'g',
)

function walkMarkdown(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkMarkdown(abs))
    else if (entry.name.endsWith('.md')) out.push(abs)
  }
  return out.sort()
}

function findForbiddenWorkerTools(text: string): string[] {
  return FORBIDDEN_WORKER_TOOLS.filter(tool => new RegExp(`@deepseek-ai/${tool}(?![a-z0-9-])`).exec(text) !== null)
}

function extractGates(text: string): string[] {
  const gates: string[] = []
  for (const match of text.matchAll(/--gate(?:\s+|=)(?:<([^>]+)>|`([^`]+)`|([A-Za-z][A-Za-z0-9_./-]*))/g)) {
    const isPlaceholderGroup = match[1] !== undefined
    const raw = match[1] ?? match[2] ?? match[3] ?? ''
    for (const token of raw.split('|')) {
      const clean = token.trim()
      if (!clean) continue
      if (isPlaceholderGroup && (clean === 'gate' || clean === 'name')) continue
      gates.push(clean)
    }
  }
  return [...new Set(gates)]
}

interface CarrierAuditResult {
  badCommands: string[]
  badGates: string[]
  disallowedCli: string[]
  repoLeaks: string[]
}

function auditCarrierText(text: string, { allowCli = true }: { allowCli?: boolean } = {}): CarrierAuditResult {
  const cmds = [...new Set([...text.matchAll(/(?:\.\/bin\/|\bbin\\|\b)(?:bsim\.cmd|bsim)\s+([A-Za-z][A-Za-z0-9_.-]*)/g)]
    .map(m => m[1] ?? '').filter(Boolean))]
  const badCommands = cmds.filter(cmd => !REGISTERED_COMMANDS.has(cmd))
  const disallowedCli = allowCli
    ? []
    : [...new Set([...cmds, ...[...text.matchAll(/\b(?:bsim\.cmd|bsim)\b|scripts\/bsim\/cli\.mjs/g)].map(m => m[0])])]
  const badGates = extractGates(text).filter(gate => !REGISTERED_GATES.has(gate))
  const repoLeaks = [...new Set([...text.matchAll(REPO_LEAK_RE)].map(m => m[0]))]
  return { badCommands, badGates, disallowedCli, repoLeaks }
}

function readShipped(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8')
}

function leadSkillText(): string {
  return fs.readdirSync(LEAD_SKILLS)
    .map(name => fs.readFileSync(path.join(LEAD_SKILLS, name, 'SKILL.md'), 'utf8'))
    .join('\n')
}

function advanceTargets(): Set<string> {
  const targets = new Set<string>()
  for (const match of leadSkillText().matchAll(/\badvance\s+(?:<run>|[^\s]+)\s+--to\s+([a-z_]+)/g)) {
    if (match[1] !== undefined) targets.add(match[1])
  }
  return targets
}

test('every phase reachable from the state model is reachable from a shipped Lead skill', () => {
  const reachable = new Set<string>()
  for (const from of PHASES) {
    for (const to of TRANSITIONS[from] ?? []) reachable.add(to)
  }
  const targets = advanceTargets()
  const missing = [...reachable].filter(phase => !targets.has(phase)).sort()
  assert.deepEqual(missing, [], 'a non-terminal phase has no advance --to in the shipped Lead skills')
})

test('the FINAL template declares the exact v9 sections the final gate requires', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md')
  const doc = parseDocument(text)
  assert.deepEqual(doc.issues, [])
  for (const section of V9_FINAL_SECTIONS) {
    assert.ok(findSection(doc, section), `FINAL.template.md lacks ## ${section}`)
  }
})

test('the candidate plan template declares every plan-gate table and the objective section', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/candidates/CANDIDATE.template.md')
  const doc = parseDocument(text)
  assert.deepEqual(doc.issues, [])
  for (const heading of [...Object.keys(TABLES), 'Objective And Boundary']) {
    assert.ok(findSection(doc, heading), `CANDIDATE.template.md lacks ## ${heading}`)
  }
})

test('the frame template declares every frame-gate section and table', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md')
  const doc = parseDocument(text)
  assert.deepEqual(doc.issues, [])
  for (const heading of [...FRAME_SECTIONS, ...FRAME_TABLES.map(entry => entry.heading), FRAME_POSTURE_SECTION]) {
    assert.ok(findSection(doc, heading), `GOAL.md lacks ## ${heading}`)
  }
})

test('the panel template declares every panel report section', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md')
  const doc = parseDocument(text)
  assert.deepEqual(doc.issues, [])
  for (const report of PANEL_REPORTS) {
    assert.ok(findSection(doc, report), `PANEL.md lacks the ${report} report`)
  }
})

test('the basis skill names every required column and section the basis gate requires', () => {
  const skill = readShipped('packages/bizsim-pack/presets/lead/skills/basis/SKILL.md')
  for (const column of REQUIRED_COLUMNS) {
    assert.match(skill, new RegExp(column.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `basis SKILL.md lacks ${column}`)
  }
  for (const section of BASIS_SECTIONS) {
    assert.match(skill, new RegExp(section.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `basis SKILL.md lacks ${section}`)
  }
})

test('the scaffolded templates and skills parse without grammar issues', () => {
  const docs = [
    ...fs.readdirSync(LEAD_SKILLS).map(name => `packages/bizsim-pack/presets/lead/skills/${name}/SKILL.md`),
    'packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md',
    'packages/bizsim-pack/scaffold/templates/run/candidates/CANDIDATE.template.md',
    'packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md',
    'packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md',
    'packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md',
    'packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md',
  ]
  for (const rel of docs) {
    const issues = parseDocument(readShipped(rel)).issues
    assert.deepEqual(issues, [], `${rel} has grammar issues: ${issues.map(issue => issue.rule).join(', ')}`)
  }
})

test('all five presets enforce worker tool isolation, one-way messaging, and validator EXECUTE isolation', () => {
  const roles = fs.readdirSync(PRESETS_DIR).sort()
  assert.deepEqual(roles, ['analyst', 'critic', 'lead', 'panelist', 'validator'])

  const lead = readShipped('packages/bizsim-pack/presets/lead/preset.patch.yml')
  for (const tool of ['dsh-tool-bash', 'dsh-tool-web', 'dsh-tool-ask-user', 'dsh-tool-present', 'dsh-tool-goal', 'dsh-tool-subagent-control']) {
    assert.match(lead, new RegExp(`@deepseek-ai/${tool}\\b`), `lead preset must mount ${tool}`)
  }

  for (const role of WORKER_ROLES) {
    const raw = readShipped(`packages/bizsim-pack/presets/${role}/preset.patch.yml`)
    assert.match(raw, /@deepseek-ai\/dsh-tool-fs\b/, `${role} must mount dsh-tool-fs`)
    assert.match(raw, /@deepseek-ai\/dsh-tool-skill\b/, `${role} must mount dsh-tool-skill`)
    assert.deepEqual(findForbiddenWorkerTools(raw), [], `${role} must not mount shell/web/HITL/goal/subagent tools`)
  }

  const validatorPreset = readShipped('packages/bizsim-pack/presets/validator/preset.patch.yml')
  const validatorSkill = readShipped('packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md')
  const validatorTargets: readonly (readonly [string, string])[] = [
    ['validator preset', validatorPreset],
    ['pev-validate skill', validatorSkill],
  ]
  for (const [label, text] of validatorTargets) {
    assert.match(text, /VALIDATE\.md/, `${label} must own VALIDATE.md output`)
    assert.match(text, /(?:不可读|Do not read)[^\n]*EXECUTE\.md/i, `${label} must forbid reading EXECUTE.md`)
    assert.match(text, /(?:不改被验证的产物|Do not modify the validated artifact)/i, `${label} must forbid altering validated artifacts`)
  }

  const simulateSkill = readShipped('packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md')
  const ops = readShipped('packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-HITL.md')
  const opsTargets: readonly (readonly [string, string])[] = [
    ['simulate/SKILL.md', simulateSkill],
    ['OPERATIONS-HITL.md', ops],
  ]
  for (const [label, text] of opsTargets) {
    assert.match(text, /send_message.*one-way|one-way.*send_message|Lead-only.*send_message/i, `${label} must declare one-way send_message`)
    assert.match(text, /(?:instead of|without|forbid|no|never|do not|don't)[^\n]*sleep/i, `${label} must forbid bash sleep polling`)
  }

  // Negative falsifier: adding shell or subagent-control to a worker preset must fail.
  assert.deepEqual(
    findForbiddenWorkerTools("name: '@deepseek-ai/dsh-tool-bash'\nname: '@deepseek-ai/dsh-tool-subagent-control'"),
    ['dsh-tool-bash', 'dsh-tool-subagent-control'],
  )
})

test('all twelve skills and shipped scaffold manuals align with registered CLI commands, gates, and stay self-contained', () => {
  const skills = walkMarkdown(PRESETS_DIR).filter(file => path.basename(file) === 'SKILL.md')
  assert.equal(skills.length, 12, `expected 12 shipped skills across 5 presets, found ${skills.length}`)

  for (const file of skills) {
    const rel = path.relative(ROOT, file)
    const isLead = rel.includes('/presets/lead/skills/')
    const audit = auditCarrierText(fs.readFileSync(file, 'utf8'), { allowCli: isLead })
    assert.deepEqual(audit, { badCommands: [], badGates: [], disallowedCli: [], repoLeaks: [] }, `${rel} failed carrier audit`)
  }

  const scaffoldDocs = walkMarkdown(SCAFFOLD_DIR)
  assert.ok(scaffoldDocs.length >= 30, `expected full scaffold markdown set, found ${scaffoldDocs.length}`)
  for (const file of scaffoldDocs) {
    const rel = path.relative(ROOT, file)
    const audit = auditCarrierText(fs.readFileSync(file, 'utf8'), { allowCli: true })
    assert.deepEqual(audit, { badCommands: [], badGates: [], disallowedCli: [], repoLeaks: [] }, `${rel} failed scaffold self-containment audit`)
  }

  // Negative falsifier: unknown gate, truncated/equals/backtick gate, unknown/truncated CLI command,
  // repo leak, or worker CLI invocation must go red.
  assert.deepEqual(auditCarrierText('Run ./bin/bsim check <run> --gate bogus_gate').badGates, ['bogus_gate'])
  assert.deepEqual(auditCarrierText('Run ./bin/bsim check <run> --gate=bogus_gate --gate frame.bad').badGates, ['bogus_gate', 'frame.bad'])
  assert.deepEqual(auditCarrierText('Run ./bin/bsim bogus-cmd <run> && bin\\bsim.cmd check_bad <run>').badCommands, ['bogus-cmd', 'check_bad'])
  assert.deepEqual(auditCarrierText('See openspec/specs/agent/orchestration/spec.md').repoLeaks, ['openspec/'])
  assert.deepEqual(auditCarrierText('Legal IDs: B-01 D-1 D-12 SRC-1 T+1 R&D').repoLeaks, [])
  assert.deepEqual(
    auditCarrierText('Leaks: (R-033) T-006 BUG-12 D89 check.mjs ./bin/bsim init comparisonSet(runDir) the decision-brief spec').repoLeaks,
    ['R-033', 'T-006', 'BUG-12', 'D89', 'check.mjs', './bin/bsim init', 'comparisonSet(', 'the decision-brief spec'],
  )
  assert.ok(auditCarrierText('./bin/bsim status .', { allowCli: false }).disallowedCli.includes('status'))
  assert.ok(auditCarrierText('node "$BSIM_PACK/scripts/bsim/cli.mjs" status .', { allowCli: false }).disallowedCli.includes('scripts/bsim/cli.mjs'))
})

function findPresetYamlLeaks(): string[] {
  const leaks: string[] = []
  for (const role of fs.readdirSync(PRESETS_DIR).sort()) {
    const file = path.join(PRESETS_DIR, role, 'preset.patch.yml')
    if (!fs.existsSync(file)) continue
    const rel = path.relative(ROOT, file)
    const found = [...new Set([...fs.readFileSync(file, 'utf8').matchAll(REPO_LEAK_RE)].map(m => m[0]))]
    if (found.length > 0) leaks.push(`${rel}: ${found.join(', ')}`)
  }
  return leaks
}

function collectLocalStrings(scope: ts.Node): Map<string, ts.Expression> {
  const locals = new Map<string, ts.Expression>()
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      locals.set(node.name.text, node.initializer)
    }
    ts.forEachChild(node, visit)
  }
  visit(scope)
  return locals
}

function collectStringExprFragments(
  expr: ts.Expression,
  locals: ReadonlyMap<string, ts.Expression>,
  seen: ReadonlySet<string> = new Set(),
): string[] {
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr) || ts.isSatisfiesExpression(expr)) {
    return collectStringExprFragments(expr.expression, locals, seen)
  }
  if (ts.isStringLiteralLike(expr)) return [expr.text]
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = collectStringExprFragments(expr.left, locals, seen)
    const right = collectStringExprFragments(expr.right, locals, seen)
    return left.flatMap(l => right.map(r => l + r))
  }
  if (ts.isTemplateExpression(expr)) {
    let acc = [expr.head.text]
    for (const span of expr.templateSpans) {
      const inner = collectStringExprFragments(span.expression, locals, seen)
      const pieces = inner.length > 0 ? inner : ['']
      acc = acc.flatMap(prefix => pieces.map(mid => prefix + mid + span.literal.text))
    }
    return acc
  }
  if (ts.isConditionalExpression(expr)) {
    return [
      ...collectStringExprFragments(expr.whenTrue, locals, seen),
      ...collectStringExprFragments(expr.whenFalse, locals, seen),
    ]
  }
  if (ts.isIdentifier(expr) && locals.has(expr.text) && !seen.has(expr.text)) {
    const nextSeen = new Set(seen)
    nextSeen.add(expr.text)
    const init = locals.get(expr.text)
    return init ? collectStringExprFragments(init, locals, nextSeen) : ['']
  }
  return ['']
}

function findTypedToolDenialLeaks(source: string): string[] {
  const sf = ts.createSourceFile('typed-tools.ts', source, ts.ScriptTarget.Latest, true)
  const locals = collectLocalStrings(sf)
  const hits: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === 'reason') {
      const scope = ts.findAncestor(node, n => ts.isFunctionLike(n)) ?? sf
      const scopeLocals = new Map([...locals, ...collectLocalStrings(scope)])
      for (const text of collectStringExprFragments(node.initializer, scopeLocals)) {
        for (const m of text.matchAll(REPO_LEAK_RE)) hits.push(m[0])
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return [...new Set(hits)]
}

function extractEgressDenyReasons(source: string): string[] {
  const sf = ts.createSourceFile('egress.ts', source, ts.ScriptTarget.Latest, true)
  const moduleLocals = collectLocalStrings(sf)
  const reasons: string[] = []
  const pushExpr = (expr: ts.Expression, scope: ts.Node): void => {
    const scopeLocals = new Map([...moduleLocals, ...collectLocalStrings(scope)])
    reasons.push(...collectStringExprFragments(expr, scopeLocals).filter(Boolean))
  }
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'denyPolicy' && node.arguments[1]) {
      const scope = ts.findAncestor(node, n => ts.isFunctionLike(n)) ?? sf
      pushExpr(node.arguments[1], scope)
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'shellMutationOf') {
      const visitFn = (inner: ts.Node): void => {
        if (ts.isPropertyAssignment(inner) && ts.isIdentifier(inner.name) && inner.name.text === 'reason') {
          pushExpr(inner.initializer, node)
        }
        ts.forEachChild(inner, visitFn)
      }
      visitFn(node)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return reasons
}

const PROSE_STOP_WORDS = new Set([
  'and', 'or', 'then', 'first', 'not', 'to', 'before', 'after', 'when', 'if',
  'is', 'are', 'for', 'on', 'with', 'by', 'instead', 'ask', 'only', 'via',
  'because', 'in', 'of', 'from', 'that', 'this',
])

function expandArgAlternatives(tokens: readonly string[]): string[][] {
  let combos: string[][] = [[]]
  for (const token of tokens) {
    if (/^<[^>]+>$/.test(token)) continue
    const options = token.includes('|') ? token.split('|').filter(Boolean) : [token]
    if (options.length === 0) continue
    combos = combos.flatMap(prefix => options.map(opt => [...prefix, opt])).slice(0, 32)
  }
  return combos
}

function findForbiddenEgressRecommendations(reasons: readonly string[]): string[] {
  const hits: string[] = []
  for (const reason of reasons) {
    for (const match of reason.matchAll(/\bbsim(?:\.mjs)?\s+([^;,.\n\r"')\]}]+)/gi)) {
      const rawTokens = (match[1] ?? '').trim().split(/\s+/)
      const cmdTokens: string[] = []
      for (const tok of rawTokens) {
        if (PROSE_STOP_WORDS.has(tok.toLowerCase())) break
        if (/^(?:--?[a-z][a-z0-9_=-]*|<[^>]+>|[a-z][a-z0-9_|=-]*)$/i.test(tok)) cmdTokens.push(tok)
        else break
      }
      if (cmdTokens.length === 0) continue
      for (const args of expandArgAlternatives(cmdTokens)) {
        if (caseCliVerdict(args) === 'write') hits.push(`bsim ${args.join(' ')} in "${reason}"`)
      }
    }
  }
  return hits
}

function extractTextFenceBlocks(markdown: string): string[] {
  return [...markdown.matchAll(/^[ \t]*(`{3,})[ \t]*text[ \t]*\r?\n([\s\S]*?)^[ \t]*\1[ \t]*$/gim)].map(m => m[2] ?? '')
}

const NON_ASCII_RECOMMENDED_RE = /（Recommended[）)]|\(Recommended）/

test('shipped preset YAML and typed-tool runtime denial reasons contain zero repo-internal symbol leaks', () => {
  assert.deepEqual(findPresetYamlLeaks(), [])
  const typedToolsSrc = readShipped('packages/bizsim-pack/src/host/typed-tools.ts')
  assert.deepEqual(findTypedToolDenialLeaks(typedToolsSrc), [])
  assert.deepEqual(findTypedToolDenialLeaks("return { reason: 'denied (R-014)' }"), ['R-014'])
  assert.deepEqual(findTypedToolDenialLeaks("return { reason: 'denied: ' + '(R-014)' }"), ['R-014'])
  assert.deepEqual(findTypedToolDenialLeaks("const msg = 'denied (R-014)'; return { reason: msg }"), ['R-014'])
  assert.deepEqual(findTypedToolDenialLeaks('return { reason: `denied ${`foo`} (R-014)` }'), ['R-014'])
})

test('OWNERS.md and egress denial messages agree with PROTECTED_WRITE_FILES and caseCliVerdict', () => {
  const owners = readShipped('packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md')
  const ownerViolations: string[] = []
  for (const line of owners.split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())
    const filesCell = cells[0] ?? ''
    const ownerCell = cells[1] ?? ''
    for (const item of PROTECTED_WRITE_FILES) {
      if (filesCell.includes(`\`${item.rel}\``) && /\bLead\b/i.test(ownerCell)) {
        ownerViolations.push(`${item.rel}: OWNERS.md assigns "${ownerCell}"`)
      }
    }
  }
  assert.deepEqual(ownerViolations, [], 'OWNERS.md must not claim direct Lead writes to protected files')

  const egressSrc = readShipped('packages/bizsim-pack/src/hitl/egress.ts')
  const denyReasons = [
    ...PROTECTED_WRITE_FILES.map(item => item.reason),
    ...extractEgressDenyReasons(egressSrc),
  ]
  assert.deepEqual(findForbiddenEgressRecommendations(denyReasons), [])
  assert.ok(findForbiddenEgressRecommendations(extractEgressDenyReasons("denyPolicy('X', 'a; ' + 'run bsim research approve')")).length >= 1)
  assert.ok(findForbiddenEgressRecommendations(extractEgressDenyReasons("function shellMutationOf() { return { code: 'X', reason: 'run bsim decide --type research_approve' } }")).length >= 1)
  assert.ok(findForbiddenEgressRecommendations(['run bsim research plan|approve first']).length >= 1)
  assert.ok(findForbiddenEgressRecommendations(['run bsim decide --type research_approve']).length >= 1)
  assert.ok(findForbiddenEgressRecommendations(['run bsim decide --type=research_approve']).length >= 1)
  assert.ok(findForbiddenEgressRecommendations(['run bsim research <run> approve']).length >= 1)
  assert.deepEqual(findForbiddenEgressRecommendations(['draft with bsim research plan and ask human']), [])
  assert.deepEqual(findForbiddenEgressRecommendations(['an agent may run bsim research plan, not approve']), [])
})

test('COMMUNICATION user-facing text templates omit internal jargon and unify ASCII Recommended', () => {
  const jargonRe = /\b(?:H0|H1|H2|PEV|gate|schema|fixture)\b/i
  const targets: readonly (readonly [string, number])[] = [
    ['packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md', 1],
    ['packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-RULES.md', 2],
    ['packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md', 3],
    ['packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-EN.md', 3],
  ]
  for (const [rel, minBlocks] of targets) {
    const raw = readShipped(rel)
    const blocks = extractTextFenceBlocks(raw)
    assert.ok(blocks.length >= minBlocks, `${rel} must contain at least ${minBlocks} user-facing text template block(s)`)
    for (const block of blocks) {
      const hit = jargonRe.exec(block)
      assert.equal(hit, null, `${rel} user-facing text block contains internal jargon "${hit?.[0]}"`)
    }
    assert.equal(NON_ASCII_RECOMMENDED_RE.test(raw), false, `${rel} must use ASCII (Recommended), not full/mixed-width parens`)
  }
  assert.deepEqual(extractTextFenceBlocks('``` text\nhello\n```'), ['hello\n'])
  assert.deepEqual(extractTextFenceBlocks('```TEXT\r\nhello\r\n```'), ['hello\r\n'])
  assert.equal(NON_ASCII_RECOMMENDED_RE.test('opt （Recommended)'), true)
  assert.equal(NON_ASCII_RECOMMENDED_RE.test('opt (Recommended）'), true)
  assert.equal(NON_ASCII_RECOMMENDED_RE.test('opt (Recommended)'), false)
})

test('lead carriers and pinned replay schemas enforce five-line phase briefs and single-card human checkpoints', () => {
  const lead = readShipped('packages/bizsim-pack/presets/lead/preset.patch.yml')
  const commIndex = readShipped('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md')
  const comm = readShipped('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md')
  const pinnedPrompt = readShipped('snapshots/session/lead-short/system-prompt.expected.md')
  const pinnedSchemas = (JSON.parse(readShipped('snapshots/session/lead-short/tool-schemas.expected.json')) as {
    initial: Array<{ name: string }>
  }).initial.map(t => t.name)

  assert.match(lead, /每个检查点一张决策卡/)
  assert.match(lead, /reference\/COMMUNICATION\.md/)
  assert.match(commIndex, /COMMUNICATION-ZH\.md/)
  assert.match(comm, /固定 5 行/)
  assert.match(comm, /三个检查点各一张 `ask_user_question` 卡/)
  for (const cp of ['### H0', '### H1', '### H2']) assert.ok(comm.includes(cp), `COMMUNICATION-ZH.md missing ${cp}`)
  assert.ok(pinnedSchemas.includes('ask_user_question'), 'pinned lead-short L2 tool schemas must expose ask_user_question')
  assert.match(pinnedPrompt, /每个检查点一张决策卡/, 'pinned lead-short L2 system prompt must carry single-card checkpoint rule')
})

test('lead preset and pinned replay schemas enforce one durable run goal that yields on pending human checkpoints', () => {
  const lead = readShipped('packages/bizsim-pack/presets/lead/preset.patch.yml')
  const pinnedPrompt = readShipped('snapshots/session/lead-short/system-prompt.expected.md')
  const pinnedSchemas = (JSON.parse(readShipped('snapshots/session/lead-short/tool-schemas.expected.json')) as {
    initial: Array<{ name: string }>
  }).initial.map(t => t.name)

  assert.match(lead, /进入实质商业材料分析或立项时调用 `create_goal`/)
  assert.match(lead, /pending Ask 不推进、不写 state/)
  assert.match(lead, /update_goal complete/)
  for (const tool of ['create_goal', 'get_goal', 'update_goal', 'ask_user_question']) {
    assert.ok(pinnedSchemas.includes(tool), `pinned lead-short L2 tool schemas must expose ${tool}`)
  }
  assert.match(pinnedPrompt, /create_goal/, 'pinned lead-short L2 system prompt must carry durable goal rule')
  assert.match(pinnedPrompt, /pending Ask 不推进、不写 state/, 'pinned lead-short L2 system prompt must carry pending-Ask yield rule')
})

// BUG-730 regression
test('multi-period-cashflow cases expose simulation method in CURRENT.md and bsim status and route simulate carriers to timeseries.json', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-carrier-cf-'))
  try {
    assert.equal(init.run({ positional: ['init'], flags: { workspace: ws, bp: BP, type: 'decision_review', method: 'multi-period-cashflow' } }), 0)
    const slug = fs.readdirSync(path.join(ws, 'runs')).find(n => n.startsWith('case-'))
    assert.ok(slug)
    const runDir = path.join(ws, 'runs', slug)
    const state = readState(runDir)

    // 1. CURRENT.md and bsim status expose declared simulation method cleanly.
    const currentMd = fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8')
    assert.match(currentMd, /^- simulation: multi-period-cashflow$/m)
    assert.match(deriveCompass(runDir, state), /^- simulation: multi-period-cashflow$/m)
    assert.deepEqual(statusOf(state).simulation, { method: 'multi-period-cashflow', method_version: 1 })
    assert.match(
      nextAction({ ...state, phase: 'simulated' }),
      /timeseries\.json/,
      'simulated nextAction for multi-period-cashflow must point to scenarios/timeseries.json',
    )

    // 2. Shipped Lead carriers document multi-period-cashflow / timeseries.json routing alongside model.json.
    for (const rel of [
      'packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md',
      'packages/bizsim-pack/presets/lead/skills/basis/SKILL.md',
      'packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md',
      'packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md',
      'packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md',
      'packages/bizsim-pack/scaffold/templates/run/reference/method-library.md',
    ]) {
      const content = readShipped(rel)
      assert.match(
        content,
        /timeseries\.json|multi-period-cashflow/,
        `${rel} must route multi-period-cashflow runs instead of hardcoding only model.json`,
      )
    }
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

function extractBizSimTypedToolTokens(text: string): string[] {
  return [...new Set([...text.matchAll(/\bbizsim_[a-z0-9_]+\b/g)].map(m => m[0]))]
}

function assertCarrierTypedToolAlignment(
  rel: string,
  text: string,
  registered: ReadonlySet<string>,
): string[] {
  const normRel = rel.replaceAll('\\', '/')
  const tokens = extractBizSimTypedToolTokens(text)
  const isWorker = WORKER_ROLES.some(role => normRel.includes(`/presets/${role}/`))
  if (isWorker) {
    assert.deepEqual(tokens, [], `worker carrier ${normRel} must not reference bizsim_* typed tools`)
  }
  for (const tok of tokens) {
    assert.ok(registered.has(tok), `${normRel} references unregistered typed tool "${tok}"`)
  }
  return tokens
}

test('shipped Lead carriers guide typed tool usage cleanly within byte ceilings', () => {
  const registered = new Set<string>([...BIZSIM_TYPED_TOOL_NAMES, BIZSIM_CASE_ENTRY_TOOL_NAME])
  const patchesAndSkills = [
    ...walkMarkdown(PRESETS_DIR),
    ...fs.readdirSync(PRESETS_DIR)
      .map(role => path.join(PRESETS_DIR, role, 'preset.patch.yml'))
      .filter(file => fs.existsSync(file)),
    path.join(SCAFFOLD_DIR, 'AGENTS.md'),
  ]
  const foundInLead = new Set<string>()
  for (const file of patchesAndSkills) {
    const rel = path.relative(ROOT, file)
    const text = fs.readFileSync(file, 'utf8')
    for (const tok of assertCarrierTypedToolAlignment(rel, text, registered)) {
      foundInLead.add(tok)
    }
  }
  for (const expected of [...BIZSIM_TYPED_TOOL_NAMES, BIZSIM_CASE_ENTRY_TOOL_NAME]) {
    assert.ok(foundInLead.has(expected), `Lead carriers must guide registered typed tool "${expected}"`)
  }
  // Negative falsifiers: synthetic worker mention and unregistered token both throw.
  assert.throws(
    () => assertCarrierTypedToolAlignment('packages\\bizsim-pack\\presets\\validator\\SKILL.md', 'Call bizsim_calc', registered),
    /must not reference bizsim_\* typed tools/,
  )
  assert.throws(
    () => assertCarrierTypedToolAlignment('packages/bizsim-pack/presets/lead/SKILL.md', 'Call bizsim_ghost', registered),
    /unregistered typed tool/,
  )
})

function findChainedBsimExamples(text: string): string[] {
  const hits: string[] = []
  const bsimLineRe = new RegExp('\\b(?:bsim\\.cmd|bsim)\\s+[a-z][a-z0-9_-]*', 'i')
  const stripPlaceholders = (s: string): string => s.replace(/<[^>]+>/g, '')
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!bsimLineRe.test(line)) continue
    for (const seg of line.matchAll(/`([^`]+)`/g)) {
      const snippet = seg[1] ?? ''
      if (!bsimLineRe.test(snippet)) continue
      const cleaned = stripPlaceholders(snippet)
      // Allow the host-injected `$DSH_SESSION_ID` placeholder used by `start/SKILL.md` (`bsim session --id`).
      const withoutHostId = cleaned.replaceAll('"$DSH_SESSION_ID"', '').replaceAll('$DSH_SESSION_ID', '')
      if (/\$\(|;|&&|\|\||\||\$[A-Z_][A-Z0-9_]*/.test(withoutHostId)) {
        hits.push(snippet)
      }
    }
    if (!line.includes('`') && /\$\(|;|&&|\|\||\||\$[A-Z_][A-Z0-9_]*/.test(stripPlaceholders(line))) {
      hits.push(line)
    }
  }
  return hits
}

test('lead skills contain zero shell chaining or variable substitution in bsim CLI examples', () => {
  for (const name of fs.readdirSync(LEAD_SKILLS).sort()) {
    const rel = `packages/bizsim-pack/presets/lead/skills/${name}/SKILL.md`
    const hits = findChainedBsimExamples(readShipped(rel))
    assert.deepEqual(hits, [], `${rel} contains chained/substituted bsim CLI snippet(s): ${hits.join(' | ')}`)
  }
  // Negative falsifier: the old basis/SKILL.md recipe must be caught.
  assert.ok(
    findChainedBsimExamples('`DIGEST=$(./bin/' + 'bsim digest <run>)`; `./bin/' + 'bsim decide <run> --digest "$DIGEST"`').length >= 1,
  )
  assert.ok(
    findChainedBsimExamples('`./bin/' + 'bsim digest <run>; ./bin/' + 'bsim decide <run> --digest abc`').length >= 1,
  )
})
