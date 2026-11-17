---
status: 已修
opened: 2026-11-17
severity: P2
fix: install-guidance
review: agent
reviewed: 2026-11-18
reviewer: subagent:7a9dcac1-f8a5-48c2-b904-7e6a865f2be1
review_note: backlog:prove-red BUG-108 RED then GREEN (not ok 1 - the published install block uses the installed dsh, not the checkout wrapper); independent review FAIL on a blocking docs-links failure from the card's own patch (fixed by evidence-vs-prose), plus test-only predicates, narrow needles, and a duplicate pre-Install dev section — all fixed before archive (README restructure, checkRelease wiring, tighter predicates); verify:fast PASS
---

# BUG-108: the pack README's install section leads with dev-checkout commands

## 症状

[packages/bizsim-pack/README.md](../../packages/bizsim-pack/README.md) 的
`## Install (DSH-native, three commands)` 第一行是
`source tools/dev/env.sh`，之后每条都是 `pnpm dsh ...`。同一份 README 在 tarball
里；一个只装了 `dsh`、没有 checkout 的用户：
`source tools/dev/env.sh` → no such file；`pnpm dsh` 也不是用户的入口（用户是 `dsh`）。
“In this checkout...” 的限定在命令块**之后**，读者可能先照抄。

## 根因

包 README 同时承担用户安装文档和仓库开发文档；安装块写成 checkout 视角。
`_dist/安装手册.md` 才是用户安装入口，但 pack README 是 npm 无条件携带的。
owner：`packages/bizsim-pack/README.md` + `docs/guides/68-distribution.md`。
boundary：用户安装段必须用 `dsh --profile ...`；开发段要么移出 ship，要么明确标注
“from a checkout only”。证伪：用户按 README 的 Install 段能直接装起来，这个观察就不成立。

## 复现

```sh
sed -n '84,103p' packages/bizsim-pack/README.md
# source tools/dev/env.sh
# pnpm dsh --profile bizsim ...
tar -tzf _dist/dsh-bizsim-pack-0.5.6.tgz | grep -E 'tools/dev/env.sh|安装手册'
```

Observed：tarball 的 README 含 dev 命令，tarball 不含 `tools/dev/env.sh`；
`_dist/安装手册.md` 不在 tarball 内（它在 handoff 目录）。

## 本该红的检查

`install-literals` 检查 README 里的 tarball/version 字面量，不检查安装块是否用了
用户可用的 CLI；`docs-links` 只验证仓库里的 `tools/dev/env.sh`（存在），看不到
tarball 内的缺失。

## 修复编组

- 编组: cluster
- 共同契约: user-facing install guidance names the supported user install first; a development install is labelled development-only.
- 同组: BUG-115-setup-dev-link-advice
- 不并组: BUG-106/107 是发布物内容（文件该不该 ship）；BUG-109/110/111 是 runtime 手册；本卡与 115 是"安装指引写给谁"。

## 修好判据

- 永久回归: `tests/checks/release/install-literals.test.mjs` :: `the published install block uses the installed dsh, not the checkout wrapper`
  同时保持 README 的版本/tarball 字面量与 `package.json` 一致；`_dist/安装手册.md`
  仍是用户安装入口。

## 红绿证据

- 先红: `node --test --test-name-pattern="the published install block uses the installed dsh, not the checkout wrapper" tests/checks/release/install-literals.test.mjs` -> Install 段以 `source tools/dev/env.sh` 开头、每条都是 `pnpm dsh`（checkout 视角）
- 后绿: 同一命令 -> pass；`node --test tests/checks/release/install-literals.test.mjs` 9 pass（含 re-cut 后的 artifact record）
- 变异: `pnpm backlog:prove-red BUG-108-pack-readme-install-dev-commands`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/README.md a/packages/bizsim-pack/README.md
index 28b771a..d2df316 100644
--- b/packages/bizsim-pack/README.md
+++ a/packages/bizsim-pack/README.md
@@ -32,29 +32,78 @@ The only publish unit. It contains:
 - `src/` — host half (thin), pure libraries, and the prebuilt cockpit client;
 - `LICENSE` — MIT.
 
+## Development install
+
+In this repo, always install through the isolated dev home:
+
+```sh
+source tools/dev/env.sh
+pnpm dsh plugin --profile <p> add link:./packages/bizsim-pack   # dev
+pnpm dsh plugin --profile <p> add file:./packages/bizsim-pack   # real copy
+```
+
+The handoff directory [`_dist/`](../../_dist/安装手册.md) contains the generated
+install manual; `pnpm export-dist` puts the current tarball beside it (the
+tarball is gitignored) and updates the tracked
+`checks/release/artifact-manifest.json`, so a clone can verify the manual
+digest without the tarball. The release artifact is the tarball;
+the distribution is the pack plus the profile, runtime, surface and lifecycle
+around it ([68-distribution](../../docs/guides/68-distribution.md)):
+
+```sh
+pnpm --dir packages/bizsim-pack pack
+DSH_HOME=<profile-home> dsh plugin --profile <p> add file:./dsh-bizsim-pack-<version>.tgz
+bsim doctor --profile <p>
+```
+
+Replace `<version>` with the release version; the generated
+[`_dist/安装手册.md`](../../_dist/安装手册.md) carries the current one.
+
+Never write the global home by accident; see
+[63-dev-environment](../../docs/guides/63-dev-environment.md). Presets mount only
+in the **Web** surface; a headless run bypasses preset composition.
+
+**The official Agent Teams profile is still refused.** The pack no longer
+inserts `agent-team`/`tool-agent-team`; full-run roles are fixed `tool-subagent`
+tools. Do not also install
+`@deepseek-ai/dsh-experimental-agent-team-profile`: that layer disables
+`tool-subagent*`, which the fixed role tools need. `bsim setup` preflights the
+conflict and `bsim doctor --profile <p>` names it.
+
+The bundle is a polite profile guest: it does not set the profile default
+preset and does not disable host subagent rows; it supplies a Chinese locale
+base that a profile or user preference overrides. `bsim setup` may create the
+bare web profile when it is missing, then requires the pack to be a profile
+layer; it never installs the pack or writes a preset/locale row.
+
+The pack is source-mode: `exports["."]` points at `src/index.js`. DSH loads it
+directly. A `lib/` build and npm publication remain later decisions; the release
+artifact is the tarball.
+
 ## Install (DSH-native, three commands)
 
 The pack is a normal DSH bundle: one profile, `dsh plugin add`, `dsh --profile`.
 Nothing else is required to open the product.
 
 ```sh
+source tools/dev/env.sh          # this repo only: pinned host + isolated DSH_HOME
+
 # 1) profile from the shipped web template (creates, does not boot)
-dsh --profile bizsim --from-default-profile web --dump-config
+pnpm dsh --profile bizsim --from-default-profile web --dump-config
 
 # 2) install (registry once published; a local tarball works today)
-dsh plugin --profile bizsim add dsh-bizsim-pack@<version>                 # registry
-dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-<version>.tgz    # local
+pnpm dsh plugin --profile bizsim add dsh-bizsim-pack@<version>            # registry
+pnpm dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-<version>.tgz  # local
 
 # 3) restart, verify the row, then start
-dsh --profile bizsim --dump-config
-dsh --profile bizsim --port 3132
+pnpm dsh --profile bizsim --dump-config
+pnpm dsh --profile bizsim --port 3132
 ```
 
-The generated install manual carries the current version and the same three
-steps; it is tracked in the repository's
-[handoff directory](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/tree/master/_dist),
-where a release publishes it beside the tarball.
-Working from a checkout has its own form; see the Development section below.
+In this checkout, prefix every command with `source tools/dev/env.sh` and `pnpm dsh`
+(the pinned host, an isolated home). An installed user runs the same three
+commands as `dsh --profile …`; the generated
+[manual](../../_dist/安装手册.md) shows that form.
 
 Open the printed `http://127.0.0.1:3132/?token=…`; the first screen asks for your
 project folder. That is the whole install. Restart the profile after step 2 —
@@ -71,10 +120,10 @@ Once a `market-index.json` exists for a published release, a market is an
    `market-index.json` raw URL (jsDelivr or `raw.githubusercontent.com`).
 3. Search `BizSim` → install; the index pins the version and the registry.
 
-The index is generated from this manifest when a release publishes it; it
-lists only versions that exist in the registry, so it appears with the release
-that publishes them. Until then the repository has no index file and the manual
-says so.
+The index is generated from this manifest at publish time
+(`pnpm market:index --published-at <unix>`); it lists only versions that exist in
+the registry, so it appears with the release that publishes them. Until then the
+repository has no index file and the manual says so.
 
 ### Optional: record the workspace once
 
@@ -98,59 +147,6 @@ only the deployment record; a 0.3.x profile is cleaned once with
 [66-standalone](../../docs/guides/66-standalone.md) for the standalone home and
 the data boundaries.
 
-## Agent Teams and profile limits
-
-**The official Agent Teams profile is still refused.** The pack no longer
-inserts `agent-team`/`tool-agent-team`; full-run roles are fixed `tool-subagent`
-tools. Do not also install
-`@deepseek-ai/dsh-experimental-agent-team-profile`: that layer disables
-`tool-subagent*`, which the fixed role tools need. `bsim setup` preflights the
-conflict and `bsim doctor --profile <p>` names it.
-
-
-The bundle is a polite profile guest: it does not set the profile default
-preset and does not disable host subagent rows; it supplies a Chinese locale
-base that a profile or user preference overrides. `bsim setup` may create the
-bare web profile when it is missing, then requires the pack to be a profile
-layer; it never installs the pack or writes a preset/locale row.
-
-
-Presets mount only in the **Web** surface; a headless run bypasses preset composition.
-
-## Development
-
-Only inside a checkout of this repository. An installed user runs the `dsh` form
-above; these commands use the pinned host and an isolated DSH home.
-
-```sh
-source tools/dev/env.sh          # pinned host + isolated DSH_HOME
-
-pnpm dsh --profile bizsim --from-default-profile web --dump-config   # 1) profile
-pnpm dsh plugin --profile bizsim add link:./packages/bizsim-pack       # 2) dev link
-pnpm dsh plugin --profile bizsim add file:./packages/bizsim-pack       #    real copy
-pnpm dsh --profile bizsim --dump-config                              # 3) verify
-pnpm dsh --profile bizsim --port 3132                                #    start
-```
-
-The handoff directory holds the generated install manual and, after
-`pnpm export-dist`, the current tarball (gitignored) beside the tracked
-`artifact-manifest.json`; a clone can verify the manual digest without it:
-[handoff directory](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/tree/master/_dist).
-The release artifact is the tarball; the distribution is the pack plus the
-profile, runtime, surface and lifecycle around it
-([68-distribution](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/guides/68-distribution.md)).
-
-```sh
-pnpm --dir packages/bizsim-pack pack
-DSH_HOME=<profile-home> dsh plugin --profile <p> add file:./dsh-bizsim-pack-<version>.tgz
-bsim doctor --profile <p>
-```
-
-Replace `<version>` with the release version; the generated manual carries the
-current one. Never write the global home by accident; see
-[63-dev-environment](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/guides/63-dev-environment.md).
-
-
 ## Verify
 
 ```sh
@@ -335,7 +331,3 @@ into the run bundle.
 - Acceptance faces: [evaluation](../../docs/evaluation.md)
 - The run manual: [scaffold/AGENTS](scaffold/AGENTS.md)
 - Standalone: [66-standalone](../../docs/guides/66-standalone.md)
-
-The pack is source-mode: `exports["."]` points at `src/index.js`. DSH loads it
-directly. A `lib/` build and npm publication remain later decisions; the release
-artifact is the tarball.
```

## 修复关联

fixed by `install-guidance`；落地 `packages/bizsim-pack/README.md`（Install 段改为 `dsh`/`dsh plugin --profile … add <spec>`；checkout 命令移到 `## Development` 段）与 `checks/gates/release.mjs` 的 `packInstallBlockProblems`。同类位置：`bsim setup --link` 提示（BUG-115）。
