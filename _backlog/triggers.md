# Triggers — observable re-decision conditions

One row per deferred decision. Empty is legal. A trigger must be observable in
normal work; if it cannot be observed, it is not a trigger.

| id | decision deferred | observable trigger | re-open action | status |
|---|---|---|---|---|
| T-001 | Split Finance into its own preset | Finance analysis needs a calculator tool face the Analyst cannot carry | create issue + change | active |
| T-002 | Add UI cockpit | A real run cannot be operated without seeing Basis/panel state | create P5 change | fired 2026-10-22: issue `2026-10-22-client-cockpit` opened (1 planned change) |
| T-003 | Add Monte Carlo | A decision needs a distribution the deterministic calculator cannot express | create issue; do not add to Basis | active |
| T-004 | Run a fresh end-to-end BP under the current gates | A real BP and a human reviewer are available | run a `decision_review` to `closed`, record the evidence, and date the L4 face | active |
| T-005 | Model-free replay of a page observation | A regression must be reproduced without a model call | add a `--replay` fixture path to `probes/e2e/session.mjs` | active |
| T-006 | Add a project baseline (immutable input revisions) | A second question or a corrected BP must reuse or diff the baseline of an existing run; or a user asks to compare two runs on one BP | reopen `2026-10-22-project-baseline-decision`; choose A/B; do not build a project tree before | active |

At change archive and phase closeout, scan this table; if a trigger fired,
create an issue rather than silently expanding scope.
