import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Repository root, independent of the process cwd (works under both Node and Vitest jsdom).
 * @type {string}
 */
export const ROOT = process.env.BSIM_REPO_ROOT
  ? path.resolve(process.env.BSIM_REPO_ROOT)
  : typeof import.meta.dirname === 'string' && path.isAbsolute(import.meta.dirname)
    ? path.resolve(import.meta.dirname, '../..')
    : path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
/** @type {string} */
export const BP = path.join(ROOT, 'tests/fixtures/bp/sample.md')

/**
 * Resolve path segments relative to repository root.
 * @param {...string} parts
 * @returns {string}
 */
export function at(...parts: string[]): string {
  return path.join(ROOT, ...parts)
}

/**
 * A throwaway directory under the OS temp root. One helper, so a suite cannot
 * drift into its own prefix convention or forget to create the directory.
 * @param {string} [prefix]
 * @returns {string}
 */
export function tempRoot(prefix = 'bsim-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

/**
 * A temp root registered for cleanup after the suite.
 * @param {string} [prefix]
 * @returns {string}
 */
export function tempDir(prefix = 'bsim-test-') {
  const dir = tempRoot(prefix)
  const cleanup = () =>{  fs.rmSync(dir, { recursive: true, force: true }) }
  const registerCleanup = globalThis.__BSIM_REGISTER_CLEANUP__
  if (typeof registerCleanup === 'function') registerCleanup(cleanup)
  // A `node:test`-only fallback imported the runner into the jsdom client
  // bundle (Vite cannot bundle `node:test`); process exit covers that lane.
  else process.once('exit', cleanup)
  return dir
}

/**
 * Read a UTF-8 fixture file.
 * @param {string} file
 * @returns {string}
 */
export function readText(file: string): string {
  return fs.readFileSync(file, 'utf8')
}

/**
 * Write an absolute file, creating parents; return the path.
 * @param {string} file
 * @param {string} [text]
 * @returns {string}
 */
export function writeFile(file: string, text = ''): string {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text, 'utf8')
  return file
}

/**
 * Write a fixture file under `root`, creating parents; return its path.
 * @param {string} root
 * @param {string} rel
 * @param {string} [text]
 * @returns {string}
 */
export function write(root: string, rel: string, text = '') {
  const file = path.join(root, rel)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text, 'utf8')
  return file
}
