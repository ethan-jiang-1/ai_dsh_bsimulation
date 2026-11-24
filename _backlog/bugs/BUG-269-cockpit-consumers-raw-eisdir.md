---
status: 修就绪
opened: 2026-11-24
severity: P2
fix: none
---

# BUG-269: cockpit-consumers-raw-eisdir

## 症状

当案例的某个工件被替换为目录时，Cockpit 的两个投影消费方直接抛原始 `EISDIR`，路由层没有把它变成受控的载荷拒绝：

```text
PR4 decisions as dir -> structure: PASS        <-- 见 BUG-258
PR4 process detail: THREW Error: EISDIR: illegal operation on a directory, read
PR4 projection:     THREW Error: EISDIR: illegal operation on a directory, read
```

同样的路径在 `panel/verdicts`、`logs/checks.md`、`pev/a` 上是**已经处理过**的：`tests/lib/cockpit/cockpit-process.spec.mjs` 有一条 `the process document reports unreadable and oversized evidence instead of throwing`，`packages/bizsim-pack/src/cockpit/process.mjs` 在这些位置用 `try/catch` 归一成 `unreadable` 行；但 `decisions/DECISIONS.md`、`assessment/DECISIONS.md`、`basis/*.json` 等路径没有同等保护，异常直穿到 HTTP 层，页面得到 500 而不是"某文件不可读"。

违反 `openspec/specs/run-gates/spec.md#L661-L665` 的同一原则（"the file is reported unreadable, not missing"，扩展到消费者即"报告为不可读，而不是崩"）与 `packages/bizsim-pack/src/cockpit/routes.mjs` 既有的"载荷拒绝 → 400，而不是 500"约定。

## 根因

- **trigger**：`decisions/DECISIONS.md`（或其它被消费者直接 `read` 的工件）是目录、不可读文件或触发 `ENOTDIR`；或其中内容让 `parseDocument` 抛 `GrammarError`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs` 的 `buildProjection` 与 `packages/bizsim-pack/src/cockpit/process.mjs` 的 `buildProcessDetail` 只在部分采集点上包了 `try/catch`（verdicts、checks、pev），对 `decisionRows(runDir)`（内部 `caseFiles(runDir).read('decisions/DECISIONS.md')`）等调用没有任何归类：`EISDIR`/`EACCES`/`ENOTDIR` 不是 `GrammarError`，因此既不被转成错误行也不被转成 `400` 载荷拒绝，直接冒泡。
- **owner**：`packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`（工件采集点）。
- **boundary**：合法案例的 projection/process 输出不变（字段、顺序、note）；既有的 `unreadable` 行语义不变；`final` 的 `isFile` 语义与 `400 the FINAL is unreadable` 既有分支不变；`cases` 路由的 `row.error` 降级不变。
- **falsifier**：把两个构建器的工件读取统一走 `readJsonObject`/`readTextResult` 式的分类结果（或用一个 `collect(read)` 包装器把 `missing`/`unreadable`/`escaped` 记成载荷内 `errors`），`PR4` 从抛异常变成返回带 `unreadable` 说明的对象；正常案例输出字节不变。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, seedReviewed, advanceViaCli, writePanel, writePevLane } from './tests/helpers/run.mjs';
import { buildProjection } from './packages/bizsim-pack/src/cockpit/projection.mjs';
import { buildProcessDetail } from './packages/bizsim-pack/src/cockpit/process.mjs';
import { readState } from './packages/bizsim-pack/src/lib/state.mjs';

const d = initViaCli('decision_review', { seed: true });
advanceViaCli(d, ['framed', 'basis', 'simulated']);
writePanel(d); writePevLane(d, 'pev/a', 1, 'pass');
advanceViaCli(d, ['reviewed']);
const state = readState(d);

const p = path.join(d, 'decisions/DECISIONS.md');
fs.rmSync(p); fs.mkdirSync(p);
for (const [label, fn] of [['process', () => buildProcessDetail(d, state)], ['projection', () => buildProjection(d)]]) {
  try { fn(); console.log(label, 'ok'); } catch (e) { console.log(label, 'THREW', e.name + ': ' + String(e.message).slice(0, 70)); }
}
EOF
```

实际观察：两行均为 `THREW Error: EISDIR: …`。

## 本该红的检查

`tests/lib/cockpit/cockpit-process.spec.mjs` 只把 `logs/checks.md`、`panel/verdicts`、`pev/a` 换成目录/文件并断言不抛；`tests/lib/cockpit/reachability.spec.mjs` 覆盖了 null/损坏 JSON 的 readiness 分支。`decisions/DECISIONS.md` 与 `assessment/*.md` 没有被纳入"不可读工件"矩阵 —— 而它恰恰是 `buildProjection` 的必经路径。

## 修复编组

- 编组: cluster
- 共同契约: 案例工件的"存在"必须是常规文件存在；目录、符号链接、其它类型必须各自具名失败，且所有读取方不得把它们当作已存在。
- 同组: `BUG-258`, `BUG-269`（member；primary = `BUG-258`）
- 不并组: `BUG-262`: different surface (`run-settings`)

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `the process and projection documents report a directory artifact as unreadable instead of throwing`
- boundary: `tests/lib/cockpit/cockpit-process.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs`、`tests/cli/cross-consumer-dirty-home.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-269-cockpit-consumers-raw-eisdir`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.mjs`（`buildProjection`）
- `packages/bizsim-pack/src/cockpit/process.mjs`（`buildProcessDetail`）
- `packages/bizsim-pack/src/lib/read.mjs`（`ReadResult` 分类）
- `tests/lib/cockpit/cockpit-process.spec.mjs`
- fix change: 待开（建议 `artifact-presence-regular-file`，与 `BUG-258` 同一 change）
