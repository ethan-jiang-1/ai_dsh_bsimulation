---
status: 已修
opened: 2026-12-01
severity: P1
fix: launcher-workspace-registration
review: agent
reviewed: 2026-12-01
reviewer: subagent:1cd868bf-0fd5-47a0-9059-c7f81eb14d51
review_note: backlog:prove-red BUG-332-gui-workspace-ignored-on-nonempty-home RED then GREEN
---

# BUG-332: gui.sh 记的 workspace 在已有历史的 home 上被宿主静默忽略，案件页永远看不到

## 症状

`bash tools/dev/gui.sh --json` 与 `runtime/gui.state` 都报同一个 workspace 事实：

```json
{"status":"reused","port":3132,"pid":63721,
 "workspace":"<repo>/runtime/default-bsim-workspace", ...}
```

`gui.state` 同值 `GUI_WORKSPACE=<repo>/runtime/default-bsim-workspace`。

但宿主的注册工作区集里没有这条路径（2026-12-01T07:2xZ，`runtime/harness-home/storages/workspace.json`）：

```text
tables.workspaces = [
  <Documents>/deepseek-harness/default-workspace,
  <Documents>/deepseek-harness/default-bsim-workspace
]
```

于是按 `--json` 报的路径建案，案件页永远看不到它：

```text
bsim init --workspace runtime/default-bsim-workspace --slug bh-a-case ...
# rc=0；case-bh-a-case 落盘在 <repo>/runtime/default-bsim-workspace/runs/
```

页面「案件」刷新后仍只有 1 个案件：`case-overseas-expansion`（来自
`.../Documents/deepseek-harness/default-workspace`），新案不在列表里；页脚只写
`另有工作区不是案件: 1`。

另有独立的可观测混淆点：两条路径的 basename 都是 `default-bsim-workspace`，而页面的
workspace chip 只显示 basename，操作者无法分辨自己看的是哪一条。仓内那条正是
`gui.sh --json` 报的那条。

被违反的契约：`tools/dev/gui.sh` 头部注释与 `--help`——`--workspace <dir>` 是
"BizSim workspace（默认 runtime/default-bsim-workspace）"，且 `start:` 行写明
"`BSIM_WORKSPACE` is set"，即该值被当作启动通道交付给宿主。没有任何一处说明
"home 非空时该值不生效"。

## 根因

机制（owner：`packages/bizsim-pack/src/host/default-workspace.mjs` 的
`bootstrapDefaultWorkspace`）：

1. 引导函数先判 `hasExistingHostHistory(ctx, registry)`；为真时**在读取
   `configuredStartupWorkspace(env, home)` 之前**直接 `return { reason: 'not-empty' }`。
2. `BSIM_WORKSPACE` 唯一的消费点就在 `configuredStartupWorkspace` 里，所以它只在
   **空 home 的首次引导**上生效；任何已有 workspace/session 历史的 home（本仓
   `runtime/harness-home` 自 2026-11-26 起就有）都会把 gui.sh 传入的 workspace
   静默丢弃，且日志里只有一条 `bootstrap skipped` 级别的 note，不会出现在
   `--json`/`gui.state` 里。
3. 案件页只渲染**宿主已注册**的工作区：`packages/bizsim-pack/src/client/cases.mjs` 的
   `joinCases` 用 `posted[path]`（注册集）过滤，未注册的 workspace 不可能进列表，
   最多被计成 `cases.notRun`（"另有工作区不是案件"）。所以"建案成功"与"页面可见"
   是两个不相交的事实。
4. `tools/dev/gui.sh` 只记录并回报**请求值**，没有任何"宿主实际注册集"的核对或旁注
   ——这与 BUG-331 的形状同构（报请求值当能力事实），但机制不同：那条是权限断面，
   这条是 workspace 注册。

证伪观察：在一个**已有历史**的 dev home 上、以
`--workspace <repo>/runtime/default-bsim-workspace` 启动后，若宿主注册集里出现该路径
（或案件页显示该路径下的案件），本条根因不成立。

边界（必须不受影响）：空 home 的首次引导、`BSIM_AUTO_DEFAULT_WORKSPACE=off`、
`bsim setup` 记录过 workspace 的 home、`--check`、reuse 已记录健康宿主的分支。

## 复现

真实入口，三步：

```sh
cd <repo>

# 1) 启动器报一个 workspace
bash tools/dev/gui.sh --json            # → "workspace":"<repo>/runtime/default-bsim-workspace"

# 2) 在该路径下建案（rc=0，文件确实落盘）
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace runtime/default-bsim-workspace --slug bh-a-case \
  --bp tests/fixtures/bp/sample.md --type quick_review

# 3) 对比宿主注册集与页面
node -e 'const d=require("./runtime/harness-home/storages/workspace.json");
console.log(Object.values(d.tables.workspaces).map(w=>w.path))'
# → 只有 <Documents>/deepseek-harness/{default-workspace,default-bsim-workspace}
# 页面「案件」→ 刷新 → 只有 case-overseas-expansion，case-bh-a-case 不出现
```

对照（排除"案件页坏了"）：注册集里的
`<Documents>/deepseek-harness/default-workspace` 下的 `case-overseas-expansion`
是能正常显示的，说明渲染链路本身没问题，差异只在"是否注册"。

## 本该红的检查

现有检查面里没有任何一条把 **`--json`/`gui.state` 声明的 workspace** 与
**宿主注册集**对起来：

- `tests/checks/dev/*` 只覆盖权限 mode 的解析、`--check` 文本与 fresh-start；
- `probes/e2e/journey.mjs` / `page-replay.mjs` 都用 `--workspace` 自己走 CLI 读盘，
  绕过了案件页的注册集过滤，所以探针和产品可以同时"绿"。

缺失面：**可见性**（声明 → 事实的对齐），不是逻辑、类型或执行面。

## 修复编组

- 编组: solo
- 不并组: BUG-331（权限断面 vs workspace 注册集，两条不同契约；同样的"报请求值"形状，不共用一个 fix change）

## 修好判据

- 永久回归: `tests/lib/host/host-default-workspace.spec.mjs` :: `bootstrap registers an explicit BSIM_WORKSPACE on a populated home without re-defaulting`
  （已落：有历史的 home 上，显式 `BSIM_WORKSPACE` 必须被注册且不得改写用户默认 workspace；
  重复启动只允许 `already-registered`，不得重复登记。）
- 必须保持绿色: 空 home 首次引导、`BSIM_AUTO_DEFAULT_WORKSPACE=off`、
  `bsim setup` 记录的 workspace、`--check` 无副作用、reuse 分支、
  `tests/checks/dev/fresh-start.test.mjs`。

## 红绿证据

- 先红: 反向补丁应用到 HEAD 后 `node --test tests/lib/host/host-default-workspace.spec.mjs`
  -> `not ok … expected: 'registered' actual: 'not-empty'`
- 后绿: 去掉补丁 -> 整套 6/6；重启后注册集出现该路径、用户默认未变、`case-bh-a-case` 出现在「待你决定」
- 变异: `pnpm backlog:prove-red BUG-332-gui-workspace-ignored-on-nonempty-home`

```diff
diff --git a/packages/bizsim-pack/src/host/default-workspace.mjs b/packages/bizsim-pack/src/host/default-workspace.mjs
index d799067b..277296ef 100644
--- a/packages/bizsim-pack/src/host/default-workspace.mjs
+++ b/packages/bizsim-pack/src/host/default-workspace.mjs
@@ -240,35 +240,12 @@ export async function bootstrapDefaultWorkspace(ctx, options = {}) {
   if (!registry || (typeof registry.create !== 'function' && typeof registry.initializeDefault !== 'function')) {
     return { workspace: null, source: null, reason: 'no-registry' };
   }
-  const home = effectiveHome(options);
-  const configured = configuredStartupWorkspace(env, home);
-
   if (await hasExistingHostHistory(ctx, registry)) {
-    // An explicit launch workspace is an operator instruction, not a default. A dev
-    // wrapper passes BSIM_WORKSPACE on every start; the old early return dropped it
-    // silently on any home with history, so the host kept listing its own workspaces
-    // while `gui.sh --json` reported the requested path — a case created there was
-    // never visible, and the wrapper's workspace claim was simply false. Registering
-    // (never re-defaulting) makes the reported workspace true and leaves the user's
-    // own default untouched.
-    const explicitLaunch = typeof env.BSIM_WORKSPACE === 'string' && env.BSIM_WORKSPACE.trim() !== '';
-    if (explicitLaunch && configured && configured.source === 'env') {
-      const already = typeof registry.resolveByPath === 'function'
-        ? await registry.resolveByPath(configured.path)
-        : null;
-      const entity = already ?? (typeof registry.create === 'function' ? await registry.create(configured.path) : null);
-      if (entity) {
-        const workspace = {
-          workspaceId: entity.id ?? entity.workspaceId,
-          path: entity.path,
-          title: entity.title ?? path.basename(configured.path),
-        };
-        if (!already) log(ctx, 'info', `bizsim: registered launch workspace ${workspace.title} (env)`);
-        return { workspace, source: 'env', reason: already ? 'already-registered' : 'registered' };
-      }
-    }
     return { workspace: null, source: null, reason: 'not-empty' };
   }
+
+  const home = effectiveHome(options);
+  const configured = configuredStartupWorkspace(env, home);
   const source = configured ? configured.source : 'default';
   const prepareTarget = () => (configured
     ? configured.path
```

## 修复关联

- fix change: `launcher-workspace-registration`
- 系统路径: `packages/bizsim-pack/src/host/default-workspace.mjs`（`bootstrapDefaultWorkspace`
  的显式启动 workspace 注册）、`tests/lib/host/host-default-workspace.spec.mjs`
- 同类位置扫过: `setup.json` 分支保持 `not-empty` 短路（它是"新 home 落哪"的描述，不是每次启动的指令）；
  启动器侧权限断言是另一条契约，见 BUG-331
