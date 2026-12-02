---
status: 已修
opened: 2026-12-03
severity: P2
fix: projection-reader-single-owner
review: agent
reviewed: 2026-12-02
reviewer: subagent:863d0902-ff6d-4984-af8b-b0f05174ab30
review_note: independent review PASS; backlog:prove-red BUG-377 RED then GREEN
---

# BUG-377: /bizsim/projection reports reliability.panel state=ok and step panel=ran when the only panel verdict JSON is truncated/corrupt

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C5（`runtime/explore/c5-r2-2026-12-02/`）。

## 症状

回合中途写入截断/损坏的 `panel/verdicts/cfo.json`（如 `{"lens":"cfo","verdict":`）后发生模型故障，对同一 run 读三方 oracle：
- 权威门禁 `bsim check <run> --gate panel`：exit `1`，`FAIL panel`（`cfo.json: Unexpected end of JSON input`、`panel needs >=3 distinct lenses; found none`）。
- `/bizsim/projection?detail=process`：`verdicts: []`、`phases[reviewed].artifacts: [{"id":"panel","present":false,"na":false}]`、`errors: ["panel/verdicts/cfo.json: Unexpected end of JSON input"]`。
- **`/bizsim/projection`（summary 投影）**：
  - `reliability.panel`: `{"seats": 1, "distribution": {"support": 0, "conditional": 0, "oppose": 0, "other": 0}, "state": "ok"}`
  - `process.steps` 中 panel 项：`{"id": "panel", "state": "ran"}`

预期行为出处：`openspec/specs/cockpit/projection/spec.md`、`CHARTER.md` §12、作战卡 C5 Oracle（不能将残缺/不可读产物误报为可用完成）。

## 根因

- **trigger**：`panel/verdicts/` 中仅存在截断/损坏的 `.json` 文件（如 `cfo.json` 含不完整 JSON）时调用 `/bizsim/projection`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs::panelStats` 在解析失败跳过文件后仍返回 `seats: names.length`（未区分成功解析数与损坏数），导致 `reliability.panel` 报 `seats: 1, state: 'ok'`；同时 `processEvidence` 调用仅检查 `.json` 后缀的 `hasVerdict`，把 `process.steps[panel]` 报为 `'ran'`。
- **owner**：`packages/bizsim-pack/src/cockpit/projection.mjs`（`panelStats`、`reliability`、`processEvidence` 共用同一份有效解析统计）。
- **boundary**：合法 verdict JSON 仍计入 `seats` 并报 `ok`/`ran`；无 `panel/` 目录仍报 `missing`；部分合法 + 部分损坏时 `seats` 仅计合法数并在 `errors[]` 报告损坏文件。
- **falsifier**：反向补丁恢复 `seats: names.length` 与基于文件名的 `hasVerdict`，损坏 verdict 回归立刻误报 `state: 'ok'` 与 `panel: 'ran'` 变红。

## 复现

```sh
node --test --test-name-pattern="corrupt panel verdict JSON degrades reliability.panel and process step instead of reporting ok/ran" tests/lib/cockpit/cockpit-process.spec.mjs
```

## 本该红的检查

- **space**：投影测试仅覆盖了空目录与合法 JSON，未覆盖“存在 `.json` 文件但内容截断损坏”的半成品状态。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-369-review-route-stop-offers-unacceptable-h2
- 同组: BUG-369-review-route-stop-offers-unacceptable-h2, BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl, BUG-371-pev-projection-reports-pass-while-pev-gate-fails, BUG-373-process-projection-marks-superseded-as-active, BUG-374-non-advancing-or-stale-decision-hides-pending-hitl, BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev, BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json
- 不并组: BUG-357 (archived in `navigation-decision-authority`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: corrupt panel verdict JSON degrades reliability.panel and process step instead of reporting ok/ran
- 边界保持绿：合法 panel verdict 仍报 `ok`/`ran`，空 `panel/` 仍报 `missing`。

## 红绿证据

- 先红: `node --test --test-name-pattern="corrupt panel verdict JSON degrades reliability.panel and process step instead of reporting ok/ran" tests/lib/cockpit/cockpit-process.spec.mjs` -> FAIL (`AssertionError: corrupt-only panel must not report ok: {"seats":1,"distribution":{"support":0,"conditional":0,"oppose":0,"other":0},"state":"ok"}`)
- 后绿: 同一命令 -> pass (1/1); cockpit/client/consistency 套件 162/162 pass
- 变异: `pnpm backlog:prove-red BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -88,22 +88,18 @@ function panelStats(runDir, errors) {
     return null;
   }
   const distribution = { support: 0, conditional: 0, oppose: 0, other: 0 };
-  let seats = 0;
-  let invalid = 0;
   for (const name of names) {
     const res = readJsonObject(runDir, path.join('panel/verdicts', name));
     if (!res.ok) {
       errors.push(`panel/verdicts/${name}: ${res.error.message}`);
-      invalid += 1;
       continue;
     }
-    seats += 1;
     const verdict = res.value.verdict;
     const bucket = panelVerdictClass(verdict);
     if (bucket === 'support') distribution.support += 1;
     else if (bucket === 'conditional') distribution.conditional += 1;
     else if (bucket === 'oppose') distribution.oppose += 1;
     else distribution.other += 1;
   }
-  return { seats, invalid, distribution };
+  return { seats: names.length, distribution };
 }
```

## 修复关联

- 修复 change：`projection-reader-single-owner`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/projection.mjs`
- 回归测试：`tests/lib/cockpit/cockpit-process.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`panelStats` 只计有效解析的 verdict 个数并同时返回 `invalid` 计数，`reliability.panel` 与 `process.steps[panel]` 共用同一份 `panel` 统计，不再按 `.json` 文件名误报 `ok`/`ran`。
