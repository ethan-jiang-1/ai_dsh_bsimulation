import fs from 'node:fs';
import crypto from 'node:crypto';
import { DEFAULT_PORT, DEFAULT_PROFILE } from '../../packages/bizsim-pack/scripts/bsim/env.mjs';

/**
 * The volatile facts the generated install manual states. The manual's prose is
 * a template; every value a release can change lives here, so a wrong version,
 * profile name, port, engine range, or digest has one place to be wrong and one
 * place to be fixed.
 */
export function manualFacts({ manifest, vendorTag, date, tarballPath }) {
  const tarball = `${manifest.name}-${manifest.version}.tgz`;
  const digest = tarballPath && fs.existsSync(tarballPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(tarballPath)).digest('hex')
    : null;
  return {
    name: manifest.name,
    version: manifest.version,
    tarball,
    enginesDsh: manifest.engines?.dsh ?? '',
    baseline: vendorTag,
    date,
    digest,
    profile: DEFAULT_PROFILE,
    port: DEFAULT_PORT,
  };
}

/** The values a parity test insists the generated manual repeats verbatim. */
export function requiredManualFacts(facts) {
  return [
    ['version', facts.version],
    ['tarball', facts.tarball],
    ['engines', facts.enginesDsh],
    ['baseline', facts.baseline],
    ['profile', facts.profile],
    ['port', String(facts.port)],
    ...(facts.digest ? [['sha256', facts.digest]] : []),
  ];
}
