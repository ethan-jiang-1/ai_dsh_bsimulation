---
status: 已修
opened: 2026-11-22
severity: P1
fix: case-read-containment
review: agent
reviewed: 2026-11-22
reviewer: subagent:2d300898-273d-4ab9-a015-8d06ce5c29a5
review_note: backlog:prove-red BUG-192-final-containment-gate RED then GREEN; BUG-198-g18-read-containment RED then GREEN. REVIEW round 1 FAIL (the gate built its own FINAL path; trace unguarded) -> fixed in 5ad7376/9b10f79/c3c70d7 with in-case and trace tests; round 2 PASS; pack legacy/not-ready pages switched to finalLabel after PASS. verify 21 gates PASS.
---

# BUG-192: The final gate and cockpit read FINAL through a symlink while the route refuses it

## 症状

一个案例的 `deliverables/` 是指向案例外目录的符号链接，目标里放一份**能通过 final gate**
的 `FINAL.md`。当前四种消费者给出互相矛盾的答案：

```text
bsim check <case> --gate final
PASS final
exit 0

GET /bizsim/final?run=<case>
400 { "error": "... a symlink, directory, or special file is refused", "code": "symlink-final" }

buildProjection(<case>).final
{ "path": "deliverables/FINAL.md", "exists": true }

buildProcessDetail(<case>).phases[closed].summary
{ "key": "closedDelivered" }        # 已关闭并交付
```

复现用的合法 FINAL 来自 `runs/case-c2-e2e`（`bsim check --gate final` 原本 PASS）；
把它的 `deliverables/` 移到案例外再 symlink 回来，gate 仍 PASS。也就是说：

- final gate 读取了案例外的文件并盖章；
- Cockpit 的 Brief 认为 FINAL 存在、渲染 FINAL 链接；
- Process 认为案例“已关闭并交付”；
- 只有 `/bizsim/final` 拒绝。

用户会看到一个“已交付”的案例，点 FINAL 却得到 400。`cockpit-single-owner` 只把
containment 接到了 route，gate/projection/process 仍用跟随符号链接的 `exists`。

## 根因

触发：`deliverables` 本身是指向案例外的符号链接（或 `deliverables/FINAL.md` 是叶子链接、
目录、不可读文件）。
机制：同一个事实“FINAL 是案例内一个可读的普通文件”有四个消费者，各自实现：

- `packages/bizsim-pack/src/lib/gates/final.mjs` 通过 `exists`/`read` 读 `deliverables/FINAL.md`，
  没有 `lstat`/`assertContainedPath`；
- `packages/bizsim-pack/src/cockpit/projection.mjs` 的 `final.exists` 用 `fs.existsSync`；
- `packages/bizsim-pack/src/cockpit/process.mjs` 的 `present('final')` 用 `exists`；
- `packages/bizsim-pack/src/cockpit/routes.mjs` 的 `finalRoute` 用
  `assertContainedPath(..., { rejectSymlinks: true })` + `lstat().isFile()`，是唯一正确的消费者。

因为 final gate 没有 containment，它可以把案例外的合法 FINAL 当成本案例的交付物；
Process/Brief 也把“存在”当成“可交付”。这不是一个显示 bug：gate 是产品门禁，PASS 会被
`advance`/审计当作证据。

owner：`packages/bizsim-pack/src/lib/gates/final.mjs`（首个盖章者）+
`packages/bizsim-pack/src/cockpit/projection.mjs` / `process.mjs`（同一事实的另外两个读者）。
boundary：合法的普通 `FINAL.md` 仍 PASS，`/bizsim/final` 仍 200；缺失 FINAL 仍 `no-final`/
`closedPending`；不可读普通文件仍 400 `unreadable-final`；`deliverables` 是目录或叶子链接
也必须被拒绝；不能把任何符号链接当成“已交付”。
证伪：若 final gate 对上述 symlink 案例 FAIL，或 Process/Brief 的 `final` 为 false，本判断不成立。

## 复现

```sh
# 1) 造一个通过 final gate 的案例
cp -R runs/case-c2-e2e /tmp/case-symlink-final
mv /tmp/case-symlink-final/deliverables /tmp/case-symlink-final-deliverables
ln -s /tmp/case-symlink-final-deliverables /tmp/case-symlink-final/deliverables

# 2) gate 读案例外文件并 PASS
node packages/bizsim-pack/scripts/bsim/cli.mjs check /tmp/case-symlink-final --gate final
# -> PASS final, exit 0

# 3) route 拒绝
curl -s 'http://127.0.0.1:3132/bizsim/final?run=%2Ftmp%2Fcase-symlink-final'
# -> 400 {"code":"symlink-final"}
```

本轮的运行证据（gitignored）：
`runtime/e2e-quality/final-variants/pass-outside`（`bsim check --gate final` PASS，
`GET /bizsim/final` 400）。另外 `leaf-symlink`、`directory`、`unreadable` 三种变体的
`buildProjection().final.exists` 与 `closedDelivered` 也都是 true。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 只测 FINAL 的内容规则（章节、表格、region），
没有一条“FINAL 必须是案例内普通文件”的 gate case；`tests/lib/cockpit/cockpit.e2e.mjs`
测了 finalRoute 的 symlink 拒绝，但没有反过来断言 final gate/Projection/Process 与 route
一致。`cockpit-single-owner` 的 `M18` 只覆盖 route 的接线，不覆盖 gate 的接线。检查面停在
“route 拒绝”，没有覆盖“gate 还会不会盖章”。

## 修复编组

- 编组: cluster
- 共同契约: every case read resolves through realpath and fails G18 when the target leaves the canonical case root; FINAL is one consumer (gate/projection/process/route must agree).
- 同组: BUG-198（brief/basis 的同一 G18 读缺口；member）
- 不并组: BUG-187 (closed summary key) is repaired; this is the containment predicate that key consumes. BUG-193 是 workspace `runs` symlink，不是 case 内读。

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `the final gate refuses a FINAL outside the case`
- 附加判据: `tests/lib/cockpit/cockpit.e2e.mjs` :: `process and brief agree with the final route on a symlinked FINAL`
- 必须覆盖：普通 FINAL PASS/200；symlink 父目录、叶子 symlink、目录、不可读文件在 gate、
  projection、process、route 四处都拒绝；缺失 FINAL 仍 `no-final`/`closedPending`。
- boundary: `bsim check --gate final` 对合法案例仍 PASS；`/bizsim/final` 对普通文件仍 200；
  `closedDelivered` 只在普通 FINAL 存在时出现；现有 `final` gate 的内容规则不变。

## 红绿证据

- 先红: `f0dccc0` 的 `node --test --test-name-pattern="the final gate refuses a FINAL outside the case" tests/lib/gates/artifact-gates.spec.mjs`：
  `a FINAL outside the case must not pass the gate`（`expected: false`, `actual: true`）——gate 对外部 symlink 的 FINAL 仍 PASS。
- 后绿: 同一用例 PASS；定向 `artifact-gates`/`brief`/`cockpit.e2e` 93/93；`pnpm test` 全 lane 除两条
  release-record 用例外绿（package source 先于 artifact cut，重切 `156df3f` 后全绿）。
- 变异: `pnpm backlog:prove-red BUG-192-final-containment-gate` 在下面的反向补丁上 RED
  （`not ok 1 - the final gate refuses a FINAL outside the case`），HEAD 上 GREEN。该补丁只去掉 `caseFiles`/`finalFile` 的 containment，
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

- owner: `packages/bizsim-pack/src/lib/read.mjs`（`finalFile`：contained + 无 symlink 段 + 常规文件；
  四个消费者与 `bsim publish` 都只认它）
- gate: `packages/bizsim-pack/src/lib/gates/final.mjs`（`GrammarError` → gate FAIL 命名 G18）
- 投影/过程: `packages/bizsim-pack/src/cockpit/projection.mjs`（`final.exists` 由 `finalFile` 决定，
  失败记入 `errors[]`）、`packages/bizsim-pack/src/cockpit/process.mjs`（`present('final')` 同源，
  closed summary 退回 `closedPending`）
- route: `packages/bizsim-pack/src/cockpit/routes.mjs`（`finalRoute` 改用 `finalFile`，`symlink-final`/
  `no-final`/`unreadable-final` 码不变）
- 第五个消费者: `packages/bizsim-pack/src/lib/publish.mjs`（publish 不再读 symlink FINAL）
- guard: `checks/gates/document-only.mjs` 的 `raw case read` 规则（gate 与两个 cockpit reader 禁止裸 fs 读）
- change: `case-read-containment`
- 本地证据: `runtime/e2e-quality/final-variants/`、`runtime/e2e-quality/journey2/`（gitignored）
