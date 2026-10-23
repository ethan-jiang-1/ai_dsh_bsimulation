# Triggers — observable re-decision conditions

One row per deferred decision. Empty is legal. A trigger must be observable in
normal work; if it cannot be observed, it is not a trigger.

| id | decision deferred | observable trigger | re-open action | status |
|---|---|---|---|---|
| T-001 | Split Finance into its own preset | Finance analysis needs a calculator tool face the Analyst cannot carry | create issue + change | active |
| T-002 | Add UI cockpit | A real run cannot be operated without seeing Basis/panel state | create P5 change | fired 2026-10-22: issue `2026-10-22-client-cockpit` opened (1 planned change) |
| T-003 | Add Monte Carlo | A decision needs a distribution the deterministic calculator cannot express | create issue; do not add to Basis | active |
| T-004 | Run a fresh end-to-end BP under the current gates | A real BP and a human reviewer are available | run a `decision_review` to `closed`, record the evidence, and date the L4 face | resolved 2026-10-23: `runs/case-acme-ai-cost` closed (H1 DEC-003 finalize, H2 DEC-004 adopt; FINAL/decision brief presented); publish blocked by `session_id` (case-cwd DSH session with a present turn needed; host/session gap recorded) |
| T-005 | Model-free replay of a page observation | A regression must be reproduced without a model call | add a `--replay` fixture path to `probes/e2e/session.mjs` | active |
| T-006 | Add a project baseline (immutable input revisions) | A second question or a corrected BP must reuse or diff the baseline of an existing run; or a user asks to compare two runs on one BP | create a project-baseline issue; choose B (light manifest); do not build a project tree before | active |
| T-007 | Add an advisory mode | A real user asks a question that cannot justify a governed run, and a one-paragraph answer is the honest output | create an advisory issue; do not add a hidden mode or a second output class | active |
| T-008 | Add execution / retro | A human adopts a FINAL and asks to track execution or outcomes | create an execution/retro issue; do not fake adoption with a status field | active |
| T-009 | Accept non-BP input | A real user brings a decision question plus context but no BP | revisit BP-first; create a non-BP input issue only with a real consumer | active |
| T-010 | Carry a cross-run operator preference profile | A user runs ≥3 governed runs and repeats the same DP-*/criterion edit, or asks why a prior preference was not carried | create an operator-profile issue; do not add a cross-run store or hidden telemetry | active |
| T-011 | Reopen a closed case in place | A closed case needs a second material round, or a user asks to keep the same case directory after close | create a reopen/rounds issue; choose in-place round vs new case + parent link; do not silently reopen | active |
| T-012 | Refresh the case compass every turn via `ctx.systemPrompt` | A fresh-agent probe shows the injected `CURRENT.md` is skipped or stale after `bsim advance`, or the L0 read cost is still material | add a small prompt section in the pack; no new state | active |
| T-013 | Show all cases in the Web UI (workspace home) | A user must choose among cases in the Web UI, and C2's one-run cockpit has landed with its no-root-scan contract | create a workspace-home issue/change with a host workspace projection; never add a root scan to the cockpit | resolved 2026-10-23: cases home landed (change `2026-10-23-cockpit-cases-home`); lists DSH-registered run workspaces, bounded host metadata, no root scan |
| T-014 | Generate a case tree map (`MAP.md`/`bsim map`) | A fresh-agent probe still scans the tree after the static `README.md` map and the named entry skill | add a derived, non-authoritative map; do not make it a gate input | active |
| T-015 | Run a clean fresh-agent probe on a new v8 case | A1's e2e page probe cannot render the preset chip or the page workspace is stale, so the new router/six-skill catalog is not live-observed | run a new probe harness on a fresh `runs/case-*`; record injected chain, catalog, loaded skill, and read set; no code change unless it fails | resolved 2026-10-23: clean v8 intake+basis probes passed (sessions `ab530481-…`, `28dcb47d-…`; six skills; no tool events) |
| T-016 | Official publish for a real BP comes from the run's own Lead session | A real BP decision must be officially published under the DSH trace, and the T-004 publish gap shows a coding-agent-driven run cannot satisfy it | make a case-cwd Lead session the run driver from H0; fix the dev-home model adapter and register the case workspace; never retrofit a present-only session | fired 2026-10-23: T-004 present accepted; official publish deferred; next real BP must be Lead-driven |

At change archive and phase closeout, scan this table; if a trigger fired,
create an issue rather than silently expanding scope.
