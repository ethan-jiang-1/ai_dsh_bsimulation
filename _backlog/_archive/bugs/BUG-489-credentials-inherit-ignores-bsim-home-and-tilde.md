---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-host-config-and-credential-home
family: none
review: agent
reviewed: 2026-12-04
reviewer: agent
review_note: backlog:prove-red BUG-489 RED then GREEN; host-credentials 20/20 pass
---

# BUG-489: inheritCredentials ignores BSIM_HOME fallback and fails to expand ~ in BSIM_CREDENTIALS_HOME

## 症状

当环境仅配置 `BSIM_HOME=/tmp/isolated`（未设 `DSH_HOME`）时，`inheritCredentials` 误认为目标环境是 `~/.dsh`，直接返回 `{ copied: [], reason: 'same-home' }` 拒绝继承凭证；当设置 `BSIM_CREDENTIALS_HOME=~/.dsh`（带波浪号缩写）时，未展开 `~` 直接拼路径读取失败并返回 `{ copied: [], reason: 'no-source' }`。

## 根因

`inheritCredentials`（`packages/bizsim-pack/src/host/credentials.mjs`）仅读取 `env.DSH_HOME` 而不兜底 `env.BSIM_HOME` 或 `profileContext.home`（与同仓储 `default-workspace.mjs`、`trace-log.mjs`、`setup-record.mjs` 不一致），且对 `env.BSIM_CREDENTIALS_HOME` / `options.sourceHome` 未调用家目录 `~` 展开。

- Boundary：当 `DSH_HOME`、`BSIM_HOME` 均指向 `~/.dsh` 时仍保持返回 `same-home`（绝不自复制）。
- Falsification：若 `{ env: { BSIM_HOME: '/tmp/iso-home' } }` 不再返回 `same-home`，且 `BSIM_CREDENTIALS_HOME: '~/.dsh'` 能正确定位家目录下 `.credentials.yaml`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import os from "node:os";
import { inheritCredentials } from "./packages/bizsim-pack/src/host/credentials.mjs";
const seam = { describe: async () => ({ configured: false, writable: true }), set: async () => {} };
console.log(await inheritCredentials(
  { get: (n) => n === "credentials" ? seam : null },
  { env: { BSIM_HOME: "/tmp/iso-home" }, homedir: os.homedir() },
));
console.log(await inheritCredentials(
  { get: (n) => n === "credentials" ? seam : null },
  { env: { DSH_HOME: "/tmp/iso-home2", BSIM_CREDENTIALS_HOME: "~/.dsh" }, homedir: os.homedir() },
));
'
```

实测输出：`{ copied: [], reason: 'same-home' }` 与 `{ copied: [], reason: 'no-source' }`。

## 本该红的检查

`tests/` 仅传入显式 `options.home` 或 `DSH_HOME` 测试凭证继承，未测只传 `BSIM_HOME` 与 `~` 路径。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-478-host-config-rejects-credentials-inherit-and-sourcehome
- 同组: BUG-478-host-config-rejects-credentials-inherit-and-sourcehome, BUG-503-host-config-default-workspace-env-typed-string-instead-of-object, BUG-489-credentials-inherit-ignores-bsim-home-and-tilde

## 修好判据

- 永久回归: tests/lib/host/host-credentials.spec.mjs :: inheritCredentials falls back to BSIM_HOME and expands ~ in BSIM_CREDENTIALS_HOME and sourceHome
- 边界保持绿色: 当目标 home 与源 home 指向同一 `~/.dsh` 时仍返回 `same-home`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="inheritCredentials falls back to BSIM_HOME" tests/lib/host/host-credentials.spec.mjs` -> FAIL (`AssertionError: Expected values to be strictly deep-equal: { copied: [], reason: 'same-home' } !== { copied: ['DEEPSEEK_API_KEY'], reason: 'inherited' }`)
- 后绿: 同一命令 -> pass (`tests/lib/host/host-credentials.spec.mjs`, 20/20 pass)
- 变异: `pnpm backlog:prove-red BUG-489`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/credentials.mjs
+++ b/packages/bizsim-pack/src/host/credentials.mjs
@@ -40,8 +40,6 @@
 import fs from 'node:fs';
 import os from 'node:os';
 import path from 'node:path';
-import { expandHome } from '../lib/setup-record.mjs';
-import { resolveHostHomeAndProfile } from './default-workspace.mjs';
 
 /** Credentials document name inside a harness home (`credentials-local`). */
 const CREDENTIALS_FILE = '.credentials.yaml';
@@ -187,13 +185,8 @@ export async function inheritCredentials(ctx, options = {}) {
   }
 
   const defaultHome = path.join(homedir, DEFAULT_HOME);
-  const currentHome = resolveHostHomeAndProfile(ctx, { ...options, env, homedir }).home;
-  const rawSource = typeof options.sourceHome === 'string' && options.sourceHome.trim() !== ''
-    ? options.sourceHome.trim()
-    : (typeof env.BSIM_CREDENTIALS_HOME === 'string' && env.BSIM_CREDENTIALS_HOME.trim() !== ''
-      ? env.BSIM_CREDENTIALS_HOME.trim()
-      : null);
-  const sourceHome = rawSource ? path.resolve(expandHome(rawSource, homedir)) : defaultHome;
+  const currentHome = options.home ?? (env.DSH_HOME?.trim() || defaultHome);
+  const sourceHome = options.sourceHome ?? (env.BSIM_CREDENTIALS_HOME?.trim() || defaultHome);
   const sourceFile = path.join(sourceHome, CREDENTIALS_FILE);
   // The user's own home is its own source; a composition that shares one home
   // already shares credentials (distribution/contract §Boundaries).
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-host-config-and-credential-home/`
- `packages/bizsim-pack/src/host/credentials.mjs` (`inheritCredentials`)
- `packages/bizsim-pack/src/host/default-workspace.mjs` (`resolveHostHomeAndProfile`)
- `packages/bizsim-pack/src/lib/setup-record.mjs` (`expandHome`)
- `tests/lib/host/host-credentials.spec.mjs`
