---
topic: Probe the pack's real packaging/install/init/uninstall behaviour against the pinned host's contract
intent: Replace "看起来差不多" with observed facts, so the lifecycle gap audit cites commands and outputs instead of reading the design docs back to themselves.
---

# 安装生命周期实测（2026-11-01）

- 基线：`vendor/MANIFEST.json` 钉住的 `dsh-v0.2.1-rc.2`（commit `687f282`），macOS，Node 22.23.1，pnpm 12.5.1
- 制品：`_dist/dsh-bizsim-pack-0.3.0.tgz`（`pnpm export-dist` 产出）
- 隔离：每条实验 `DSH_HOME=$(mktemp -d)`；不碰 `runtime/harness-home`，不碰全局 `~/.dsh`
- 级别：**T** = 本机实跑；**C** = 仓库内 DSH 源码/文档（`vendor/dsh/`，标注文件）

## 一、正常路径（能装、能跑）

| # | 命令 | 结果 |
|---|---|---|
| T1 | `dsh --profile bizsim --from-default-profile web --dump-default-config` | 生成 `profiles/bizsim/{package.json,cordis.patch.yml,cordis.yml,pnpm-workspace.yaml}`；bundles = `base + web-app` |
| T2 | `dsh plugin --profile bizsim add ./_dist/dsh-bizsim-pack-0.3.0.tgz` | exit 0；`dsh.profile.bundles` = `[base, web-app, dsh-bizsim-pack]`；`dependencies` 记成 **`file:<本机绝对路径>/dsh-bizsim-pack-0.3.0.tgz`**；pnpm 提示 `Issues with peer dependencies found`（17 个 DSH peer 在 profile 里必然未满足，属预期） |
| T3 | `dsh --profile bizsim --dump-config` | 出现 `bizsim-hitl-answerer`、`agent-team`、`tool-agent-team`、`preset-{lead,analyst,critic,panelist,validator}`；无 `entry "..." not found` |
| T4 | `dsh --profile bizsim --port 3133 --no-open` | 打印 `dsh web: http://127.0.0.1:3133/?token=…`；无 token 401；启动日志无 activate 警告 |

结论：**bundle 形态、`insert:` 写法、inspect→install→boot 这条链是对的**，问题不在"装不上"。

## 二、初始化：`bsim setup` 在写谁的文件

| # | 命令 | 结果 |
|---|---|---|
| T5 | `which bsim` | exit 1。`bin` 只落在 `$DSH_HOME/profiles/bizsim/node_modules/.bin/bsim`，不在 PATH 上 |
| T6 | `bsim setup --profile bizsim --workspace <proj>` | 改写 `profiles/bizsim/cordis.patch.yml`，追加三行：`workspace-controller.documentsDirectory`（**绝对路径**）、`agent-preset-registry.default: lead`、`locale.preference: zh`；输出里还让用户自己 `export PATH=…/node_modules/.bin` |
| T11 | `bsim setup --profile fresh2`（base-only profile） | 正确拒绝：`profile fresh2 exists without @deepseek-ai/dsh-web-app`，patch 未动 |

`bsim setup` 是 profile 补丁的**第二写者**：DSH 侧 `dsh plugin` / Plugin Manager 写 `package.json + dsh.profile.bundles` 并持有 profile 写锁（C：`vendor/dsh/packages/boot/plugin-manager/README.md` 的 writer-lock 段），`bsim` 写 `cordis.patch.yml` 且不参与那把锁。单独看不冲突，叠加就出现"两个工具都说自己拥有这个 profile"。

## 三、卸载：留下什么

| # | 命令 | 结果 |
|---|---|---|
| T7 | `dsh plugin --profile bizsim remove dsh-bizsim-pack` | roster 回到 `[base, web-app]`，dependency 清空；**profile 补丁里三行原样保留**；`$DSH_HOME/bizsim/setup.json` 保留 |
| T8 | 卸载后再 `dsh --profile bizsim --port 3134 --no-open` | 照常启动，无警告——`agent-preset-registry.default: lead` 指向已被移除的 preset，但启动期不报错 |

即：卸载是"包与 patch 层回收、数据保留"的正确语义，但**我们写进用户 patch 的东西没人回收**，而且它的失效是**静默**的（下次选 preset 才炸）。

## 四、共享 profile：怎么判断"这 profile 是谁的"

| # | 命令 | 结果 |
|---|---|---|
| T10 | 在官方 `web` profile 上装 pack，再 `bsim setup --profile web --workspace <外部目录>` | 输出 **`profile: web (dedicated)`**；把 `default: lead` + `preference: zh` + 绝对 `documentsDirectory` 写进**用户日常 web profile** 的补丁；用户自有的 `tool-web` 行被保留（追加而非覆盖） |

根因（C）：`packages/bizsim-pack/scripts/bsim/commands/setup.mjs:118-136` 的 `detectProfileMode`——去掉 base/web-app/pack 后，"没有别的 bundle **且** 补丁为空"就判 `dedicated`。**空补丁被当成了所有权证据**；新装的 shipped `web` profile 恰好满足。

## 五、CLI 装进全新 profile：一个"起得来但用不了"的面

| # | 命令 | 结果 |
|---|---|---|
| T9 | 空 home 上 `dsh plugin --profile fresh add <tgz>` → `dsh --profile fresh --port 3135` | bundles = `[base, dsh-bizsim-pack]`（base-only）；启动打印 `warning: 5 entries did not activate / preset-* pending (waiting for service: agentPresets)`；**没有 listener**（`curl` 000） |

手册 §2.4 给的正是这条命令。它在一个已存在的 web profile 上没问题，在"照 §2.4 敲的第一条命令"上会得到一个没有界面的进程。

## 六、发布面

| # | 检查 | 结果 |
|---|---|---|
| T12 | `npm publish --dry-run`、`npm publish --registry <bogus>` | npm 11 没有因 `private: true` 当场拒绝（走 auth）；但提示 `bin[bsim] script name was cleaned`——manifest 不是 publish-clean |
| T13 | `ls _dist/` | 只有 tarball + `安装手册.md`；无 checksum、无 CHANGELOG |
| C1 | `vendor/dsh/packages/boot/plugin-manager/src/install-spec.ts`、`src/index.ts:408-441` | `parseInstallSpec` 接受绝对 `.tgz`；`inspect` 对 tarball 返回 `accepted, kind:'tarball', bundle:null`（不读内容），所以 Plugins 页**能**装本地 tarball，但确认页拿不到 name/version/"是否 bundle" |
| C2 | `vendor/dsh/packages/boot/plugin-market/README.md`、`vendor/dsh/packages/util/plugin-market-index/README.md`、`.agents/notes/implemented/feature/2026-10-02-plugin-market-index-format.md` | 第三方发现 = 用户配置的 market **index JSON**；装的是 `name@version`（npm）或 `git+<url>#<commit>&path:/<path>`；每个版本**必须**声明合法 `engines.dsh`；`latest` 必须兼容，否则要求显式选版本 |
| C3 | `vendor/dsh/packages/boot/app-boot/src/official-bundles.generated.ts` | "official" 目录是构建期生成的第一方清单（当前 2 项），第三方没有入口；第三方只有 market index 一条路 |

## 七、这些实验**没有**证明的

- 没跑真实模型/页面渲染；T4/T8/T9 只证"进程起来、端口行为、启动诊断"，不证界面。
- 没跑 Desktop（本机无 Desktop）、没跑 Windows/Linux。
- 没跑真实 npm 发布（无凭据，也不在本轮授权内）；T12 只说明 manifest 现状。
- 没跑 market index 端到端（需要先有 npm 版本与一个托管索引）；格式结论来自 C2 的校验器与格式注记。
