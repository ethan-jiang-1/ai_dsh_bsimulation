# Tasks

## 1. Red tests

- [x] 1.1 `tests/cli/runs.test.mjs`: human table header `case`; `INDEX` title
  "Cases (derived)"; no `latest`; `--json` keeps `run_id`; a renamed directory
  shows the directory and run id.
- [x] 1.2 Two `case-*` cases: question, phase, status, updated_at appear after
  H0; the root has no `state.json`; `bsim index` writes only `INDEX.md`;
  `bsim status` writes only inside its case; a copied case lists without a
  sibling; a legacy `sample-1`-style name is unchanged.
- [x] 1.3 The cockpit projection/client tests stay green; no root scan is added.

## 2. Implementation

- [x] 2.1 `runs.mjs`: `COLUMNS`/human cells use `case` (directory + run_id
  note); `# Cases (derived)`; case wording in the empty/wrote messages; keep
  `run_id` in the JSON row.
- [x] 2.2 Keep `readQuestion` from navigation; keep the invalid-row path and
  the `_*`/dot-directory skip.
- [x] 2.3 No auto-index; no `state.json` change; no cockpit change.

## 3. Docs and spec

- [x] 3.1 `run-protocol` delta (workspace view, case labels, manual index).
- [x] 3.2 `docs/design/50`, `61-run-playbook`, `CONTEXT`, `10-architecture`,
  `README` quick start; `docs/spec-trace.md`; `docs/decisions.md`.
- [x] 3.3 Naming examples use `case-<slug>`; legacy names stay.

## 4. Evidence and close

- [x] 4.1 `pnpm verify`, `pnpm test`, `pnpm openspec:check`,
  `git diff --check`; two-case temp workspace.
- [x] 4.2 Fill Delivery Record; archive; update the issue `落地关联`; scan
  triggers (T-013 only if C2 landed and a user needs the UI home).

## Delivery Record

- 外部行为: `bsim list`'s human table and `INDEX.md` label the directory
  `case` and show question/phase/status/last activity; `INDEX.md` is titled
  "Cases (derived)" and is manual; `--json` keeps `run_id`. The question is the
  A1 H0 question. The root has no state; `bsim index` writes only `INDEX.md`;
  `bsim status` writes only inside its case. Copied cases list without a
  sibling; legacy names are unchanged; the cockpit projection/client are
  untouched.
- 影响面: `scripts/bsim/commands/runs.mjs`, `tests/cli/runs.test.mjs`,
  `docs/design/50`, `docs/guides/61`, `docs/CONTEXT`, `docs/design/10`,
  `README`, the `run-protocol` delta, `docs/spec-trace`, `docs/decisions`.
  295 keyless tests pass; `pnpm verify` 9/9; `pnpm openspec:check` PASS.
- 实际跑了什么: `pnpm test` (295/295), `pnpm verify` (9/9), `pnpm openspec:check`,
  a two-case temp workspace (`case-a`/`case-b`), a question-after-H0 list/index
  check, a copied-case list/status check, and the existing cockpit
  projection/client tests.
- 未执行的检查: a live cockpit cases home (T-013; no root scan; no UI change);
  no model behavior claimed.

## Deviation Register

- none: the issue's cockpit home remains deferred to T-013, as approved; no
  implementation deviation.
