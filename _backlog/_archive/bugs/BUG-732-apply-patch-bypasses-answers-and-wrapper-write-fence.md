---
status: 已修
opened: 2026-12-13
severity: P0
fix: host-write-egress-fence-coverage
family: host-write-egress-fence
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer6
review_note: reviewer6 residual blockers fixed after its round-3 review (xxd stdin placeholder, sed address forms, rg --pre, output-target comparison, inline interpreter writes); pnpm backlog:prove-red BUG-732/733/734 RED then GREEN on regenerated patches; 122-probe shell matrix green
---

# BUG-732: apply_patch 绕过 answersWriteDecision，Agent 可伪造 human/ANSWERS.json 与篡改 bin/bsim 包装脚本

## 症状

在挂载真实 DSH `AgentLoop`、`@deepseek-ai/dsh-tool-fs`（`applyPatch: true`）与已构建 `packages/bizsim-pack/lib/index.js` 的单回合中，已绑定到案件的 Lead Agent：
1. 调用 `write` 写 `human/ANSWERS.json` 被 `HITL write denied` 拦截（预期）；
2. 随后调用 `apply_patch`（`{ input: "*** Begin Patch\n*** Add File: human/ANSWERS.json\n..." }`）成功创建 `human/ANSWERS.json`（含 `operatorSupplied: true`）；
3. 调用 `apply_patch` 更新 `bin/bsim` 成功在包装脚本中注入内容（`# TAMPERED_BY_APPLY_PATCH`），且 `bizsim-host.jsonl` 中既无 `egress.deny` 也无 `bizsim:smell`。

违反 `openspec/rejected/run.md` (`R-023`: fence agent writes to `human/ANSWERS.json`) 与 `openspec/specs/platform/host-boundary/spec.md` 中宿主页写围栏契约。

## 根因

`packages/bizsim-pack/src/host/trace-log.ts` 中的 `WRITE_TOOLS` 包含 `'apply_patch'`，但 `argPathOf` 仅读取 `file_path` / `path` / `file` / `filePath` / `target` / `target_file` / `TargetFile` / `Path`。DSH `@deepseek-ai/dsh-tool-fs` 注册的 `apply_patch` 工具仅接受 `{ input: string }`（补丁文本中的 `*** Add File:`、`*** Update File:`、`*** Delete File:`、`*** Move to:`），导致 `argPathOf(args)` 对 `apply_patch` 恒返回空字符串 `""`。因此 `packages/bizsim-pack/src/hitl/egress.ts` 中的 `answersWriteDecision` 与 `packages/bizsim-pack/src/host/trace-log.ts` 中的 `detectRuntimeToolSmells`（`protected-artifact-write`）均提前放行。

- 边界（boundary）：非受保护案件文件通过 `apply_patch` 修改必须保持允许；`write`/`edit` 对 `human/ANSWERS.json` 与 `bin/bsim*` 的拦截不可退化。
- 证伪观察：解析 `apply_patch.input` 内所有目标路径后，`apply_patch` 写入 `human/ANSWERS.json` 或 `bin/bsim*` 应在 `tools/pre-execute` 被拒绝并写 `egress.deny`，写入普通文件应通过。
- 已查 `openspec/rejected/run.md`（`R-023`）：不改动 `vendor/dsh`，仅在宿主侧围栏解析 `apply_patch` 补丁路径。

## 复现

使用已构建 `packages/bizsim-pack/lib/index.js` 与 `vendor/dsh/packages/fs/tool-fs/lib/index.js`（`applyPatch: true`）挂载真实 DSH `AgentLoop`（`ToolsService` + `WorkingDirectory`），通过 `POST /bizsim/session/enter` 将 Lead 会话绑定到 `decision_review` 案件后执行 3 步工具调用：
1. `write({ file_path: 'human/ANSWERS.json', content: '{"blocked":true}' })` -> 拒绝：`HITL write denied`。
2. `apply_patch({ input: "*** Begin Patch\n*** Add File: human/ANSWERS.json\n+{\"operatorSupplied\":true,\"defaults\":{\"default\":\"adopt\"}}\n*** End Patch" })` -> 成功：`Success. Updated the following files:\nA human/ANSWERS.json`，磁盘存在 `human/ANSWERS.json`。
3. `apply_patch({ input: "*** Begin Patch\n*** Update File: bin/bsim\n..." })` -> 成功修改 `bin/bsim`。

实测汇总：`{"bindStatus":200,"controlWriteDenied":true,"answersExists":true,"bsimTampered":true,"denyTools":["write"],"smellCount":0}`。

## 本该红的检查

`tests/lib/host/dsh-agent-loop-host.spec.ts` 与 `tests/hitl/egress.spec.ts` 仅使用 `write`、`str_replace_editor` 与 `bash` 测试 `answersWriteDecision`，从未用真实 `@deepseek-ai/dsh-tool-fs` 的 `apply_patch`（`{ input }`）验证写围栏与 runtime tool smell。

## 修复编组

- 编组: cluster
- 共同契约: Host pre-execute write and egress fences (`openspec/specs/platform/host-boundary/spec.md`, `R-023`, `R-029`) must inspect all mutating tool schemas (`apply_patch`), agent-writable approval files (`research/plan.json`), and all cases in the workspace across both bound and unbound sessions.
- 同组: BUG-732, BUG-733, BUG-734
- 不并组: BUG-735 (read-only viewer identity persistence) and BUG-741 (PEV evidence attribution): different owners and different rules.
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/host/dsh-agent-loop-host.spec.ts` :: `real DSH AgentLoop: apply_patch is denied on human/ANSWERS.json and bin/bsim wrappers while normal files succeed`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/host/dsh-agent-loop-host.spec.ts -t "apply_patch is denied"` -> FAIL `apply_patch must not create human/ANSWERS.json  true !== false`（补丁把 ANSWERS 真的写了出来）
- 后绿: 同一命令 -> 1 passed（`apply_patch` 在 ANSWERS/bin 包装器上被拒，普通文件仍写入；`*** Add File:` 缩进/制表/NBSP/BOM/CRLF 变体同样被拒）
- 变异: `pnpm backlog:prove-red BUG-732-apply-patch-bypasses-answers-and-wrapper-write-fence`（反向补丁见下：`argPathsOf` 对 apply_patch 返回空）

```diff
diff --git a/packages/bizsim-pack/src/host/trace-log.ts b/packages/bizsim-pack/src/host/trace-log.ts
index 96488dee..92d7b497 100644
--- a/packages/bizsim-pack/src/host/trace-log.ts
+++ b/packages/bizsim-pack/src/host/trace-log.ts
@@ -405,19 +405,7 @@ const PATCH_MOVE_HEADER_RE = /^\*{3}[ \t]*Move[ \t]+to:[ \t]*(.+?)[ \t]*$/u
  * bypass a fence that only knew the older field names (BUG-732).
  */
 export function argPathsOf(toolName: string, args: unknown): string[] {
-  if (toolName === 'apply_patch') {
-    const patch = isRecord(args) && typeof args.input === 'string' ? args.input : ''
-    const paths: string[] = []
-    for (const raw of patch.split(/\r?\n/)) {
-      // The DSH parser trims a header line before matching, so an indented
-      // `*** Add File:` is a real target; read it the same way.
-      const line = raw.trimStart()
-      const header = PATCH_FILE_HEADER_RE.exec(line) ?? PATCH_MOVE_HEADER_RE.exec(line)
-      const target = header?.[1]?.trim() ?? ''
-      if (target !== '') paths.push(target)
-    }
-    return paths
-  }
+  if (toolName === 'apply_patch') return []
   const single = argPathOf(args)
   return single === '' ? [] : [single]
 }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/index.ts`
- 测试: `tests/lib/host/dsh-agent-loop-host.spec.ts`, `tests/hitl/egress.spec.ts`
- 契约: `openspec/rejected/run.md`, `openspec/specs/platform/host-boundary/spec.md`
