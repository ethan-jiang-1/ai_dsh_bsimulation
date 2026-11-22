---
status: 已修
opened: 2026-11-23
severity: P2
fix: import-case-identity
review: agent
reviewed: 2026-11-23
reviewer: subagent:59438ad1-aa18-4de7-a1ab-51ee81e4db98
review_note: backlog:prove-red BUG-221-import-keeps-foreign-session RED then GREEN. Review PASS (subagent 59438ad1): only state.json is substituted after hash verification; the trace gate still fails honestly with 'not linked'. The migration-chain overwrite is recorded as an accepted limit.
---

# BUG-221: bsim import keeps a foreign session_id, so the imported case is linked and its trace gate fails

## 症状

导出 `case-rich` 再导入到新目录，`state.session_id` 仍是源 home 的 session：

```text
$ bsim export runtime/e2e-operator/project/runs/case-rich --out /tmp/rich.tar
exported 79 file(s) ...
$ bsim import /tmp/rich.tar runtime/e2e-quality/import-rich
imported case-rich to .../import-rich
$ node -e '...state.json...'
{ session_id: 'session-a7dc8521-...', run_id: 'case-rich', schema: 10 }
$ DSH_HOME=runtime/harness-home bsim check .../import-rich --gate trace
FAIL trace
  - session log not found for session-a7dc8521-...
  - full run missing analyst child ...
```

`export` 明确排除 session log（manifest `excluded: ["session-log", ...]`），但 `import`
原样保留 `state.session_id`。结果：

- Cases card 的 `session` 是 `linked`（`readCase` 只看 `state.session_id`），但该 session
  在目标 home 不存在；
- `trace` gate 必然 FAIL，Process 显示异常/阻塞；
- 用户打开该案件走 `mode: view`，却指向一个不可见 session。

`bsim migrate-case` 对同一个问题显式 `session_id: null` + `migrated_from`；
`import` 没有。

## 根因

触发：import 一个带 `state.session_id` 的归档，且目标 home 没有该 session。
机制：`packages/bizsim-pack/src/lib/case-export.mjs` 的 `importCase` 直接写回
`state.json`，没有清空/重写 `session_id`，也没有 `migrated_from` 记录；manifest 的
`excluded` 只描述文件，不改变 state 指针。`trace`/`readCase` 信任 `state.session_id`，
于是 imported case 被标记 linked，trace 失败。
owner：`packages/bizsim-pack/src/lib/case-export.mjs`（`importCase` 的 identity 处理）。
boundary：同 home 内 export/import 若期望保留链接，需要显式记录/校验；跨 home 的
import 不应留下不可解析的 session 指针；`trace`/Cases 对真正 linked 的 case 行为不变；
manifest/hash/文件内容不变。
证伪：若 import 后 `session_id` 为 null（或目标 home 可解析），且 `trace` gate 不因
missing log 失败，本判断不成立。

## 复现

```sh
bsim export runtime/e2e-operator/project/runs/case-rich --out /tmp/rich.tar
bsim import /tmp/rich.tar /tmp/import-rich
node -e "console.log(require('/tmp/import-rich/state.json').session_id)"
# -> session-a7dc...
DSH_HOME=runtime/harness-home bsim check /tmp/import-rich --gate trace
# -> FAIL session log not found
```

本轮证据：`runtime/e2e-quality/import-rich`（gitignored）。
复核 2026-11-23：`runtime/verify-wave/g` 复现，import 后 `state.session_id` 仍是
`session-a7dc8521-…`。

## 本该红的检查

`tests/lib/case/case-export.spec.mjs` 测了 manifest/hash/roundtrip，没有断言 imported
case 的 `session_id`/`migrated_from` 或 `trace` gate；`tests/cli/export.e2e.mjs` 的
roundtrip 只跑 `bsim status`。检查面停在“文件字节 roundtrip”，没覆盖“身份指针可解析”。

## 修复编组

- 编组: solo
- 共同契约: an imported case must not carry a session pointer its target home cannot resolve; ownership is either re-established or explicitly recorded as migrated.
- 同组: —
- 不并组: BUG-209/214 are destination/audit containment; this is imported identity.

## 修好判据

- 永久回归: `tests/lib/case/case-export.spec.mjs` :: `import clears a foreign session pointer`
  以及 `tests/cli/export.e2e.mjs` :: `an imported case is unlinked, not foreign`。
  必须覆盖：带 session 的 export/import；`session_id` 为 null；`migrated_from` 记录 source
  与 source session；`trace` gate 的失败原因不再是 `session log not found for <外来 id>`。
- 判据修正（2026-11-23，定性时）：原拟标题 `an imported case can run its trace gate` 做不到 ——
  `gates/trace.mjs` 在 `session_id: null` 时仍 FAIL（`session_id not linked; run bsim session …`）。
  修好判据改为“诚实的 unlinked”，因为 import 无法绑定会话；失败原因必须可行动，而不是指向
  一个外来 session。同一修正写进 change design。
- 决定：无条件清空（同 home 的 import 也清空），与 `migrate-case` 一致；案件可在目标 home
  用 `bsim session` 重新挂接。
- boundary: 文件内容/哈希/manifest 校验不变（state.json 的 identity 改写是设计内）；
  `migrate-case` 的 `session_id: null` + `migrated_from` 行为不变；真正 linked 的 case 不变。

## 红绿证据

- 先红: `tests/lib/case/case-export.spec.mjs` 的 `import clears a foreign session pointer`
  与 `tests/cli/export.e2e.mjs` 的 `an imported case is unlinked, not foreign` 失败：
  imported `state.session_id` 仍是源 home 的 id，trace gate 报外来 session 的 missing log。
- 后绿: 两个用例 PASS；`case-export.spec` 10/10、`export.e2e` 11/11；真实 CLI：import 后
  `session_id: null`、`migrated_from.session_id = session-foreign-1`，`bsim check --gate trace`
  报 `session_id not linked; run bsim session …`（不再提外来 id）。
- 变异: `pnpm backlog:prove-red BUG-221-import-keeps-foreign-session` 在下面的反向补丁上 RED
  （`not ok 1 - import clears a foreign session pointer`），HEAD 上 GREEN。
- 反向补丁（写回归档的 state.json，不做身份改写）：

```diff
--- a/packages/bizsim-pack/src/lib/case-export.mjs
+++ b/packages/bizsim-pack/src/lib/case-export.mjs
@@ -142,22 +142,6 @@
   if (state.run_id !== manifest.case.run_id) {
     throw new Error(`manifest run id ${manifest.case.run_id} does not match state run id ${state.run_id}`);
   }
-  // An imported case is a new identity in this home: the source session cannot be
-  // resolved here, so the state carries no pointer to it — it is recorded in
-  // `migrated_from`, the same shape migrate-case writes. Every other entry is
-  // written from the verified archive byte for byte.
-  const importedState = {
-    ...state,
-    session_id: null,
-    migrated_from: {
-      run_id: state.run_id,
-      schema: state.run_schema_version ?? null,
-      digest: state.agent_pack?.digest ?? null,
-      session_id: state.session_id ?? null,
-      at: new Date().toISOString(),
-    },
-  };
-  const importedStateData = Buffer.from(`${JSON.stringify(importedState, null, 2)}\n`, 'utf8');
   const parent = path.dirname(target);
   fs.mkdirSync(parent, { recursive: true });
   const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(target)}.import-`));
@@ -167,8 +151,7 @@
       const filePath = path.join(staging, file.path);
       fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
       const mode = file.path === 'bin/bsim' ? 0o755 : 0o644;
-      const data = file.path === 'state.json' ? importedStateData : entries.get(file.path);
-      fs.writeFileSync(filePath, data, { mode });
+      fs.writeFileSync(filePath, entries.get(file.path), { mode });
     }
     if (fs.existsSync(target)) fs.rmdirSync(target);
     fs.renameSync(staging, target);
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-export.mjs`（`importCase`）
- 对照: `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`（`session_id: null` + `migrated_from`）
- 相邻: `packages/bizsim-pack/src/cockpit/cases.mjs`（`session` 只看 state.session_id）
- 本地证据: `runtime/e2e-quality/import-rich`（gitignored）
