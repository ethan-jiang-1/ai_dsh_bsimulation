---
status: 修就绪
opened: 2026-11-24
severity: P2
fix: none
---

# BUG-277: digest-calc-raw-enoent

## 症状

在还没到 `basis` / `simulated` 阶段的案例上，`bsim digest` 与 `bsim calc` 直接把内核错误和绝对路径抛给操作者，而不是点名缺失的工件：

```text
pristine digest exit=2 | bsim: ENOENT: no such file or directory, open '/var/folders/…/runs/case-c/basis/BASIS.md'
pristine calc   exit=2 | bsim: ENOENT: no such file or directory, open '/var/folders/…/runs/case-c/scenarios/model.json'
```

对照同仓库其它命令的做法：`bsim brief` 说 `assessment/DECISION.json is missing`，`bsim check --gate basis` 说 `missing basis/BASIS.md`，`bsim export` 说 `export target is inside the case: …`。`digest`/`calc` 是仅有的两条"早期阶段的正常调用会看到内核 errno"的命令。

违反 `openspec/specs/run-protocol/spec.md` 对操作者可见错误的要求（`Errors printed to the operator …`）与 `packages/bizsim-pack/src/lib/read.mjs` 的 `ReadResult` 契约：**一个可预期的缺失状态必须是具名结果，而不是 `ENOENT` 透传**。绝对路径还会让错误无法在别处复现，并与 `portableCaseText()` 的既有做法冲突。

## 根因

- **trigger**：对尚未写 `basis/BASIS.md`（或 `basis/basis.json`、`scenarios/model.json`）的案例执行 `bsim digest` / `bsim calc`；这是正常用法（用户在早期查看当前状态）。
- **mechanism**：`packages/bizsim-pack/src/lib/digest.mjs` 的 `basisDigest` 与 `packages/bizsim-pack/scripts/bsim/commands/calc.mjs` 都用裸 `files.read(...)` / `JSON.parse(files.read(...))` 读取，`caseFiles().read` 对缺失文件直接抛 `ENOENT`（`read.mjs` 的分类能力在 `readTextResult`/`readJsonObject` 里，这两个调用点没用）。命令层没有 `try/catch` 把它转成"missing <artifact>"。
- **owner**：`packages/bizsim-pack/src/lib/digest.mjs`（`basisDigest`）与 `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`。
- **boundary**：Basis 已就绪时两条命令的输出字节不变（digest 值、`M1 calc… = … months` 行）；`basis_digest_version` 1/2 的既有语义不变；`structure` 门禁的 `Basis files missing after freeze` 与 `basis_digest missing after simulated` 不变；损坏 JSON 的既有报错不变。
- **falsifier**：两处改用 `readTextResult`/`readJsonObject` 分类，缺失时报 `basis/BASIS.md is missing; this run has not reached the basis phase` 这类具名消息（不含绝对路径）；`ENOENT` 不再出现在 stdout/stderr。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd-'));
const bp = path.join(tmp, 'bp.md'); fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env });
const ws = path.join(tmp, 'ws'); fs.mkdirSync(ws);
run(['init', '--workspace', ws, '--slug', 'c', '--bp', bp, '--type', 'quick_review', '--language', 'zh']);
const d = path.join(ws, 'runs', 'case-c');
for (const [label, args] of [['digest', ['digest', d]], ['calc', ['calc', d]]]) {
  const r = run(args);
  console.log(label, 'exit=' + r.status, '|', (r.stderr || r.stdout).trim().split('\n')[0]);
}
EOF
```

实际观察：两条都以 `bsim: ENOENT: no such file or directory, open '<绝对路径>'` 结束。

## 本该红的检查

`tests/cli/commands.spec.mjs` 对 `calc` 断言了 `/ENOENT|no such file/`（即**把原始错误写进了期望**），`tests/cli/adversarial-matrix.e2e.mjs` 的 `calc` 向量只喂损坏案例；`digest` 完全没有缺失工件用例。所以这不是"没测到"，而是"把错误形状当成契约测了进去"。

## 修复编组

- 编组: cluster
- 共同契约: 命令对"工件尚未写出"必须给具名、可移植（不含绝对路径）的诊断，而不是内核 errno 透传。
- 同组: `BUG-277`, `BUG-278`（primary: `BUG-277`）
- 不并组: `BUG-279`: different consumer（Cockpit 面板）

## 修好判据

- 永久回归: `tests/cli/commands.spec.mjs` :: `digest and calc name a missing artifact instead of leaking ENOENT`
- boundary: `tests/cli/commands.spec.mjs`、`tests/cli/calc.e2e.mjs`、`tests/cli/adversarial-matrix.e2e.mjs` 保持绿色；现有 `calc` 的 `/ENOENT|no such file/` 断言随修复一起改成具名消息。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-277-digest-calc-raw-enoent`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- `packages/bizsim-pack/src/lib/digest.mjs`（`basisDigest`）
- `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`
- `packages/bizsim-pack/src/lib/read.mjs`（`readTextResult`/`readJsonObject` 分类）
- `tests/cli/commands.spec.mjs`
- fix change: 待开（建议 `command-missing-artifact-diagnostics`）
