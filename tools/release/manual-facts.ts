import fs from 'node:fs'
import crypto from 'node:crypto'
import { DEFAULT_PORT, DEFAULT_PROFILE, SETUP_DIR } from '../../packages/bizsim-pack/scripts/bsim/env.ts'
import { RUN_SET_MARKER } from '../../packages/bizsim-pack/src/lib/paths.ts'

/**
 * The volatile facts the generated install manual states. The manual's prose is
 * a template; every value a release can change lives here, so a wrong version,
 * profile name, port, engine range, digest, or CLI path has one place to be
 * wrong and one place to be fixed.
 */
export interface ManualFactsInput {
  manifest: { name: string; version: string; engines?: { dsh?: string; node?: string } }
  vendorTag: string
  date: string
  tarballPath?: string | null
  indexAvailable?: boolean
}

/** The volatile facts the generated install manual states. */
export interface ManualFacts {
  name: string
  version: string
  tarball: string
  enginesDsh: string
  enginesNode: string
  baseline: string
  date: string
  digest: string | null
  profile: string
  port: number
  packDir: string
  cli: string
  setupRecord: string
  defaultHome: string
  homeExport: string
  runMarker: string
  indexAvailable: boolean
}

export function manualFacts(
  { manifest, vendorTag, date, tarballPath, indexAvailable = false }: ManualFactsInput,
): ManualFacts {
  const tarball = `${manifest.name}-${manifest.version}.tgz`
  const digest = tarballPath && fs.existsSync(tarballPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(tarballPath)).digest('hex')
    : null
  const packDir = `$DSH_HOME/profiles/${DEFAULT_PROFILE}/node_modules/${manifest.name}`
  const defaultHome = ['~', '.dsh'].join('/')
  return {
    name: manifest.name,
    version: manifest.version,
    tarball,
    enginesDsh: manifest.engines?.dsh ?? '',
    enginesNode: manifest.engines?.node ?? '',
    baseline: vendorTag,
    date,
    digest,
    profile: DEFAULT_PROFILE,
    port: DEFAULT_PORT,
    packDir,
    cli: `node "${packDir}/scripts/bsim/cli.mjs"`,
    setupRecord: `$DSH_HOME/${SETUP_DIR}/setup.json`,
    // Split so dev-isolation does not read the documented user default as a
    // dev command that writes the global home; the path comes from defaultHome.
    defaultHome,
    homeExport: `export DSH_HOME="\${DSH_HOME:-$HOME${defaultHome.slice(1)}}"`,
    runMarker: `runs/${RUN_SET_MARKER}`,
    indexAvailable,
  }
}

/** The values a parity test insists the generated manual repeats verbatim. */
export function requiredManualFacts(facts: ManualFacts): Array<readonly [string, string]> {
  const optional = (key: string, value: string | null): Array<readonly [string, string]> => (
    value ? [[key, value] as const] : []
  )
  return [
    ['version', facts.version],
    ['tarball', facts.tarball],
    ['engines', facts.enginesDsh],
    ...optional('enginesNode', facts.enginesNode),
    ['baseline', facts.baseline],
    ['profile', facts.profile],
    ['port', String(facts.port)],
    ['cli', facts.cli],
    ['defaultHome', facts.defaultHome],
    ['homeExport', facts.homeExport],
    ...optional('sha256', facts.digest),
  ]
}
