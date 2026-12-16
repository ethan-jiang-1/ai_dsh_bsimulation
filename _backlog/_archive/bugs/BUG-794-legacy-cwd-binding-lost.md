---
status: 已修
opened: 2026-12-16
severity: P1
fix: session-case-binding-and-ownership
family: session-case-binding
review: agent
reviewed: 2026-12-16
reviewer: subagent:ff09b97c-13fa-4647-9e0b-a72afe93e922
review_note: backlog:prove-red RED -> GREEN (a forked legacy case session is re-entered at its case directory or refuses to present a case)
---

# BUG-794: 0.3.0 忽略旧 working-directory/change：升级前案件会话及其分叉丢失案件工作目录

## 症状

升级前（0.2.2 线）写下的案件会话只有 `working-directory/change`，没有 `workspace-root/change`。
0.3.0 的 `workingDirectory` 投影只认新事件，于是工作目录回到 session header 的工作区；
而 pack 的读取层同时认新旧事件，于是**宿主与 pack 对同一会话给出两个不同目录**。

实测（dev home，2026-12-16）：

1. 当前 home 139 份 v4 日志，含 `workspace-root/change` 的：**0 份**；全部只有 `working-directory/change`。
2. 从旧案件会话 `session-98d73e5d-…`（case-game-agent-park，10 turns）在页面执行「分叉会话」，得到
   `session-3e8eff71-…`：

   ```json
   {"dir":"…/session-3e8eff71-77b9-4196-a67e-49aaf1603135",
    "header":{"id":"session-3e8eff71-…","cwd":"/…/runtime/default-bsim-workspace","preset":"lead"},
    "wdc":[{"type":"working-directory/change","cwd":"/…/runtime/default-bsim-workspace/runs/case-game-agent-park"}],
    "events":953}
   ```

   `workspace-root/change`：**0**。分叉继承了 953 条历史，却没有一条宿主认的目录事件。
3. 打开该分叉：`.bsim-header-chip` = false（原会话为 true），工作台没有该案件；
   按 `activeLeadCaseDirOf` 的判定（cwd=工作区、无 `workingDirectory` 绑定、owner 属于原会话、`allowSingle:false`），
   分叉被判为「非案件会话」，typed tools 不可见、case anchor 为空，只剩 `bizsim_enter_case` 可走。
4. 宿主认「项目」、pack 认「案件」：

   ```text
   $ bsim trace runtime/default-bsim-workspace/runs/case-game-agent-park --json
   summary.cwd              = /…/runtime/default-bsim-workspace
   summary.workingDirectory = /…/runtime/default-bsim-workspace/runs/case-game-agent-park
   ```

   即：`bsim` 与 `bsim check --gate trace` 认为会话已绑定，0.3.0 的 `workingDirectory.get()` 却给工作区；
   `tool-bash` 用 `workingDirectory.ensure()` 取 cwd（`vendor/dsh/packages/shell/tool-bash/src/index.ts`），
   所以模型一旦用相对路径（`./bin/bsim`、读 `CURRENT.md`）就会落到工作区。

## 根因

DSH 0.3.0 的 `WorkingDirectoryService` 投影（`vendor/dsh/packages/session/working-directory/src/index.ts`）：

```ts
init: header => header.cwd ?? null,
apply: (state, event) => event.type === 'workspace-root/change' ? event.data.cwd : state,
```

旧事件被有意忽略（迁移手册 §4.2「旧 `working-directory/change` 被忽略」）。宿主侧没有「打开/恢复/分叉
一个旧案件会话时按案件归属重新 `set()` 一次」的补偿：

- `installSessionLink` 只在事件发生时写 `state.session_id`，不移动目录；
- `bizsim_enter_case` 要模型自己调，分叉/恢复路径没有任何提示（见 BUG-793 的同一缺口）；
- pack 的 `lib/session-log.ts` 同时接受新旧事件，所以 CLI 侧看不到宿主侧的目录退化，问题被掩盖。

边界（必须不受影响）：新会话（0.3.0 写 `workspace-root/change`）及其分叉保持现有绑定；
`bsim trace` 对旧日志的解释不能丢；`mode:"view"` 只读会话不得因此变成可写。

## 复现

```sh
# 1) 旧会话分叉（页面侧）：侧边栏 → 会话“…” 操作 → 分叉会话
# 2) 读分叉日志
D=$(ls -dt runtime/harness-home/sessions/*/session-* | head -1)
node -e 'const fs=require("fs"),z=require("zlib");const t=z.zstdDecompressSync(fs.readFileSync(process.argv[1]+"/session.v4.jsonl.zstd")).toString();
const rows=[];for(const l of t.split("\n")){if(!l)continue;const e=JSON.parse(l);
 if(["session","working-directory/change","workspace-root/change"].includes(e.type))rows.push([e.type,e.cwd??e.data?.cwd??""]);}
console.log(JSON.stringify({rows,workspaceRoot:rows.filter(r=>r[0]==="workspace-root/change").length},null,2));' "$D"

# 3) 对照 CLI 与宿主
export DSH_HOME=$PWD/runtime/harness-home
node packages/bizsim-pack/scripts/bsim/cli.mjs trace runtime/default-bsim-workspace/runs/case-game-agent-park --json \
  | python3 -c "import json,sys;d=json.load(sys.stdin);print({'cwd':d['summary']['cwd'],'workingDirectory':d['summary']['workingDirectory']})"
```

现网：分叉 `workspaceRoot: 0`，CLI 的两个字段一为工作区、一为案件目录。

## 本该红的检查

- `tests/lib/host/host-workspace.spec.ts` 只覆盖「读旧 projections 值」，没有覆盖「分叉/恢复后宿主
  `workingDirectory.get()` 是否仍等于案件目录」；
- `tests/lib/evidence/session-log.spec.ts` 验证的是 pack 的读取兼容，不是 DSH 投影兼容；
- 升级验收用本仓读取器（认识旧事件）检查旧日志，**没有用 0.3.0 宿主自己的投影**跑一次旧日志；
- 迁移手册用例 E 明确要求验证这条，本轮没有对应的产品级回归。

## 修复编组

- 编组: cluster (`session-case-binding-and-ownership`)
- 共同契约: 统一会话与案件绑定生命周期（旧日志 `working-directory/change` 重入恢复、reset 清活跃案件、owner 资格与显式接管）；遵守 `openspec/rejected/platform.md#r-007`（不读 `process.cwd()`）与 `openspec/rejected/cockpit.md#r-037`（不在 UI 写文件）。
- 同组: BUG-793、BUG-799、BUG-802、BUG-803、BUG-804
- 不并组: BUG-795/798（pack 版本漂移与旧 shim 恢复）

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.ts` :: a forked legacy case session is re-entered at its case directory or refuses to present a case
- 必须保持绿色：`bsim trace` 旧事件读取、viewer 只读语义、新会话 `workspace-root/change` 绑定。

## 红绿证据

### 问题定位

- 根因：DSH 0.3.0 `WorkingDirectoryService` 仅重放 `workspace-root/change`，对仅有 `working-directory/change` 的 0.2.x 旧会话及其分叉会把初始目录留在工作区根。
- 修复：`packages/bizsim-pack/src/host/workspace.ts` 新增 `rehydrateLegacySessionDirectory` 并挂入 `packages/bizsim-pack/src/host/session-link.ts` 的 `session/created` 钩子；当会话日志（或 `sessionQuery`）仅含旧 `working-directory/change` 且不含 `workspace-root/change`、未处于 `reset` 且目标 run 在工作区内有效时，调用 `workingDirectory.set` 将目录重入该案件；若案件仍属于其他 owner，`activeLeadCaseDirOf` 仍拒绝对分叉暴露提交/呈现能力。

### 验证

````sh
npx vitest run tests/lib/host/host-workspace.spec.ts -t "a forked legacy case session is re-entered at its case directory or refuses to present a case"
````

- 先红: `npx vitest run tests/lib/host/host-workspace.spec.ts -t "a forked legacy case session is re-entered at its case directory or refuses to present a case"`（回退后 `effectiveDir` 停留在工作区，FAIL）
- 后绿: 恢复修复后同命令 PASS（`host-workspace.spec.ts` 28/28 全绿）
- 变异: `pnpm backlog:prove-red BUG-794-legacy-cwd-binding-lost`（跳过 `rehydrateLegacySessionDirectory` 中 `service.set` 重入，确认 RED → GREEN）

### 最小逆向补丁

````diff
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -881,9 +881,6 @@ export async function rehydrateLegacySessionDirectory(
     ?? (typeof agents?.get === 'function' ? agents.get(sessionId) : null)
     ?? { session }
-  try {
-    await service.set(targetAgent, legacyRun)
-    return { rehydrated: true, run: legacyRun }
-  } catch {
-    return { rehydrated: false }
-  }
+  void targetAgent
+  void legacyRun
+  return { rehydrated: false }
 }
````

## 修复关联

`packages/bizsim-pack/src/host/session-link.ts`（事件驱动，无 resume/fork 重入）·
`packages/bizsim-pack/src/host/workspace.ts`（`sessionDirectoryOf`/`activeLeadCaseDirOf` 的 owner 兜底）·
`packages/bizsim-pack/src/lib/session-log.ts`（新旧双读造成宿主/CLI 分歧）·
`packages/bizsim-pack/src/lib/trace.ts`（`attachSession` 的旧事件接受）·
`vendor/dsh/packages/session/working-directory/src/index.ts`（只认 `workspace-root/change`）·
`vendor/dsh/packages/shell/tool-bash/src/index.ts`（cwd 取自 `workingDirectory.ensure`）·
`tests/lib/host/host-workspace.spec.ts`。
