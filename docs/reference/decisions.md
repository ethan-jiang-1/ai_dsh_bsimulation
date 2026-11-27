# Decision ledger (D-*)

> Read when: you need the one-line index of durable decisions or the row a
> retired decision moved to.

One route per decision; rationale lives in the linked change, spec, or research. Home hops: [decision-homes](decision-homes.md).

## Active decisions

| ID | One-line decision | Home |
|---|---|---|
| <a id="d1"></a>D1 | DSH is the skeleton; `vendor/dsh` pinned (rc.5) | [h](decision-homes.md#d1) |
| <a id="d2"></a>D2 | One publish unit: `packages/bizsim-pack` | [h](decision-homes.md#d2) |
| <a id="d3"></a>D3 | Roster: lead/analyst/critic/panelist/validator; Finance optional | [h](decision-homes.md#d3) |
| <a id="d5"></a>D5 | PEV v2: assessment + candidate lanes; no self-validation | [h](decision-homes.md#d5) |
| <a id="d6"></a>D6 | No `notes/` or `_backlog/plans/`; methods live in `openspec/methods/` | [h](decision-homes.md#d6) |
| <a id="d7"></a>D7 | `bsim` is the only state writer; product/dev gates differ | [h](decision-homes.md#d7) |
| <a id="d8"></a>D8 | Calculator is a separate model layer from the Basis | [h](decision-homes.md#d8) |
| <a id="d9"></a>D9 | Fewest changes; capability and landing boundaries | [h](decision-homes.md#d9) |
| <a id="d10"></a>D10 | Isolated `DSH_HOME`; `~/.dsh`/`3080` are read-only | [h](decision-homes.md#d10) |
| <a id="d11"></a>D11 | Headless H0 reads `human/ANSWERS.json`; H1/H2 stay human | [h](decision-homes.md#d11) |
| <a id="d12"></a>D12 | FINAL is gated on the H2 `candidate_disposition` row | [h](decision-homes.md#d12) |
| <a id="d13"></a>D13 | `@fission-ai/openspec` pinned; `openspec:check` strict | [h](decision-homes.md#d13) |
| <a id="d14"></a>D14 | H2 disposition only at `reviewed`/`validated`; closed refuses | [h](decision-homes.md#d14) |
| <a id="d15"></a>D15 | Trace gate: completed turn + provable cwd/preset | [h](decision-homes.md#d15) |
| <a id="d16"></a>D16 | `basis.json` is source; conflicts are human | [h](decision-homes.md#d16) |
| <a id="d17"></a>D17 | Numbers in `## Derived Metrics`; base-only needs why | [h](decision-homes.md#d17) |
| <a id="d18"></a>D18 | FINAL human row cites `DEC-*`; panel brief cites `B-*` | [h](decision-homes.md#d18) |
| <a id="d19"></a>D19 | Brief-only v1; advisory, retro, and non-BP have triggers | [h](decision-homes.md#d19) |
| <a id="d21"></a>D21 | H0 `GOAL.md`; confirm, basis, route review | [h](decision-homes.md#d21) |
| <a id="d22"></a>D22 | Evidence names iteration and digest; PEV sees active only | [h](decision-homes.md#d22) |
| <a id="d23"></a>D23 | D-IDs carry settlement; FINAL cites only settled D-IDs | [h](decision-homes.md#d23) |
| <a id="d24"></a>D24 | Closed `formula_ref`; calc writes, gate recomputes | [h](decision-homes.md#d24) |
| <a id="d25"></a>D25 | Plans declare `plan_level`; `validated` needs the matrix | [h](decision-homes.md#d25) |
| <a id="d26"></a>D26 | Block is human-routed; rerun returns to material basis | [h](decision-homes.md#d26) |
| <a id="d27"></a>D27 | One approved exact-URL fetch; reference-only | [h](decision-homes.md#d27) |
| <a id="d28"></a>D28 | Cockpit: one read-only projection and one tab; no writes | [h](decision-homes.md#d28) |
| <a id="d29"></a>D29 | v2: one projection, two native surfaces; transport same | [h](decision-homes.md#d29) |
| <a id="d30"></a>D30 | `DECISION.json` is the one brief source; CLI renders it | [h](decision-homes.md#d30) |
| <a id="d32"></a>D32 | One case = one directory; `runs/` is the run set | [h](decision-homes.md#d32) |
| <a id="d33"></a>D33 | `case-<slug>`; `_*` is meta; legacy names never renamed | [h](decision-homes.md#d33) |
| <a id="d34"></a>D34 | Derived `CURRENT.md` compass; no `CASE.md` | [h](decision-homes.md#d34) |
| <a id="d35"></a>D35 | Manual = router + `reference/`; shims stay | [h](decision-homes.md#d35) |
| <a id="d37"></a>D37 | v8 starts at L0; `structure` is phase-aware | [h](decision-homes.md#d37) |
| <a id="d38"></a>D38 | v9 is the brief boundary; v8 is legacy and not migrated | [h](decision-homes.md#d38) |
| <a id="d39"></a>D39 | One projection and one store; conditional poll; no scan | [h](decision-homes.md#d39) |
| <a id="d40"></a>D40 | No view selector; the `Decision` tab is the only path | [h](decision-homes.md#d40) |
| <a id="d41"></a>D41 | Brand through public sidebar slots; host shell untouched | [h](decision-homes.md#d41) |
| <a id="d44"></a>D44 | Closed formula registry; CNY efficiency is registered | [h](decision-homes.md#d44) |
| <a id="d45"></a>D45 | Basis digest v2; readiness is canonicalized by header | [h](decision-homes.md#d45) |
| <a id="d46"></a>D46 | `config.yaml` is prompt input; a test proves it reaches | [h](decision-homes.md#d46) |
| <a id="d47"></a>D47 | `class: contract \| protected`; protected needs a D-line | [h](decision-homes.md#d47) |
| <a id="d48"></a>D48 | Project schema owns shape; `openspec:new` renders it | [h](decision-homes.md#d48) |
| <a id="d49"></a>D49 | At most 2 capabilities and 4 A+M requirements | [h](decision-homes.md#d49) |
| <a id="d50"></a>D50 | `INDEX.md` is generated by `openspec:index` and checked | [h](decision-homes.md#d50) |
| <a id="d51"></a>D51 | Shape v2 is active-only; archived v1 is not re-graded | [h](decision-homes.md#d51) |
| <a id="d52"></a>D52 | Card state pending/0/1/N plus `carried_by`; `毕业门` gone | [h](decision-homes.md#d52) |
| <a id="d53"></a>D53 | The capability map is a process contract and gate input | [h](decision-homes.md#d53) |
| <a id="d54"></a>D54 | Review shows A/M/R; cap A/M 4 and total 6 | [h](decision-homes.md#d54) |
| <a id="d55"></a>D55 | `openspec:archive` owns check, archive, index, card link | [h](decision-homes.md#d55) |
| <a id="d56"></a>D56 | Tab body owns scroll via `CockpitShell`; host clips | [h](decision-homes.md#d56) |
| <a id="d57"></a>D57 | Shell-static `ui-primitives` via fallback adapter; token CSS, no runtime dep | [h](decision-homes.md#d57) |
| <a id="d58"></a>D58 | `pnpm pack` tarball; `engines.dsh` is the only source | [h](decision-homes.md#d58) |
| <a id="d59"></a>D59 | Pack identity fails closed; compatibility is schema (D69) | [h](decision-homes.md#d59) |
| <a id="d60"></a>D60 | Standalone L2: setup composes a home/web profile | [h](decision-homes.md#d60) |
| <a id="d61"></a>D61 | First-use workspace under `<home>/workspace-documents` | [h](decision-homes.md#d61) |
| <a id="d62"></a>D62 | Conformance follows FAQ 24; exceptions are named | [h](decision-homes.md#d62) |
| <a id="d64"></a>D64 | `_dist/` = tarball + manual; release gate pins version | [h](decision-homes.md#d64) |
| <a id="d65"></a>D65 | Polite guest: no global preset or tool state; locale base is D117 | [h](decision-homes.md#d65) |
| <a id="d68"></a>D68 | Log-first; receipt reconciles by seq/id | [h](decision-homes.md#d68) |
| <a id="d69"></a>D69 | Compatibility = schema/gate set, not code digest | [h](decision-homes.md#d69) |
| <a id="d70"></a>D70 | `setup.json` is a schema-2 per-profile registry | [h](decision-homes.md#d70) |
| <a id="d72"></a>D72 | One session-log adapter; unknown generation fails loud | [h](decision-homes.md#d72) |
| <a id="d73"></a>D73 | USTAR export; archive is a move; purge is audited | [h](decision-homes.md#d73) |
| <a id="d74"></a>D74 | `tests/lib` stays flat: one file per seam | [h](decision-homes.md#d74) |
| <a id="d75"></a>D75 | Capability boundaries follow behavior, not doc size | [h](decision-homes.md#d75) |
| <a id="d76"></a>D76 | Log-first; a receipt is evidence only if the log is gone | [h](decision-homes.md#d76) |
| <a id="d77"></a>D77 | User method: case snapshot or deployer skill row only | [h](decision-homes.md#d77) |
| <a id="d78"></a>D78 | `behaviorDigest` is pack-level; composition is T-020 | [h](decision-homes.md#d78) |
| <a id="d79"></a>D79 | Chinese output default, English identifiers, five-line brief; D118 sets per-run language | [h](decision-homes.md#d79) |
| <a id="d81"></a>D81 | Land `case-entry-integrity`, `bizsim-question-checkpoints`, then `bizsim-candidate-pev` | [h](decision-homes.md#d81) |
| <a id="d82"></a>D82 | Readiness starts from confirmed intent and acceptance | [h](decision-homes.md#d82) |
| <a id="d83"></a>D83 | Entry hardening only; no parallel create route | [h](decision-homes.md#d83) |
| <a id="d84"></a>D84 | `bizsim-question-checkpoints`: persist the question, derive H0, bind Basis | [h](decision-homes.md#d84) |
| <a id="d85"></a>D85 | Candidate PEV: per-plan history, retries, blocked status | [h](decision-homes.md#d85) |
| <a id="d86"></a>D86 | STATUS.md is hand-written; `openspec:check` audits it | [h](decision-homes.md#d86) |
| <a id="d87"></a>D87 | Research shelf shape is checked live and archived | [h](decision-homes.md#d87) |
| <a id="d88"></a>D88 | First screen states evaluate/need/deliver/decide | [h](decision-homes.md#d88) |
| <a id="d89"></a>D89 | Run at `<workspace>/runs/case-<slug>`; cwd | [h](decision-homes.md#d89) |
| <a id="d90"></a>D90 | Session on the workspace, bound to the run | [h](decision-homes.md#d90) |
| <a id="d92"></a>D92 | Install is the host's: profile, plugin add, launch | [h](decision-homes.md#d92) |
| <a id="d93"></a>D93 | Distribution: six axes; retired words fail `terms` | [h](decision-homes.md#d93) |
| <a id="d94"></a>D94 | Profile is user-owned; setup records it and may create the bare web profile (D97) | [h](decision-homes.md#d94) |
| <a id="d95"></a>D95 | Data card: one fact per row; no second authority | [h](decision-homes.md#d95) |
| <a id="d96"></a>D96 | Five gates, three tracks; frontmatter is the state | [h](decision-homes.md#d96) |
| <a id="d97"></a>D97 | Setup may create the bare web profile, then needs pack | [h](decision-homes.md#d97) |
| <a id="d98"></a>D98 | Tested DSH range; `engines.dsh` has a floor and cap | [h](decision-homes.md#d98) |
| <a id="d99"></a>D99 | Host owns the patch; `uninstall --legacy-rows` is it | [h](decision-homes.md#d99) |
| <a id="d100"></a>D100 | The official Agent Teams bundle is refused; no AT rows | [h](decision-homes.md#d100) |
| <a id="d101"></a>D101 | Closed run freezes trace; fallback without log | [h](decision-homes.md#d101) |
| <a id="d102"></a>D102 | Case-input rules have one home; init validates first | [h](decision-homes.md#d102) |
| <a id="d103"></a>D103 | Lax `checkJs`; runtime validators stay authority | [h](decision-homes.md#d103) |
| <a id="d104"></a>D104 | Own-body decisions ≤40; the allowlist only shrinks | [h](decision-homes.md#d104) |
| <a id="d107"></a>D107 | Every commit runs `verify:fast`; push and CI full | [h](decision-homes.md#d107) |
| <a id="d108"></a>D108 | Known-file list plus new-file and total branch floors | [h](decision-homes.md#d108) |
| <a id="d109"></a>D109 | `pack-install` proves install; trace accepts `gate:` | [h](decision-homes.md#d109) |
| <a id="d110"></a>D110 | No unused locals/params; deliberate unused is `_name` | [h](decision-homes.md#d110) |
| <a id="d111"></a>D111 | Host pin rc.5; `engines.dsh` follows | [h](decision-homes.md#d111) |
| <a id="d112"></a>D112 | Native order only; `tools/dev/gui.sh` adds no fourth path | [h](decision-homes.md#d112) |
| <a id="d113"></a>D113 | Root README is the product page; manual is complete | [h](decision-homes.md#d113) |
| <a id="d114"></a>D114 | L0–L3 plus observations; L4 walkthrough is release | [h](decision-homes.md#d114) |
| <a id="d115"></a>D115 | Fixed subagent role tools at depth 1; no AT rows | [h](decision-homes.md#d115) |
| <a id="d116"></a>D116 | One run goal at the first human turn; publish or an H0 stop ends it | [h](decision-homes.md#d116) |
| <a id="d117"></a>D117 | Bundle sets `locale.preference: zh`; user wins | [h](decision-homes.md#d117) |
| <a id="d118"></a>D118 | Run records `zh`/`en`; structural headings stay English | [h](decision-homes.md#d118) |
| <a id="d119"></a>D119 | `state.session_id` records the creating session | [h](decision-homes.md#d119) |
| <a id="d120"></a>D120 | Locale in run settings; `--language` > locale > zh | [h](decision-homes.md#d120) |
| <a id="d121"></a>D121 | One `POSTURE_MAP`; `custom` = closest enum + note | [h](decision-homes.md#d121) |
| <a id="d122"></a>D122 | `session_id` is an owner; a new driver = a new case | [h](decision-homes.md#d122) |
| <a id="d123"></a>D123 | An H0 human stop completes the goal without a case | [h](decision-homes.md#d123) |
| <a id="d124"></a>D124 | H0 session sets cwd to the run before `bsim session` | [h](decision-homes.md#d124) |
| <a id="d125"></a>D125 | Another owner's case: `mode: view`; bind still refuses | [h](decision-homes.md#d125) |
| <a id="d126"></a>D126 | One tag = one artifact; a new artifact needs a bump | [h](decision-homes.md#d126) |
| <a id="d127"></a>D127 | Suffixes name cost/entry; one runner; a skip fails | [h](decision-homes.md#d127) |
| <a id="d128"></a>D128 | Client is an ES module graph; `client.js` is generated | [h](decision-homes.md#d128) |
| <a id="d129"></a>D129 | Suffixes do not overlap; `.test.mjs` only in checks | [h](decision-homes.md#d129) |
| <a id="d130"></a>D130 | Model-visible surface = recorded tarball snapshot | [h](decision-homes.md#d130) |
| <a id="d131"></a>D131 | P0/P1 need `本该红的检查`; permanent regression named | [h](decision-homes.md#d131) |
| <a id="d132"></a>D132 | Per-file uncovered-line ledger; ratchet down only | [h](decision-homes.md#d132) |
| <a id="d133"></a>D133 | Lane SSOT = `testing.md` + `lanes.mjs` | [h](decision-homes.md#d133) |
| <a id="d134"></a>D134 | One projected Lead fixture replayed keylessly | [h](decision-homes.md#d134) |
| <a id="d135"></a>D135 | Headless wrapper mounts the local credential store | [h](decision-homes.md#d135) |
| <a id="d136"></a>D136 | Research tree: root materials, `candidates/`, assets | [h](decision-homes.md#d136) |
| <a id="d137"></a>D137 | Every bug = fix change plus reproducible red→green | [h](decision-homes.md#d137) |
| <a id="d138"></a>D138 | One artifact channel; seam proofs; itemized ACs | [h](decision-homes.md#d138) |
| <a id="d139"></a>D139 | Fail-closed artifact channel; writes emit G17–G20 | [h](decision-homes.md#d139) |
| <a id="d141"></a>D141 | Entry tree: `checks/`=judge, `probes/`=show, `tools/`=operate; `dev/` is a group | [h](decision-homes.md#d141) |
| <a id="d142"></a>D142 | Surface positioning is gated: README first screen = contract; one verb per root; redirect ledger | [h](decision-homes.md#d142) |
| <a id="d143"></a>D143 | Maintenance faces classify products: an entry is a shebang file, libraries/data need no exception row, one writer per tracked artifact | [h](decision-homes.md#d143) |
| <a id="d144"></a>D144 | A new DSH home inherits the user environment's missing credential references at boot | [h](decision-homes.md#d144) |
| <a id="d145"></a>D145 | One entry: a new session plus a pasted BP; the 新建推演 tab/form is retired | [h](decision-homes.md#d145) |
| <a id="d146"></a>D146 | `docs/` is four-quadrant (`docs/README.md`); methods and triggers live in `openspec/` without `_backlog/` reverse deps | [h](decision-homes.md#d146) |

## Superseded / Void

| ID | Retired decision | Superseded by / Home |
|---|---|---|
| <a id="d4"></a>D4 | Agent Teams is the full-run channel | [h](decision-homes.md#d4) [#d115](#d115) |
| <a id="d20"></a>D20 | Flat runs: one directory is the whole variable set | [h](decision-homes.md#d20) [#d89](#d89) [#d90](#d90) |
| <a id="d31"></a>D31 | No-candidate H1/H2 answered in one human ask | [h](decision-homes.md#d31) [#d84](#d84) |
| <a id="d36"></a>D36 | Workspace view labels `case`; `run_id` stays in `--json` | [h](decision-homes.md#d36) [#d90](#d90) |
| <a id="d42"></a>D42 | Bundle defaults the GUI locale to zh via public config | [h](decision-homes.md#d42) [#d65](#d65) [#d117](#d117) |
| <a id="d43"></a>D43 | Cases home lists DSH workspaces; never scans `runs/` | [h](decision-homes.md#d43) [#d90](#d90) |
| <a id="d63"></a>D63 | `setup --from-tarball` installs the release artifact | [h](decision-homes.md#d63) void: |
| <a id="d66"></a>D66 | Pre-0.4.0 hardening: legacy profiles, defaults, summaries | [h](decision-homes.md#d66) void: |
| <a id="d67"></a>D67 | The case root defaults outside `$DSH_HOME` | [h](decision-homes.md#d67) [#d89](#d89) [#d90](#d90) |
| <a id="d71"></a>D71 | Root: explicit, `BSIM_CASES`, setup, then `./runs` | [h](decision-homes.md#d71) [#d89](#d89) [#d90](#d90) |
| <a id="d80"></a>D80 | New question via `新建推演`; host creates case and session | [h](decision-homes.md#d80) void: D145 |
| <a id="d91"></a>D91 | Evidence-based profile ownership via `--profile-mode` | [h](decision-homes.md#d91) void: |
| <a id="d105"></a>D105 | Coverage: new-file floor, 0% rule, per-file advisory | [h](decision-homes.md#d105) [#d108](#d108) |
| <a id="d106"></a>D106 | Gates tier by path; the install test reuses a report | [h](decision-homes.md#d106) [#d107](#d107) |
| <a id="d140"></a>D140 | Maintenance surfaces: judge/show/operate by product; `checks/` mixed; moves deferred | [h](decision-homes.md#d140) [#d141](#d141) |

## See also

- Where each decision's reasoning lives: [dev-loop](../engineering/dev-loop.md#intent-carriers)
- Decision home index: [homes](decision-homes.md)
- Archived change records: [changes/archive](../../openspec/changes/archive/README.md)
