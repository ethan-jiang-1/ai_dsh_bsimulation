---
status: 已修
opened: 2026-12-09
severity: P0
fix: docs-command-and-artifact-truth
family: doc-command-truth
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-docs
review_note: backlog:prove-red BUG-675 RED (x the manual uninstall command requires the required home); GREEN (tests/contracts/docs-truth.spec.ts)
---

# BUG-675: The shipped manual prints a bsim uninstall command that the CLI rejects


# BUG-675: The shipped manual prints a bsim uninstall command that the CLI rejects

## 症状

It exits 2 with `bsim: missing --home <dir>; the target home must be explicit`. The command's own usage line is `bsim uninstall --home <dir> [--profile <name>] [--legacy-rows] ...`; only the standalone doc shows the working form (docs/distribution/standalone.md:108 `bsim uninstall --home <dir> --profile <p>`).

契约：_dist/安装手册.md:204 — node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" uninstall --profile bizsim   # 只删部署记录 (same form at :212 with --legacy-rows; packages/bizsim-pack/README.md:211 shows `uninstall --profile <p>`; README.md:93 tells the reader `bsim uninstall` removes the deployment record)

影响：The shipped manual's uninstall step and its 0.3.x legacy-row cleanup — the recovery path for the one profile-patch write the product performs — are impossible as written. An operator at exactly the moment they need the repair step (removing the pack / cleaning a 0.3.x profile) gets a usage error and no removal, and may conclude the deployment record cannot be removed without hand-editing the home.

## 根因

期望：The manual's command exits 0 and reports `setup record: removed`/`absent` (or removes the four 0.3.x rows with --legacy-rows), so an upgrader can clean the deployment record and the legacy profile patch.

文档与实现分叉：`packages/bizsim-pack/scripts/bsim/commands/uninstall.ts:53-56`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
source tools/dev/env.sh && node packages/bizsim-pack/scripts/bsim/cli.mjs uninstall --profile bizsim  ->  stderr `bsim: missing --home <dir>; the target home must be explicit`, exit 2. Adding the home (node .../cli.mjs uninstall --home "$DSH_HOME" --profile bizsim) -> exit 0, `setup record: absent` + `dsh plugin --profile bizsim remove dsh-bizsim-pack`.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the manual uninstall command carries the required home`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the manual uninstall command carries the required home`

## 红绿证据

- 先红: 反向补丁下 `pnpm exec vitest run --config vitest.config.ts -t "the manual uninstall command carries the required home" tests/contracts/docs-truth.spec.ts` 失败
- 后绿: 同一命令在当前树通过
- 变异: `pnpm backlog:prove-red BUG-675`（反向补丁见下）

```diff
diff --git b/README.md a/README.md
index 15e5ceec..279ca408 100644
--- b/README.md
+++ a/README.md
@@ -44,7 +44,7 @@ After a CLI install, restart the profile (stop/start); membership is read at sta
 `dsh plugin add` may warn about peer dependencies; DSH supplies them in-box. A new DSH home inherits missing credential references from `~/.dsh` (or `$BSIM_CREDENTIALS_HOME`) once into `$DSH_HOME/.credentials.yaml` (`0600`); `BSIM_INHERIT_CREDENTIALS=0` turns it off, a launch env key prevents initial copy into an empty store, and once stored in `.credentials.yaml` the file entry outranks `process.env` until cleared in Settings. Start a **new session** in your project workspace and paste the BP; the Lead creates the run.
 
 Installed signs: Start page/right sidebar has
-**BizSim** cockpit tab (`Brief`/`简报`, `Process`/`过程`, and `Run settings`/`推演设置` segments), left sidebar has **Cases** (`案件`), and a session has the **Decision** (`决策`) view; a
+**BizSim Cockpit** (`Brief`/`简报`, `Process`/`过程`, and `Run settings`/`推演设置` segments), left sidebar has **Cases** (`案件`), and a session has the **Decision** (`决策`) view; a
 run's session shows the **BizSim Lead** preset; no `did not activate` on startup stderr. (BizSim hides the **Plugins** sidebar item by default via `ui-plugin-manager: disabled: true` in `cordis.patch.yml`; set `disabled: false` in `<profile>/cordis.patch.yml` to restore it.) Check:
 
 ```sh
@@ -117,7 +117,7 @@ rules and commands are in those three, not here. On a fresh clone without the ve
 
 ## Status
 
-0.6.0. The pack installs from the local tarball through **Plugins** or `dsh plugin`; npm publication is pending. `0.6.0` is the untagged working cut targeting DSH `0.2.2-rc.5` (`Node >=24.9.0`); `0.5.6` is the last tagged release and keeps its own artifact record ([release](docs/distribution/release.md)). `_dist/` is built from the last re-cut commit named in `checks/release/artifact-manifest.json`, and a clean clone reproduces the same digest with `pnpm export-dist`; `pnpm handoff` prints the four-tuple. The surface is Web-only.
+0.6.0. The pack installs from the local tarball through **Plugins** or `dsh plugin`; npm publication is pending. `0.6.0` is the untagged working cut targeting DSH `0.2.2-rc.5` (`Node >=24.9.0`); `0.5.5` is the last tagged release and keeps its own artifact record ([release](docs/distribution/release.md)). `_dist/` is built from the last re-cut commit named in `checks/release/artifact-manifest.json`, and a clean clone reproduces the same digest with `pnpm export-dist`; `pnpm handoff` prints the four-tuple. The surface is Web-only.
 The 2026-12-07 evidence records the keyless gates, the real page probe, and the client-half boot assertion; the live model turn remains a controlled observation, not a guarantee, and no human end-to-end walkthrough has been collected (release gate, not R&D). Evidence: [evaluation](docs/engineering/evaluation.md), [release](docs/distribution/release.md). This section is the only current-status copy; evaluation owns the evidence classes and `release.md` owns the release mechanics. The artifact describes its cut commit, not the `0.5.5` tag; a release re-cuts under a new tag.
 
 ## Non-goals
diff --git "b/_dist/\345\256\211\350\243\205\346\211\213\345\206\214.md" "a/_dist/\345\256\211\350\243\205\346\211\213\345\206\214.md"
index b1c7ce49..06bee417 100644
--- "b/_dist/\345\256\211\350\243\205\346\211\213\345\206\214.md"
+++ "a/_dist/\345\256\211\350\243\205\346\211\213\345\206\214.md"
@@ -155,7 +155,7 @@ DSH 原生首启的访问门是 token：无 token 401，带 token 303 + 30 天 H
 
 装好的标志（先看界面，再看配置）：
 
-1. Start 页/右侧栏出现 **BizSim** 座舱标签页（含 `简报` / `过程` / `推演设置` 分段），左侧栏出现 **案件** 入口，会话内提供 **决策** 视图；
+1. Start 页/右侧栏出现 **BizSim Cockpit**（含 `简报` / `过程` / `推演设置` 分段），左侧栏出现 **案件** 入口，会话内提供 **决策** 视图；
    创建推演后的会话显示 **BizSim Lead** preset。（注：`cordis.patch.yml` 默认以 `ui-plugin-manager: disabled: true` 隐藏侧栏 Plugins 页；如需恢复，在 `<profile>/cordis.patch.yml` 添加 `- id: ui-plugin-manager` + `disabled: false`。）
 2. 真启动一次：stderr 没有 `did not activate` / `skipping profile bundle`。
 
@@ -201,7 +201,7 @@ bundle 成员变化要重启 profile；安装成功后**没有命令级回滚**
 ## 九、卸载与数据
 
 ```sh
-node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" uninstall --home "$DSH_HOME" --profile bizsim   # 只删部署记录
+node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" uninstall --profile bizsim   # 只删部署记录
 dsh plugin --profile bizsim remove dsh-bizsim-pack
 ```
 
@@ -209,7 +209,7 @@ dsh plugin --profile bizsim remove dsh-bizsim-pack
 从 0.3.x 升级上来的 profile 还会带 4 行旧默认值，需要清一次：
 
 ```sh
-node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" uninstall --home "$DSH_HOME" --profile bizsim --legacy-rows
+node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" uninstall --profile bizsim --legacy-rows
 ```
 
 它只删仍与 0.3.x 写入值逐字一致的 `workspace-controller`、`agent-preset-registry`、
diff --git b/docs/distribution/contract.md a/docs/distribution/contract.md
index 77e972a1..d1ba7a4c 100644
--- b/docs/distribution/contract.md
+++ a/docs/distribution/contract.md
@@ -39,9 +39,8 @@ means changing any one of them does not require forking DSH.
 
 The product's data CLI (`bsim`) is an **operator tool**, not a launch entry and
 not an install channel. It reads and writes the run set under the user's
-project; it never starts a server and never installs the pack. Its one
-profile-patch write is the documented `bsim uninstall --legacy-rows` cleanup of
-the retired 0.3.x rows. It may create the bare web profile when it is missing. `bsim start` is a thin bootstrap: it resolves the workspace, sets
+project; it never starts a server, never installs the pack, and never edits a
+profile patch. It may create the bare web profile when it is missing. `bsim start` is a thin bootstrap: it resolves the workspace, sets
 `BSIM_WORKSPACE`, and spawns `dsh --profile bizsim` (forwarding signals and exit status). The only supported launch
 is the named profile.
 
diff --git b/docs/distribution/pack-conformance.md a/docs/distribution/pack-conformance.md
index 40e6de9d..2778e9d7 100644
--- b/docs/distribution/pack-conformance.md
+++ a/docs/distribution/pack-conformance.md
@@ -24,7 +24,7 @@ Our pack therefore ships:
   `agent-preset-registry`), Chinese locale base (`preference: zh`), compact
   work-details and usage base (`transcriptView: compact`,
   `performanceUsage: compact`), and code-view off base (`enabled: false` on
-  `ui-settings`, keeping `ui-open-in-app` enabled), and hides 28 host-only Web
+  `ui-settings`, keeping `ui-open-in-app` enabled), and hides 25 host-only Web
   UI and developer chrome rows (`ui-agent-preset`, `ui-permission`,
   `ui-plugin-manager`, `ui-schedule`, `entry-customization`,
   `ui-sidebar-terminal`, `ui-trajectory`, `ui-goal`, `ui-plan`, `ui-jobs`,
@@ -87,9 +87,8 @@ implementation-level ones are:
 2. **Copied run manual/reference.** Read-only snapshots of the run contract for
    old/portable runs; `agent_pack` + the manual-drift warning prevent them from
    being treated as current authority.
-3. **Shipped `lib/` artifact.** The runtime is the prebuilt ESM bundle + type
-   declarations (`lib/index.js`, `lib/bsim-cli.js`, `lib/client.js`, `lib/types/`);
-   the manifest stays publish-ready (no `private`, with
+3. **Source-mode tarball.** All runtime files are runnable `.js`/`.mjs`; there is
+   no `lib/` build, and the manifest stays publish-ready (no `private`, with
    `author`, `keywords`, a bounded `engines.dsh`). Publishing is the human
    step in [release](release.md); the market index is generated from the
    same manifest by `tools/release/market-index.ts`.
@@ -194,7 +193,7 @@ it. Revisit the schema route if the host fixes the proxy.
 
 - [ ] `pnpm verify` (it prints the gate count) and `pnpm test` green; `pnpm release:preflight --previous-ref <ref>` green on macOS/Linux.
 - [ ] `pnpm run release:smoke` green; `pnpm run release:upgrade-smoke -- --ref <previous-release-ref>` green; `pnpm export-dist` regenerates `_dist/` and only its manual is tracked.
-- [ ] `pnpm --dir packages/bizsim-pack pack --dry-run` contains icon/locale/preset patches/client/HITL.
+- [ ] `pnpm pack --dry-run` contains icon/locale/preset patches/client/HITL.
 - [ ] `bsim doctor --profile <p> --workspace <dir>` clean; one-of-two resolved.
 - [ ] README Data/Compatibility still matches the code; `engines.dsh` is bounded to the tested host line.
 - [ ] No run data, secrets, or absolute machine paths in the tarball.
diff --git b/docs/distribution/release.md a/docs/distribution/release.md
index a3b83871..7c68eb6c 100644
--- b/docs/distribution/release.md
+++ a/docs/distribution/release.md
@@ -10,7 +10,7 @@ the git tag, and the tarball. They must agree.
 | `packages/bizsim-pack/package.json` → `version` | **canonical** | the only version you edit |
 | `package.json` → `version` | mirror | must equal the pack version |
 | git tag | release name | exactly the same string, **no `v` prefix**, annotated |
-| `dsh-bizsim-pack-<version>.tgz` | artifact | produced by `pnpm --dir packages/bizsim-pack pack` from that commit |
+| `dsh-bizsim-pack-<version>.tgz` | artifact | produced by `pnpm pack` from that commit |
 
 `vendor/MANIFEST.json` → `tag` is the pinned **DSH host**
 (`dsh-v0.2.2-rc.5`), a different project. Never compare it with this repo's
@@ -42,7 +42,7 @@ Current install and lifecycle facts are owned by
 [README#install](../../README.md#install-in-five-minutes) and
 [distribution/contract](contract.md).
 
-- **Working cut vs tag:** `0.5.6` is the last tagged release (its artifact record is
+- **Working cut vs tag:** `0.5.5` is the last tagged release (its artifact record is
   frozen). Both `package.json` files declare `0.6.0` (untagged working cut),
   `_dist/` is rebuilt from the cut commit named by
   `checks/release/artifact-manifest.json`, and the next release tags `0.6.0` in
diff --git b/docs/distribution/run-playbook.md a/docs/distribution/run-playbook.md
index 0df34a70..32ed2edc 100644
--- b/docs/distribution/run-playbook.md
+++ a/docs/distribution/run-playbook.md
@@ -32,7 +32,7 @@ Flow:
 1. H0: fill `frame/GOAL.md` (including `## Run posture`) and `RUN.md`
    `## Decision question`, record `frame_run confirm`, → `framed`
 2. Basis + source ledger → record `basis_authorize approve` with
-   `./bin/bsim digest .` → `simulated`
+   `./bin/bsim digest` → `simulated`
 3. simulation + red team + panel + PEV-A + `assessment/DECISION.json` → `reviewed`
 4. H1: record `review_route finalize / candidates / stop`
 5. `candidate_selection` (`--candidate <id>` or `--candidates <id,id,...>`) +
@@ -133,7 +133,7 @@ standard repair order:
 | `basis` / `sources` | `basis/BASIS.md`, `basis/sources.json` | fix the rows; `bsim check --gate basis/sources` |
 | `authorize` | `decisions/DECISIONS.md` | `basis_authorize approve --digest "$(bsim digest)"` |
 | `assessment` | `assessment/DECISIONS.md` | settle D-IDs/evidence; `bsim check --gate assessment` |
-| `scenario` | `scenarios/SCENARIOS.md`, `model.json` | fix inputs/rows; `bsim calc .`; recheck |
+| `scenario` | `scenarios/SCENARIOS.md`, `model.json` | fix inputs/rows; `bsim calc`; recheck |
 | `pev` / `plan` | `pev/**`, `candidates/C*/PLAN.md` | fix the lane/plan; recheck |
 | `final` | `deliverables/FINAL.md` | fix sections/outcome/source map; recheck |
 
diff --git b/packages/bizsim-pack/README.md a/packages/bizsim-pack/README.md
index c915df96..1cf44c2a 100644
--- b/packages/bizsim-pack/README.md
+++ a/packages/bizsim-pack/README.md
@@ -15,7 +15,7 @@ the Electron application.
 | Is this a plugin or a dependency? | A **bundle**: `package.json` declares `dsh.bundle.patch`, so it contributes one configuration layer. Installing it inserts the `bizsim-hitl-answerer` host row plus the `preset-lead`/`analyst`/`critic`/`panelist`/`validator` rows. Full-run roles are fixed subagent tools inside the Lead preset; the pack inserts no Agent Teams rows. |
 | Which profile? | Its own **`bizsim`** profile (the manual's dedicated flow), or any Web profile you already run. The bundle supplies overridable base defaults (`agent-preset-registry` `default: lead`, `locale` `preference: zh`, `ui-chat` `transcriptView: compact` + `performanceUsage: compact`, `ui-settings` `enabled: false` while keeping `ui-open-in-app`) and hides 28 non-business UI/developer/host chrome rows (`ui-agent-preset`, `ui-agent-team`, `ui-brand-official`, `skill-office`, `ui-permission`, `ui-goal`, `ui-skill`, `ui-sidebar-files`, developer Settings panels, etc.) so a profile patch or user Settings always wins; it never writes user profile files or sets a workspace row. |
 | Prerequisites | DSH `>=0.2.2-rc.5 <0.3.0` (declared as `engines.dsh`), Node `>=24.9.0`, pnpm available to DSH. |
-| How do I know it works? | `dsh --profile <p> --dump-config` contains the rows above; `bsim doctor --profile <p> --workspace <project> --no-port` exits 0; the Start page and right sidebar have **BizSim** cockpit tab (`Brief` / `Process` / `Run settings` segments), the left sidebar has **Cases**, a session has the **Decision** view, and a run's session shows the BizSim Lead preset. |
+| How do I know it works? | `dsh --profile <p> --dump-config` contains the rows above; `bsim doctor --profile <p> --no-port` exits 0; the Start page and right sidebar have **BizSim Cockpit** (`Brief` / `Process` / `Run settings` segments), the left sidebar has **Cases**, a session has the **Decision** view, and a run's session shows the BizSim Lead preset. |
 | Where does configuration live? | Defaults that ship with the bundle live in `cordis.patch.yml`; user changes live in the profile's `cordis.patch.yml`; `bsim setup` may create the bare web profile when it is missing, but it never installs the pack or writes a profile row. There is no second settings store. |
 | Upgrade and rollback? | Reinstall the newer artifact and restart the profile. DSH has no command-level rollback: rollback is reinstalling the older version; record the current version first. |
 | Uninstall removes what? | `bsim uninstall` deletes the deployment record; `--legacy-rows` also removes the four rows 0.3.x wrote. `dsh plugin remove` removes the package and its layer. Runs, sessions, and your project files are never removed. |
@@ -197,7 +197,7 @@ is, not what the UI should prefer.
 | `validator` | independent PEV verdict |
 
 `finance` is not a preset in v1; add it only when a calculator tool face is
-required (see [presets](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/openspec/specs/agent/orchestration/spec.md) and [openspec/triggers.md](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/openspec/triggers.md) T-001).
+required (see [decisions](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/reference/decisions.md) D3 and [openspec/triggers.md](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/openspec/triggers.md) T-001).
 Resident context stays bounded: each role patch carries only its core persona
 boundary and skill catalog summaries (`lead` patch `<= 6,200 B`, total patches
 `<= 16,500 B`, total catalog `<= 2,200 B`), while detailed phase procedures and
@@ -236,7 +236,7 @@ the deployment record without touching a case:
 
 Deferred work:
 
-- Shipped artifact: prebuilt `lib/` bundles + declarations; npm publish is pending.
+- Source-mode: no `lib/` build and no npm publish yet.
 - Web-only: the `desktop` profile belongs to the Electron application, so both
   the install documentation and `bsim setup` refuse it.
 - No automatic case retention/prune; `history/` and `logs/` remain user-controlled.
diff --git b/packages/bizsim-pack/package.json a/packages/bizsim-pack/package.json
index d06a9e5e..c38a9de6 100644
--- b/packages/bizsim-pack/package.json
+++ a/packages/bizsim-pack/package.json
@@ -6,7 +6,6 @@
   "types": "./lib/types/src/index.d.ts",
   "description": "DSH-native business-plan simulation: a BP in, a governed what-if simulation, expert panel, and decision brief out.",
   "files": [
-    "CHANGELOG.md",
     "presets/**",
     "scaffold/**",
     "scripts/bsim/cli.mjs",
```

## 修复关联

`_dist/安装手册.md`, `tests/contracts/docs-truth.spec.ts`
