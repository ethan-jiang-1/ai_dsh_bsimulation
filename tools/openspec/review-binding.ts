/**
 * Content-addressed review binding shared by `pnpm closeout -- --apply` and
 * `pnpm openspec:archive` (via `closeout()` in archive-change.ts).
 *
 * `--review-packet` writes `openspec/changes/<id>/review-binding.json`; every
 * archive path compares its recorded `codeDigest` with the current tree and
 * reports `review expired` when code moved after the packet. Review binding is
 * *not* a verification cache: CI and `--no-cache` never bypass it.
 */
import fs from 'node:fs'
import path from 'node:path'
import { computeCloseoutDigests } from '../dev/closeout-receipt.ts'

export const REVIEW_BINDING_FILE = 'review-binding.json'
export const REVIEW_BINDING_VERSION = 1
/**
 * Changes whose `.openspec.yaml` records `created` on/after this date require a
 * review binding. Older changes (and pre-date legacy metadata without `created`)
 * keep the grandfather rule: a missing record is accepted.
 */
export const REVIEW_BINDING_REQUIRED_SINCE = '2026-12-27'

export interface ReviewBindingRecord {
  readonly version: typeof REVIEW_BINDING_VERSION
  readonly changeId: string
  /** Working-tree `codeDigest` the reviewer saw; null in a grandfathered record. */
  readonly codeDigest: string | null
  /** Committed-scope digest, so an `--isolated` closeout ignores foreign untracked files. */
  readonly committedCodeDigest: string | null
  readonly recordedAt: string
}

export interface ReviewBindingCheckOptions {
  isolated?: boolean | undefined
}

function changeDirFor(root: string, changeId: string): string {
  return path.join(root, 'openspec/changes', changeId)
}

export function reviewBindingPath(root: string, changeId: string): string {
  return path.join(changeDirFor(root, changeId), REVIEW_BINDING_FILE)
}

/**
 * Whether this change is new enough to require a binding. The rule is the
 * `.openspec.yaml` `created` date (YYYY-MM-DD, lexical order): on/after
 * 2026-12-27 requires one; earlier or legacy metadata without `created` stays
 * grandfathered. Date-only comparison avoids timezone dependence.
 */
export function reviewBindingRequiredFor(root: string, changeId: string): boolean {
  const metadataFile = path.join(changeDirFor(root, changeId), '.openspec.yaml')
  let text: string
  try {
    text = fs.readFileSync(metadataFile, 'utf8')
  } catch {
    return false
  }
  const created = /^created:\s*['"]?(\d{4}-\d{2}-\d{2})['"]?\s*$/m.exec(text)?.[1]
  return created !== undefined && created >= REVIEW_BINDING_REQUIRED_SINCE
}

/**
 * Capture the exact code state a review packet describes. The working-tree
 * digest catches uncommitted edits; the committed-scope digest lets
 * `--isolated` compare without being expired by a foreign untracked file.
 */
export function buildReviewBinding(root: string, changeId: string): ReviewBindingRecord | null {
  const digests = computeCloseoutDigests(root)
  if (!digests) return null
  const committed = computeCloseoutDigests(root, { includeUntracked: false })
  return {
    version: REVIEW_BINDING_VERSION,
    changeId,
    codeDigest: digests.codeDigest,
    committedCodeDigest: committed?.codeDigest ?? null,
    recordedAt: new Date().toISOString(),
  }
}

/** Write the binding returned by `buildReviewBinding`; returns the file or null when no digest exists. */
export function writeReviewBinding(
  root: string,
  changeId: string,
  binding: ReviewBindingRecord | null = buildReviewBinding(root, changeId),
): string | null {
  if (!binding) return null
  const file = reviewBindingPath(root, changeId)
  if (!fs.existsSync(path.dirname(file))) return null
  fs.writeFileSync(file, `${JSON.stringify(binding, null, 2)}\n`, 'utf8')
  return file
}

function parsedReviewBinding(raw: string, changeId: string): { record?: ReviewBindingRecord; error?: string } {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { error: `review binding is malformed JSON; re-run \`pnpm closeout -- --review-packet ${changeId}\` and re-review` }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { error: 'review binding is not a JSON object; re-run the review packet' }
  }
  const parsed = value as Record<string, unknown>
  if (parsed.version !== REVIEW_BINDING_VERSION) {
    return { error: `review binding version ${String(parsed.version)} is not ${REVIEW_BINDING_VERSION}; re-run the review packet` }
  }
  if (parsed.changeId !== changeId) {
    return { error: `review binding names change ${String(parsed.changeId)} but this is ${changeId}; re-run the review packet` }
  }
  const digestOf = (value: unknown): string | null | undefined => {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) return undefined
    return value
  }
  const codeDigest = digestOf(parsed.codeDigest)
  const committedCodeDigest = digestOf(parsed.committedCodeDigest)
  if (codeDigest === undefined || committedCodeDigest === undefined) {
    return { error: 'review binding has a malformed codeDigest; re-run the review packet' }
  }
  return {
    record: {
      version: REVIEW_BINDING_VERSION,
      changeId,
      codeDigest,
      committedCodeDigest,
      recordedAt: typeof parsed.recordedAt === 'string' ? parsed.recordedAt : '',
    },
  }
}

/**
 * Refuse a review whose code moved after the packet, or a new change that
 * never produced one. Old changes without a record/digest remain grandfathered.
 * CI and `--no-cache` do not weaken this check: the binding is not a cache.
 * If a record exists, an uncomputable current digest is an error (fail closed),
 * never a pass.
 */
export function reviewBindingErrors(
  root: string,
  changeId: string,
  opts: ReviewBindingCheckOptions = {},
): string[] {
  const file = reviewBindingPath(root, changeId)
  const required = reviewBindingRequiredFor(root, changeId)
  if (!fs.existsSync(file)) {
    if (!required) return []
    return [
      `missing review binding for ${changeId}: run \`pnpm closeout -- --review-packet ${changeId}\` and re-review before archiving`,
    ]
  }
  let parsed: { record?: ReviewBindingRecord; error?: string }
  try {
    parsed = parsedReviewBinding(fs.readFileSync(file, 'utf8'), changeId)
  } catch {
    return [`review binding could not be read: ${path.relative(root, file)}; re-run the review packet`]
  }
  if (parsed.error) return [parsed.error]
  const record = parsed.record
  if (!record) return []
  const reviewed = opts.isolated ? record.committedCodeDigest : record.codeDigest
  if (!reviewed) {
    if (!required) return []
    return [
      `review binding for ${changeId} records no codeDigest: run \`pnpm closeout -- --review-packet ${changeId}\` and re-review before archiving`,
    ]
  }
  const current = opts.isolated
    ? computeCloseoutDigests(root, { includeUntracked: false })?.codeDigest
    : computeCloseoutDigests(root)?.codeDigest
  if (!current) {
    return [
      `review binding cannot be verified for ${changeId}: the current ${opts.isolated ? 'committed ' : ''}codeDigest could not be computed; `
      + 'restore git access and retry (never bypass a review binding)',
    ]
  }
  if (current === reviewed) return []
  const scope = opts.isolated ? 'committed ' : ''
  return [
    `review expired: the reviewed ${scope}codeDigest ${reviewed.slice(0, 12)} differs from the current `
    + `${current.slice(0, 12)}; code changed after the review packet. Re-run `
    + `\`pnpm closeout -- --review-packet ${changeId}\` and re-review before archiving`,
  ]
}
