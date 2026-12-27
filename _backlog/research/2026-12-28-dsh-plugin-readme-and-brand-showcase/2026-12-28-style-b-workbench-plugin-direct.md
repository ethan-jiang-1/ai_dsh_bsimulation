---
topic: README 风格 B：DSH 工作台 / 能力增强插件直给型
intent: 拆解 DSH-better-sidebar、dsh-vision-toolkit、dsh-bottom-info-bar 与 dsh-market 等高星插件的务实直给写法，提供可直接仿写的根部 README 骨架。
---

# 风格 B：DSH 工作台 / 能力增强插件直给型（Pragmatic Plugin Direct）

## 一、风格画像与一句话气质

**「不绕弯子、不讲宏大愿景：先告诉你兼容哪个 DSH、一行怎么装、装完立刻多出什么好东西，配几张实打实的界面截图。」**

这是 DSH 插件生态里转化效率很高的务实派写法——读者默认已经知道 DSH 是什么，带着明确需求进来，只需要在半分钟内确认三件事：**能不能装在我这个版本？长什么样？怎么配/怎么排障？**

## 二、外部真实标杆拆解

- **`omdsh-dev/DSH-better-sidebar`** — 深度改造侧栏与工作台的代表：
  - 兼容门槛极度靠前（直接写明需要 DSH `0.3.0-rc.1+`），紧接着一行 `dsh plugin --profile web add ...`；
  - 贴心写上 **重启与硬刷新提醒**（`Cmd/Ctrl + Shift + R`），消掉插件生态最高频的「装了没变化」issue；
  - 功能清单严格按**用户能感知的工作区模块**分类，并列出扩展接口；
  - 徽章干净：版本、下载量、CI 状态、MIT License。
- **`Anionex/dsh-vision-toolkit`** — 工具能力增强代表：
  - 开场一句话锁死核心体验，双语文档结构清晰；
  - 紧跟实时运行截图与对照效果，直观证明能力上限；
  - 透明列出工具清单、外部凭据配置步骤与限制项。
- **`songoao25/dsh-bottom-info-bar`** — 极简局部 UI 增强代表：
  - 紧贴效果截图展示局部增强长什么样；
  - 直接给出设置入口路径与自动保存行为说明，读者照着点就能用。
- **`dsh-market`** — 安装双入口标杆：
  - 同时给出 **CLI 命令安装**与 **DSH 应用内 Plugins 页安装**两条路径，并明确说明校验与信任机制。

## 三、视觉、品牌与结构配方

- **Logo / Hero**：可选（往往只需标题 + 一枚小图标，或直接文字开场），重心不在品牌排场而在信息密度。
- **徽章**：紧凑单行放在标题正下方（Release 版本、CI、DSH 兼容版本、License）。
- **双语**：标题下直接放 `English | 中文` 链接跳到另一份 README。
- **截图 / 图示**：1 张总览图或**改造前后对照图**，再加 1–2 张关键局部特写（如设置面板、关键工作区）。
- **安装与开发者入口**：**Install 放在前 25% 屏内**，覆盖 CLI 与应用内 Plugins 页双路径 + 端口/重启/硬刷新提醒；紧跟 Features 与 Troubleshooting 速查表。

## 四、可直接仿写的根部 README 结构骨架（Blueprint）

````markdown
# dsh-your-plugin

> **一句话说清装完立刻得到什么**。

[![DSH](https://img.shields.io/badge/DSH-%3E%3D0.3.0--rc.4-0f766e?style=flat-square)]({{dsh_docs}})
[![Version](https://img.shields.io/badge/version-x.y.z-blue?style=flat-square)]({{release_url}})
[![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)]({{license}})

English | [中文]({{readme_zh}})

![Main UI Screenshot]({{assets}}/main-screenshot.png)

## Supported Versions

- DeepSeek Harness: `>=0.3.0-rc.4 <0.4.0-0`
- Node.js: `^24.22.3 || >=26.13.1`

## Install

### CLI
```sh
dsh plugin --profile web add <package-or-tarball>
```
Restart `dsh` and hard-refresh your browser (`Cmd/Ctrl + Shift + R`).

### In-app Plugins page
Open **Settings → Plugins → Add plugin** and select the package/tarball.

### Verify
```sh
dsh --profile web --dump-config
```

## Features

- **模块 A（用户一眼看懂）**：简短说明能做什么。
- **模块 B**：……

## Troubleshooting & FAQ

| Symptom | Fix |
|---|---|
| 装完界面没变化 | 重启 `dsh` 并硬刷新浏览器（`Cmd/Ctrl + Shift + R`） |
| 端口冲突 | 显式传 `--port <free-port>`（避开默认 `3080`） |

## Development

```sh
pnpm install && pnpm build && pnpm test
```

## License

[MIT]({{license}}) · Unofficial community plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).
````

## 五、适用场景 vs 不适用场景

- **最适合**：
  - 针对**已经在使用 DSH 的用户**、价值一眼就能说明白的功能增强插件；
  - 追求最低阅读摩擦、最快完成安装转化。
- **不适合**：
  - 定位差异很大、需要解释「为什么我不是聊天问答助手，而是受治理工作流」的完整工作台；
  - 概念全新、不先讲清楚背景和心智模型用户就看不懂为什么要装的系统。

## 六、落地成本、维护开销与避坑提醒

- **落地成本**：低到中。核心精力放在 1–3 张清晰实拍图、准确版本表和能跑通的安装命令。
- **维护开销**：低。功能迭代时只用更新 Features 条目、排障表和对应局部截图。
- **常见坑**：
  1. **漏掉硬刷新/重启/端口提示**：DSH 插件装完不重启进程、不硬刷新或撞上默认 `3080` 端口，新手会直接以为装坏了；
  2. **缺乏排障表**：把常见报错埋在长散文里，用户只能提 issue；
  3. **过度简陋压扁壁垒**：对体量较大的工作台型插件，纯直给型容易把深厚的方法论与安全/验证壁垒压扁成一张普通功能清单。
