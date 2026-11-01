# Issue: 插件生命周期收口 — 从"能装进 profile"到"能被社区市场正确安装"

> 立卡: 2026-11-01 | 状态: 已结 | 类型: Feature

> 研究：[2026-11-01-plugin-lifecycle-conformance](../research/2026-11-01-plugin-lifecycle-conformance/README.md)
> （[实测](../research/2026-11-01-plugin-lifecycle-conformance/2026-11-01-install-lifecycle-probes.md) ·
> [差距审计](../research/2026-11-01-plugin-lifecycle-conformance/lifecycle-gap-audit.md) ·
> [发布形态](../research/2026-11-01-plugin-lifecycle-conformance/publish-forms.md)）
>
> 本卡**不是**再写一版安装手册。它要修的是插件在产品形状上的四处错位：身份（发给用户的是本机路径）、
> 初始化（产品在写用户的 profile）、可达性（装完调不到 `bsim`）、卸载（自己写的东西没人回收）。
> 四处理顺之后，"发布到社区市场"才是加一个索引文件的事，而不是一场改造。

## 问题与期望结果

**问题**：pack 已经是合法 bundle（`dsh.bundle.patch` + `insert:` row，隔离 home 实测装得上、跑得起来），
但 `_dist/` 交到别人手里时仍是一份"开发者机器上的文件"：profile 记的是 `file:<本机绝对路径>/x.tgz`，
市场索引的两种 `source`（npm / git commit）都不认它；为了让 tarball 装完能用，`bsim setup` 又直接改写
用户 profile 的补丁，于是卸载留残、Desktop 叙事不成立。**能装 ≠ 可分发。**

**期望结果**（一句用户视角的话）：

> 一个没读源码、手里没有 tar 文件的人，在 Web 或 Desktop 的 Plugins/Discover 里装到 `dsh-bizsim-pack`；
> 装完按文档一条命令进入产品；卸载后他的 profile 与数据与文档写的逐字一致。

具体到可验收的四件事：

1. **装得对**：profile 里记的是一个可解析的版本（`dsh-bizsim-pack@x.y.z`），不是本机路径。
2. **装完能用**：不需要用户改 PATH、不需要他先手工建一个 profile 才明白自己在做什么。
3. **不越界**：产品命令执行完，`$DSH_HOME/profiles/<p>/` 下除了产品自己的部署记录，没有任何文件被改。
4. **卸得干净**：`dsh plugin remove` 之后，profile 回到安装前，产品记录的清理有明确一步。

## 当前情况

十段对照与逐条证据在 [lifecycle-gap-audit.md](../research/2026-11-01-plugin-lifecycle-conformance/lifecycle-gap-audit.md)。
摘出挡路的四条 P0：

| # | 差距 | 观察到的证据 | 代价 |
|---|---|---|---|
| G1 | 分发身份缺失 | `packages/bizsim-pack/package.json:4` `private: true`；安装后 dependencies 记 `file:<abs>/…tgz` | market index 只收 `name@version` / git commit，我们连被列出资格都没有；换机即失效 |
| G2 | 初始化越界 | `bsim setup` 写 `profiles/<p>/cordis.patch.yml` 三行；对 shipped `web` 也写，因为"空补丁"被判 dedicated（`setup.mjs:118-136`） | 第二个 profile 写者（不参与宿主写锁）；卸载后 `default: lead` 指向不存在的 preset，静默失效 |
| G3 | 默认安装入口接不上初始化 | `which bsim` exit 1，`bin` 只在 `profiles/<p>/node_modules/.bin`；手册 §2.4 的 CLI 一行在全新 home 装出 base-only 死应用 | 用户按手册装完，下一步命令就不可达 |
| G4 | Desktop 叙事不成立 | 手册称"Plugins 页 web 与 Desktop 通用"，但后续全部假定自建 `bizsim` profile；Desktop 只有 `profiles/desktop` 且 CLI 不能管 | "通用"只通用到第一次点击 |

P1：手册是 `export-dist.mjs` 里的 180 行手抄模板（G6）、`_dist/` 无 checksum/CHANGELOG（G7）、
`engines.dsh` 的上界把上市寿命钉在宿主下一个 minor（G8）、README 不是插件 README 形（G9）、
卸载节缺 `bsim clean`（G10）。

## 已定决策（本轮自治决定，依据写在 change 的 design 里）

| # | 决策 | 取值 | 依据 |
|---|---|---|---|
| DR-1 | 发布身份 | 保留包名 `dsh-bizsim-pack`（裸名），把制品做到 publish-clean；**实际 `npm publish` 是人的一步**（凭据不在会话内），本卡只交付到"发布即可用"的边界，并用本地 registry 等价验证 | `docs/guides/65` 的 publish-later 流程；market 只认 `name@version` |
| DR-2 | 兼容上界 | `engines.dsh` 改为**只写下界** `>=0.2.1-rc.2`；"实测过哪些宿主版本"移到 CHANGELOG/README，不写进准入 | market 兼容判定只看 `engines.dsh`；上界让宿主每个 minor 都变成用户装不上 |
| DR-3 | Desktop | **web-only**：手册/README 直说，`bsim setup --profile desktop` 保持明确拒绝 | Desktop profile 由 Electron 独占（`vendor/dsh/apps/cli/README.md`），产品不自建桌面壳 |

**仍然需要人的一步**：在 registry 上真正执行 `npm publish`（或改用 git commit pin）。它不阻塞本卡的
任何 change，但决定 P2 的"发布后验收"何时能跑；卡里以 `- change: ...` 与 Delivery Record 的
"未跑"条目显式记录。

### 取舍说明

- **保留 `bin`**：`checks/gates/pack.mjs` 要求 `bin.bsim`，且它是产品 CLI 的发布方式。可达性问题用
  "文档给装完即可用的调用 + `setup` 打印解析后的路径"解决，不新增启动器。
- **`engines.node` 保留**：`checks/gates/hygiene.mjs` 与 `release/tag-manifest.mjs` 都要求它；
  上一轮把它当噪音的判断作废（门禁是事实）。
- **不把默认 preset/locale 搬进 bundle**：`docs/decisions.md` D65 已经把"bundle 是礼貌访客"定为决策，
  搬进去会在共享 profile 上劫持用户默认值。真正的缺陷是 **dedicated 由"空补丁"推断**，修的是推断，
  不是归属。

## 下一步：两个 change，先后落地

### change 1 — `pack-profile-ownership`（capability: `deployment`）

| 项 | 做什么 | 验收 |
|---|---|---|
| P0.1 | **拆掉"空补丁 = dedicated"推断**：`detectProfileMode` 只认显式 `--profile-mode`，或 profile 名等于产品自己的 `bizsim`；其余一律 shared | 在 shipped `web` profile 上跑 `bsim setup`，`cordis.patch.yml` 字节不变；`tests/cli/setup.test.mjs` 覆盖三种模式 |
| P0.2 | **卸载闭环**：新命令 `bsim uninstall --profile <p>`，只移除仍与 setup 写入值一致的 `workspace-controller` / `agent-preset-registry` / `locale` 行，并删除该 profile 的 setup 记录；幂等 | 装→setup→uninstall→`dsh plugin remove`，`cordis.patch.yml` 回到安装前；重复 uninstall 不报错 |
| P0.3 | **Desktop 与 CLI 可达**：`--profile desktop` 保持明确拒绝并写进文档；手册/README 的调用改成装完即可用的形式（`setup` 打印解析路径，`bin` 不再要求用户手改 PATH 才发现） | 干净 home + 干净 shell，照文档第二条命令可执行 |

### change 2 — `pack-publish-clean`（capability: `distribution`）

| 项 | 做什么 | 验收 |
|---|---|---|
| P1.1 | manifest publish-clean：去 `private`、补 `author`/`keywords`、`description` 改成用户语言、`bin` 路径 npm-clean、`engines.dsh` 只留下界 | `npm publish --dry-run` 无 `auto-corrected` 警告；`pnpm verify` 的 pack gate 仍通过 |
| P1.2 | `_dist/` 补 `SHA256SUMS` + `CHANGELOG.md`，与 tarball/手册同版本 | `pnpm export-dist` 产出四件；新 gate 校验 checksum 与 tarball 一致 |
| P1.3 | market index 生成器：从 manifest + locale 生成 format-1 JSON（`versions[].source/engines/publishTimestamp`、`dist-tags`），用仓库内 `vendor/dsh` 的 `parseMarketIndex` 自校 | 生成物过校验器；缺 `engines.dsh`/版本不存在时明确失败 |
| P1.4 | 手册事实单一来源：版本/包名/engines/baseline/路径/命令收敛成数据模块，模板只排版；加对齐测试 | 改一条事实只改一处；对齐测试在故意写错时失败 |
| P1.5 | pack README 改成插件 README 形（装什么/装到哪、安装、验证、配置、升级、卸载与数据、排障），保留开发者内容在后半 | 七问逐条有答案，且与手册不矛盾 |

### 顺序理由

change 1 是行为纠偏、不依赖发布，先落；change 2 是制品与文档，依赖 DR-1/DR-2 的取值（已定），
但不依赖真实发布。两卡都在 `pnpm verify` + `pnpm test` 下闭环。真实 `npm publish` 与 market index
的线上托管是发布动作，不是 change。

## 方案与取舍

**为什么不继续 tarball-first？**
因为市场两种 `source` 都不认本地文件；继续 tarball 就永远停在这个状态——发现、更新、复现三件事都不成立。
tarball 不是错，只是它的正确位置是**离线/内网通道**，不是主路径。

**为什么修的是"推断"而不是"归属"？**
D65 已经定了"bundle 是礼貌访客、dedicated 才写部署默认值"，把它搬进 bundle 反而会在共享 profile 上
劫持用户默认 preset。真正的缺陷是**dedicated 由"空补丁"推断**——shipped `web` 新装就是空补丁。
修推断（显式 flag 或产品自有 profile 名），保留 D65 的归属。

**为什么写过的行要能删？**
卸载的语义是"回收包与 patch 层、数据留下"，但产品写进用户补丁的三行不是数据，是我们自己的痕迹。
`bsim uninstall` 只在行内容与 setup 写过的值**逐字一致**时删除，避免用户改过之后被我们覆盖。

**为什么不用 git source 替代 npm？**
可行（`git+url#commit&path:` 是合法 source），但没有 `dist-tags`/`update-available` 的常规体验，
且每次发版都要推 commit + 重生成 index。作为 DR-1(c) 兜底保留，不作为首选。

**为什么不新造一个 capability？**
G1/G2/G3 是现有 `distribution` / `deployment` 能力的缺口，不是新产品面。新造能力会让两份契约互相漂移。

## 验收标准

1. 干净 `DSH_HOME` + 干净 shell：按手册走，**不需要改 PATH、不需要手改任何文件**，能得到一个能打开的产品界面。
2. 在 shipped `web` profile 上执行全部产品命令，`cordis.patch.yml` 字节不变（用 diff 断言，不靠肉眼）。
3. 装 → 用 → 卸载 → 再装：profile 与首次安装前逐字一致（除 `setup.json`），`setup.json` 的清理在文档里有一步。
4. market index 生成物通过仓库内 `parseMarketIndex` 校验；`engines.dsh` 与 DR-2 的决定一致。
5. `_dist/` 三件齐（tarball / 手册 / SHA256SUMS），事实单一来源且有对齐测试。
6. Desktop：DR-3 落地后，文档与程序行为一致（要么能做，要么明确不能做并有拒绝文案）。

## Change map

- change_count: 2
- changes: pack-profile-ownership, pack-publish-clean
- why_this_many: 两个独立可验收的落地边界。`pack-profile-ownership` 改的是行为（setup 认不认这个 profile、卸载能不能收回自己写的东西），归 `deployment`；`pack-publish-clean` 改的是制品与文档（manifest 可发布、`_dist/` 可校验、index 可生成），归 `distribution`。两者没有共享实现，也没有先后依赖，可以分开 review、分开 land。
- not_split_because: 各自内部的三到五项共享同一条不变量——前者是"产品只认自己拥有的 profile"，后者是"一个制品同时是可发布版本和可发现条目"；再拆会得到半条契约（例如只有 manifest 没有 index，或只有推断修复没有回收命令）。market 索引不单独成 change：它依赖 manifest 的 `name`/`engines`，与制品同属"可发布"这一条契约。
- landing_order: pack-profile-ownership -> pack-publish-clean

## 落地关联

- change: `pack-profile-ownership` (archived 2026-11-02)
- change: `pack-publish-clean` (archived 2026-11-02)
