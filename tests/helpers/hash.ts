import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

/** SHA-256 of every file under `dir`, keyed by its relative path. */
export function fileHashes(dir: string): Record<string, string> {
  const hashes: Record<string, string> = {}
  const walk = (current: string): void => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else hashes[path.relative(dir, full)] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex')
    }
  }
  walk(dir)
  return hashes
}
