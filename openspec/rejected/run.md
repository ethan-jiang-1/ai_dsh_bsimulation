# Rejected: run

## Scope

Rejected state-machine, session-binding, evidence-discovery, and product-gate
designs for the `run` domain (`run/protocol`, `run/lifecycle`, `run/evidence`,
`run/gates`, `run/legacy`). Enforced by `checks/gates/rejected.ts`.

## Active

### <a id="r-019"></a>R-019 — Second state writer, mutating checkers, or promoting `state.subagents` to an authority
- **Seam**: `state | protocol`
- **Rejected**: Writing `state.json` from host hooks, cockpit routes, checkers, or agents directly; adding a second mutable run-state file; or promoting legacy display field `state.subagents` into an authority for child-session discovery.
- **Why**: Creates split-brain run state, breaks atomic lock/revision guarantees (`withLock`), and turns a dead display fallback into an unmaintained second source of truth.
- **Instead**: Keep `bsim` CLI as sole atomic writer of `<workspace>/runs/case-<slug>/state.json` and derive child subagents read-only from DSH session logs (`subagent/catalog`).
- **Reopen when**: never: core single-writer invariant (`CHARTER.md` §2, `openspec/policies/simple-reliable-control.md`).
- **Origin**: `2026-12-02-bounded-child-discovery`, `openspec/specs/run/protocol/spec.md` (Legacy: D7)

### <a id="r-020"></a>R-020 — Registering a run directory as a DSH workspace or accepting legacy `cwd === run` sessions
- **Seam**: `protocol | host-boundary`
- **Rejected**: Registering `<workspace>/runs/case-<slug>/` as a DSH workspace, keeping a compatibility branch for sessions whose `header.cwd` is the run directory, or hijacking an already-owned run (`state.session_id`) from a foreign session.
- **Why**: Pollutes the user's DSH workspace list with per-case folders, breaks project-level file access, and allows concurrent/foreign sessions to corrupt an owned run's provenance chain.
- **Instead**: Create Lead sessions on the project workspace, bind to the run as effective working directory (`POST /bizsim/session/enter`, setting cwd before `bsim session`), open foreign runs strictly in read-only `mode: view`, and start a new case for a new driver.
- **Reopen when**: never: workspace/run-set/session identity invariant (`openspec/specs/run/protocol/spec.md`).
- **Origin**: `2026-11-01-workspace-session-identity`, `2026-11-13-session-binding-ownership`, `2026-11-13-session-open-view`, `2026-11-13-h0-bind-order` (Legacy: D32, D33, D90, D119, D122, D124, D125)

### <a id="r-021"></a>R-021 — Copying DSH session logs into case bundles or relying on prompt prose for trace evidence
- **Seam**: `protocol | gate`
- **Rejected**: Copying `$DSH_HOME/sessions/...` logs into `<run>/` or `bsim export` tarballs, falling back to `present` receipts when a readable session log disagrees, accepting prompt-prose claims as trace proof, or silently degrading unknown session-log generations.
- **Why**: Leaks unrelated DSH execution state/secrets into portable business archives, lets tampered receipts override authoritative execution logs, and hides format drift when DSH bumps session-log generations.
- **Instead**: Keep session logs local to `$DSH_HOME` (linked by `session_id`), reconcile `publish` log-first (`seq`/`call_id`) with receipts standing alone only when no log is reachable, freeze a read-only summary on close, and fail closed on unsupported log generations via one adapter.
- **Reopen when**: never: provenance and portability boundary (`openspec/specs/run/evidence/spec.md`).
- **Origin**: `2026-10-25-case-portability`, `2026-10-27-portable-present-evidence`, `2026-10-27-session-evidence-adapter`, `2026-10-28-publish-evidence-authority` (Legacy: D59, D68, D72, D76, D101)

### <a id="r-022"></a>R-022 — Whole-home session scans or mtime-capped child-session discovery
- **Seam**: `protocol | gate`
- **Rejected**: Scanning all of `$DSH_HOME/sessions` as a fallback when a parent session directory is missing, scanning only the parent's bucket without reading `subagent/catalog`, or capping candidate sessions by most-recent-N mtime.
- **Why**: Whole-home scans took minutes on multi-GB homes; mtime caps still `stat` the whole home while silently dropping legitimate older children and making verdicts wall-clock-order dependent.
- **Instead**: Discover local children strictly from the parent v4 log's `subagent/catalog` events (zero workspace-bucket scanning; returning empty when the parent log is absent, corrupt, or has no catalog entries).
- **Reopen when**: DSH introduces an indexed parent->child query API that replaces reading parent `subagent/catalog` events.
- **Origin**: `2026-12-02-bounded-child-discovery`, `openspec/specs/run/evidence/spec.md`

### <a id="r-023"></a>R-023 — Allowing self-check PEV, pre-H2 `FINAL.md`, or automated `ANSWERS.json` for H1/H2
- **Seam**: `protocol | gate`
- **Rejected**: Letting the executor validate its own work in PEV, allowing `deliverables/FINAL.md` to exist before H2 `candidate_disposition` is recorded, letting agents write `human/ANSWERS.json`, or letting an unconstrained LLM simulator stand in for human H1/H2 decisions.
- **Why**: Eliminates independent verification and human decision sovereignty (`CHARTER.md` §6, `openspec/policies/human-decision-boundaries.md`), turning governed decision reviews into self-rubber-stamped agent output.
- **Instead**: Enforce independent `validator` PEV lanes (PEV-A / PEV-C) with bounded retries, gate `FINAL.md` strictly on H2 `DEC-*`, fence agent writes to `human/ANSWERS.json`, and keep H1/H2 human-owned (operator answers labeled `operator`).
- **Reopen when**: never: human-decision and independent-verification invariant.
- **Origin**: `2026-10-22-acceptance-satisfiable`, `2026-10-22-headless-hitl-answerer`, `2026-10-30-bizsim-candidate-pev` (Legacy: D5, D11, D12, D14, D85)

### <a id="r-024"></a>R-024 — Ad-hoc Markdown regex/split parsing or uncontained case filesystem I/O in `src/lib/`
- **Seam**: `gate | state`
- **Rejected**: Parsing run Markdown artifacts with ad-hoc `.split('|')`, `/^## /m`, or `has(text, 'section')` checks; silently yielding partial rows on malformed tables; or issuing raw `fs` reads/writes/re-implemented `assertRealPath` across `src/lib/` commands instead of shared contained primitives.
- **Why**: Produced recurring grammar bypasses (`not_<column>` passing as `<column>`), symlink-escape write bugs (`BUG-215..225`), and silent corruption when malformed artifacts passed gates.
- **Instead**: Route all run-artifact Markdown parsing through `src/lib/document.ts` + `src/lib/md.ts` (fail-closed `G1`–`G16`, `G21`) and all case I/O through `src/lib/paths.ts` + `src/lib/write.ts` + `src/lib/case-ops.ts` (`G17`–`G20`), enforced by `document-only` AST gate and mutants.
- **Reopen when**: never: single artifact channel invariant (`CHARTER.md` §12).
- **Origin**: `2026-11-15-artifact-channel-strict`, `2026-11-23-case-operation-skeletons`, `docs/architecture/artifact-grammar.md` (Legacy: D138, D139)

### <a id="r-025"></a>R-025 — Blanket repo-wide raw `fs` ban without domain split or throwing exceptions on optional absent artifacts
- **Seam**: `gate`
- **Rejected**: Banning all raw `fs` calls indiscriminately across DSH-home deployment commands (`setup`, `doctor`, `clean`, `uninstall`), or rewriting optional-artifact readers to throw raw filesystem exceptions on `ENOENT`.
- **Why**: Deployment commands legitimately operate on `$DSH_HOME` and host profiles outside a case root; throwing raw `fs` errors violates `CHARTER.md` §3 (gates and projections must return structured data and degrade cleanly on absent optional files while staying fail-closed on real read/symlink errors).
- **Instead**: Scope the `document-only` case-I/O AST linter strictly to case-domain modules and return typed read results separating `missing` from `unreadable`/`escaped` errors.
- **Reopen when**: never: domain-scoped fail-closed I/O design.
- **Origin**: `2026-11-23-case-io-domain-linter`, `2026-11-23-read-result-and-catch-linter`

### <a id="r-026"></a>R-026 — Making `bsim check` skip failure audit logging by default or holding `withLock` around read-only gate runs
- **Seam**: `gate | state`
- **Rejected**: Making `bsim check` strictly read-only unless `--record` is passed, or acquiring `withLock` before running pure gate evaluation inside `bsim check`.
- **Why**: `CHARTER.md` §5 requires every failed check to leave a durable row in `logs/checks.md` without extra flags; locking the entire read-only gate phase stalls concurrent readers unnecessarily.
- **Instead**: Run gate evaluation unlocked, then append failure audit rows atomically under lock when checks fail.
- **Reopen when**: `CHARTER.md` §5 changes its failure-artifact recording requirement.
- **Origin**: `2026-12-03-check-log-lock-and-help`, `2026-10-22-check-failure-audit-row`

### <a id="r-027"></a>R-027 — Global mutable CLI flag lists (`BOOLEAN_FLAGS`) or adding `--workspace` to run-local `bsim status`
- **Seam**: `protocol`
- **Rejected**: Maintaining a separate global `BOOLEAN_FLAGS` array disconnected from per-command flag schemas, or adding `--workspace` to run-local `bsim status`.
- **Why**: Global flag lists caused recurring flag-parsing drift (`BUG-149`/`170`/`172`) whenever a verb added a boolean/valued option; `bsim status` is strictly run-local and adding `--workspace` creates a competing workspace resolution path.
- **Instead**: Declare flags per command in one declarative command table and keep workspace resolution exclusively on workspace-level entrances (`start`, `setup`, `init`, `list`, `index`).
- **Reopen when**: never: declarative CLI boundary.
- **Origin**: `2026-11-21-cli-declarative-boundaries`, `2026-11-17-release-fact-gates`

### <a id="r-028"></a>R-028 — Using `behaviorDigest` as the legacy-run compatibility unit or auto-migrating / auto-pruning cases
- **Seam**: `protocol | state`
- **Rejected**: Treating `behaviorDigest` mismatch as automatic run incompatibility, silently auto-migrating older v7/v8 runs in place, silently reopening closed cases, or auto-deleting old cases / DSH session logs.
- **Why**: Every prompt tweak changes `behaviorDigest` without breaking schema compatibility; silent in-place mutation destroys auditability of historical cases (`T-011`, `T-018`).
- **Instead**: Gate compatibility by supported schema/gate version (`v11..v14`), require explicit `bsim accept-pack` / `bsim migrate-case`, and keep reopen/retention trigger-gated (`T-011`, `T-018`).
- **Reopen when**: `T-011` or `T-018` fires in `openspec/triggers.md`, or `SUPPORTED_SCHEMA_MIN` rises via controlled retirement.
- **Origin**: `2026-10-27-case-compat-and-migration`, `2026-10-24-legacy-runs-core` (Legacy: D38, D59, D69)

### <a id="r-029"></a>R-029 — Ungoverned web fetching or mixing fetched web snippets straight into evidence without approval
- **Seam**: `protocol | gate`
- **Rejected**: Allowing Lead to run unconstrained `web_fetch` calls outside a human-approved exact-URL research batch, or promoting fetched web data directly to `evidence_ready` without provenance and H1 freeze.
- **Why**: Leaks sensitive BP content on restricted runs and introduces unverified external claims into Basis/scenarios without audit trail.
- **Instead**: Enforce exact-URL human-approved research batches (`reference_only` until promoted) and fence shell/web egress whenever any `restricted` or `secret` source is present.
- **Reopen when**: never: data confidentiality and provenance invariant (`openspec/specs/run/protocol/spec.md`, `openspec/specs/artifacts/basis/spec.md`).
- **Origin**: `2026-10-22-bounded-research-batch` (Legacy: D27)

### <a id="r-031"></a>R-031 — Using non-USTAR/zip external libraries for case export or unlogged destructive purge
- **Seam**: `protocol | distribution`
- **Rejected**: Pulling external archive dependencies for `bsim export` / `import` or allowing `bsim purge` without explicit audit trail.
- **Why**: Breaks zero-runtime-dependency portability and risks irreversible unlogged case deletion.
- **Instead**: Use zero-dependency USTAR + POSIX PAX `'x'` extended headers (`src/lib/case-tar.ts`), non-destructive `archive`/`restore`, and audited `purge`.
- **Reopen when**: never: zero-dep portable archive invariant (`openspec/specs/run/lifecycle/spec.md`).
- **Origin**: `2026-10-27-case-archive`, `2026-10-27-case-export`, `docs/architecture/data-and-storage.md` (Legacy: D73)

### <a id="r-060"></a>R-060 — Extending an open-ended static Bash emulator to decide arbitrary shell writes
- **Seam**: `protocol | gate`
- **Rejected**: Continuing to add ad-hoc static emulation cases to `shell.ts` / `egress.ts` / `role-guard.ts` to predict whether arbitrary dynamic or metaprogramming Bash constructs (`<(`, `>(`, `${!`, `exec` FD redirects, namerefs, aliases, shell functions, dynamic command heads) mutate protected case files.
- **Why**: Statically deciding write targets of arbitrary Turing-complete Bash is undecidable; Round 1–3 grew `shell.ts` to 1,834 lines (4,150 across the three guard files) while producing 7 P0 bypasses in Round 3 alone, and each new parser branch introduced fresh bugs during review.
- **Instead**: Fail closed on opaque dynamic or metaprogramming Bash constructs inside bound BizSim cases via `hasOpaqueShellMetasyntax`, keeping the existing simple-command path for benign reads/work writes and routing complex mutations through `bsim` CLI or path-guarded `read`/`write`/typed tools (`CHARTER.md` §2).
- **Reopen when**: Upstream DSH provides an OS-level per-path sandbox restricting writes inside a bound case without relying on static command parsing.
- **Origin**: `shell-fence-fail-closed-and-parser-budget`

## Superseded

- none
