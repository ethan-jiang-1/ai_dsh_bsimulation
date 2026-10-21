# Triggers — observable re-decision conditions

One row per deferred decision. Empty is legal. A trigger must be observable in
normal work; if it cannot be observed, it is not a trigger.

| id | decision deferred | observable trigger | re-open action | status |
|---|---|---|---|---|
| T-001 | Split Finance into its own preset | Finance analysis needs a calculator tool face the Analyst cannot carry | create issue + change | active |
| T-002 | Add UI cockpit | A real run cannot be operated without seeing Basis/panel state | create P5 change | active |
| T-003 | Add Monte Carlo | A decision needs a distribution the deterministic calculator cannot express | create issue; do not add to Basis | active |

At change archive and phase closeout, scan this table; if a trigger fired,
create an issue rather than silently expanding scope.
