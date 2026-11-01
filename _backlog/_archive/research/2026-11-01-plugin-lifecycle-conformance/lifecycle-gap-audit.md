---
topic: Audit the pack against the host's plugin lifecycle and name the gaps that keep it from being a community-published product
intent: Make the distance to "publishable on the DSH plugin market" explicit and staged, so the fix is a lifecycle correction rather than another round of manual polishing.
---

# 生命周期差距审计：包成 bundle 了，身份还是本地文件

- date: 2026-11-01
- 判据来源（全部在仓库内）：`openspec/specs/distribution/spec.md`、`openspec/specs/deployment/spec.md`、
  `docs/guides/65-release.md`、`docs/guides/67-dsh-pack-conformance.md`，以及 `vendor/dsh/` 里钉住的宿主文档与源码
- 证据：本目录 [实测](2026-11-01-install-lifecycle-probes.md)（T）+ `vendor/dsh` 源码/文档（C）
- 分级：**P0** = 让用户/agent 做错事，或让"发布到社区"这条路根本走不通；**P1** = 能走通但会反复踩，或契约与实现各说一套；**P2** = 文案/一致性

## 0. 一句话

**我们的包形（bundle）已经对了，身份（identity）还停在开发者机器上。** 宿主对插件产品的定义是"bundle + profile 组合 + 默认值 + 安装/升级说明"（`vendor/dsh/packages/boot/app-boot/README.md`、`apps/cli/README.md`）。四件里我们第一件对、第二件半对、第三件错位（写进了用户 profile）、第四件是手写复制品。而"从社区市场安装"要求的是一个**能从 registry 解析的版本**——我们给用户的是 `file:<本机绝对路径>/x.tgz`。这一条同时决定了发布、更新、发现三件事做不到。

## 1. 十段对照

| 阶段 | 宿主机制（仓库内依据） | 我们现在 | 判定 |
|---|---|---|---|
| 打包 | npm 包 + `dsh.bundle.patch`（`vendor/dsh/packages/boot/app-boot/README.md`） | 单包、零运行时依赖、6 份 patch、`files` 完整（`pnpm pack --dry-run` 145 文件） | ✅ 形态对 |
| 发布 | registry / git / tarball；market index 只收 `name@version` 或 git commit（`vendor/dsh/packages/util/plugin-market-index/README.md`） | `private: true`，只有本地 tarball；profile 里记绝对路径 | ❌ **P0** |
| 安装 | 应用内 Plugins 页（跨面）/ CLI（仅 web 自动化）（`vendor/dsh/packages/boot/plugin-manager/README.md`） | 手册默认要"本地文件的绝对路径"；CLI 一行在全新 profile 上装出死应用 | ⚠️ **P0** |
| 初始化 | profile 首建归宿主（`initProfile`，`app-boot` 的 `profile.ts`）；产品不做自己的"首启标记" | `bsim setup` 直接改用户 `cordis.patch.yml`，且**空补丁 = dedicated** | ❌ **P0** |
| 特殊初始化 | 没有插件级迁移钩子，一次性动作自己保证幂等 | `setup.json` 幂等、workspace 越界守卫有效（T11） | ✅ |
| 配置 | `Config` schema + 五层 patch，`config` 整份替换（`vendor/dsh/packages/settings/README.md`） | 默认值在 bundle patch（好），但 `default: lead`/`zh` 在 setup 里写 profile patch | ⚠️ **P1** |
| 启动 | named profile；外层最多薄 bootstrap（`vendor/dsh/apps/cli/README.md`） | `bsim start` 确实是薄 bootstrap（三件事、exec dsh） | ✅ |
| 更新 | 重装 + 重启，没有命令级回滚（`plugin-manager/README.md`） | 重新 `add` 一个路径；无版本可钉、无 `update-available` | ❌ **P1** |
| 卸载 | 只回收包与 patch 层，数据留下（`plugin-manager/README.md`） | 包回收，**产品写的 patch 行与 setup.json 留下且静默失效** | ⚠️ **P0** |
| 文档 | Plugins 页读 manifest + locale；README 有固定形（`vendor/dsh/docs/cookbook/adding-a-package.md`） | 手册是 `export-dist.mjs` 里的 180 行模板；pack README 是开发者向 | ⚠️ **P1** |

## 2. P0：挡住"发布到社区"的四条

### G1 分发身份缺失（总闸）

- **现状**：`packages/bizsim-pack/package.json:4` `"private": true`；未发布 npm；安装后 profile 记的是 `file:<本机绝对路径>/dsh-bizsim-pack-0.3.0.tgz`（T2）。
- **为什么是 P0**：market index 的每个版本 `source` 只有两种形态——`{type:"npm"}`（装 `name@version`）或 `{type:"git", commit, path}`。**没有"本地文件"这种源**（`vendor/dsh/packages/util/plugin-market-index/src/`）。我们连被列出来的资格都没有；即便手工贴一个 index，清单里的 `engines.dsh` 也无从校验一个不存在于 registry 的版本。
- **连带**：文件一挪/换机，profile 里的 `file:` 依赖即失效；用户之间无法复现；`update` 没有可比对的版本。

### G2 初始化越界：产品在写用户的 profile

- **现状**（T6/T10）：`bsim setup` 追加 `workspace-controller`（绝对路径）、`agent-preset-registry.default: lead`、`locale.preference: zh` 到 `profiles/<p>/cordis.patch.yml`；对 shipped `web` profile 也这么做，因为 `setup.mjs:135` 把"补丁为空"判成 dedicated。
- **为什么是 P0**：
  1. profile 归用户、归 `dsh plugin`/Plugin Manager（含写锁）。`bsim` 是第二个写者，且不参与那把锁。
  2. `default: lead` 是一个**只在我们 bundle 里存在**的 preset。卸载后它留在用户日常 profile 里，启动不报错、选 preset 时才失效（T8）——反过来是"以为没动，其实动了"。
  3. 空补丁不是所有权证据；shipped `web` 用户装完插件，第一件事就被改了默认 preset 和语言。

### G3 安装入口不是默认入口（且默认入口接不上初始化）

- **现状**：手册 §2.2 的 Plugins 页路径要求用户手里有本地 tarball 的**绝对路径**；§2.3 紧接着让用户运行 `bsim setup`。
- **为什么是 P0**：
  1. `bsim` 在 `profiles/<p>/node_modules/.bin/`，不在 PATH（T5）。默认安装路径走完，命令不可达；手册只能给"把 .bin 加进 PATH"这种补丁。
  2. Plugins 页对本地 tarball 的 `inspect` 返回 `bundle: null`（C1），确认页无法告诉用户"这是个 bundle、叫什么、什么版本"——安全叙事最需要的一屏恰好是空的。
  3. 手册 §2.4 的 CLI 一行，在全新 home 上装出 `base-only` 的死应用（T9）：只有 warning，没有界面。

### G4 Desktop 叙事不成立

- **现状**：手册写"在 Web/Desktop 的 Plugins 页安装（web 与 Desktop 通用）"；后续所有步骤都假定一个自建 `bizsim` profile（`--from-default-profile web`、`dsh plugin --profile bizsim`、`bsim start`）。
- **为什么是 P0**：Desktop 只有一个 `profiles/desktop`，由 Electron 独占，CLI 不能 boot 也不能管理（`vendor/dsh/apps/desktop/README.md`、`apps/cli/README.md`）。Desktop 用户点完安装之后：无法建专用 profile，`bsim setup --profile desktop` 会去写一个 Electron 拥有的 profile，`bsim start` 会 `exec dsh --profile bizsim`——不存在。**"通用"只通用到第一次点击。**
- 结论只有两条路：明确"web-only"，或把 Desktop 作为共享 profile 的一等场景来设计（见 §5 D3）。

## 3. P1：能走通但会反复踩

### G5 CLI 可达性没有被当成设计问题

`bin` 是产品 CLI 的发布方式，但 DSH 的安装面不会把 `bin` 放进 PATH。`docs/guides/67` §4 把 `bin` 记成 deliberate exception——例外只解释了"为什么可以有 bin"，没有解释"用户怎么调到它"。当前答案是"手册排障表第二行"。

### G6 手册是复制品，不是制品

`checks/release/export-dist.mjs:50-231` 把整本手册写成模板字符串：数据路径、升级说明、排障表全部是手抄副本。上一轮 gap-audit 的 P0-10 已经抓到它"生成了假命令"。**问题不在某一行写错，而在没有单一事实源**——每次改行为都要记得改两处，且没有测试能发现漏改。

### G7 制品完整性

`_dist/` 只有 tgz + 手册（T13）。对 tarball/离线分发的底线是"给 checksum"；我们连 `SHA256SUMS` 都没有，也没有 CHANGELOG（升级说明只能靠手册正文）。

### G8 兼容区间是"每次宿主小版本都拒装"

`engines.dsh: ">=0.2.1-rc.2 <0.3.0"`。对随宿主演进的社区插件，这个上界意味着 DSH 一升 minor，用户装不上、index 里 `compatibility` 变红。market 的兼容判定**只看 `engines.dsh`**（C2，无 peer 回退），所以这个上界就是我们的上市寿命。

### G9 README 形状

market 的 `title/description/icon` 由生成器从 **locale meta + manifest** 取；`package.json.description` 现在是开发者口吻（"DSH-native BizSim pack: Lean role presets, …"）。pack README 是仓库内的开发者文档（`link:` 安装、`_dist` 指路），不是"七问"形的插件 README。

### G10 卸载流程缺一步

手册 §8 的卸载只给 `dsh plugin remove`。`$DSH_HOME/bizsim/setup.json` 与产品写进 profile 的补丁行都在，且 `bsim clean` 没出现在卸载节。

## 4. P2

- 版本 `0.3.0` 未打 tag（`docs/guides/65` 的"one version one tag"对这份制品尚未行使）。
- `engines.node` 是宿主约束，不是插件约束，写在插件里有误导。
- npm 会改写 `bin` 路径（T12 `script name was cleaned`），manifest 不是 publish-clean。
- `documentsDirectory` 用绝对路径写进 profile：换 home 即坏（单机可接受，但要在数据卡里写明）。

## 5. 目标形态：正确的那一版长什么样

| 决定 | 目标 | 仓库内依据 |
|---|---|---|
| **D1 分发身份** | 发 npm（scoped 或裸名），market index 用 `name@version`；tarball 退为**离线/内网**通道 | `docs/guides/65` "If npm publication is approved later" |
| **D2 市场** | 从 manifest + locale 生成 format-1 index，托管为静态 JSON；用户在 Discover 填 URL | `vendor/dsh/packages/boot/plugin-market/README.md` |
| **D3 初始化** | ~~产品默认值全部进 bundle patch~~ **已修正**：`docs/decisions.md` D65 明确 bundle 是礼貌访客，默认值搬进 bundle 会在共享 profile 上劫持用户默认值。真正的缺陷是 **dedicated 由"空补丁"推断**；修推断（显式 flag / 已记录 mode / 产品自有 profile 名），保留 D65 的归属，并给产品一条能收回自己写入的 `bsim uninstall` | `openspec/specs/deployment/spec.md`、D65、D91 |
| **D4 卸载** | 产品**要么不写**用户补丁，要么提供 `bsim uninstall`（按 id 幂等移除自己写过的行 + 记录），并把 `bsim clean` 写进卸载节 | 同上 |
| **D5 启动/CLI** | `bsim` 仍是薄 bootstrap，但安装文档给的调用必须**装完即可用**，不要求用户改 PATH | `vendor/dsh/apps/cli/README.md` |
| **D6 文档** | 手册事实收敛成一个数据模块，模板只负责排版；加"手册 vs 实际行为"的对齐测试；README 改写成七问形 | `docs/guides/65`、`docs/guides/67` |

D3/D4 是关键的一步：它们把"产品是产品、profile 是用户的"从一句设计原则变成**代码在什么证据下才动手、动过之后能收回**（已由 D91 落地）。

## 6. 与既有研究/卡的关系

- 本轮不重开 [2026-11-01-plugin-as-product](../../../research/2026-11-01-plugin-as-product/README.md) 的数据面结论（run 在 `<workspace>/runs/`、session 开在项目 workspace）。那份研究的 P0-10 已指出"手册把 CLI 当默认、缺 Plugins 页/Desktop/验收"；本轮把它推进成**生命周期契约**，并给出发布身份的判定。
- 与 [2026-10-29-bizsim-product-journey](../../issues/2026-10-29-bizsim-product-journey.md) 的 L4 真人走查：G3/G4 修好之前，走查对象是"开发者把 tarball 塞进去"的路径，不是用户路径；**建议真人走查排在 P0 之后**。
- 上游权威：`openspec/specs/distribution/spec.md`、`openspec/specs/deployment/spec.md`。G1/G2/G3 应在这两个能力里补需求，而不是新造一个能力。
