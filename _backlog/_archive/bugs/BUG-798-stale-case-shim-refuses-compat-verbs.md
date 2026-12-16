---
status: 已修
opened: 2026-12-16
severity: P1
fix: pack-upgrade-recovery-and-shim
family: pack-upgrade-recovery
review: agent
reviewed: 2026-12-16
reviewer: subagent:0b6c3135-f53a-43ba-a1fa-9da1cd55ca2a
review_note: backlog:prove-red RED -> GREEN (a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade)
---

# BUG-798: 升级前案件的 bin/bsim 是旧快照：status/accept-pack 全部 exit 127，文档里的恢复命令在最需要它的案件上失效

## 症状

每个案件目录里有一份**创建时复制的** `bin/bsim.mjs`（跨平台 resolver）。升级前创建的案件带着旧快照，
其中没有后加的 `COMPAT_FALLBACK_VERBS`。pack 升级后，这些案件的 `./bin/bsim` 对所有子命令——
包括本应放行的 `status` / `accept-pack` / `migrate-case`——一律 exit 127：

```text
$ cd runtime/default-bsim-workspace/runs/case-opc-support
$ ./bin/bsim status .
bsim: case records dsh-bizsim-pack@0.6.1, but DSH_HOME has bizsim@0.7.1;
      install the recorded pack or set BSIM_PACK        # exit 127
$ ./bin/bsim accept-pack .
bsim: case records dsh-bizsim-pack@0.6.1, but DSH_HOME has bizsim@0.7.1; ...   # exit 127
```

而同一个案件用**已安装的 profile pack CLI** 可以正常接受：

```text
$ node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" accept-pack <case>
{ "previous": "0.6.1", "now": "0.7.1" }
# 之后再跑 ./bin/bsim status . -> 正常（版本已匹配）
```

对比新案件（0.7.1 创建，快照里有 fallback）：

```text
$ grep -n COMPAT_FALLBACK_VERBS runtime/e2e/c7-ws/runs/case-c7-shim/bin/bsim.mjs
77:const COMPAT_FALLBACK_VERBS = new Set(['accept-pack', 'migrate-case', 'status']);
$ grep -n COMPAT_FALLBACK_VERBS runtime/default-bsim-workspace/runs/case-opc-support/bin/bsim.mjs
（无输出）
```

为什么是 P1 而不是文档瑕疵：案件自带的 `scaffold/AGENTS.md` 与 `reference/OPERATIONS.md` 明确让执行者跑
`bsim accept-pack <this-dir>`（并在写被拒时特别提示）；Lead 进入案件后读到的就是这份手册。
旧案件的 `./bin/bsim` 恰好拒绝这条命令，于是**唯一被产品自己文档化的恢复路径在最需要它的案件上不可用**。
实测一轮继续待决案件的对话里，模型 104 step / 25 分钟没有解开版本闸门（详见 BUG-795）。

## 根因

`bin/bsim.mjs` 是**按案件快照**：创建案件时由 pack 的 `scaffold/templates/run/bin/` 拷贝进去，之后不再更新。
`COMPAT_FALLBACK_VERBS`（`accept-pack`/`migrate-case`/`status` 在没有匹配版本时回退到已安装 pack）只存在于
较新的快照里。升级路径没有任何一步刷新旧案件的 `bin/bsim.mjs`/`bin/bsim.cmd`，也没有在“版本不匹配”分支里
提示改用 profile 安装的 CLI 路径。于是：

- 旧 shim：版本不匹配 → 直接 `fail`（127），连只读的 `status` 都不给；
- 新 shim：版本不匹配 → `COMPAT_FALLBACK_VERBS` 命中时用已安装 pack 跑（`INSTALLED_PACK_COMPAT`）。

边界（必须不受影响）：版本匹配的案件保持“记录版本优先、绝不静默降级”；
`BSIM_PACK` 显式覆盖仍优先；旧 shim 对**写**命令的拒绝语义不变；不得把未接受 pack 的案件偷偷按新 pack 写。

## 复现

```sh
export DSH_HOME=$PWD/runtime/harness-home
rm -rf /tmp/case-oldshim && cp -R runtime/default-bsim-workspace/runs/case-opc-support /tmp/case-oldshim
cd /tmp/case-oldshim
./bin/bsim status .        # -> exit 127, "install the recorded pack or set BSIM_PACK"
./bin/bsim accept-pack .   # -> exit 127（同一条消息）
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" accept-pack .
./bin/bsim status .        # -> 正常（此时 state.pack_accept.version=0.7.1）
```

最小判定：旧案件 `bin/bsim.mjs` 里搜不到 `COMPAT_FALLBACK_VERBS`，且上述两条命令均 127；
新案件（0.7.1 创建）同样命令正常。

## 本该红的检查

- `tests/cli/pack-compat-fallback.e2e.ts` 只覆盖“同一 shim + 同 schema 的版本漂移”（用当前模板生成的案件），
  没有覆盖“**旧快照 shim** + 跨版本漂移”这一升级后最常见的组合；
- 升级验收没有在真实旧案件目录里跑 `./bin/bsim status`/`accept-pack`；
- `scaffold/AGENTS.md` 与 `reference/OPERATIONS.md` 的恢复指引没有与 shim 能力对齐的契约测试。

## 修复编组

- 编组: cluster (`pack-upgrade-recovery-and-shim`)
- 共同契约: 案件自带的 `bin/bsim` 必须在任何 pack 版本组合下至少放行 `status`/`accept-pack`/`migrate-case`；通过共享的 `refreshRunCliShims` 在 `enterSession(bind)`、`bsim setup` 与 `acceptPackForRun` 自动刷新老旧无 `COMPAT_FALLBACK_VERBS` 的案件 `bin/bsim*`，同时保持未接受前的写命令继续拒绝（exit 127）。
- 同组: BUG-795
- 不并组: BUG-793/794（会话绑定与旧日志重入，已在 `session-case-binding-and-ownership` 闭环）

## 修好判据

- 永久回归: `tests/cli/pack-compat-fallback.e2e.ts` :: a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade
- 必须保持绿色：版本匹配的优先级、`BSIM_PACK` 覆盖、写命令在未接受时仍拒绝、`--which` 分支输出。

## 红绿证据

### 问题定位

- 根因：旧版 pack 创建案件时拷贝的 `bin/bsim.mjs` 没有 `COMPAT_FALLBACK_VERBS`，pack 升级后连 `./bin/bsim status` 与 `./bin/bsim accept-pack` 也一并 exit 127，导致案件文档指引的恢复命令在最需要的旧案件上失效。
- 修复：在 `packages/bizsim-pack/src/lib/pack-accept.ts` 提供非符号链接安全检查的 `refreshCaseCliShims(runDir)` / `refreshWorkspaceCliShims(workspace)`（仅当 `bin/bsim.mjs` 缺少 `COMPAT_FALLBACK_VERBS` 或缺失时更新 `bin/bsim*`），并挂入 `enterSession(bind)`、`bsim setup` 与 `acceptPackForRun`，同时不改动 `state.json` 也不放开未接受写命令。

### 验证

````sh
npx vitest run tests/cli/pack-compat-fallback.e2e.ts -t "a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade"
````

- 先红: `npx vitest run tests/cli/pack-compat-fallback.e2e.ts -t "a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade"`（旧 `bin/bsim.mjs` 未刷新时 `./bin/bsim status .` 返回 exit 127，FAIL）
- 后绿: 恢复修复后同命令 PASS（`./bin/bsim status .` 与 `./bin/bsim accept-pack .` 返回 0，未接受前 `decide` 保持 127，接受后解锁写，3/3 PASS）
- 变异: `pnpm backlog:prove-red BUG-798-stale-case-shim-refuses-compat-verbs`（撤销 `enterSession(bind)` 的 `refreshCaseCliShims` 调用，确认 RED → GREEN）

### 最小逆向补丁

````diff
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -968,13 +968,6 @@ export async function enterSession(
     else clearHostViewSession(ctx, sessionId)
     return { error: `could not bind ${run}: ${errorMessageOf(error)}` }
   }
-  if (mode === 'bind') {
-    try {
-      refreshCaseCliShims(run)
-    } catch {
-      // Best-effort shim refresh must never block entering a case.
-    }
-  }
   const retired = mode === 'view' ? await retireViewersBestEffort(ctx, workspace, sessionId, candidates, activeSessions) : []
   return { run: bound, retired }
 }
````

## 修复关联

`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`（`COMPAT_FALLBACK_VERBS` 分支）·
`packages/bizsim-pack/scaffold/templates/run/bin/bsim.cmd` ·
`packages/bizsim-pack/scaffold/AGENTS.md`（`run bsim accept-pack <this-dir>`）·
`packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` ·
`packages/bizsim-pack/scripts/bsim/commands/compat.ts` ·
`tests/cli/pack-compat-fallback.e2e.ts`。
