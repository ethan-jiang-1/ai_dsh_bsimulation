# Policy: zero-approval runtime

> role: cross-cutting invariant detail — the owner detail behind CHARTER §17
> scope: every BizSim-driven path, dev and product, launch through runtime; admission principle, not a runtime authority

## Boundary

BizSim-driven steps — dev launch/restart and agent operations, product launch/activation, and product runtime (Lead sessions, the `bsim` CLI, the cockpit client, presets/skills/scaffold copy) — confine reads, writes, and commands to the bound workspace and its isolated home. Under the host default file policy (`workspace-write`, approval=ask) no step submits a host approval card. A design that needs to escalate is the defect: the fix is a redesign, never an approval. The pack hides `ui-permission`, so a card leaves the user no self-service surface — an unactionable dead end (adjacent: R-059 keeps the pack's hands off user profile settings).

## Not in scope: governed product questions

The ban targets unexpected host approval cards, not governed product decisions. `basis_authorize`, `research_approve`, the H0/H1/H2 ledger rows, and `ask_user_question` flows are product-initiated, bilingual, ledger-recorded business questions ([human-decision-boundaries](human-decision-boundaries.md), run/protocol). They stay, unchanged.

## The extreme-situation valve

The invariant rules designed paths. Unforeseeable host/OS reality may ask the user for authorization, but only when all four hold:

1. **Ask in the conversation, not through a card.** The ask is bilingual and names the reason and the consequence; an English approval card must never be the user's first contact with the problem.
2. **Named, not blanket.** The situation is a named extreme (for example: the host sandbox mechanism is unavailable, or a genuinely privileged repair is required); there is no standing "ask when needed" clause.
3. **Recorded and metabolized.** Every occurrence leaves an artifact (incident card or probe row) and a follow-up that redesigns the path back to zero cards. A recurring "extreme situation" is a design defect, not a lane.
4. **Never a designed step.** No product carrier (presets, skills, scaffold, manuals, client copy) presents user approval as part of the normal flow.

## Dev-time carve-outs (never product paths)

Existing human-instruction surfaces stay: `vendor/dsh` adjustments ([CHARTER §1](../../CHARTER.md)) and touching `~/.dsh` or port 3080 ([dev-environment](../../docs/engineering/dev-environment.md)) ask the operator in conversation and never appear in product paths. This machine's persisted `danger-full-access` dev mode is a macOS nested-seatbelt workaround — dev-only (P6), never product evidence. The product acceptance lens is always the default `workspace-write` mode, and no carrier may recommend widening it.

## Detection

- **Static:** `checks/gates/zero-approval.ts`, invoked by the `host-boundary` gate in `pnpm verify`, fails any shipped carrier naming `plugin_manager`, `danger-full-access`, `auto-approval`, or `--permission-mode` — guidance that creates or recommends an approval-reliant path. Exempt: built `lib/`, `node_modules/`, and `CHANGELOG.md` (history, not guidance).
- **Dynamic:** the e2e turn probe (`probes/e2e/session.ts`) carries `approvalAsks` in its session summary — the count of host `approval/asked` audit events, the host's request-level signal that an approval was asked for (under the default ask policy the user sees a card; under `never` or a non-UI answerer no card appears) — and goes red when a real launch plus one turn produces any; `report.json` is the artifact. Policy knob events (`permission/preset`, `approval/policy`) are not cards and are not counted. Upgrading this to a blocking gate is deliberately deferred until escape-rate data justifies it.

## Early detection (design time and runtime)

Before implementing or running a step, ask whether it would need anything outside the bound workspace/isolated home: a `plugin_manager` call, a profile or `~/.dsh` edit, a global install, a widened permission mode, or a host call that escalates. If yes, stop and redesign to an in-workspace path, a wrapper, or a composition seam before writing or running it; surface the risk and the chosen workaround to the user in plain language at that point, not when a card appears. At runtime, treat an imminent escalation as a stop signal and rewrite the step inside the workspace or use the wrapper; the valved conversation ask is only for a named extreme. This early question is the point of the invariant — a late card is a failed early check.

## Admission

A change that puts an approval card on a designed path, adds approval-reliant guidance to a product carrier, or normalizes a recurring "extreme situation" without a metabolism record is rejected or returned.

## Anti-pattern

Calling `plugin_manager` at runtime; copy that tells users to switch to `danger-full-access`/`auto-approval`; writes outside the workspace; "let the user click approve" as a workaround; an escalation that recurs without a metabolism record.
