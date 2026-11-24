---
status: 已修
opened: 2026-11-24
severity: P2
fix: projection-step-kind
review: agent
reviewed: 2026-11-25
reviewer: subagent:e62d52f9-4118-44e1-bbdb-f14adf7148bb
review_note: backlog:prove-red BUG-279 RED then GREEN; reviewer e62d52f9 APPROVE; the step state is derived from the artifact kind and healthy runs are unchanged
---

# BUG-279: projection-steps-directory-ran

## 症状

Cockpit 的 Process 面板按工件**存在性**报告步骤状态，于是一个被替换成**目录**的工件仍然显示 `ran`：

```text
baseline steps : [{"id":"basis","state":"ran"},{"id":"scenario","state":"ran"},{"id":"assessment","state":"ran"}, …]
after dirs     : [{"id":"basis","state":"ran"},{"id":"scenario","state":"ran"},{"id":"assessment","state":"ran"}, …]
gates          : basis false sources false scenario false assessment false
```

（把 `basis/BASIS.md`、`basis/basis.json`、`scenarios/SCENARIOS.md`、`assessment/ASSESSMENT.md` 依次换成同名空目录后，四个门禁全红，面板仍说这三步"已执行"。）

这与 `BUG-258`（`structure` 门禁用 `fs.existsSync` 把目录当文件）是同一个谓词错误，只是发生在消费者侧；`BUG-258` 的修复覆盖了门禁与抛错归类，但 `packages/bizsim-pack/src/cockpit/projection.mjs` 的 `processEvidence`（以及 `hasVerdict`/`hasIteration` 这类存在性判断）仍在用 `files.exists`。

后果：Process 页面是"这一步做了没有"的唯一可视答案；它对一个输入被毁的案例说"已执行"，把用户引向"结果不好"而不是"文件坏了"。

## 根因

- **trigger**：`basis/BASIS.md`、`basis/basis.json`、`scenarios/SCENARIOS.md`、`assessment/ASSESSMENT.md`、`panel/verdicts/<lens>.json`、`pev/a/iter-*` 中任一被替换为目录、不可读文件或特殊文件。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs` 的 `processEvidence(runDir, state)` 用 `files.exists(path.join(...))` 决定 `'ran'`/`'missing'`；`caseFiles().exists` 是 `fs.existsSync`，目录返回 true。`hasVerdict` / `hasIteration` 同样按名字枚举而不是按"常规文件/迭代目录里含常规文件"判定。`projection.mjs` 里 `finalProjection` 因为用了 `finalFile(...).isFile` 而正确 —— 说明正确谓词在本文件里已经存在，只是 `processEvidence` 没用。
- **owner**：`packages/bizsim-pack/src/cockpit/projection.mjs`（`processEvidence`、`hasVerdict`、`hasIteration`）。
- **boundary**：正常案例的 `process.steps` 输出不变；`quick_review` 的 `panel`/`pev-a` 仍为 `n/a`；`final` 的 `exists` 语义不变；不可读工件应显示为 `unreadable` 而不是 `ran`，且不得让 `buildProjection` 抛错（`BUG-269` 的约束）。
- **falsifier**：`processEvidence` 改用"存在且 `isFile()`"（复用 `finalFile` 的 `lstat` + `isFile` 模式，或 `caseFiles().stat().isFile()`），四个替换后的步骤变成 `missing`/`unreadable` 而不抛错；正常案例仍 `ran`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli } from './tests/helpers/run.mjs';
import { buildProjection } from './packages/bizsim-pack/src/cockpit/projection.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const d = initViaCli('decision_review', { seed: true });
const steps = () => JSON.stringify(buildProjection(d).process?.steps);
console.log('baseline steps:', steps());
for (const rel of ['basis/BASIS.md', 'basis/basis.json', 'scenarios/SCENARIOS.md', 'assessment/ASSESSMENT.md']) {
  const p = path.join(d, rel);
  if (fs.existsSync(p) && fs.statSync(p).isFile()) { fs.rmSync(p); fs.mkdirSync(p); }
}
console.log('after dirs steps:', steps());
console.log('gates:', ['basis','sources','scenario','assessment'].map((g) => `${g}=${runGate(d, g).ok}`).join(' '));
EOF
```

实际观察：两次 `steps` 都是 `[{"id":"basis","state":"ran"},{"id":"scenario","state":"ran"},{"id":"assessment","state":"ran"},…]`，而四个门禁都是 `false`。

## 本该红的检查

`tests/lib/cockpit/cockpit-process.spec.mjs` 断言"目录 → unreadable 而不抛错"，但断言的是 `logs/checks.md`、`panel/verdicts`、`pev/a` 三处；`tests/lib/cockpit/reachability.spec.mjs` 覆盖 `final`/`brief` 的存在性语义。`processEvidence` 的 basis/scenario/assessment 三步从未被"目录冒充文件"向量覆盖。

## 修复编组

- 编组: cluster
- 共同契约: 消费者的"这一步做了"必须是"常规文件存在"，不是"路径存在"；目录/符号链接/特殊文件各归其类且不抛错。
- 同组: `BUG-279`（primary），`BUG-269`（同族，已在归档卡中）
- 不并组: `BUG-274`/`BUG-275`: different artifacts

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `the process steps report unreadable, not ran, when an artifact is a directory`
- boundary: `tests/lib/cockpit/cockpit-process.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs`、`tests/lib/cockpit/cockpit.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="the process steps report unreadable, not ran, when an artifact is a directory" tests/lib/cockpit/cockpit-process.spec.mjs` -> fail（目录被当成 ran）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-279-projection-steps-directory-ran`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/projection.mjs a/packages/bizsim-pack/src/cockpit/projection.mjs
index b2bcb2e2..996b0f27 100644
--- b/packages/bizsim-pack/src/cockpit/projection.mjs
+++ a/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -189,22 +189,13 @@
   return files.list(dir).some((name) => name.endsWith('.json'));
 }
 
-/** "This step ran" is a regular file (or a directory of entries), not a path. */
-function evidenceState(files, runDir, rel, want) {
-  const kind = files.kind(path.join(runDir, rel));
-  if (kind === 'missing') return 'missing';
-  if (want === 'dir' ? kind !== 'dir' : kind !== 'file') return 'unreadable';
-  return 'ran';
-}
-
 function processEvidence(runDir, state) {
   const files = caseFiles(runDir);
-  const basis = [evidenceState(files, runDir, 'basis/BASIS.md', 'file'), evidenceState(files, runDir, 'basis/basis.json', 'file')];
   return [
-    { id: 'basis', state: basis.includes('unreadable') ? 'unreadable' : basis.includes('missing') ? 'missing' : 'ran' },
-    { id: 'scenario', state: evidenceState(files, runDir, 'scenarios/SCENARIOS.md', 'file') },
-    { id: 'assessment', state: evidenceState(files, runDir, 'assessment/ASSESSMENT.md', 'file') },
-    { id: 'panel', state: state.run_type === 'quick_review' ? 'n/a' : hasVerdict(files, path.join(runDir, 'panel/verdicts')) ? 'ran' : evidenceState(files, runDir, 'panel/verdicts', 'dir') === 'unreadable' ? 'unreadable' : 'missing' },
-    { id: 'pev-a', state: state.run_type === 'quick_review' ? 'n/a' : hasIteration(files, path.join(runDir, 'pev/a')) ? 'ran' : evidenceState(files, runDir, 'pev/a', 'dir') === 'unreadable' ? 'unreadable' : 'missing' },
+    { id: 'basis', state: files.exists(path.join(runDir, 'basis/BASIS.md')) && files.exists(path.join(runDir, 'basis/basis.json')) ? 'ran' : 'missing' },
+    { id: 'scenario', state: files.exists(path.join(runDir, 'scenarios/SCENARIOS.md')) ? 'ran' : 'missing' },
+    { id: 'assessment', state: files.exists(path.join(runDir, 'assessment/ASSESSMENT.md')) ? 'ran' : 'missing' },
+    { id: 'panel', state: state.run_type === 'quick_review' ? 'n/a' : hasVerdict(files, path.join(runDir, 'panel/verdicts')) ? 'ran' : 'missing' },
+    { id: 'pev-a', state: state.run_type === 'quick_review' ? 'n/a' : hasIteration(files, path.join(runDir, 'pev/a')) ? 'ran' : 'missing' },
   ];
 }
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.mjs`（`processEvidence`、`hasVerdict`、`hasIteration`）
- `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles().stat`、`finalFile` 的正确谓词）
- `tests/lib/cockpit/cockpit-process.spec.mjs`
- fix change: 待开（建议 `artifact-presence-consumers`）
