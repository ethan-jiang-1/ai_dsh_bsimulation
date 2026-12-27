#!/usr/bin/env node
/**
 * Generate the release-status block from the package version and git tags.
 *
 * `pnpm release:status` writes the same line into README.md and
 * docs/distribution/release.md; `--check` verifies both blocks without writing.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from '../dev/require-node.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const README = path.join(ROOT, 'README.md')
const README_EN = path.join(ROOT, 'README.en.md')
const RELEASE_DOC = path.join(ROOT, 'docs/distribution/release.md')
const PACK_PACKAGE = path.join(ROOT, 'packages/bizsim-pack/package.json')

export const STATUS_START = '<!-- release-status:start -->'
export const STATUS_END = '<!-- release-status:end -->'

/**
 * The one status sentence both documents carry.
 * @param tagged - the release tag/current version
 * @param previous - the previous release tag, or null
 */
export function releaseStatusLine(tagged: string, previous: string | null): string {
  return previous
    ? `\`${tagged}\` is the tagged release; \`${previous}\` was the previous release.`
    : `\`${tagged}\` is the tagged release.`
}

/**
 * Replace the content between the status markers.
 * @param text - document text with both markers
 * @param line - the generated status line
 */
export function replaceStatusBlock(text: string, line: string): string {
  const start = text.indexOf(STATUS_START)
  const end = text.indexOf(STATUS_END)
  if (start < 0 || end < 0 || end < start) {
    throw new Error('release-status markers are missing or out of order')
  }
  return `${text.slice(0, start + STATUS_START.length)}\n${line}\n${text.slice(end)}`
}

/**
 * Read the generated block content, or null when the markers are absent.
 * @param text - document text
 */
export function readStatusBlock(text: string): string | null {
  const start = text.indexOf(STATUS_START)
  const end = text.indexOf(STATUS_END)
  if (start < 0 || end < start) return null
  return text.slice(start + STATUS_START.length, end).trim()
}

function version(): string {
  const pkg = JSON.parse(fs.readFileSync(PACK_PACKAGE, 'utf8')) as { version?: unknown }
  if (typeof pkg.version !== 'string' || pkg.version.trim() === '') throw new Error('pack version is missing')
  return pkg.version
}

function tags(): string[] {
  return execFileSync('git', ['tag', '--list', '0.*', '--sort=-v:refname'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim().split('\n').filter(tag => /^\d+\.\d+\.\d+$/.test(tag))
}

function main(): void {
  assertSupportedNode()
  const tagged = version()
  const previous = tags().find(tag => tag !== tagged) ?? null
  const line = releaseStatusLine(tagged, previous)
  const check = process.argv.includes('--check')
  for (const file of [README, README_EN, RELEASE_DOC]) {
    const text = fs.readFileSync(file, 'utf8')
    const block = readStatusBlock(text)
    if (check) {
      if (block !== line) {
        process.stderr.write(`release:status: ${path.relative(ROOT, file)} is stale; run pnpm release:status\n`)
        process.exitCode = 1
      }
      continue
    }
    fs.writeFileSync(file, replaceStatusBlock(text, line))
  }
  if (check) {
    if (process.exitCode === undefined) process.stdout.write(`release:status: PASS (${line})\n`)
    return
  }
  process.stdout.write(`release:status: wrote ${line}\n`)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
