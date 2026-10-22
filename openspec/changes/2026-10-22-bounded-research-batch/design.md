# Design

## Context

`presets/lead` mounts `tool-web` with `fetch` and search; analyst/critic have no
web since I2. The host guard denies web only when a restricted source exists.
`tool-web` has no URL allowlist or per-call approval. There is no research plan,
results provenance, or source ingestion. The live runs are legacy.

## Goals / Non-Goals

Goals: an H0-visible plan with exact URLs; a human approval; a host guard that
allows only those URLs before H1; fetch-only; results with hashes/time; sources
entering the ledger as reference-only then accepted; a frozen post-H1 phase.

Non-goals: a second HTTP stack, DNS/TLS/redirect inspection, approved search,
mandatory research, a byte counter, or a second research agent.

## Decisions

1. **Plan:** `research/plan.json` (`schema:1, plan_id, gap_basis_refs,
   purpose, urls:[{url,purpose}], limits, output_handling, status:
   draft|approved, approved_by, approved_at`) + `RESEARCH_PLAN.md`.
2. **Approval:** `research_approve` (`approve|revise|reject`) at
   `intake|framed`; `approve` requires a plan and records `plan=<id>` and a
   `DEC-*`; the plan becomes approved. A `reject` means no research.
3. **Guard:** `tools/pre-execute` for `web_fetch` requires a v2+ run, no
   restricted/secret source, phase before `reviewed`, an approved plan, and an
   **exact URL** match. `web_search` is denied. A missing/malformed plan fails
   closed. A legacy run delegates.
4. **Fetch-only:** the Lead preset sets `search: false`; the guard denies search
   even if a config enables it. The plan lists exact URLs, no wildcards.
5. **Freeze:** the phase is the freeze; at `reviewed` or later the guard denies.
   A rerun archives the plan/results with the other evidence and returns to
   `basis`; a new plan is needed.
6. **Results:** `record` validates the approved URL, `retrieved_at`, and a
   64-hex hash; appends to `results.json` and `RESULTS.md`; adds a `SRC-*` with
   `kind:url`, `readiness:reference_only`, `sensitivity:public`.
7. **Accept:** `accept` requires a `DEC-*` reviewer and sets `evidence_ready`;
   only then can a settled D-ID cite it (I5).
8. **Limits:** the plan records intended limits; the enforceable limits are the
   Lead preset’s `fetchTimeoutMs`/`fetchMaxOutputChars` and the finite URL list.
   No byte/request counter: no second event store.
9. **Residual redirect risk:** the guard sees the initial URL; the provider
   blocks non-public destinations. A redirect within public hosts is possible;
   documented, not “fixed” with a second stack.
10. **No version bump:** the plan/results have `schema: 1`; the commands require
    a v2+ run. No state migration.

## Alternatives

- **A bsim HTTP client:** duplicates DSH transport and its safety. Rejected.
- **Approved search:** a query is not a stable source; exact URLs are the
  auditable unit. Deferred.
- **Require research:** many BPs are answerable locally; opt-in is the default.
- **A per-session byte counter:** needs a second event store; the finite URL list
  is the bound. Rejected.

## Risks / Trade-offs

- A public page can change after capture; the hash records what was read, not
  current truth. The source stays reference-only until accepted.
- The guard cannot see redirect hops; recorded as a residual risk.
- The Lead preset loses search; a real discovery need becomes a new issue.
- A v2+ run cannot fetch without a plan; that is the intended governed default.

## Migration Plan

New/current v2+ runs use the plan/approval/guard. Legacy runs delegate to the
old behavior and cannot use `bsim research`. No state migration; a plan is
run-local.
