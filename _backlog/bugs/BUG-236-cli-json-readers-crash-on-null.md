---
status: 修就绪
opened: 2026-11-23
severity: P2
fix: none
---

# BUG-236: calc/research/importCase 遇 null JSON 抛未捕获 TypeError 崩溃

## 症状

多个尚未迁入 `readJsonObject` / `parseJsonObject` 的读取入口遇到合法 JSON 但非对象的值（例如 `null`、`[]`）时，直接抛出未捕获的 `TypeError` 而不是结构化契约错误：
- `bsim calc <runDir>` 遇 `scenarios/model.json` 为 `null` → `bsim: Cannot read properties of null (reading 'derived')`；
- `bsim research record <runDir> ...` 遇 `research/results.json` 为 `null` → `bsim: Cannot read properties of null (reading 'results')`；
- `importCase` 遇归档内 `state.json` 为 `null` → `Cannot read properties of null (reading 'run_id')`。

违反契约（`openspec/specs/run-protocol/spec.md`）：
- `readJsonObject` / `parseJsonObject` 契约要求拒绝 `null`、数组和非对象 JSON 并返回明确对象校验错误（非运行时 `TypeError`）。

## 根因

- **trigger**：`scenarios/model.json`、`basis/basis.json`、`research/results.json`、`research/plan.json`、`basis/sources.json` 或导入归档内的 `state.json` 内容为 `null`（或非对象 JSON）。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/calc.mjs`、`packages/bizsim-pack/src/lib/research.mjs`（`readJson`）及 `packages/bizsim-pack/src/lib/case-export.mjs`（`importCase` 解析 `state.json`）仍使用裸 `JSON.parse` 后直接解引用 `.derived`/`.items`/`.results`/`.sources`/`.run_id`，未经过 `readJsonObject`/`parseJsonObject` 的 `isRecord` 守卫。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/calc.mjs`、`packages/bizsim-pack/src/lib/research.mjs`、`packages/bizsim-pack/src/lib/case-export.mjs`。
- **boundary**：合法对象 JSON 的 `calc`、`research` 与 `importCase` 行为完全不变；缺失文件仍按各命令既有错误信息报错。
- **falsifier**：上述三处改用 `readJsonObject` / `parseJsonObject` 后，喂入 `null` JSON 不再抛出 `TypeError`，而是返回明确的 `<file> must be a JSON object` 诊断。

## 复现

```sh
# 在已初始化的案例中将 scenarios/model.json 与 basis/basis.json 写入 null
bsim calc <runDir>
# 观察输出: exit 2, stderr: bsim: Cannot read properties of null (reading 'derived')
# 期望输出: 明确提示 scenarios/model.json must be a JSON object
```

## 本该红的检查

none: `no-unchecked-json-deref` 当前只检查 `JSON.parse(...).prop` 单句形式，放过了 `const x = JSON.parse(...); x.prop`；且 `calc` / `research` / `importCase` 未纳入 `'null'` JSON 混沌矩阵。

## 修复编组

- 编组: solo
- 不并组: 与 `BUG-232`（`hitl/egress.mjs` 宿主工具拦截崩溃，P1）共享 `parseJsonObject` 原语，但分属 `run-protocol` 安全拦截面与普通 CLI/导入可读性（P2）。

## 修好判据

- 永久回归: `tests/cli/adversarial-matrix.e2e.mjs` :: `calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError`
- boundary: `tests/cli/calc.e2e.mjs`、`tests/cli/export.e2e.mjs` 与 `research` 相关测试全绿。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-236-cli-json-readers-crash-on-null`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 涉及路径：`packages/bizsim-pack/scripts/bsim/commands/calc.mjs`、`packages/bizsim-pack/src/lib/research.mjs`、`packages/bizsim-pack/src/lib/case-export.mjs`、`tests/cli/adversarial-matrix.e2e.mjs`
