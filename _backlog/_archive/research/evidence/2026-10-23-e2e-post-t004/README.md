# Post-T-004 end-to-end check — 2026-10-23

Independent verification of the current state after T-004, T-013, the brand/locale
work, the CTA removal, and the H2 fix.

## A — repo/static

- `git status` clean; `pnpm verify` 9/9; `pnpm test` **333/333** (after the F-01 fix);
  `pnpm openspec:check` PASS; `openspec:audit` 38/38 complete; live cards none.
- T-016 is the only fired follow-up; T-004/T-013/T-015 are resolved.

## B — T-004 closed run

- `bsim status`: run_type `decision_review`, phase **closed**, active_decision
  `DEC-004`, session_id `null`.
- `DEC-001` frame_run confirm, `DEC-002` basis_authorize approve, `DEC-003`
  review_route finalize, `DEC-004` candidate_disposition adopt (candidate none).
- `final`/`brief`/`review`/`pev`/`panel`/`assessment` gates: **PASS**.
- `deliverables/FINAL.md` + `assessment/DECISION.json` present.
- Panel: cfo/coo/customer_market/ai_tech conditional; outside_director oppose
  (4+1); PEV-A iter-3 `validation_verdict: pass`.
- T-004 trigger: **resolved** (closed/presented; publish blocked by session_id).
- `bsim publish`: **fails** `session_id not linked`; no session/trace was forged.
- **F-01 found and fixed**: a closed run kept `status: draft_by_agent`; the
  advance now records `accepted_working_view` for `closed` (bug card
  `2026-10-23-closed-status-draft`; tests in `did-settlement` and `lifecycle`).
  The current T-004 state is repaired with the same idempotent
  `bsim advance --to closed` path (not a hand edit): `status` is now
  `accepted_working_view`. The idempotent re-advance re-runs the closed gates;
  it does not bypass them.

## C — live Web GUI

- Dev GUI `127.0.0.1:3135`, `DSH_HOME=runtime/harness-home`, zh-CN, brand **BizSim**.
- `BizSim Cases`: `sample-4` and `sample-3` listed and openable;
  `case-acme-ai-cost` **absent** (T-016 registered-workspace boundary);
  `另有工作区不是案件: 9`. Screenshots: [`cases-1280.png`](cases-1280.png),
  [`cases-open-1280.png`](cases-open-1280.png).
- Cockpit Brief: `决策简报`, `有条件进入 · 中`, `FINAL`; the
  `Open full case`/`打开完整决策` control is **absent**. Screenshot:
  [`cockpit-1280.png`](cockpit-1280.png).
- Decision view: `最可能改变判断的` renders. Screenshot:
  [`decision-1280.png`](decision-1280.png).
- Keyboard-only: from the page start, tab stops 24 `对话`, 25 `轨迹`, 26 `决策`;
  Enter opens the view. Screenshot: [`keyboard-1280.png`](keyboard-1280.png).
- 390: [`decision-390.png`](decision-390.png); dark:
  [`decision-dark-1280.png`](decision-dark-1280.png).
- Console errors: `[]`. No client `runs/` scan; the cases page posts the bounded
  registered workspace paths.

## D — verdict

- PASS: A, B (phase closed and all run gates), C.
- F-01: fixed in code + regression tests, including the current T-004 state via
  the idempotent `bsim advance --to closed`; status is `accepted_working_view`.
- The only remaining product/host item is **T-016**: a real BP must be driven by a
  case-cwd Lead session (working model adapter + registered workspace) for a
  genuine `present`/`publish`. The current run's FINAL/decision brief are
  presented; official publish is not retrofitted.
