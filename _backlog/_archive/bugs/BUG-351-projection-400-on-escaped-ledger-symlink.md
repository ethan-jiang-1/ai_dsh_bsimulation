---
status: 已修
opened: 2026-12-02
severity: P2
fix: cockpit-projection-symlink-degradation
review: agent
reviewed: 2026-12-03
reviewer: subagent:11934359-aaf5-4752-bf4d-98ff02113420
review_note: independent review PASS; backlog:prove-red BUG-351 RED then GREEN
---

# BUG-351: an escaping decisions/DECISIONS.md symlink turns the whole /bizsim/projection into 400

## 症状

把 run bundle 的 `decisions/DECISIONS.md` 换成指向仓库外的 symlink 后：

- `buildProjection(run)` 直接抛 `GrammarError G18`（`symlink …/decisions/DECISIONS.md -> /etc/hosts`），路由 `catch → send(400)`，**整条投影不可用**；
- 同一个 run 的 `buildProcessDetail` / `buildStudioDetail` 仍 200。

对照：dangling symlink、目录、EISDIR 都能按 `errors[]` 降级；只有"转义到 bundle 外"这一格让整个投影失败。而 `safeComparisonSet`/`safeLatestDecision` 对同一个 `isArtifactReadError` 是降级处理的。

契约出处：`docs/architecture/cockpit.md`「A missing input degrades its own segment (`unknown`/`missing`/`na`), not the whole projection.」；`openspec/specs/cockpit/projection/spec.md`「without throwing on unreadable artifacts」。

## 根因

- **trigger**：`decisions/DECISIONS.md` 替换为指向案件根外部文件的 symlink（含带有 `assessment/DECISION.json` 的运行）。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs::countTableRows` 在 `try/catch` 外部调用 `files.exists(file)`，而 `caseFiles(runDir).exists()` 在进入 `fs.existsSync` 前先执行 `assertContainedPath`，直接抛出 `GrammarError (G18)` 冒泡至路由变成 400；同时 `packages/bizsim-pack/src/lib/brief-readiness.mjs::briefStatus` 在存在 `assessment/DECISION.json` 时无保护地调用 `briefDigest(runDir, brief)` → `dispositionSignature` → `latestDecision` → `decisionRows`，也会对逃逸 `decisions/DECISIONS.md` 抛 G18。
- **symptom**：`buildProjection(runDir)` 整条崩溃（`/bizsim/projection` 返回 HTTP 400），而非把 `decisions/DECISIONS.md` 的 G18 记入 `errors[]` 并局部降级返回 200。

## 复现

```sh
R=$(mktemp -d)/case-sym; cp -R <任一 run bundle> "$R"
ln -sfn /etc/hosts "$R/decisions/DECISIONS.md"
node -e "import('./packages/bizsim-pack/src/cockpit/projection.mjs').then(m=>{try{m.buildProjection(process.argv[1]);console.log('OK')}catch(e){console.log('THROW',e.rule,'|',e.message.slice(0,90))}})" "$R"
#   THROW G18 | G18: symlink …/decisions/DECISIONS.md -> /etc/hosts
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:<port>/bizsim/projection?run=$R"                    # 400
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:<port>/bizsim/projection?run=$R&detail=process"    # 200
```

我的独立复跑（in-process）：`projection THROW: GrammarError G18`；`process detail: OK`。
证据：`runtime/explore/c2-2026-12-02/evidence/49-51-*`（400）、`52-54-*`（dangling/目录/EISDIR 的 200 降级）。

## 本该红的检查

- **降级矩阵**：投影的"不可读 artifact 只坏自己那一段"没有覆盖 escaping symlink；`caseFiles().exists()` 位于 try 之外，异常直接冒泡。
- **路由负例**：`probes/e2e/consistency.mjs` 只读正常 bundle，不构造转义 symlink。

## 修复编组

- 编组: cluster
- 共同契约: 单个产物发生 containment/symlink 拒绝（G18）时，投影三模块应局部降级并将问题记入 `errors[]` 且不泄漏外部内容，不得使整条路由 400
- 同组: BUG-382
- 不并组: BUG-379, BUG-380, BUG-381, BUG-383 (HTTP route containment & error-status contract, handled separately)

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs :: escaping decisions/DECISIONS.md symlink degrades into errors without crashing buildProjection or leaking target content`
- 边界条件: 同时覆盖存在 `assessment/DECISION.json` 的 run（经由 `briefStatus` → `briefDigest`），验证返回 200 结构、`errors[]` 含 `decisions/DECISIONS.md` 与 `G18`、`audit.decisions === 0` 且输出 JSON 不含外部 canary 文本。

## 红绿证据

- 先红: `node --test --test-name-pattern="escaping decisions/DECISIONS.md symlink degrades into errors without crashing buildProjection or leaking target content" tests/lib/cockpit/cockpit-process.spec.mjs` -> FAIL (`Error [GrammarError]: G18: symlink .../decisions/DECISIONS.md -> ... leaves the case root` at `countTableRows` / `briefStatus`)
- 后绿: 同一命令 -> pass (1/1); cockpit/brief-readiness/studio 套件 80/80 pass
- 变异: `pnpm backlog:prove-red BUG-351-projection-400-on-escaped-ledger-symlink`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -46,14 +46,14 @@ function safeLatestDecision(runDir, type, phases, errors) {
 function countTableRows(runDir, errors, rel, matcher = null) {
   const file = path.join(runDir, rel);
   const files = caseFiles(runDir);
+  if (!files.exists(file)) return 0;
   try {
-    if (!files.exists(file)) return 0;
     const doc = parseDocument(files.read(file));
     if (matcher) return registerRows(doc, matcher).length;
     return tableRows(doc).length;
   } catch (error) {
     if (!isArtifactReadError(error)) throw error;
-    pushUniqueError(errors, `${rel}: ${error.message}`);
+    errors.push(`${rel}: ${error.message}`);
     return 0;
   }
 }
```

## 修复关联

- 修复 change：`cockpit-projection-symlink-degradation`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/lib/brief-readiness.mjs`
- 回归测试：`tests/lib/cockpit/cockpit-process.spec.mjs`
- 删掉了哪份事实副本或调用者义务：把 `countTableRows` 的 `files.exists` 与 `briefStatus` 的 `briefDigest` 统一纳入 `isArtifactReadError` 局部降级边界，消除逃逸 symlink 导致整条投影 400。
