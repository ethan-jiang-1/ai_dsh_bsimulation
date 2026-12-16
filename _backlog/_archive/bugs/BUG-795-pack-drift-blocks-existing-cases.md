---
status: 已修
opened: 2026-12-16
severity: P1
fix: pack-upgrade-recovery-and-shim
family: pack-upgrade-recovery
review: agent
reviewed: 2026-12-16
reviewer: subagent:0b6c3135-f53a-43ba-a1fa-9da1cd55ca2a
review_note: backlog:prove-red RED -> GREEN (a drifted case exposes an accept-pack action that records pack_accept and unlocks writes; reviewer subagent:0b6c3135-f53a-43ba-a1fa-9da1cd55ca2a APPROVED)
---

# BUG-795: 升级到 0.7.1 后所有既有案件进入「版本需适配」：写命令全部被拒，页面只给一条终端命令

## 症状

本次升级同时发布了 pack `0.6.5 → 0.7.0 → 0.7.1`。升级后，**pack 身份 digest 与案件记录不同**的既有案件
全部进入 `compatible_drift`：页面出现「版本需适配确认」页签，所有写命令 fail-closed。

实测一份 0.6.1 案件（复制件，避免污染原案件）：

```text
$ node packages/bizsim-pack/scripts/bsim/cli.mjs advance /tmp/case-drift --to basis
bsim: agent pack mismatch: case dsh-bizsim-pack@0.6.1 (32ce5694e067),
      current dsh-bizsim-pack@0.7.1 (378c7e05c132);
      run bsim accept-pack <case> to continue under this pack, or install the case's pack

$ node packages/bizsim-pack/scripts/bsim/cli.mjs accept-pack /tmp/case-drift
{ "previous": "0.6.1", "now": "0.7.1", "schema": 11 }     # 成功

$ node packages/bizsim-pack/scripts/bsim/cli.mjs advance /tmp/case-drift --to basis
bsim: illegal transition: simulated -> basis              # 版本闸门已解除
```

页面投影只把动作渲染成文本：

```json
"pack_compat": {
  "status": "compatible_drift",
  "recordedVersion": "0.6.1",
  "installedVersion": "0.7.1",
  "acceptedVersion": null,
  "recoverable": true,
  "commands": ["bsim accept-pack <run>"]
}
```

页面没有任何「接受新版本」按钮（`packages/bizsim-pack/src/client` 里不存在 `accept-pack` 字样；
只有 `src/cockpit/projection-enrichment.ts` 输出上面的 `commands` 文本）。
因此每个老案件都需要用户自己开终端、逐案跑一条命令才能继续写；没有批量入口。

在页面里点「继续」的模型侧也没有稳定动作：实测一轮 104 个 step、25 分钟（`turn/end reason=completed`），
前 68 个 step 全在调查 pack 版本差异（读源码、找旧 tarball、比对 digest），并给出「迁移也被版本检查拦住」的
结论——它甚至没有尝试 `accept-pack`。原因是它从未进入案件目录，也就读不到案件自带的
`scaffold/AGENTS.md`（那里写着 `run bsim accept-pack <this-dir>`）；这条补偿路径被 BUG-793 切断。

## 根因

1. `pack_compat` 的恢复动作只有 `commands: ['bsim accept-pack <run>']`
   （`src/cockpit/projection-enrichment.ts`），没有注册宿主/客户端动作；pack 版本闸门对每个写命令 fail-closed
   （`src/lib/pack.ts`），一次发行即让所有既有案件同时进入只读。
2. 唯一被文档化的恢复提示写在**案件内**的 `scaffold/AGENTS.md` / `reference/OPERATIONS.md`，
   而模型只有在进入案件后才会读到；「继续」入口不绑定案件（BUG-793），形成闭环缺口。
3. `bin/bsim` 的 `COMPAT_FALLBACK_VERBS` 允许 `accept-pack`/`migrate-case`/`status`（shim 层面放行），
   所以能力存在、只是触达路径缺失。

边界（必须不受影响）：新版本创建的案件保持可直接写；`accept-pack` 对降级（案件 pack 比本机新）仍拒绝；
`compatible` / `unknown` 版本行为不变。

## 复现

```sh
export DSH_HOME=$PWD/runtime/harness-home
rm -rf /tmp/case-drift && cp -R runtime/default-bsim-workspace/runs/case-opc-support /tmp/case-drift   # 0.6.1 案件
node packages/bizsim-pack/scripts/bsim/cli.mjs advance /tmp/case-drift --to basis   # -> pack mismatch
node packages/bizsim-pack/scripts/bsim/cli.mjs accept-pack /tmp/case-drift          # -> 0.6.1 -> 0.7.1
node packages/bizsim-pack/scripts/bsim/cli.mjs advance /tmp/case-drift --to basis   # -> illegal transition（版本闸门已解除）
```

页面侧：打开任一 0.6.x 案件 → 工作台「版本需适配确认」，除 `bsim accept-pack <run>` 文本外没有可点击动作。

## 本该红的检查

- `tests/lib/run/` 覆盖了「不一致拒绝写」与「accept-pack 成功」，但没有覆盖**升级后的恢复路径**
  （UI 是否有动作、Lead 是否被告知）；
- 本次升级验收没有走「老案件 → 打开 → 继续」的用户路径，只跑了代码/门禁；
- `pack_compat` 的 `commands` 是字符串输出，没有对应任何可执行的宿主入口，也没有测试断言它的触达方式。

## 修复编组

- 编组: cluster (`pack-upgrade-recovery-and-shim`)
- 共同契约: pack 升级导致既有案件进入漂移时，页面、宿主与旧案件自带 `bin/bsim` shim 必须协同打通恢复闭环——UI 暴露一键接受入口经宿主触发单一 `acceptPackForRun` 写入 `pack_accept` 并解锁写入，旧案件的 `bin/bsim` 在宿主重入/setup/accept 后可运行 `status` 与 `accept-pack` 且仍拦截未授权写操作。
- 同组: BUG-798
- 不并组: BUG-793/794（会话绑定，已于 `session-case-binding-and-ownership` 闭环）、BUG-806（goal 权限对齐）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client-interactions.spec.ts` :: a drifted case exposes an accept-pack action that records pack_accept and unlocks writes
- 必须保持绿色：`compatible`/`unknown` 行为、降级拒绝、`accept-pack` CLI 语义与审计字段（`previous_digest`/`previous_version`）。

## 红绿证据

### 问题定位

- 根因：`pack_compat` 在页面仅输出纯文本终端命令 `bsim accept-pack <run>`，既没有宿主 `POST /bizsim/case/accept-pack` 路由，也没有可点击的双语接受动作；用户无法在驾驶舱内直接接受当前兼容版本的 pack 以解锁写操作。
- 修复：提取单一原子事务 `acceptPackForRun(runDir)` 至 `packages/bizsim-pack/src/lib/pack-accept.ts`（供 `bsim accept-pack` 与宿主路由 `POST /bizsim/case/accept-pack` 共用）；客户端在 `actions.ts` 新增 `acceptCasePack` 并在 `dossier-sections.tsx` `CompatBreakerBanners` 中对非只读可恢复漂移案件渲染 `CompatAcceptControl` 按钮与双语字典文案。

### 验证

````sh
npx vitest run tests/contracts/cockpit-client-interactions.spec.ts -t "a drifted case exposes an accept-pack action that records pack_accept and unlocks writes"
````

- 先红: `npx vitest run tests/contracts/cockpit-client-interactions.spec.ts -t "a drifted case exposes an accept-pack action that records pack_accept and unlocks writes"`（移除 `CompatAcceptControl` 后找不到按钮与接受动作，FAIL）
- 后绿: 同命令 PASS（且 `tests/cli/pack-compat-fallback.e2e.ts` 验证 `POST /bizsim/case/accept-pack` 写入 `pack_accept` 并解锁后续 `bsim decide` 写操作，3/3 PASS）
- 变异: `pnpm backlog:prove-red BUG-795-pack-drift-blocks-existing-cases`（撤销 `dossier-sections.tsx` `CompatAcceptControl` 渲染，确认 RED → GREEN）

### 最小逆向补丁

````diff
--- b/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
+++ a/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
@@ -379,7 +379,6 @@ export function CompatBreakerBanners(props: {
                 </div>
               )
               : null}
-            {canAcceptPack && runPath ? <CompatAcceptControl t={t} runPath={runPath} /> : null}
           </div>
         )
         : null}
````

## 修复关联

`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`pack_compat.commands`）·
`packages/bizsim-pack/src/lib/pack.ts`（写前置版本闸门）·
`packages/bizsim-pack/scripts/bsim/commands/compat.ts`（accept-pack 实现）·
`packages/bizsim-pack/scaffold/AGENTS.md` 与 `scaffold/templates/run/reference/OPERATIONS.md`（案件内提示）·
`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`（`COMPAT_FALLBACK_VERBS`）·
`packages/bizsim-pack/presets/lead/preset.patch.yml` ·
`tests/lib/run/`。
