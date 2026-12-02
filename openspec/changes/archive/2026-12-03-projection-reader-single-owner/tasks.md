# Tasks: projection-reader-single-owner

## 1. RED Regressions & Implementation

- [x] 1.1 Add 7 RED regression tests across `tests/lib/cockpit/cockpit-blocked.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, and `tests/lib/cockpit/consistency-oracle.spec.mjs` (covering `BUG-369`, `BUG-370`, `BUG-371`, `BUG-373`, `BUG-374`, `BUG-375`, `BUG-377`) and observe 7/7 RED before implementation.
- [x] 1.2 Reject `candidate_disposition` on `review_route === 'stop'` in `packages/bizsim-pack/src/lib/decisions.mjs`.
- [x] 1.3 Fix `pendingHitl` (`exhausted` at `candidates`, `revise`/stale-digest `due`), `selectLatestPevLane` (fail-first, lane priority), and `panelStats`/`processEvidence` in `packages/bizsim-pack/src/cockpit/projection.mjs`.
- [x] 1.4 Update `packages/bizsim-pack/src/cockpit/process.mjs` (`selectLatestPevLane`, `superseded` stage, `candidatesBlocked` summary, `exhausted` blocked exception), `packages/bizsim-pack/src/cockpit/cases.mjs` (`status`), `packages/bizsim-pack/src/client/cases.mjs` (`groupCases`), bilingual dictionaries (`packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`), and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.5 Strengthen `probes/e2e/consistency.mjs` (`oracleProblems` + `judge`) over all 6 inconsistency classes.

## 2. Sighting & Closeout

- [x] 2.1 Verify all cockpit/client/consistency suites pass GREEN (162/162) and refresh `checks/test/suite-census.json`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on all 7 cards, move all 7 to `已落修`, and prepare for `prove-red` and independent review.

## Delivery Record

- 外部行为: 驾驶舱投影（`/bizsim/projection`、`detail=process`、`/bizsim/cases`）、客户端分组与一致性探针（`probes/e2e/consistency.mjs`）统一对齐单一写者与门禁真相：`review_route=stop` 拒写且不投影 H2；`candidates` 阶段重试耗尽投影为 `blocked` HITL 与 `candidatesBlocked`/`blocked` 异常；PEV 校验按 lane 各自最新迭代并采用 fail-first 汇总；`superseded` 终态展示 `superseded` 阶段并归入已结组；`frame_run=revise`/`basis_authorize=revise`/过期 `basis_digest` 保持待决 HITL 可见；损坏 verdict JSON 降级为 `unreadable`；`consistency.mjs` 独立捕获全部 6 类坏投影。
- 影响面: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `probes/e2e/consistency.mjs`, `tests/lib/cockpit/cockpit-blocked.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol / cockpit reader & oracle single-owner divergence (F1)
- 选层理由: `tests/lib/cockpit/{cockpit-blocked,cockpit-process,consistency-oracle}.spec.mjs` 在库边界直接验证投影、进程文档、分组逻辑与探针反例矩阵（<2s），辅以 `cockpit-client.spec.mjs`、`cockpit-documents.spec.mjs`、`cockpit.e2e.mjs`、`reachability.spec.mjs`、`cross-consumer-dirty-home.e2e.mjs` 全量防回归。
- 台阶: 2
- 实际跑了什么: `pnpm build:client`; `node checks/test/census.mjs --write` (228 suites); `node --test tests/lib/cockpit/cockpit-blocked.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/cockpit/consistency-oracle.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/lib/cockpit/reachability.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/cli/cross-consumer-dirty-home.e2e.mjs` (162/162 pass); `pnpm backlog:prove-red` (7/7 cards BUG-369/370/371/373/374/375/377 RED→GREEN PASS); `pnpm verify:fast` (21/21 PASS); independent review (`subagent:863d0902-ff6d-4984-af8b-b0f05174ab30`) PASS
- 证据坐标: `tests/lib/cockpit/cockpit-blocked.spec.mjs :: review_route=stop refuses candidate_disposition in both writer and projection`, `retry exhaustion at phase=candidates projects blocked hitl and blocked process summary/exception`, `frame_run revise, basis_authorize revise, and stale basis_digest keep pending HITL visible`; `tests/lib/cockpit/cockpit-process.spec.mjs :: PEV projection and process report fail when candidate pev/c fails behind higher pev/a iter or earlier set member fails`, `superseded runs project superseded process stage and group under closed instead of active`, `corrupt panel verdict JSON degrades reliability.panel and process step instead of reporting ok/ran`; `tests/lib/cockpit/consistency-oracle.spec.mjs :: the oracle catches stop contradiction, exhausted-at-candidates, PEV/panel false ok, superseded active process, and hidden revise/stale HITL`
- 先红检查: 7/7 FAIL before implementation (`writer must refuse candidate_disposition on review_route=stop`, `exhausted candidates hitl=undefined`, `frame_run revise hitl=undefined`, `PEV hid fail behind iter-2 pass`, `superseded phase state='current'`, `corrupt panel state='ok'`, `oracleProblems=[]`), verified via `pnpm backlog:prove-red` on all 7 cards
- 未执行的检查: Cluster C2 full `pnpm test:spec` (run right after archive)

## Deviation Register

- none: landed as scoped without changing `vendor/dsh` or pinned module surfaces.
