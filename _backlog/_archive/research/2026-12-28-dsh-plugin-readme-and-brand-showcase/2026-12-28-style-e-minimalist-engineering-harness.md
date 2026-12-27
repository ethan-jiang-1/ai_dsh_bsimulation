---
topic: README 风格 E：极简硬核工程 / 方法论极客型
intent: 拆解 deepseek-harness 上游、oh-my-opencode、superpowers 与 opencode 的克制工程化写法，提供可直接仿写的根部 README 骨架并说明其与强 UI 工作台的边界。
---

# 风格 E：极简硬核工程 / 方法论极客型（Minimalist Engineering & Spec）

## 一、风格画像与一句话气质

**「零多余修饰、零视觉废话，用最克制的文字、最直接的命令、最清晰的架构/目录结构赢得工程师尊重。」**

这是开源基础设施、CLI、框架与方法论仓库的正统写法。它靠的是**信息纯度、锋利主张与坦诚的边界声明**——绝不硬凑没必要的截图或花哨 Banner，让开发者扫一眼就觉得「作者懂行、不忽悠」。

## 二、外部真实标杆拆解

- **`deepseek-ai/deepseek-harness`**（DSH 上游自身）：
  - 首行 `English | 中文` 简洁互切，无夸张大图，开篇直接给出架构定位与文档链接；
  - 醒目的成熟度/安全提醒，两段极简命令（运行与源码构建）；
  - 清楚列出社区渠道、`dsh-plugin` Topic、开发文档与 MIT License。
- **`code-yeongyu/oh-my-opencode`**：
  - 几乎不依赖 UI 截图，用紧凑徽章、锋利主张与多代理编排流图代替视觉装饰。
- **`obra/superpowers`**：
  - 零多余徽章与凑数截图，极短定位句 + 目录树分解 + 接入指南。
- **`anomalyco/opencode`**：
  - 多语言切换横条 + 多包管理器安装矩阵 + 内建模式对比表 + 环境变量配置表。

## 三、视觉、品牌与结构配方

- **Logo / Hero**：纯文字 H1（或极克制的纯几何小徽标），不铺占满首屏的大 Banner。
- **徽章**：极简（0–3 枚，如 License、CI、版本）。
- **双语**：首行 `English | 中文`。
- **视觉元素**：用 ASCII / Mermaid 架构图、目录树、模式/命令矩阵表承载信息密度，不硬凑 GUI 截图。
- **安装与开发**：通常合并或紧邻，面向工程师读者。

## 四、可直接仿写的根部 README 结构骨架（Blueprint）

````markdown
# project-name

English | [中文]({{readme_zh}})

A short, exact one-sentence technical definition (what it is, what runtime it plugs into, and what invariant it guarantees).

## Status / Notice

Explicit maturity statement (compatibility range / limits).

## Install

```sh
dsh plugin --profile <name> add <package-or-tarball>
```

## Architecture

```text
DSH host
  ├── pack/          # presets, skills, CLI, host hooks, client UI
  └── workspace/     # user-owned runs/case-<slug>/
```

## Modes Matrix

| Mode | Roster / Gates | Purpose |
|---|---|---|
| `quick_review` | ... | ... |
| `stress_test` | ... | ... |
| `decision_review` | ... | ... |

## Documentation & License

- Architecture: `docs/README.md`
- License: [MIT]({{license}})
````

## 五、适用场景 vs 不适用场景

- **最适合**：
  - 底层 harness、SDK、CLI、纯后端/协议插件、技能方法论集合；
  - 受众 100% 是工程师与 Agent 维护者，不需要 GUI 视觉说服。
- **不适合（含对 BizSim 的判断）**：
  - BizSim 投入了大量工程精力打造 **Cases Master-Detail Hub**、**Executive Intake Desk**、**Live Expert Room** 与全宽 **Decision Studio**（敏感度龙卷风、四席光谱矩阵、交互式 `WhatIfLab`/`CashflowLab`）。若用风格 E，外部访客会完全感受不到它和普通 CLI 插件有什么区别，等于把最大的可见卖点藏起来了。

## 六、落地成本、维护开销与避坑提醒

- **落地成本**：最低。几乎零美工依赖，全靠准确技术写作。
- **维护开销**：最低。无截图腐烂问题。
- **常见坑**：
  1. **误把「内部开发便签」当成「极简工程风」**：真正的风格 E 是高度提炼、零背景也能读懂的；堆满未解释的内部报告日期、历史 rc 记录或 Bug 编号（如 `BUG-715`）只是没整理的维护便签；
  2. **缺乏一眼吸引点**：纯文字对大众与决策者的停留率天然低于带真实 UI 的门面。
