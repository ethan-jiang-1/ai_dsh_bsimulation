/**
 * The documentation-contract suites the docs lane must execute.
 *
 * Keep this list and `DOC_MIN_TESTS` in one place: `pnpm test:docs` fails closed
 * when a suite is skipped, removed, or stops executing its expected count.
 */
export const DOC_SUITES = [
  'tests/contracts/doc-contract.spec.ts',
  'tests/contracts/docs-truth.spec.ts',
  'tests/contracts/readme-facts.spec.ts',
  'tests/contracts/readme-manual-commands.spec.ts',
  'tests/contracts/install-surface.spec.ts',
  'tests/contracts/manual-shape.spec.ts',
  'tests/contracts/stale-phrases.spec.ts',
  'tests/contracts/doc-structure.spec.ts',
  'tests/contracts/distribution-contract.spec.ts',
  'tests/contracts/preset-instruction-truth.spec.ts',
  'tests/contracts/lead-reading-surface.spec.ts',
  'tests/contracts/carrier-consistency.spec.ts',
  'tests/contracts/checks-layout.spec.ts',
  'tests/contracts/surface.spec.ts',
  'tests/checks/release/release-status.test.ts',
  'tests/checks/release/clean-clone-docs.test.ts',
  'tests/checks/verify/verify-entry.test.ts',
  'tests/checks/release/install-literals.test.ts',
  'tests/checks/gates/readme-limitations.test.ts',
  'tests/contracts/extension-catalog.spec.ts',
] as const

/** The executed-test floor for the docs lane; raise it with a deliberate suite add. */
export const DOC_MIN_TESTS = 144
