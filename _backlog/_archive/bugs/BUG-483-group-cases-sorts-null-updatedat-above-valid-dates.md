---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-cockpit-settings-whatif-and-surfaces
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Archived with Batch B cluster fix-cockpit-settings-whatif-and-surfaces; independent review by subagent:e20a4bd5 PASS; backlog:prove-red RED->GREEN verified.
---

# BUG-483: groupCases sorts null or undefined updatedAt cases ahead of valid ISO timestamps

## 症状

在 `Cases` 面板渲染案件列表时，若某损坏或降级案件行的 `updatedAt` 为 `null` 或 `undefined`，`groupCases` 会将其排在所有正常带 ISO 时间戳（如 `2026-12-04T00:00:00Z`）的案件最前面（顺序：`case-undef`、`case-null`、`case-valid`）。

## 根因

`groupCases`（`packages/bizsim-pack/src/client/cases.mjs`）使用 `String(right.row && right.row.updatedAt).localeCompare(String(left.row && left.row.updatedAt))` 进行降序排序，未像同文件的 `joinCases` 那样写 `|| ''` 兜底。结果 `null` 与 `undefined` 被转成字面字符串 `"null"` 与 `"undefined"`，在字典序上大于数字开头的时间戳 `"2026-..."`（`'u' > 'n' > '2'`），把缺时间戳或损坏案件顶到列表顶部。

- Boundary：两条都具有合法 ISO 时间戳的案件之间的降序排序不变。
- Falsification：若将 `updatedAt` 分别为 `undefined`、`null` 与 `'2026-12-04T00:00:00Z'` 的三条案件传入 `groupCases`，输出第一条为 `'case-valid'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { groupCases } from "./packages/bizsim-pack/src/client/cases.mjs";
const sorted = groupCases([
  { workspace: { path: "/ws", title: "w" }, row: { path: "/ws/runs/case-valid", slug: "case-valid", updatedAt: "2026-12-04T00:00:00Z", phase: "intake", isRun: true } },
  { workspace: { path: "/ws", title: "w" }, row: { path: "/ws/runs/case-null", slug: "case-null", updatedAt: null, phase: "intake", isRun: true } },
  { workspace: { path: "/ws", title: "w" }, row: { path: "/ws/runs/case-undef", slug: "case-undef", updatedAt: undefined, phase: "intake", isRun: true } },
], "/ws");
console.log(sorted.active.map((x) => x.row.slug));
'
```

实测输出：`[ 'case-undef', 'case-null', 'case-valid' ]`。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 未对 `groupCases` 测试 `updatedAt: null | undefined` 混排时的排序顺序。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-481-pace-command-clobbers-evidence-and-output-before-hydration
- 同组: BUG-481-pace-command-clobbers-evidence-and-output-before-hydration, BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min, BUG-483-group-cases-sorts-null-updatedat-above-valid-dates, BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes, BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked, BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches, BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: groupCases sorts null and undefined updatedAt rows after valid ISO timestamps
- 边界保持绿色: active current-session pinning and ISO descending order remain intact.

## 红绿证据

- 先红: `node --test --test-name-pattern="groupCases sorts null and undefined updatedAt rows after valid ISO timestamps" tests/contracts/cockpit-client.spec.mjs` -> failed (`'case-undef'` sorted before `'case-valid'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-483-group-cases-sorts-null-updatedat-above-valid-dates`

```diff
--- a/packages/bizsim-pack/src/client/cases.mjs
+++ b/packages/bizsim-pack/src/client/cases.mjs
@@ -70,5 +70,5 @@
           var rightCurrent = normalizePath(right.row && right.row.path) === current ? 0 : 1;
           if (leftCurrent !== rightCurrent) return leftCurrent - rightCurrent;
-          return String((right.row && right.row.updatedAt) || '').localeCompare(String((left.row && left.row.updatedAt) || ''));
+          return String(right.row && right.row.updatedAt).localeCompare(String(left.row && left.row.updatedAt));
         });
       }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-settings-whatif-and-surfaces/`
- `packages/bizsim-pack/src/client/cases.mjs` (`groupCases`)
- `tests/contracts/cockpit-client.spec.mjs`
