# 2026-11-01-workspace-as-product：产品边界从 case root 移到用户的 workspace

> 问题：BizSim 以独立 profile 启动之后，怎样把「插件全部内容在包内、产物（run bundle）在用户 workspace 内」写成可实现、可验收的契约——目录、启动解析、会话绑定、数据归属、迁移、发行面分别由谁拥有？
> 消费者：[2026-11-01-workspace-placement](../../_archive/issues/2026-11-01-workspace-placement.md)、[2026-11-01-workspace-session](../../_archive/issues/2026-11-01-workspace-session.md)、[2026-11-01-workspace-launch](../../_archive/issues/2026-11-01-workspace-launch.md)；验收方 [2026-10-29-bizsim-product-journey](../../issues/2026-10-29-bizsim-product-journey.md)（它的 L4 基线由本程序的 P4/P5 改写）
> 产出的卡：上述三张 issue（其中 `workspace-placement` 是 protected，需 D89 授权后才能开 change）
> 归档：—（未归档）

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [workspace-model.md](workspace-model.md) | 主分析：约束、目标模型（目录 / 解析链 / 会话绑定 / 写入规则）、术语、数据卡、迁移、契约切分 | 2026-11-01 |
| [dsh-mechanisms.md](dsh-mechanisms.md) | DSH 机制证据：sandbox 写根、working directory、指令注入链、`agent/created`、Workspace registry、directory picker、首用 workspace；含证据分级与未验证项 | 2026-11-01 |
| [repo-inventory.md](repo-inventory.md) | 仓库影响面清点：代码 / 契约 / 文档 / `_dist` / 测试 / 探针，逐层计数与逐文件清单 | 2026-11-01 |
| [binding-seam.md](binding-seam.md) | 绑定缝的宿主源码证据：`ctx.agents.get` → `workingDirectory.set` 调用链、失败模式、探针断言清单 | 2026-11-01 |
| [cli-contract.md](cli-contract.md) | CLI 契约：目录分类器、解析表、创建/adopt/归档规则、`setup.json` 兼容、`bsim start` 进程模型、测试策略 | 2026-11-01 |
| [landing-plan.md](landing-plan.md) | 落地计划：P0 探针 → 六个 change 的顺序、门、发布点、止损选项 | 2026-11-01 |
| [2026-11-01-p0-probe-evidence.md](2026-11-01-p0-probe-evidence.md) | **P0 实跑结果**：绑定、注入、工具 cwd、双手册共存；写边界受本机沙箱限制 | 2026-11-01 |
| [decision-register.md](decision-register.md) | 待人工拍板项 DR-1..DR-10（选项、推荐、影响、谁定） | 2026-11-01 |

## 执行状态（2026-11-01 收尾）

| change | 状态 | 主要证据 |
|---|---|---|
| `workspace-placement` | 归档 | 解析表 8/8、read-path + runs 19/19、setup 40、doctor 23 |
| `workspace-creation` | 归档 | init 4/4、setup `--create`、new-case 9/9 |
| `workspace-lifecycle` | 归档 | archive + runs 19/19（词汇对齐，无行为变化） |
| `workspace-session` | 归档 | host-workspace 8/8、session-link 4/4、cockpit 38/38、P0 探针 |
| `workspace-launch` | 归档（卡 3 已结） | start 3/3、setup-data 15/15、doc-contract 15/15、0.2.0 手册 |
| `workspace-entry` | 归档（卡 2 已结） | D88 契约 5/5、client 18/18、cockpit 48/48；真实路由探针与页面探针未跑（见 Deviation Register） |

- 版本：**0.2.0**（pack + root），`_dist/安装手册.md` 已按新模型重写并由 `pnpm export-dist` 生成。
- 全量：`pnpm test` 791 pass / 0 fail（连续两次）；`pnpm verify` 13 gates；13/13 spec strict。
- 已知未验证：沙箱写围栏（本机无后端）、`CURRENT.md` 的组合层注入（preset 级已有测试）、页面级 onboarding。
- 三张卡均已结（placement、session、launch）。旅程卡的 L4 基线已改，真人那一遍仍未跑。

**下一棒从这里接**：`workspace-entry` 的三处客户端锚点写在它的 `tasks.md`（Cases :1660-1790、投影 :642/:746/:909、`createNewCase` :1811 原样转发），先写测试再接线。

> **2026-11-01 修正**：本程序的**数据面结论继续有效**（run 落 `<workspace>/runs/case-<slug>/`、
> `setup.json` schema 2 加可选 `workspace`、`bsim adopt` 只读旧根）。但把这一轮命名为
> “workspace as product” 是框架错位：产品是插件 + 它自己的启动 profile，workspace 只是产品工作的
> 用户项目。会话身份、启动桥、证据门与安装面的修正见
> [plugin-as-product](../2026-11-01-plugin-as-product/README.md)。本页保留为数据面阶段记录，
> 不再作为当前模型入口。

## 一句话

**profile 是启动组合，workspace 是用户的项目，`<workspace>/runs/` 是产品唯一创建的数据面，run bundle 是其中一个问题的一份产物。** 插件内容不出包；产物不出 workspace；两者之间的桥是「启动时解析 workspace、会话里把工作目录绑到 run bundle」。

## 证据边界

本轮只做静态核验：DSH `vendor/dsh` 的 `docs/subsystems/*`、`agent-instructions` / `working-directory` / `workspace` / `session-controller` 的源码，FAQ 26 的原文页，以及本仓的 specs / 测试 / 生成器。**没有启动 DSH、没有跑模型、没有改代码。** 但宿主的机制测试**实际跑过**：`working-directory` 22 项、`agent-instructions` 182 项全绿（2026-11-01），所以机制层有 T；组合层（我们的 profile + 我们的 binder）仍待 [landing-plan](landing-plan.md) P0 的一次运行。详见 [dsh-mechanisms.md](dsh-mechanisms.md) §4。
