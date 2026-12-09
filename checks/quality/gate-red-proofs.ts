import fs from 'node:fs'
import path from 'node:path'

/**
 * The gate → red-proof ledger.
 *
 * CHARTER §3 says a gate must be able to go red on the shape it claims, and a
 * gate that never caught a violation is decorative. Until this ledger existed the
 * detector was a sentence in a document: a new gate needed nothing but a word in
 * `checks/README.md`. This file makes the claim checkable — every registered gate
 * names one test that fails when the gate stops judging.
 *
 * The ledger stores pointers only (`<path> :: <test title>`), never a copy of the
 * gate's predicate, and the caller enumerates `GATE_LIST` so the two sides are
 * compared in both directions (R-018 / R-057: no hand-maintained second list).
 */

export const GATE_RED_PROOFS = 'checks/quality/gate-red-proofs.json'

export interface GateRedProof {
  file: string
  title: string
}

/** Split `<path> :: <test title>`; the title may contain `::` too, so split once. */
export function parseGateRedProof(raw: unknown): GateRedProof | null {
  if (typeof raw !== 'string') return null
  const index = raw.indexOf(' :: ')
  if (index <= 0) return null
  const file = raw.slice(0, index).trim()
  const title = raw.slice(index + 4).trim()
  if (!file || !title) return null
  return { file, title }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * An exact literal `test('<title>'` at the start of a line (optionally indented).
 * A substring, a commented-out line, and a template title are all not proof.
 */
export function hasExactTestTitle(source: string, title: string): boolean {
  return new RegExp(`^[ \\t]*test\\(\\s*(['"\`])${escapeRegExp(title)}\\1`, 'm').test(source)
}

/**
 * Compare the ledger with the live gate registry. `gateNames` comes from
 * `GATE_LIST`, so a missing entry and an orphan entry are both failures.
 */
export function gateRedProofProblems(
  tracked: unknown,
  gateNames: readonly string[],
  root: string,
): string[] {
  const problems: string[] = []
  if (gateNames.length === 0) {
    problems.push('gate red-proof ledger: no gates to check; an empty registry proves nothing')
  }
  const proofs = (tracked as { proofs?: unknown } | null | undefined)?.proofs
  if (!proofs || typeof proofs !== 'object' || Array.isArray(proofs)) {
    return [...problems, `${GATE_RED_PROOFS}: missing or malformed (expected { proofs: { <gate>: "<path> :: <title>" } })`]
  }
  const entries = proofs as Record<string, unknown>
  const registered = new Set(gateNames)
  const owners = new Map<string, string>()
  for (const name of gateNames) {
    if (!(name in entries)) {
      problems.push(
        `${GATE_RED_PROOFS}: gate ${name} has no red proof; add "<test path> :: <test title>" `
        + 'that fails when the gate stops judging, and register the suite with pnpm test:census',
      )
    }
  }
  for (const name of Object.keys(entries).sort()) {
    if (!registered.has(name)) {
      problems.push(`${GATE_RED_PROOFS}: ${name} is not in GATE_LIST; drop the orphan row or register the gate`)
    }
  }
  for (const [name, raw] of Object.entries(entries)) {
    const proof = parseGateRedProof(raw)
    if (!proof) {
      problems.push(`${GATE_RED_PROOFS}: ${name} must read "<path> :: <test title>" (got ${JSON.stringify(raw)})`)
      continue
    }
    if (!proof.file.startsWith('tests/') || proof.file.split('/').includes('..')) {
      problems.push(`${GATE_RED_PROOFS}: ${name} proof must live under tests/ (got ${proof.file})`)
      continue
    }
    const seen = owners.get(proof.file + ' :: ' + proof.title)
    if (seen !== undefined) {
      problems.push(
        `${GATE_RED_PROOFS}: ${name} reuses the proof already registered by ${seen} (${proof.file} :: ${proof.title}); `
        + 'one test proving two gates proves neither',
      )
      continue
    }
    owners.set(proof.file + ' :: ' + proof.title, name)
    const absolute = path.join(root, proof.file)
    if (!fs.existsSync(absolute)) {
      problems.push(`${GATE_RED_PROOFS}: ${name} names a missing suite ${proof.file}`)
      continue
    }
    if (!hasExactTestTitle(fs.readFileSync(absolute, 'utf8'), proof.title)) {
      problems.push(
        `${GATE_RED_PROOFS}: ${name} names a test title that ${proof.file} does not declare: "${proof.title}" `
        + '(a substring or a commented-out title is not proof)',
      )
    }
  }
  return problems
}
