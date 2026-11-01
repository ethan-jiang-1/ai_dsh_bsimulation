---
topic: What "publish on the DSH plugin market" mechanically requires, and which of the three distribution forms fits this pack
intent: Turn "借助社区/市场发布" from a slogan into a checklist a release can satisfy, including a worked index entry and the traps that would make a listing misleading.
---

# 发布形态：market 只是一个索引，装还是装 npm 或 git

> 依据全部来自仓库内钉住的宿主源码与文档：`vendor/dsh/packages/boot/plugin-manager/`、
> `vendor/dsh/packages/boot/plugin-market/`、`vendor/dsh/packages/util/plugin-market-index/`、
> `vendor/dsh/.agents/notes/implemented/feature/2026-10-02-plugin-market-index-format.md`。

## 1. 三条路，market 站在哪

宿主的安装面只有三类 spec（C：`vendor/dsh/packages/boot/plugin-manager/src/install-spec.ts`）：

| 形态 | spec | 谁维护版本 | 适合 |
|---|---|---|---|
| registry | `name@version` | npm | **社区发布的默认形态** |
| git | `git+<url>#<commit>&path:/<path>` | 推送者 + commit pin | 没有 npm 账号，或 mono-repo 子目录 |
| tarball / 本地路径 | `/abs/x.tgz`、`file:…` | 手工传文件 | 离线、内网、试装 |

**market 不是第四种形态。** `pluginMarket` 只读用户配置的 index JSON（C：`vendor/dsh/packages/boot/plugin-market/README.md`），把每个版本翻译成上面三种 spec 之一（`marketInstallTarget`：npm → `name@version`；git → `git+url#commit&path:`）。DSH 不托管索引、不校验索引内容，只校验**格式**（"Generator obligations are unchecked"，`plugin-market-index/README.md`）。所以"发布到社区"= **把包装到 npm（或公开 git 的某个 commit）+ 让某个 index 列出它**。

容易误解的一点：官方 on-demand 目录是构建期生成的**第一方**清单（当前 2 项：`@deepseek-ai/dsh-subagent-claude-code`、`-codex`），第三方没有入口，不要指望"申请进官方目录"（C：`vendor/dsh/packages/boot/app-boot/src/official-bundles.generated.ts`）。

## 2. index 收什么（决定我们 manifest 要长什么样）

每个列出的版本**必须**有合法 `engines.dsh`，否则该版本被丢弃；一个插件的全部版本都被丢，整个插件不出现。`latest` 必须指向兼容版本，否则客户端要求用户显式选版本。这两条把"引擎区间"从自选动作变成上市门槛。

| index 字段 | 生成器义务（来源） | 我们现在 |
|---|---|---|
| `name` | manifest name | `dsh-bizsim-pack` ✅（但 `private: true` 挡住 registry） |
| `title` / `description` / `icon` | 最高版本 package 的 **locale meta** + manifest `icon` | `locale/{zh,en}.json` 的 `meta`、`icon.svg` ✅ |
| `author` | manifest `author`（对象取 `name`，短写要规范化） | ❌ 无 |
| `homepage` / `repository` | manifest | ✅ |
| `metadata.keywords` | manifest `keywords`（约定） | ❌ 无 |
| `versions[].engines.dsh` | manifest 原样 | `>=0.2.1-rc.2 <0.3.0`（合法，上界见 §4） |
| `versions[].publishTimestamp` | registry 发布时间 | 发布后才有 |
| `dist-tags.latest` | npm dist-tag 快照 | 发布后才有 |
| `source.type = npm` | — | 需先发 npm |

## 3. 一份可用的 index（示例，发布后填真实时间戳）

```json
{
  "format": 1,
  "title": { "en": "BizSim DSH plugins", "zh": "BizSim DSH 插件" },
  "description": { "en": "DSH-native business-plan simulation", "zh": "DSH 原生的商业计划推演" },
  "metadata": {
    "categories": { "business": { "title": { "en": "Business", "zh": "商业" } } },
    "labels": { "verified": { "title": { "en": "Verified build", "zh": "构建可复现" } } },
    "sortKeys": { "paid": { "title": { "en": "Paid", "zh": "付费" }, "order": "asc" } }
  },
  "plugins": [{
    "name": "dsh-bizsim-pack",
    "title": { "en": "BizSim Pack", "zh": "BizSim 推演包" },
    "description": { "en": "BP in, governed simulation and decision brief out.", "zh": "输入商业计划，输出可审计的推演与决策简报。" },
    "icon": "icons/bizsim.svg",
    "author": "…",
    "homepage": "https://github.com/ethan-jiang-1/ai_dsh_bsimulation#readme",
    "repository": { "url": "https://github.com/ethan-jiang-1/ai_dsh_bsimulation", "directory": "packages/bizsim-pack" },
    "metadata": { "category": "business", "labels": ["verified"], "keywords": ["business-plan", "simulation", "decision"] },
    "dist-tags": { "latest": "0.3.0" },
    "versions": [
      { "version": "0.3.0", "publishTimestamp": 0, "source": { "type": "npm" }, "engines": { "dsh": ">=0.2.1-rc.2 <0.3.0" } }
    ]
  }]
}
```

索引是**静态文件**：托管在 GitHub Pages / 任意静态站即可；用户在 Discover 里填 URL，或用 `pluginMarket.setIndexes`。图标可用相对路径（相对 index URL 解析）或 ≤32 KiB 内联 data URL。

## 4. 三个会当场翻车的点

1. **上界 = 寿命。** `engines.dsh: "<0.3.0"` 一旦宿主出 0.3.0，index 里每个版本都会被判不兼容，客户端只留一句"需要显式选版本"。社区插件的常规做法是**只写下界**（`>=0.2.1-rc.2`），把"实测过哪几版"写进 README/CHANGELOG，而不是写进准入。留不留上界是产品决定，但必须显式决定一次。
2. **`private: true` + 无 `author`/`keywords`。** 前者挡 npm，后两者让 index 生成器只能填出半张卡片——卡片是用户看到的唯一界面。`description` 现在是开发者口吻，也不是卡片语言。
3. **source-mode 是不是问题？** 不是安装问题：运行时全是可执行 `.js/.mjs`，`pnpm add <tgz>` 不跑构建（T2：104ms、无 `prepare`）。但对 npm 生态，"无 build、入口指向源码"要靠 README 说清；`files`/`exports` 已自包含，不需要 `lib/` 也能装。

## 5. "顺手"的验收（发布成功的定义）

一条命令、一个点击、一次更新，各能用一句话说清：

1. **装**：Discover（或 Plugins 页）搜到 `dsh-bizsim-pack`，点装；卡片有中文标题/描述/图标/版本/兼容性。
2. **钉**：profile 里记的是 `dsh-bizsim-pack@0.3.0`（不是本机绝对路径），换机可复现。
3. **更**：新版本发布后 index 刷新，页面显示 `update-available`；更新 = 移除 + 装新版本 + 重启，文档写明。
4. **退**：重装旧版本 = 回退；写出 crash window。
5. **卸**：`dsh plugin remove` 之后，profile 与数据的状态与文档逐字一致。

## 6. 与现有发布流程的冲突点

- `docs/guides/65-release.md` 的 "If npm publication is approved later" 已写好步骤（去 `private`、决定 build、保持版本/tag/tarball 一致、记录 registry 与版本）。本卡要做的不是新流程，是**执行它并补上 index 生成**。
- `pnpm export-dist` 把 `_dist/` 定位为"handoff 目录"：tarball + 手册。发布 npm 后，`_dist/` 应退为**离线通道**，主路径改成 registry；手册里"当前发布物是 tarball"一句随之失效。
- `checks/release/artifact.mjs` 校验 tarball 形状；发布 npm 可以复用同一个 tarball（`npm publish <tgz>`），制品不需要第二套。
