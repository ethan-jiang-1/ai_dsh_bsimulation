import { repoRoot } from './lib.mjs';
import { checkBaselineGuard } from './baseline-guard.mjs';
import { checkComplexity } from './complexity.mjs';
import { checkDevIsolation } from './dev-isolation.mjs';
import { checkDevParity } from './dev-parity.mjs';
import { checkDocsLinks } from './docs-links.mjs';
import { checkDocMaps } from './doc-maps.mjs';
import { checkDocumentOnly } from './document-only.mjs';
import { checkHostBoundary } from './host-boundary.mjs';
import {
  checkHygiene,
  hygieneViolations,
  localMarkdownLinks,
  parseRuntimeSlots,
  runtimeSlotViolations,
} from './hygiene.mjs';
import { checkRejected } from './rejected.mjs';
import { checkOpenSpec } from './openspec.mjs';
import { checkPack } from './pack.mjs';
import { checkPackArtifact } from '../release/artifact.mjs';
import { checkPackInstall } from '../release/install.mjs';
import { checkProcess } from './process.mjs';
import { checkReadmeLimitations } from './readme-limitations.mjs';
import { checkRelease, distManualProblems, releaseViolations } from './release.mjs';
import { checkRoot } from './root.mjs';
import { checkStaticShapes } from './static-shapes.mjs';
import { checkSurface } from './surface.mjs';
import { checkTerms } from './terms.mjs';
import { checkVendor } from './vendor.mjs';
import { checkWorkspace } from './workspace.mjs';
import { checkLanguageDiscipline } from './language-discipline.mjs';
import { checkNoUnknownCasts } from './verify-no-unknown-casts.mjs';
import { checkPluginEntryExports } from './verify-plugin-entry-exports.mjs';
import { checkClientDomainGraph } from './verify-client-domain-graph.mjs';
import { checkNodeNextTypes } from './verify-node-next-types.ts';
import { checkExportJsdoc } from './verify-export-jsdoc.ts';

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
  checkStaticShapes,
  checkSurface,
  checkComplexity,
  checkBaselineGuard,
  checkDocsLinks,
  checkDocMaps,
  checkDocumentOnly,
  checkHygiene,
  checkRejected,
  checkOpenSpec,
  checkReadmeLimitations,
  checkRelease,
  checkLanguageDiscipline,
  checkNoUnknownCasts,
  checkPluginEntryExports,
  checkClientDomainGraph,
  checkNodeNextTypes,
  checkExportJsdoc,
  hygieneViolations,
  localMarkdownLinks,
  parseRuntimeSlots,
  runtimeSlotViolations,
  distManualProblems,
  releaseViolations,
};

export const GATE_LIST = [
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
    ['static-shapes', checkStaticShapes],
    ['node-next-types', checkNodeNextTypes],
    ['export-jsdoc', checkExportJsdoc],
    ['complexity', checkComplexity],
    ['baseline-guard', checkBaselineGuard],
    ['language-discipline', checkLanguageDiscipline],
    ['verify-no-unknown-casts', checkNoUnknownCasts],
    ['verify-plugin-entry-exports', checkPluginEntryExports],
    ['verify-client-domain-graph', checkClientDomainGraph],
    ['docs-links', checkDocsLinks],
    ['readme-limitations', checkReadmeLimitations],
    ['doc-maps', (root) => checkDocMaps(root, { gateNames: GATE_LIST.map(([name]) => name) })],
    ['surface', checkSurface],
    ['rejected', checkRejected],
    ['document-only', checkDocumentOnly],
    ['release', checkRelease],
    ['openspec', checkOpenSpec],
];

export function runAllGates(root = repoRoot(), gateList = null, { skip = [] } = {}) {
  const all = gateList ?? GATE_LIST;
  const skipped = skip.filter((name) => all.some(([gate]) => gate === name));
  const gates = all.filter(([name]) => !skip.includes(name));
  const results = gates.map(([name, fn]) => {
    // A gate that throws must still be a reportable result. Otherwise the
    // process dies before the report is written and the only evidence left is
    // terminal scrollback the next run overwrites.
    const started = Date.now();
    try {
      const out = name === 'release' ? fn(root, { skip }) : fn(root);
      return { name, ...out, durationMs: Date.now() - started };
    } catch (error) {
      return {
        name,
        ok: false,
        errors: [`gate crashed: ${error?.message ?? String(error)}`],
        warnings: [],
        crashed: true,
        stack: error?.stack ?? null,
        durationMs: Date.now() - started,
      };
    }
  });
  const errors = results.flatMap((result) => result.errors.map((error) => `${result.name}: ${error}`));
  const warnings = results.flatMap((result) => (result.warnings ?? []).map((warning) => `${result.name}: ${warning}`));
  return { ok: errors.length === 0, results, errors, warnings, skipped };
}
