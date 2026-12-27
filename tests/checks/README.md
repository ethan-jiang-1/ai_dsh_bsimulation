# tests/checks — repository policy tests, grouped by subject

`tests/checks/` is the `.test.ts` lane for the repository's own maintenance
machinery: the judge gates, the operate tools, and the show probes. It is **not**
a mirror of `checks/`: a suite lives under the group name of the thing it proves,
whether that group is in `checks/`, `tools/`, or `probes/`. A docs/authority/
conformance contract lives in [tests/contracts](../contracts/) as `.spec.ts`,
not here.

Each family is named after the subject group it proves, and a new suite goes in
the family whose group owns the behavior; a new family must already exist as a
group directory under `checks/`, `tools/`, or `probes/`. Two families cover two
groups each: `quality/` proves `checks/quality/` and `checks/mutants/`, and
`release/` proves `checks/release/` and `tools/release/`.
No flat suites and no nested suites: one suite lives one level deep, in exactly
one family.

This map is enforced by `tests/contracts/checks-layout.spec.ts` and by the
`doc-maps` gate. The layout guard also proves the rule can go red: a flat suite,
an unknown family, a nested suite, and a missing map row are all rejected.

| Family | Subject group(s) | Suites |
|---|---|---|
| `analyze/` | `probes/analyze/` | `archive-audit`, `backlog-audit`, `backlog-history`, `closeout-probe`, `defect-class`, `dev-incident`, `escape-rate`, `openspec-history`, `round8-defect-class-truth`, `run-audit`, `surface-audit`, `trajectory-dispatch-anchoring` |
| `backlog/` | `tools/backlog/` | `backlog-card`, `backlog-gc`, `backlog-move`, `backlog-new`, `prove-red`, `reverse-patch`, `research-archive` |
| `dev/` | `tools/dev/` | `bootstrap`, `closeout-receipt`, `compile-cache`, `dev-headless`, `docs-lane`, `dev-instance`, `e2e-sandbox`, `fresh-start`, `gui-permission-mode`, `node-version`, `pre-push`, `pre-push-route`, `run-silent`, `runtime-clean`, `worktree`, `round8-closeout-proof-truth` |
| `e2e/` | `probes/e2e/` | `cdp-harness`, `dom-replay-geometry`, `e2e-preflight`, `fixture-freshness`, `inspector-dump`, `page-fixture`, `probe-report`, `probes-ia`, `runtime-hygiene`, `wait-for-condition` |
| `eval/` | `probes/eval/` | `eval-blind-ab`, `eval-oracle`, `eval-organic-and-explain`, `eval-runner`, `eval-self-check`, `eval-stats`, `oracle-ecg`, `round8-eval-report-truth` |
| `gates/` | `checks/gates/` | `baseline-guard`, `charter-detectors`, `complexity`, `dependency-direction`, `doc-maps`, `document-only`, `framework`, `gate-red-proofs`, `language-discipline`, `lint`, `lint-and-dup`, `lint-ruleset`, `openspec-flow`, `readme-limitations`, `rejected`, `repo-gates`, `research-shape`, `schema-gate`, `static-shapes`, `surface`, `surface-source`, `terms`, `ts-structural-guards`, `verify-export-jsdoc`, `verify-node-next-types`, `zero-approval`, `round8-pack-gate-truth`, `round8-rule-enforcement` |
| `openspec/` | `tools/openspec/` | `archive-change`, `archive-index`, `closeout`, `map-guard`, `new-change`, `openspec-config`, `openspec-gc`, `rejected-workflow`, `status-audit` |
| `quality/` | `checks/quality/` + `checks/mutants/` | `coverage-gate`, `mutants` |
| `release/` | `checks/release/` + `tools/release/` | `artifact-clean`, `artifact-manifest`, `boot-page`, `boot-workspace`, `canary-job-prerequisites`, `clean-clone-docs`, `dist-cleanup`, `dist-refresh`, `export-dist`, `handoff`, `install-literals`, `manual-facts`, `market-index`, `page-evidence`, `pack-build-error`, `release-artifact`, `release-status`, `tag-archive`, `tag-artifact`, `tag-manifest`, `vendor-artifacts`, `windows-canary-spawn` |
| `test/` | `checks/test/` | `child-coverage`, `coverage-scope`, `executed-guard`, `lane-ssot`, `mutant-lock`, `portable-paths`, `suite-discovery`, `test-home`, `worker-budget` |
| `verify/` | `checks/verify/` | `local-gates`, `report-retention`, `verify-entry` |

Run the lane with `pnpm test:checks`. `checks/test/run.ts` discovers live
suites dynamically and enforces lane suffixes, spawn discipline, non-empty
execution, and zero skipped tests.
