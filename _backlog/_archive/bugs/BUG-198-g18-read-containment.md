---
status: 已修
opened: 2026-11-22
severity: P1
fix: case-read-containment
review: agent
reviewed: 2026-11-22
reviewer: subagent:2d300898-273d-4ab9-a015-8d06ce5c29a5
review_note: backlog:prove-red BUG-198-g18-read-containment RED then GREEN; cluster carried by BUG-192-final-containment-gate. REVIEW round 1 FAIL then round 2 PASS (subagent 2d300898); caseFiles is the one contained reader and the brief gate fails naming G18.
---

# BUG-198: G18 read containment is unenforced: the brief gate and cockpit follow a symlink outside the case

## 症状

把案例的 `assessment/DECISION.json` 移到案例外，再 symlink 回来：

```text
$ mv case/assessment/DECISION.json /tmp/outside-brief.json
$ ln -s /tmp/outside-brief.json case/assessment/DECISION.json
$ bsim check case --gate brief
PASS brief
exit 0
$ buildProjection(case)
{ "readiness": { "state": "ready_with_gaps", ... },
  "brief": { "call": { "recommendation": "conditional_go", ... } },
  "errors": [] }
```

brief gate 读取了案例外的文件并 PASS，Cockpit 把外部 brief 当成本案例的决策简报渲染。
`openspec/specs/run-gates/spec.md` 的 G18 明确要求：

> **WHEN** a target path inside a case traverses a symlink resolving outside the
> canonical case root
> **THEN** the read or write fails naming `G18`

同一 requirement 还写 “Path containment and document writes SHALL surface `G17`–`G20` on
containment, symlink, atomic-write, or rollback failure.” 当前只有写入
(`write.mjs`)、receipt (`present-receipt.mjs`) 和 FINAL route 调用了
`assertContainedPath`；gate/cockpit 的普通读取没有。BUG-192 的 FINAL gate 是同一缺口的
另一个消费者。

## 根因

触发：案例内任一被 gate/cockpit 读取的文档（`assessment/DECISION.json`、`basis/BASIS.md`、
`VALIDATE.md`、`FINAL.md` 等）通过 symlink 指向案例外。
机制：`packages/bizsim-pack/src/lib/read.mjs` 只有裸 `exists`/`read`，没有 containment；
`packages/bizsim-pack/src/lib/brief-core.mjs` 的 `readBrief` 也直接 `fs.readFileSync`。
`finalRoute`、`write.mjs`、`present-receipt.mjs` 各自调用 `assertContainedPath`，所以只有
“写 + FINAL 读 + receipt”受保护，gate 的读取链不受保护。`read.mjs` 的注释说它是
“the two filesystem reads every gate needs”，但它没有把 G18 作为读的一部分。
owner：`packages/bizsim-pack/src/lib/read.mjs`（首个读入口）+ `brief-core.mjs`
（直接读 brief 的消费者）；`packages/bizsim-pack/src/lib/gates/*` 和
`packages/bizsim-pack/src/cockpit/projection.mjs` 是消费者。
boundary：普通文件读仍成功；缺失文件仍 `exists=false`/missing；G18 应在 symlink 父目录、
叶子 symlink、以及指向案例外的相对/绝对路径上都触发；不能把 G18 变成 500；写入路径的
G17/G18/G20 行为不变；FINAL route 的 400 行为不变。
证伪：若 brief gate 对上述 symlink 案例 FAIL 并命名 G18，且 projection 不渲染外部 brief，
本判断不成立。

## 复现

```sh
cp -R runs/case-c2-e2e /tmp/case-brief-symlink
mv /tmp/case-brief-symlink/assessment/DECISION.json /tmp/outside-brief.json
ln -s /tmp/outside-brief.json /tmp/case-brief-symlink/assessment/DECISION.json

node packages/bizsim-pack/scripts/bsim/cli.mjs check /tmp/case-brief-symlink --gate brief
# -> PASS brief, exit 0

node --input-type=module -e '
import path from "node:path";
import { buildProjection } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
const p = buildProjection(path.resolve("/tmp/case-brief-symlink"));
console.log(p.readiness.state, p.brief?.call?.recommendation, p.errors);
'
# -> ready_with_gaps conditional_go []
```

本轮运行证据（gitignored）：`runtime/e2e-quality/brief-symlink`（gate PASS，
projection 读了 `runtime/e2e-quality/brief-outside.json`）。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 只喂普通文件；`tests/lib/gates/grammar-corpus.spec.mjs`
测文本文法，不测路径；`tests/lib/cockpit/cockpit.e2e.mjs` 的 symlink case 只测 FINAL
route，不测 brief/basis gate。`docs/design/85-artifact-grammar.md` 的 G18 行写了
“A referenced path is resolved through realpath before the containment check”，但没有一条
gate 读取测试使用它。检查面停在“写路径有 containment”，读路径没有。

## 修复编组

- 编组: cluster
- 共同契约: every case read resolves through realpath and fails G18 when the target leaves the canonical case root; the read helper owns it, not each gate.
- 同组: BUG-192（FINAL gate/process/brief 的同一读缺口；primary）
- 不并组: BUG-193 is a workspace `runs` symlink, not a case-internal read.

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `a brief symlink outside the case fails G18`
- 附加判据: `tests/lib/cockpit/cockpit.e2e.mjs` :: `projection does not render a symlinked brief outside the case`
- 必须覆盖：brief、basis、assessment、final 四类读取的叶子/父目录 symlink 都 G18；
  普通文件/缺失文件行为不变；不 500。
- boundary: 写路径的 G17/G18/G20 不变；FINAL route 400 不变；普通案例全绿；
  `read.mjs` 的 `exists`/`read` 语义对合法路径不变。

## 红绿证据

- 先红: `f0dccc0` 的 `node --test --test-name-pattern="a brief symlink outside the case fails G18" tests/lib/gates/artifact-gates.spec.mjs`：
  `an outside brief must not pass the gate`（`expected: false`, `actual: true`）——brief gate 对外部 symlink 的 DECISION.json 仍 PASS。
- 后绿: 同一用例 PASS；定向 `artifact-gates`/`brief`/`cockpit.e2e` 93/93；`pnpm test` 全 lane 除两条
  release-record 用例外绿（package source 先于 artifact cut，重切 `156df3f` 后全绿）。
- 变异: `pnpm backlog:prove-red BUG-198-g18-read-containment` 在下面的反向补丁上 RED
  （`not ok 1 - a brief symlink outside the case fails G18`），HEAD 上 GREEN。该补丁只去掉 `caseFiles`/`finalFile` 的 containment，
  同时让本卡的用例与 BUG-192/BUG-198 的另一条用例复现；两个 cluster 成员共用这一个 hunk。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/lib/read.mjs b/packages/bizsim-pack/src/lib/read.mjs
index 6e9f13a..051d28b 100644
--- a/packages/bizsim-pack/src/lib/read.mjs
+++ b/packages/bizsim-pack/src/lib/read.mjs
@@ -18,7 +18,7 @@ import { assertContainedPath } from './paths.mjs';
  */
 export function caseFiles(runDir) {
   const root = path.resolve(runDir);
-  const contained = (target) => assertContainedPath(root, target).target;
+  const contained = (target) => path.resolve(root, target);
   return {
     root,
     /** The contained absolute path (for a parser that needs a path, not text). */
@@ -58,7 +58,7 @@ export function caseFiles(runDir) {
  */
 export function finalFile(runDir) {
   const root = path.resolve(runDir);
-  const { target } = assertContainedPath(root, 'deliverables/FINAL.md', { rejectSymlinks: true });
+  const target = path.join(root, 'deliverables/FINAL.md');
   let stat = null;
   try {
     stat = fs.lstatSync(target);
```

## 修复关联

- 读入口/owner: `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles`：`assertContainedPath` 的
  G17/G18；缺失仍是缺失；case 内 symlink 仍可读；裸 `exists`/`read` 导出已删除）
- 直接读者: `packages/bizsim-pack/src/lib/brief-core.mjs`（`readBrief`）、
  `packages/bizsim-pack/src/lib/state.mjs`（`readState`）、
  `packages/bizsim-pack/src/lib/brief-readiness.mjs`、`packages/bizsim-pack/src/lib/navigation.mjs`、
  `packages/bizsim-pack/src/lib/posture.mjs`
- gate 消费者: `packages/bizsim-pack/src/lib/gates/*`、
  `packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`
- 传递读者: `packages/bizsim-pack/src/lib/{ledger,decisions,digest,check,trace,brief-render,manual}.mjs`、
  `packages/bizsim-pack/src/hitl/{answers,egress}.mjs`
- guard: `checks/gates/document-only.mjs` 的 `raw case read` 规则
- 关联 spec: `openspec/specs/run-gates/spec.md` “Every case document read is contained”
- 本地证据: `runtime/e2e-quality/brief-symlink/`、`runtime/e2e-quality/brief-outside.json`（gitignored）
