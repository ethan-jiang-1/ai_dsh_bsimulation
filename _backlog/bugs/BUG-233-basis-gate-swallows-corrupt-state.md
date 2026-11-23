---
status: 修就绪
opened: 2026-11-23
severity: P1
fix: none
---

# BUG-233: checkBasis 吞掉损坏或逃逸的 state.json 并以 legacy 身份返回 PASS

## 症状

当案例中 `basis/BASIS.md` 与 `basis/basis.json` 已存在（哪怕缺了 v3+ 必需的 `frame_ref` 列），只要 `state.json` 损坏（`{bad json`）或是指向案外文件的 symlink（G18），`bsim check <runDir> --gate basis` 与 `runGate(runDir, 'basis')` 直接返回 `ok: true`（PASS），跳过 v3+ `frame_ref` 校验且不报任何 `state.json` 错误。

违反契约（`openspec/specs/run-gates/spec.md` & `CHARTER.md §3`）：
- `A missing state (null) does not skip anything: the gate must fail on the missing state, not report a legacy pass.`
- 任何 gate 遇 `G18` 逃逸或损坏 `state.json` 必须返回 `ok: false`。

## 根因

- **trigger**：`basis/BASIS.md` 与 `basis/basis.json` 存在时，`state.json` 被破坏（损坏 JSON）或被替换为逃逸 symlink。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/basis.mjs` 中的 `runVersion(runDir)` 使用裸 `try { const state = readState(runDir); ... } catch { return 0; }`，既吞掉 `SyntaxError` 也吞掉 `GrammarError`（G18），将其伪装成 `version = 0`（legacy）；随后 `checkBasis` 既未把 `state` 读取失败记入 `errors`，又因 `requireFrame = false` 放过缺失的 `frame_ref`。
- **owner**：`packages/bizsim-pack/src/lib/gates/basis.mjs`（`runVersion` / `checkBasis`）。
- **boundary**：真正无 `run_schema_version` 的合法 v0 legacy `state.json` 仍保持 `requireFrame = false`（跳过 `frame_ref` 检查）；正常 v11 案例不变。
- **falsifier**：改为通过 `readRunState` 或显式收集 `readState` 错误，当 `state.json` 缺失/损坏/逃逸时把错误推入 `errors` 并让 `checkBasis` 返回 `ok: false`。

## 复现

```sh
# 在已初始化的案例写入无 frame_ref 列的 BASIS.md 与对应 basis.json（正常 v11 下 basis gate 报错缺 frame_ref）
# 将 state.json 破坏为 '{bad json' 或指向案外文件的 symlink 后：
node --input-type=module -e "
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';
console.log(runGate('<runDir>', 'basis'));
"
# 观察输出: {"gate":"basis","name":"basis","ok":true,"errors":[]}
# 期望输出: ok: false，errors 包含 state/G18 错误
```

## 本该红的检查

1. **静态 Linter 面（`checks/gates/document-only.mjs`）**：`no-silent-error-collapse` 的 `isSentinelReturn` 只识别 `null`/`false`/`undefined`/`[]`/`{}`，放过了 `catch { return 0; }` 这种数字哨兵降级。
2. **动态矩阵面（`tests/lib/gates/adversarial-matrix.spec.mjs`）**：对 `symStateRun`（逃逸 `state.json`）只用刚 `initRun` 完的空案例测试（`BASIS.md` 尚未生成），`checkBasis` 是靠 `"missing basis/BASIS.md"` 凑巧报错，从未测到“核心 artifact 已就位、唯独 `state.json` 损坏/逃逸”的场景。

## 修复编组

- 编组: solo
- 不并组: `gates/sources.mjs`、`structure.mjs`、`scenario.mjs`、`assessment.mjs`、`brief.mjs`、`final.mjs` 均已将 `readState` 失败记入 `errors` 或直接 fail，仅 `gates/basis.mjs` 用 `catch { return 0; }` 吞错。

## 修好判据

- 永久回归: `tests/lib/gates/adversarial-matrix.spec.mjs` :: `checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts`
- boundary: 无 `run_schema_version` 的合法 legacy 案例仍可通过 `basis` gate；正常 v11 案例不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-233-basis-gate-swallows-corrupt-state`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 涉及路径：`packages/bizsim-pack/src/lib/gates/basis.mjs`、`tests/lib/gates/adversarial-matrix.spec.mjs`
