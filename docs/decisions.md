# Decision ledger (D-*)

> Read when: you need the one-line index of durable decisions or the row a
> retired decision moved to.

One route per decision; rationale lives in the linked change, spec, or research.

## Active decisions

| ID | One-line decision | Home |
|---|---|---|
| <a id="d1"></a>D1 | DSH is the skeleton; `vendor/dsh` pinned (rc.5) | [vendor](../vendor/README.md) |
| <a id="d2"></a>D2 | One publish unit: `packages/bizsim-pack` | [pack](../packages/bizsim-pack/package.json) |
| <a id="d3"></a>D3 | Roster: lead/analyst/critic/panelist/validator; Finance optional | [design](design/20-roles.md) |
| <a id="d5"></a>D5 | PEV v2: assessment + candidate lanes; no self-validation | [spec](../openspec/specs/run-gates/spec.md) |
| <a id="d6"></a>D6 | No `notes/` or `_backlog/plans/`; methods live in `_backlog/methods/` | [charter](../CHARTER.md) |
| <a id="d7"></a>D7 | `bsim` is the only state writer; product/dev gates differ | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d8"></a>D8 | Calculator is a separate model layer from the Basis | [spec](../openspec/specs/scenario-model/spec.md) |
| <a id="d9"></a>D9 | Fewest changes; capability and landing boundaries | [c](../openspec/changes/archive/2026-10-22-backlog-change-cardinality) |
| <a id="d10"></a>D10 | Isolated `DSH_HOME`; `~/.dsh`/`3080` are read-only | [guide](guides/63-dev-environment.md) |
| <a id="d11"></a>D11 | Headless H0 reads `human/ANSWERS.json`; H1/H2 stay human | [c](../openspec/changes/archive/2026-10-22-headless-hitl-answerer) |
| <a id="d12"></a>D12 | FINAL is gated on the H2 `candidate_disposition` row | [c](../openspec/changes/archive/2026-10-22-acceptance-satisfiable) |
| <a id="d13"></a>D13 | `@fission-ai/openspec` pinned; `openspec:check` strict | [package](../package.json) |
| <a id="d14"></a>D14 | H2 disposition only at `reviewed`/`validated`; closed refuses | [c](../openspec/changes/archive/2026-10-22-gate-contract-run-protocol) |
| <a id="d15"></a>D15 | Trace gate: completed turn + provable cwd/preset | [c](../openspec/changes/archive/2026-10-22-gate-contract-run-protocol) |
| <a id="d16"></a>D16 | `basis.json` is source; conflicts are human | [c](../openspec/changes/archive/2026-10-22-gate-contract-artifacts) |
| <a id="d17"></a>D17 | Numbers in `## Derived Metrics`; base-only needs why | [c](../openspec/changes/archive/2026-10-22-gate-contract-artifacts) |
| <a id="d18"></a>D18 | FINAL human row cites `DEC-*`; panel brief cites `B-*` | [c](../openspec/changes/archive/2026-10-22-gate-contract-brief-panel) |
| <a id="d19"></a>D19 | Brief-only v1; advisory, retro, and non-BP have triggers | [triggers](../_backlog/triggers.md) |
| <a id="d21"></a>D21 | H0 `GOAL.md`; confirm, basis, route review | [c](../openspec/changes/archive/2026-10-22-human-control-gates) |
| <a id="d22"></a>D22 | Evidence names iteration and digest; PEV sees active only | [c](../openspec/changes/archive/2026-10-22-artifact-iteration-binding) |
| <a id="d23"></a>D23 | D-IDs carry settlement; FINAL cites only settled D-IDs | [c](../openspec/changes/archive/2026-10-22-assessment-did-settlement) |
| <a id="d24"></a>D24 | Closed `formula_ref`; calc writes, gate recomputes | [c](../openspec/changes/archive/2026-10-22-deterministic-calculator) |
| <a id="d25"></a>D25 | Plans declare `plan_level`; `validated` needs the matrix | [c](../openspec/changes/archive/2026-10-22-candidate-plan-minimum) |
| <a id="d26"></a>D26 | Block is human-routed; rerun returns to material basis | [c](../openspec/changes/archive/2026-10-22-failure-and-rerun-surface) |
| <a id="d27"></a>D27 | One approved exact-URL fetch; reference-only | [c](../openspec/changes/archive/2026-10-22-bounded-research-batch) |
| <a id="d28"></a>D28 | Cockpit: one read-only projection and one tab; no writes | [c](../openspec/changes/archive/2026-10-22-client-cockpit) |
| <a id="d29"></a>D29 | v2: one projection, two native surfaces; transport same | [spec](../openspec/specs/cockpit/spec.md) |
| <a id="d30"></a>D30 | `DECISION.json` is the one brief source; CLI renders it | [spec](../openspec/specs/decision-brief/spec.md) |
| <a id="d32"></a>D32 | One case = one directory; `runs/` is the run set | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d33"></a>D33 | `case-<slug>`; `_*` is meta; legacy names never renamed | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d34"></a>D34 | Derived `CURRENT.md` compass; no `CASE.md` | [c](../openspec/changes/archive/2026-10-23-agent-navigation) |
| <a id="d35"></a>D35 | Manual = router + `reference/`; shims stay | [c](../openspec/changes/archive/2026-10-23-agent-navigation) |
| <a id="d37"></a>D37 | v8 starts at L0; `structure` is phase-aware | [c](../openspec/changes/archive/2026-10-23-on-demand-artifacts) |
| <a id="d38"></a>D38 | v9 is the brief boundary; v8 is legacy and not migrated | [c](../openspec/changes/archive/2026-10-23-decision-brief-minimum) |
| <a id="d39"></a>D39 | One projection and one store; conditional poll; no scan | [c](../openspec/changes/archive/2026-10-23-cockpit-decision-surface) |
| <a id="d40"></a>D40 | No view selector; the `Decision` tab is the only path | [c](../openspec/changes/archive/2026-10-23-cockpit-cta-tab-only) |
| <a id="d41"></a>D41 | Brand through public sidebar slots; host shell untouched | [c](../openspec/changes/archive/2026-10-23-cockpit-brand) |
| <a id="d44"></a>D44 | Closed formula registry; CNY efficiency is registered | [c](../openspec/changes/archive/2026-10-23-calc-cny-efficiency) |
| <a id="d45"></a>D45 | Basis digest v2; readiness is canonicalized by header | [c](../openspec/changes/archive/2026-10-23-basis-digest-readiness-versioned) |
| <a id="d46"></a>D46 | `config.yaml` is prompt input; a test proves it reaches | [config](../openspec/config.yaml) |
| <a id="d47"></a>D47 | `class: contract \| protected`; protected needs a D-line | [c](../openspec/changes/archive/2026-10-22-acceptance-satisfiable) |
| <a id="d48"></a>D48 | Project schema owns shape; `openspec:new` renders it | [schema](../openspec/schemas/bizsim/schema.yaml) |
| <a id="d49"></a>D49 | At most 2 capabilities and 4 A+M requirements | [c](../openspec/changes/archive/INDEX.md) |
| <a id="d50"></a>D50 | `INDEX.md` is generated by `openspec:index` and checked | [c](../openspec/changes/archive/INDEX.md) |
| <a id="d51"></a>D51 | Shape v2 is active-only; archived v1 is not re-graded | [c](../openspec/changes/archive/2026-10-24-shape-v2-closeout) |
| <a id="d52"></a>D52 | Card state pending/0/1/N plus `carried_by`; `毕业门` gone | [c](../openspec/changes/archive/2026-10-25-bridge-contract) |
| <a id="d53"></a>D53 | The capability map is a process contract and gate input | [c](../openspec/changes/archive/2026-10-25-bridge-governance) |
| <a id="d54"></a>D54 | Review shows A/M/R; cap A/M 4 and total 6 | [c](../openspec/changes/archive/2026-10-25-bridge-governance) |
| <a id="d55"></a>D55 | `openspec:archive` owns check, archive, index, card link | [c](../openspec/changes/archive/2026-10-25-bridge-closeout) |
| <a id="d56"></a>D56 | Tab body owns scroll via `CockpitShell`; host clips | [spec](../openspec/specs/cockpit/spec.md) |
| <a id="d57"></a>D57 | Token-only stylesheet; no `ui-primitives`, no boot dep | [c](../openspec/changes/archive/2026-10-25-cockpit-surface) |
| <a id="d58"></a>D58 | `pnpm pack` tarball; `engines.dsh` is the only source | [c](../openspec/changes/archive/2026-10-25-pack-distribution) |
| <a id="d59"></a>D59 | Pack identity fails closed; compatibility is schema (D69) | [c](../openspec/changes/archive/2026-10-25-case-portability) |
| <a id="d60"></a>D60 | Standalone L2: setup composes a home/web profile | [c](../openspec/changes/archive/2026-10-25-standalone-bootstrap) |
| <a id="d61"></a>D61 | First-use workspace under `<home>/workspace-documents` | [c](../openspec/changes/archive/2026-10-25-standalone-workspace-home) |
| <a id="d62"></a>D62 | Conformance follows FAQ 24; exceptions are named | [c](../openspec/changes/archive/2026-10-26-pack-conformance) |
| <a id="d64"></a>D64 | `_dist/` = tarball + manual; release gate pins version | [c](../openspec/changes/archive/2026-10-26-dist-export) |
| <a id="d65"></a>D65 | Polite guest: no global preset or tool state; locale base is D117 | [c](../openspec/changes/archive/2026-10-26-install-coexistence-hardening) |
| <a id="d68"></a>D68 | Log-first; receipt reconciles by seq/id | [c](../openspec/changes/archive/2026-10-27-portable-present-evidence) |
| <a id="d69"></a>D69 | Compatibility = schema/gate set, not code digest | [c](../openspec/changes/archive/2026-10-27-case-compat-and-migration) |
| <a id="d70"></a>D70 | `setup.json` is a schema-2 per-profile registry | [spec](../openspec/specs/deployment/spec.md) |
| <a id="d72"></a>D72 | One session-log adapter; unknown generation fails loud | [c](../openspec/changes/archive/2026-10-27-session-evidence-adapter) |
| <a id="d73"></a>D73 | USTAR export; archive is a move; purge is audited | [data](design/80-case-data.md) |
| <a id="d74"></a>D74 | `tests/lib` stays flat: one file per seam | [tests](../tests/lib/README.md) |
| <a id="d75"></a>D75 | Capability boundaries follow behavior, not doc size | [c](../openspec/changes/archive/2026-10-28-six-dimension-improvement) |
| <a id="d76"></a>D76 | Log-first; a receipt is evidence only if the log is gone | [c](../openspec/changes/archive/2026-10-28-publish-evidence-authority) |
| <a id="d77"></a>D77 | User method: case snapshot or deployer skill row only | [guide](guides/67-dsh-pack-conformance.md) |
| <a id="d78"></a>D78 | `behaviorDigest` is pack-level; composition is T-020 | [spec](../openspec/specs/distribution/spec.md) |
| <a id="d79"></a>D79 | Chinese output default, English identifiers, five-line brief; D118 sets per-run language | [c](../openspec/changes/archive/2026-10-28-executive-language) |
| <a id="d80"></a>D80 | New question via `新建推演`; host creates case and session | [c](../openspec/changes/archive/2026-10-29-new-simulation-entry) |
| <a id="d81"></a>D81 | Land `case-entry-integrity`, `bizsim-question-checkpoints`, then `bizsim-candidate-pev` | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d82"></a>D82 | Readiness starts from confirmed intent and acceptance | [c](../openspec/changes/archive/2026-10-30-issue-to-openspec-readiness) |
| <a id="d83"></a>D83 | Entry hardening only; no parallel create route | [c](../openspec/changes/archive/2026-10-30-case-entry-integrity) |
| <a id="d84"></a>D84 | `bizsim-question-checkpoints`: persist the question, derive H0, bind Basis | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d85"></a>D85 | Candidate PEV: per-plan history, retries, blocked status | [c](../openspec/changes/archive/2026-10-30-bizsim-candidate-pev) |
| <a id="d86"></a>D86 | STATUS.md is hand-written; `openspec:check` audits it | [c](../openspec/changes/archive/2026-10-30-openspec-status-audit) |
| <a id="d87"></a>D87 | Research shelf shape is checked live and archived | [c](../openspec/changes/archive/2026-10-30-research-shelf-gate) |
| <a id="d88"></a>D88 | First screen states evaluate/need/deliver/decide | [c](../openspec/changes/archive/2026-10-31-start-new-first-screen) |
| <a id="d89"></a>D89 | Run at `<workspace>/runs/case-<slug>`; cwd | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d90"></a>D90 | Session on the workspace, bound to the run | [c](../openspec/changes/archive/2026-11-01-workspace-session-identity) |
| <a id="d92"></a>D92 | Install is the host's: profile, plugin add, launch | [c](../openspec/changes/archive/2026-11-02-pack-dsh-native-install) |
| <a id="d93"></a>D93 | Distribution: six axes; retired words fail `terms` | [c](../openspec/changes/archive/2026-11-02-distribution-contract) |
| <a id="d94"></a>D94 | Profile is user-owned; setup records it and may create the bare web profile (D97) | [c](../openspec/changes/archive/2026-11-02-profile-ownership) |
| <a id="d95"></a>D95 | Data card: one fact per row; no second authority | [c](../openspec/changes/archive/2026-11-02-docs-conformance) |
| <a id="d96"></a>D96 | Five gates, three tracks; frontmatter is the state | [c](../openspec/changes/archive/2026-11-02-backlog-lifecycle) |
| <a id="d97"></a>D97 | Setup may create the bare web profile, then needs pack | [c](../openspec/changes/archive/2026-11-02-profile-ownership) |
| <a id="d98"></a>D98 | Tested DSH range; `engines.dsh` has a floor and cap | [guide](guides/67-dsh-pack-conformance.md) |
| <a id="d99"></a>D99 | Host owns the patch; `uninstall --legacy-rows` is it | [guide](guides/67-dsh-pack-conformance.md) |
| <a id="d100"></a>D100 | The official Agent Teams bundle is refused; no AT rows | [guide](guides/67-dsh-pack-conformance.md) |
| <a id="d101"></a>D101 | Closed run freezes trace; fallback without log | [design](design/70-feedback-and-traces.md) |
| <a id="d102"></a>D102 | Case-input rules have one home; init validates first | [c](../openspec/changes/archive/2026-11-04-case-creation-hardening) |
| <a id="d103"></a>D103 | Lax `checkJs`; runtime validators stay authority | [c](../openspec/changes/archive/2026-11-04-static-shape-gate) |
| <a id="d104"></a>D104 | Own-body decisions ≤40; the allowlist only shrinks | [c](../openspec/changes/archive/2026-11-04-complexity-budget) |
| <a id="d107"></a>D107 | Every commit runs `verify:fast`; push and CI full | [c](../openspec/changes/archive/2026-11-04-local-gates-simplify) |
| <a id="d108"></a>D108 | Known-file list plus new-file and total branch floors | [c](../openspec/changes/archive/2026-11-04-coverage-baseline-slim) |
| <a id="d109"></a>D109 | `pack-install` proves install; trace accepts `gate:` | [c](../openspec/changes/archive/2026-11-04-install-proof-once) |
| <a id="d110"></a>D110 | No unused locals/params; deliberate unused is `_name` | [c](../openspec/changes/archive/2026-11-04-static-unused) |
| <a id="d111"></a>D111 | Host pin rc.5; `engines.dsh` follows | [guide](guides/68-distribution.md) |
| <a id="d112"></a>D112 | Native order only; `dev/gui.sh` adds no fourth path | [guide](guides/63-dev-environment.md) |
| <a id="d113"></a>D113 | Root README is the product page; manual is complete | [c](../openspec/changes/archive/2026-11-08-readme-manual-user-path) |
| <a id="d114"></a>D114 | L0–L3 plus observations; L4 walkthrough is release | [evaluation](evaluation.md) |
| <a id="d115"></a>D115 | Fixed subagent role tools at depth 1; no AT rows | [c](../openspec/changes/archive/2026-11-11-worker-topology) |
| <a id="d116"></a>D116 | One run goal at the first human turn; publish or an H0 stop ends it | [c](../openspec/changes/archive/2026-11-11-run-goal-contract) |
| <a id="d117"></a>D117 | Bundle sets `locale.preference: zh`; user wins | [c](../openspec/changes/archive/2026-11-12-bilingual-default-locale) |
| <a id="d118"></a>D118 | Run records `zh`/`en`; structural headings stay English | [c](../openspec/changes/archive/2026-11-12-bilingual-run-language) |
| <a id="d119"></a>D119 | `state.session_id` records the creating session | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d120"></a>D120 | Locale in run settings; `--language` > locale > zh | [c](../openspec/changes/archive/2026-11-13-run-language-at-h0) |
| <a id="d121"></a>D121 | One `POSTURE_MAP`; `custom` = closest enum + note | [c](../openspec/changes/archive/2026-11-13-run-settings-custom-contract) |
| <a id="d122"></a>D122 | `session_id` is an owner; a new driver = a new case | [c](../openspec/changes/archive/2026-11-13-session-binding-ownership) |
| <a id="d123"></a>D123 | An H0 human stop completes the goal without a case | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d124"></a>D124 | H0 session sets cwd to the run before `bsim session` | [spec](../openspec/specs/run-protocol/spec.md) |
| <a id="d125"></a>D125 | Another owner's case: `mode: view`; bind still refuses | [c](../openspec/changes/archive/2026-11-13-session-open-view) |
| <a id="d126"></a>D126 | One tag = one artifact; a new artifact needs a bump | [guide](guides/65-release.md) |
| <a id="d127"></a>D127 | Suffixes name cost/entry; one runner; a skip fails | [c](../openspec/changes/archive/2026-11-13-test-lane-grammar) |
| <a id="d128"></a>D128 | Client is an ES module graph; `client.js` is generated | [c](../openspec/changes/archive/2026-11-13-client-module-graph) |
| <a id="d129"></a>D129 | Suffixes do not overlap; `.test.mjs` only in checks | [c](../openspec/changes/archive/2026-11-13-test-asset-naming) |
| <a id="d130"></a>D130 | Model-visible surface = recorded tarball snapshot | [c](../openspec/changes/archive/2026-11-13-model-visible-evidence) |
| <a id="d131"></a>D131 | P0/P1 need `本该红的检查`; permanent regression named | [c](../openspec/changes/archive/2026-11-13-bug-guard-loop) |
| <a id="d132"></a>D132 | Per-file uncovered-line ledger; ratchet down only | [c](../openspec/changes/archive/2026-11-13-product-file-floor) |
| <a id="d133"></a>D133 | Lane SSOT = `testing.md` + `lanes.mjs` | [c](../openspec/changes/archive/2026-11-13-test-asset-naming) |
| <a id="d134"></a>D134 | One projected Lead fixture replayed keylessly | [c](../openspec/changes/archive/2026-11-13-recorded-turn-baseline) |
| <a id="d135"></a>D135 | Headless wrapper mounts the local credential store | [wrapper](../dev/headless.sh) |
| <a id="d136"></a>D136 | Research tree: root materials, `candidates/`, assets | [c](../openspec/changes/archive/2026-11-14-research-thread-depth) |
| <a id="d137"></a>D137 | Every bug = fix change plus reproducible red→green | [c](../openspec/changes/archive/2026-11-14-bug-red-green-evidence) |
| <a id="d138"></a>D138 | One artifact channel; seam proofs; itemized ACs | [charter](../CHARTER.md) |
| <a id="d139"></a>D139 | Fail-closed artifact channel; writes emit G17–G20 | [c](../openspec/changes/archive/2026-11-15-artifact-channel-strict) |

## Superseded / Void

| ID | Retired decision | Superseded by / Home |
|---|---|---|
| <a id="d4"></a>D4 | Agent Teams is the full-run channel | superseded by [#d115](#d115); [research](../_backlog/_archive/research/2026-10-22-g8-agent-team-partial/2026-10-22-g8-agent-team-partial.md) |
| <a id="d20"></a>D20 | Flat runs: one directory is the whole variable set | superseded by [#d89](#d89), [#d90](#d90); [data](design/80-case-data.md) |
| <a id="d31"></a>D31 | No-candidate H1/H2 answered in one human ask | superseded by [#d84](#d84); [change](../openspec/changes/archive/2026-10-30-bizsim-question-checkpoints/proposal.md) |
| <a id="d36"></a>D36 | Workspace view labels `case`; `run_id` stays in `--json` | superseded by [#d90](#d90); [change](../openspec/changes/archive/2026-10-23-case-workspace-view/proposal.md) |
| <a id="d42"></a>D42 | Bundle defaults the GUI locale to zh via public config | superseded by [#d65](#d65), [#d117](#d117); [change](../openspec/changes/archive/2026-10-23-bilingual-locale/proposal.md) |
| <a id="d43"></a>D43 | Cases home lists DSH workspaces; never scans `runs/` | superseded by [#d90](#d90); [change](../openspec/changes/archive/2026-10-23-cockpit-cases-home/proposal.md) |
| <a id="d63"></a>D63 | `setup --from-tarball` installs the release artifact | void: the flag is rejected; [change](../openspec/changes/archive/2026-10-26-pack-runtime-alignment/proposal.md) |
| <a id="d66"></a>D66 | Pre-0.4.0 hardening: legacy profiles, defaults, summaries | void: 0.4.0 removed those writes; [guide](guides/66-standalone.md) |
| <a id="d67"></a>D67 | The case root defaults outside `$DSH_HOME` | superseded by [#d89](#d89), [#d90](#d90); [data](design/80-case-data.md) |
| <a id="d71"></a>D71 | Root: explicit, `BSIM_CASES`, setup, then `./runs` | superseded by [#d89](#d89), [#d90](#d90); [data](design/80-case-data.md) |
| <a id="d91"></a>D91 | Evidence-based profile ownership via `--profile-mode` | void: --profile-mode is retired; [change](../openspec/changes/archive/2026-11-02-pack-profile-ownership/proposal.md) |
| <a id="d105"></a>D105 | Coverage: new-file floor, 0% rule, per-file advisory | superseded by [#d108](#d108); [change](../openspec/changes/archive/2026-11-04-coverage-ratchet/design.md) |
| <a id="d106"></a>D106 | Gates tier by path; the install test reuses a report | superseded by [#d107](#d107); [change](../openspec/changes/archive/2026-11-04-fast-local-gates/design.md) |

## See also

- Where each decision's reasoning lives: [60-intent-carriers](design/60-intent-carriers.md)
- Archived change records: [changes/archive](../openspec/changes/archive/README.md)
