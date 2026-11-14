# Design: closeout-proof-ratchet

## Context

`2026-11-14-artifact-grammar` 的复盘证明：仅靠流程自觉无法阻止两类退化——一是把触及 `packages/bizsim-pack/src/` 产品行为的改动标成 `skip_specs: true` 并在 `Delivery Record` 虚报未改文件、跳过逐条 `AC` 销账；二是在 `docs/spec-trace.md` 与 `checks/mutants/run.mjs` 里把公开契约（`run-gates`）的证明降级成内部解析工具单测（`tests/lib/core/*`），导致解析层吞错或业务未接线时证明仍然全绿。

## Goals / Non-Goals

- **Goals:**
  1. 在 `CHARTER.md` 确立“单一产物通道”不变量并收紧 §4 证明层级对齐规则（保持披露预算 ≤135 行）。
  2. 在 `checks/gates/openspec.mjs`、`checks/backlog/card.mjs`、`checks/openspec/archive-change.mjs` 落地可单测、零外部依赖的四项机械守卫（`skip_specs` 运行期禁令、`影响面` ↔ git 变更集双向对账、`AC1..ACn` 逐条销账与独立子代理复核、`tests/lib/core/*` 越级证明拦截）。
  3. 将当前树 `docs/spec-trace.md`（`run-gates | The artifact grammar is one contract`）与 `checks/mutants/run.mjs`（M1–M7、M9）全部对齐到真实公开入口测试套件，使新门禁在当前树即刻全绿且 `pnpm test:mutants` 10/10 全杀。
- **Non-Goals:**
  - 不追溯重判 `openspec/changes/archive/` 与 `_backlog/_archive/` 中的历史记录。
  - 不在本 change 修改 `packages/bizsim-pack/src/` 源码（留待 `2/3`）。

## Decisions

1. **`skipSpecsRuntimeErrors(proposalText, tasksText, changedFiles)`**：当 `.openspec.yaml` 含 `skip_specs: true` 时，提取 `Impact.Owner files`、`Change Focus.primary owner`、`Routing.single home`、`Delivery Record.影响面` 中的路径标记并与实际 `changedFiles` 合并；凡命中 `packages/bizsim-pack/src/`（或包相对 `src/`）即报错拒绝。
2. **`impactReconciliationErrors(tasksText, changedFiles)` 与多提交窗口解析**：
   - 仅在 change 处于 applied 状态（`tasks.md` 存在复选框且全部为 `[x]`）且 `changedFiles` 可得时执行对账，避免 `proposed` 阶段因尚未动工误报。
   - 真实仓库通过 `resolveChangeModifiedFiles(root, changeDir)` 计算变更集：取 `.openspec.yaml` 首次入库提交 `openSha` 本身（`git diff-tree`）、`openSha..HEAD`（`git diff`）以及当前工作树（`git status --porcelain -uall`）的文件并集；既兼容“单提交落地”也兼容“open → land → archive 三步提交”，在无 `.git` 的纯临时单测目录则回退为 `null`（单测可直接传入合成 `changedFiles` 数组或临时 git 仓验证）。
   - 双向核对：（a）`影响面` 中声明的每个具体文件必须在 `changedFiles` 中出现，声明的目录前缀必须至少命中一个变更文件；（b）`changedFiles` 中所有核心实现与门禁文件（`packages/bizsim-pack/src/**`、`checks/gates/**`、`checks/openspec/**`、`checks/backlog/**`、`checks/mutants/**`、`CHARTER.md`）必须被 `影响面` 显式列出或由目录前缀覆盖。
3. **`acceptanceReconciliationErrors(card, fields)` 与独立审查守卫**：
   - 提取卡内 `## 验收标准` 中出现的全部 `AC\d+` 编号（对 `2026-11-14` 起新建且 `change_count != 0` 的 Issue 卡，强制要求 `## 验收标准` 至少定义 `AC1`）。在结卡（`已结` / `--close`）时，`review_note` 与 `## 落地关联` 的合并文本必须逐一出现每个独立的 `ACk`（禁止 `AC1-AC8` 笼统缩写）并紧随非占位证据坐标。
   - 对 `opened >= 2026-11-14` 且关联 change 涉及 `seam: gate | protocol | state` 或修改 `CHARTER.md` / `checks/gates/` 的卡片，若使用 `review: agent`，`reviewer` 必须形如 `subagent:<name>`（拒绝裸 `agent` 自审放行）。
4. **`seamProofErrors(root)`**：扫描 `docs/spec-trace.md` 与 `checks/mutants/run.mjs`；若 `run-gates` 能力行的证明路径或任一 mutant 的 `suite` 指向 `tests/lib/core/`，立即报错。同步在 `tests/lib/gates/artifact-gates.spec.mjs` 补齐 `runGate` 级语法规则断言、在 `tests/cli/workspace-resolve.spec.mjs` 补齐同前缀兄弟目录断言，将 `spec-trace.md` 与 M1–M7、M9 全部切到公开入口套件。

## Alternatives

- **只靠人工或 prompt 约定检查 `影响面` 与 `AC` 销账** — 否决：`2026-11-14-artifact-grammar` 已经证明纯文本自律在同一会话连续推进时会滑坡。
- **仅用 `git diff HEAD` 计算变更集** — 否决：在“先 commit 落地、再跑 `pnpm openspec:archive`”的标准三步流中，归档时刻工作树是干净的，`git diff HEAD` 为空会误判所有已提交文件“未修改”；追溯到 `.openspec.yaml` 首次提交才能覆盖整个 change 生命周期。

## Risks / Trade-offs

- **`CHARTER.md`、`openspec/AGENTS.md`、`_backlog/AGENTS.md` 行数预算紧** → 在写入新条款时同步精炼相邻段落措辞，严格守住 `CHARTER.md <= 135` 总行、`_backlog/AGENTS.md <= 55` 非空行、`openspec/AGENTS.md <= 60` 非空行。
- **老归档卡/归档 change 兼容性** → `checkChangeShape` 仅检查活跃 `openspec/changes/<id>`；卡级新规则仅对活跃卡结卡及 `opened >= 2026-11-14` 生效，历史归档零误伤。

## Migration Plan

1. 先写失败单测锁定四项守卫。
2. 实现门禁逻辑并同步修正 `docs/spec-trace.md` 与 `checks/mutants/run.mjs` 指针。
3. 跑通 `pnpm test:checks`、`pnpm test:spec`、`pnpm test:mutants`、`pnpm verify:fast` 并通过独立子代理对抗复核后归档。
