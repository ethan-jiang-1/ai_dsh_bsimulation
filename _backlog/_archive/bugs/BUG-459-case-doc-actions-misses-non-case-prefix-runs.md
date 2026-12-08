---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cases-hub-and-doc-actions
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e2a686b3-d791-49a2-9441-e307f150780c
review_note: reviewed 91633e3a; backlog:prove-red RED->GREEN passed
---

# BUG-459: CaseDocActions 的 CASE_PATH_RE 硬编码匹配 runs/case-*，导致 bsim adopt / import 的非 case- 前缀案件文档完全无操作栏

## 症状

`bsim adopt <dir> --workspace <ws>`（不带 `--slug` 时沿用源目录名，如 `runs/legacy-alpha/`）和 `bsim import <tar> <ws>/runs/deal-q4`、`isRenderableRun`、`Cases` 列表与 `projection` 均合法支持 `runs/` 下任意非 `.`/`_` 开头的目录作为案件；但在右侧边栏文档预览中打开该类案件下的 `deliverables/FINAL.md`、`basis/BASIS.md` 等文档时，`CaseDocActions` 操作栏（“回到简报” / “过程” / “复制简报结论”）完全不渲染。

## 根因

`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs` 顶部的路径匹配正则 `CASE_PATH_RE = /([/\\]runs[/\\]case-[^/\\]+)[/\\]/` 硬编码要求案件目录名必须以 `case-` 开头；对合法非 `case-` 前缀的归并/导入案件，`matchCaseDocPath` 直接返回 `null`，导致 `CaseDocActions` 提前返回 `null`。trigger 为对 `bsim adopt`（无 `--slug`）或 `bsim import` 落地的非 `case-*` 目录打开任意 case 文档，mechanism 为 `matchCaseDocPath` 的目录名假设比宿主 `isRenderableRun` / `cases.mjs` 更窄，symptom 为文档预览操作条静默消失。Adjacent boundary：非 `runs/` 下的普通项目文件、`runs/_inbox-*` 临时目录及 `runs/.archive` 仍须返回 `null`；可通过调用 `matchCaseDocPath('/ws/runs/legacy-alpha/deliverables/FINAL.md')` 对照 `/ws/runs/case-rich/deliverables/FINAL.md` 返回值证伪。

## 复现

```sh
node --input-type=module -e '
import { matchCaseDocPath } from "./packages/bizsim-pack/src/client/surfaces/doc-actions.mjs";
console.log("case-*:", matchCaseDocPath("/ws/runs/case-rich/deliverables/FINAL.md"));
console.log("adopted:", matchCaseDocPath("/ws/runs/legacy-alpha/deliverables/FINAL.md"));
// adopted 返回 null
'
```

## 本该红的检查

`tests/client/` 对 `CaseDocActions` 的测试仅使用 `/runs/case-*/...` 样例路径，未覆盖 `bsim adopt`/`bsim import` 产生的合法非 `case-` 前缀 run 目录。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Cases 列表分组、预览详情及右侧文档操作栏必须与运行目录命名规则、终态生命周期及会话资源地址契约保持一致。
- 同组: BUG-456

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: CaseDocActions matches adopted and imported non-case run directories while ignoring _inbox and hidden dirs
- 边界保持绿色: `runs/case-*` 正常匹配；`runs/_inbox-*`、`runs/.archive` 及非 `runs/` 文件继续返回 `null`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="CaseDocActions matches adopted and imported non-case run directories while ignoring _inbox and hidden dirs" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> AssertionError (`null !== { runRoot: '/ws/runs/legacy-alpha', isFinal: true }`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-459`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs b/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
--- a/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
@@ -6,7 +6,7 @@ import { KIND } from '../constants.mjs';
 import { normalizePath, store } from '../store.mjs';
 import { tr } from '../style.mjs';
 
-var CASE_PATH_RE = /([/\\]runs[/\\](?![._])[^/\\]+)[/\\]/;
+var CASE_PATH_RE = /([/\\]runs[/\\]case-[^/\\]+)[/\\]/;
 var FINAL_RE = /[/\\]deliverables[/\\]FINAL\.md$/i;
 
 export function matchCaseDocPath(absolutePath) {
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cases-hub-and-doc-actions/`
- Code: `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/client/client.js`
- Tests: `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- Adjacent boundary checked: `packages/bizsim-pack/src/cockpit/cases.mjs` (`!startsWith('.') && !startsWith('_')`)
