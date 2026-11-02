import { repoRoot } from './lib.mjs';
import { checkDevIsolation } from './dev-isolation.mjs';
import { checkDevParity } from './dev-parity.mjs';
import { checkDocsLinks } from './docs-links.mjs';
import { checkHostBoundary } from './host-boundary.mjs';
import { checkHygiene, hygieneViolations, localMarkdownLinks } from './hygiene.mjs';
import { checkOpenSpec } from './openspec.mjs';
import { checkPack } from './pack.mjs';
import { checkPackArtifact } from '../release/artifact.mjs';
import { checkPackInstall } from '../release/install.mjs';
import { checkProcess } from './process.mjs';
import { checkRelease, distManualProblems, releaseViolations } from './release.mjs';
import { checkRoot } from './root.mjs';
import { checkTerms } from './terms.mjs';
import { checkVendor } from './vendor.mjs';
import { checkWorkspace } from './workspace.mjs';

export {
  repoRoot,
  checkRoot,
  checkTerms,
  checkVendor,
  checkPack,
  checkPackArtifact,
  checkPackInstall,
  checkWorkspace,
  checkProcess,
  checkDevIsolation,
  checkDevParity,
  checkHostBoundary,
  checkDocsLinks,
  checkHygiene,
  checkOpenSpec,
  checkRelease,
  hygieneViolations,
  localMarkdownLinks,
  distManualProblems,
  releaseViolations,
};

export function runAllGates(root = repoRoot()) {
  const gates = [
    ['root', checkRoot],
    ['terms', checkTerms],
    ['vendor', checkVendor],
    ['pack', checkPack],
    ['pack-artifact', checkPackArtifact],
    ['pack-install', checkPackInstall],
    ['workspace', checkWorkspace],
    ['process', checkProcess],
    ['dev-isolation', checkDevIsolation],
    ['dev-parity', checkDevParity],
    ['hygiene', checkHygiene],
    ['host-boundary', checkHostBoundary],
    ['docs-links', checkDocsLinks],
    ['release', checkRelease],
    ['openspec', checkOpenSpec],
  ];
  const results = gates.map(([name, fn]) => ({ name, ...fn(root) }));
  const errors = results.flatMap((result) => result.errors.map((error) => `${result.name}: ${error}`));
  const warnings = results.flatMap((result) => (result.warnings ?? []).map((warning) => `${result.name}: ${warning}`));
  return { ok: errors.length === 0, results, errors, warnings };
}
