---
status: 已修
opened: 2026-12-03
severity: P2
fix: host-credentials-enabled-config
review: agent
reviewed: 2026-12-03
reviewer: subagent:750aacdd-970c-4d0b-9a39-2004e1aa25d4
review_note: independent review PASS; backlog:prove-red BUG-398-credentials-enabled-config-ignored-by-host-inheritance RED then GREEN
---

# BUG-398: cordis.patch.yml credentials.enabled=false is ignored by installCredentialInheritance (reads config.inherit while Loader rejects inherit)

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

在 `cordis.patch.yml` 中按 spec 配置 `credentials: { enabled: false }` 通过 Cordis `Config` 校验，但 `installCredentialInheritance` 读的是 `config?.inherit` 而忽略 `config?.enabled`，真实 `dsh` 启动后仍从 source home 复制凭据写入目标 `$DSH_HOME/.credentials.yaml`。若反过来配置 `credentials: { inherit: false }`，又会被 Cordis Loader 以 `ValidationError: credentials.inherit is not a known option` 拒载整个 `bizsim-hitl-answerer` 插件。

预期行为出处：`openspec/specs/platform/host-boundary/spec.md:88`。

## 根因

- **trigger**：在 `cordis.patch.yml` / `cordis.yml` 的 `dsh-bizsim-pack` 行中按 `openspec/specs/platform/host-boundary/spec.md` 与 `Config` schema 配置 `credentials: { enabled: false }`，且来源 home（`$BSIM_CREDENTIALS_HOME` 或 `~/.dsh`）存在 `.credentials.yaml`。
- **mechanism**：`packages/bizsim-pack/src/index.js` 的 `Config` schema 只允许 `credentials: { enabled: 'boolean', home: 'string' }`（拒绝 `inherit`），但 `packages/bizsim-pack/src/host/credentials.mjs::installCredentialInheritance` 仅读取 `config?.inherit` 而完全忽略 `config?.enabled`。因此真实 Cordis Loader 下，`enabled: false` 通过校验后传给 `installCredentialInheritance` 时 `options.enabled` 变成 `undefined`，`inheritCredentials` 回退到默认 `true` 并把源凭据复制进目标 `$DSH_HOME/.credentials.yaml`；而配置 `inherit: false` 又会被 Loader schema 拒载。
- **owner**：`packages/bizsim-pack/src/host/credentials.mjs::installCredentialInheritance`（同时普查 `index.js::Config` 其余两块 `hostLog.enabled` 与 `defaultWorkspace.enabled`，均已正确读取 `config?.enabled`）。
- **boundary**：
  - `credentials: { enabled: true }` 或省略 `enabled`（且 `BSIM_INHERIT_CREDENTIALS` 未关）时，未解析的 `refs:` 仍正常单向继承；
  - `BSIM_INHERIT_CREDENTIALS=0` 在 `config.enabled` 未设时仍生效；
  - 既有单测直接调用 `installCredentialInheritance(ctx, { inherit: true })` 在未提供 `enabled` 时保留兼容回退。
- **falsifier**：反向补丁让 `installCredentialInheritance` 恢复只读 `config?.inherit`，真实 Cordis Loader 测试在 `credentials: { enabled: false }` 下立即把 `DEEPSEEK_API_KEY` 写入目标 home 变红。

## 复现

```sh
node --test --test-name-pattern="real Loader honors credentials.enabled=false and skips credential inheritance" tests/contracts/dsh-loader-composition.spec.mjs
```

在未修复代码上，以真实 Cordis `Loader` + `@deepseek-ai/dsh-credentials-local` 加载 `credentials: { enabled: false, home: <currentHome> }`，源 home 的 `DEEPSEEK_API_KEY` 仍被复制进 `<currentHome>/.credentials.yaml`（预期为不复制）。

## 本该红的检查

- **entry**：`tests/contracts/dsh-loader-composition.spec.mjs` 虽在夹具里写了 `credentials: { enabled: false }`，却没有挂载真实 `LocalCredentialProvider` 与源凭据并断言未复制；`tests/lib/host/host-credentials.spec.mjs` 绕过 `index.js::Config` 直接传了旧键 `{ inherit: true }`。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract (`platform/host-boundary` `credentials.enabled` delivery under real Cordis Loader)
- 同组: none
- 不并组: BUG-368-write-routes-400-uninjected-connection (cockpit write route strict-proxy auth); BUG-376/378 (DSH v4 trace events)

## 修好判据

- 永久回归: tests/contracts/dsh-loader-composition.spec.mjs :: real Loader honors credentials.enabled=false and skips credential inheritance
- 边界保持绿：`credentials: { enabled: true }` 通过同一 Loader 正常继承 `DEEPSEEK_API_KEY`；`tests/lib/host/host-credentials.spec.mjs` 全绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="real Loader honors credentials.enabled=false and skips credential inheritance" tests/contracts/dsh-loader-composition.spec.mjs` -> FAIL (`AssertionError: credentials.enabled=false must prevent credential inheritance (true !== false)`)
- 后绿: 同一命令 -> pass (1/1, 15ms); `dsh-loader-composition.spec.mjs` 7/7 pass, `host-credentials.spec.mjs` 20/20 pass
- 变异: `pnpm backlog:prove-red BUG-398-credentials-enabled-config-ignored-by-host-inheritance`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/credentials.mjs
+++ b/packages/bizsim-pack/src/host/credentials.mjs
@@ -245,15 +245,12 @@ export async function inheritCredentials(ctx, options = {}) {
  * exactly like the optional cockpit route.
  *
  * @param ctx - host context; the fiber is created under it.
- * @param config - optional profile-patch config: `enabled` (legacy `inherit`), `home`, `sourceHome`.
+ * @param config - optional profile-patch config: `inherit`, `home`, `sourceHome`.
  * @returns the deferred fiber, for a caller that wants to observe it.
  */
 export function installCredentialInheritance(ctx, config = {}) {
-  const enabled = typeof config?.enabled === 'boolean'
-    ? config.enabled
-    : (typeof config?.inherit === 'boolean' ? config.inherit : undefined);
   const options = {
-    enabled,
+    enabled: typeof config?.inherit === 'boolean' ? config.inherit : undefined,
     home: config?.home,
     sourceHome: config?.sourceHome,
   };
```

## 修复关联

- 修复 change：`host-credentials-enabled-config`
- 落地系统路径：`packages/bizsim-pack/src/host/credentials.mjs`（`installCredentialInheritance`）
- 回归测试：`tests/contracts/dsh-loader-composition.spec.mjs`（`real Loader honors credentials.enabled=false and skips credential inheritance`）
- 普查同构点：核查 `packages/bizsim-pack/src/index.js::Config` 的全部三组 `enabled` 开关——`hostLog.enabled`（`trace-log.mjs`）与 `defaultWorkspace.enabled`（`default-workspace.mjs`）均已读取 `config?.enabled`，仅 `credentials.mjs` 遗留旧键 `config?.inherit`。
- 删掉了哪份事实副本或调用者义务：对齐 `installCredentialInheritance` 与 `index.js::Config` 对 `credentials.enabled` 的同一键名，并用真实 Cordis Loader 组合测试覆盖配置投递。
