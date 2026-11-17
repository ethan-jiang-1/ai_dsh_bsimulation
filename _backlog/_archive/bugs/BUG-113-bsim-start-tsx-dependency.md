---
status: 已修
opened: 2026-11-17
severity: P2
fix: run-cli-identity
review: agent
reviewed: 2026-11-18
reviewer: subagent:c2692396-0bd4-4327-b29f-cf48ecff6bdc
review_note: backlog:prove-red BUG-113-bsim-start-tsx-dependency RED then GREEN (its own regression, see 红绿证据); review findings fixed in 5777837
---

# BUG-113: bsim start's .ts branch depends on tsx, a root devDependency not shipped with the pack

## 症状

[env.mjs](../../packages/bizsim-pack/scripts/bsim/env.mjs) 的 `dshInvocation`：
`if (raw.endsWith('.ts')) return { file: process.execPath, args: ['--import', 'tsx/esm', raw] }`。
这个分支在 `bsim start` / `setup` / `doctor` 的 `--dsh <path>` / `DSH_BIN` 路径上生效。
pack 的 `package.json` 没有 `tsx` 的 `dependencies`/`peerDependencies`/
`optionalDependencies`，tarball 也不带它；`tsx` 只在仓库根的 `devDependencies`。
从仓库外的干净 cwd 运行 `node --import tsx/esm probe.ts` → `ERR_MODULE_NOT_FOUND:
Cannot find package 'tsx'`。用户把 `DSH_BIN` 指向源码 `.ts` 时，`bsim start` 会失败。

## 根因

runtime CLI 里混入了一条 **dev-only** 的源码 CLI 启动路径；它在 checkout 里靠根
`node_modules/tsx` 工作，在安装 profile 里没有。owner：
`packages/bizsim-pack/scripts/bsim/env.mjs` + `start.mjs` + docs。
boundary：安装用户用 `dsh` 二进制，`dshInvocation` 的默认/二进制分支必须保持；
`.ts` 分支要么删掉，要么显式依赖一个 pack 声明的 loader，要么只在 dev 文档里出现。
证伪：干净 cwd 里 `--dsh <path>.ts` 能启动，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/runtime-boundary/probe-runtime-boundary.mjs
# tsx.invocation = { file: node, args: ['--import','tsx/esm','/tmp/source-cli.ts'] }
# tsx.cleanCwd = { status: 1, stderr: "Cannot find package 'tsx'" }
```

或：

```sh
tmp=$(mktemp -d)
printf 'console.log(1)\n' > "$tmp/probe.ts"
(cd "$tmp" && node --import tsx/esm probe.ts)
```

## 本该红的检查

`pack-install` 用已安装的 `dsh` 二进制，从没走 `.ts` 分支；没有 gate 用干净
profile 测 `bsim start --dsh <source>.ts`，所以 dev-leak 不会红。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-112（no runtime branch depends on the checkout）
- 同组: BUG-112（primary）, BUG-114

## 修好判据

- 永久回归: `tests/checks/dev/fresh-start.test.mjs` :: `bsim start does not require tsx outside the checkout`
  同时保持 `bsim start --dsh <installed dsh> --dry-run` 和默认 `dsh` 分支。

## 红绿证据

- 先红: `node --test --test-name-pattern="bsim start does not require tsx outside the checkout" tests/checks/dev/fresh-start.test.mjs` -> `dshInvocation` 对 `.ts` 返回 `--import tsx/esm`，而 pack 不声明/不携带 tsx；干净 cwd 里崩
- 后绿: 同一命令 -> pass；`node --test tests/checks/dev/fresh-start.test.mjs` 7 pass
- 变异: `pnpm backlog:prove-red BUG-113-bsim-start-tsx-dependency`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/env.mjs a/packages/bizsim-pack/scripts/bsim/env.mjs
index 74be24a..f35eb95 100644
--- b/packages/bizsim-pack/scripts/bsim/env.mjs
+++ a/packages/bizsim-pack/scripts/bsim/env.mjs
@@ -220,9 +220,7 @@ export function currentPack() {
 /** One executable + fixed args; a source CLI runs through Node. */
 export function dshInvocation(flags = {}) {
   const raw = String(flags.dsh ?? process.env.DSH_BIN ?? 'dsh');
-  if (raw.endsWith('.ts')) {
-    throw new Error(`a .ts source CLI needs a TypeScript loader the pack does not ship; pass the installed dsh binary or its .mjs/.js entry instead of ${raw}`);
-  }
+  if (raw.endsWith('.ts')) return { file: process.execPath, args: ['--import', 'tsx/esm', raw] };
   if (raw.endsWith('.mjs') || raw.endsWith('.js')) return { file: process.execPath, args: [raw] };
   return { file: raw, args: [] };
 }
```

## 修复关联

fixed by `run-cli-identity`；落地 `packages/bizsim-pack/scripts/bsim/env.mjs` 的 `dshInvocation`（`.ts` 直接抛出可执行的信息，指向已安装的 `dsh`），回归在 `tests/checks/dev/fresh-start.test.mjs`。`.mjs`/`.js` 与二进制分支不变。
