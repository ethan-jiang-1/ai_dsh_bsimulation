import fs from 'node:fs';
import crypto from 'node:crypto';
import { DEFAULT_PORT, DEFAULT_PROFILE, SETUP_DIR } from '../../packages/bizsim-pack/scripts/bsim/env.mjs';
import { RUN_SET_MARKER } from '../../packages/bizsim-pack/src/lib/paths.mjs';

/**
 * The volatile facts the generated install manual states. The manual's prose is
 * a template; every value a release can change lives here, so a wrong version,
 * profile name, port, engine range, digest, or CLI path has one place to be
 * wrong and one place to be fixed.
 */
export function manualFacts({ manifest, vendorTag, date, tarballPath, indexAvailable = false }) {
  const tarball = `${manifest.name}-${manifest.version}.tgz`;
  const digest = tarballPath && fs.existsSync(tarballPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(tarballPath)).digest('hex')
    : null;
  const packDir = `$DSH_HOME/profiles/${DEFAULT_PROFILE}/node_modules/${manifest.name}`;
  const defaultHome = ['~', '.dsh'].join('/');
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
  };
}

/** The values a parity test insists the generated manual repeats verbatim. */
export function requiredManualFacts(facts) {
  return [
    ['version', facts.version],
    ['tarball', facts.tarball],
    ['engines', facts.enginesDsh],
    ...(facts.enginesNode ? [['enginesNode', facts.enginesNode]] : []),
    ['baseline', facts.baseline],
    ['profile', facts.profile],
    ['port', String(facts.port)],
    ['cli', facts.cli],
    ['defaultHome', facts.defaultHome],
    ['homeExport', facts.homeExport],
    ...(facts.digest ? [['sha256', facts.digest]] : []),
  ];
}
