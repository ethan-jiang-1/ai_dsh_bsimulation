---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 评估本次合流方法论中哪些内容值得升格为跨仓可复用 Skill、采用何种触发形态与目录结构、哪些内容绝不应塞进 Skill，以及正式升格前的实证门槛
---

# 跨仓 Skill 升格蓝图：哪些值得做成 Skill，哪些坚决不做

> 适用范围：**跨仓泛化层（Portable · 升格蓝图）**——基于 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md)，按 Matt `writing-for-agents`（含 `SKILL-MECHANICS.md`）与 `vendor/dsh` 的 `dsh-doc` 路由样板设计后续 Skill 化方案。当前仍属调研蓝图，**尚未创建任何实装 Skill**。

---

## 1. 升格总原则：Two-loads 权衡与“合同不进 Skill”

是否把一套成熟方法做成 Skill，首先要同时过两道守则：

1. **Matt `SKILL-MECHANICS.md` 的双负载约束**：每增加一个 **Model-invoked** Skill，都会把它的 `description` 永久加进智能体每轮的 **Context load**；而 **User-invoked**（`disable-model-invocation: true`）则是**零常驻上下文税**，仅在人类显式敲命令时加载。
2. **DSH `vendor/dsh/.agents/notes/archived/process/2026-07-04-doc-tiers-and-budgets.md` 的职责边界**：**合同住文档、工作流住 Skill**；绝不能把硬规则正本藏进 `SKILL.md`，否则不触发该 Skill 的会话就看不见规则，且不同载体间立刻漂移。

因此结论很明确：**只把高频复用的“跨仓体检工作流编排”升格成 1 个极薄的 User-invoked Skill；底层写法原则、建筑标准和单仓门禁一律不抄进新 Skill，而是通过指针指向既有的 Matt 套件、`vendor/dsh` 原生 Skills 和目标仓本地文档。**

---

## 2. 升格决策矩阵：做 1 个什么 Skill，不做什么

| 类别 | 建议形态 | 原因与落位 |
|---|---|---|
| **跨仓双智能体渐进披露体检编排**（建议命名如 `dsh-plugin-context-audit`） | **升格为 1 个 User-invoked Skill**（`disable-model-invocation: true`） | **零常驻 Context load**；专门解决跨仓每次从头做“双智能体分面盘点 + Goodhart 压行识别 + Matt×DSH 路由分派 + 4 槽填表”时步骤繁琐的问题 |
| **四维体量 / 行密度 / Git 热点扫描器** | **沉成确定性只读脚本**（不写进 Skill 散文） | 算文件行数、`Bytes/Line`、`>160ch`、`git log` 热点和归档足迹是纯粹确定性计算；写成脚本 5 秒出表，避免智能体每次现场拼临时扫描命令 |
| **文档/提示词编写力学** | **绝不新建 Skill** | 已有 Matt `writing-for-agents` 与 `vendor/dsh/.agents/skills/dsh-doc-writing/SKILL.md`、`dsh-prose-standard`、`dsh-trim-cot-leakage`、`agent-experience`，直接路由引用即可 |
| **代码深模块重构与减法精简** | **绝不新建 Skill** | 已有 Matt `improve-codebase-architecture`、`codebase-design` 与 `vendor/dsh/.agents/skills/dsh-find-simplifications/SKILL.md` |
| **单仓预算数字、门禁名与变更流** | **绝不写进跨仓 Skill** | 属于目标仓自己的 `AGENTS.md`、`docs/` 与 `checks/`；跨仓 Skill 只留 4 个空白槽位让当前仓自行对接 |

---

## 3. 候选 Skill 的推荐骨架（对齐 `dsh-doc` 41 行样板）

参考 `vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/SKILL.md`（41 行主干 + 完整 `references/` 路由表 + 显式禁止目录枚举）与 Matt `SKILL-MECHANICS.md`，推荐骨架如下：

```text
<skills-root>/dsh-plugin-context-audit/
  SKILL.md                          ← 40–60 行主干（disable-model-invocation: true）：
                                      ① 只读边界与排除目录（排除 vendor/node_modules/runtime/归档）
                                      ② 调用确定性四维扫描脚本
                                      ③ 按完整 references 路由表按需读取（禁止枚举目录）
                                      ④ 强制输出：4 槽填表 + 拆/留对照 + 下游 Skill 建议（含 Evaluate total work 校核）
  references/
    four-dim-audit.md               ← 四维盘点指标定义、CJK token 粗估公式与 Goodhart 压行判据
    matt-dsh-routing.md             ← Matt × vendor/dsh 分面路由矩阵 + 宿主 6 大原语复用核查表
    adapter-slots-template.md       ← 目标仓 4 个本地槽位（Slot 1–4）填表模板与常见治理形态对照（OpenSpec vs notes/）
    anti-patterns.md                ← 六大跨仓反模式与「真该治 vs 别乱拆」校准例
```

### 这个骨架为什么比“写一篇 400 行大 Skill”更好

1. **它本身就是渐进披露的示范**：主 `SKILL.md` 只有 40–60 行，而且设了 `disable-model-invocation: true`——平时不占任何会话 1 个字节；触发时也只按当前需要跳进对应 `references/` 文件。
2. **只做“路由与填表”，不做“第二份教材”**：如果检测到目标是文档问题，就明确提示挂载 `writing-for-agents` + `dsh-doc-writing`；如果是测试/门禁巨石，就明确提示先跑 `dsh-find-simplifications` 再由人启动 `/improve-codebase-architecture`（并点名巨石路径）。
3. **自带未安装兜底**：`references/matt-dsh-routing.md` 内保留最小化无外部 Skill 降级清单，即使接手的智能体环境没有 Matt 套件或某个 DSH Skill，也能把诊断做完。

---

## 4. 落位选择：放本机全局目录，不复制进业务仓

- **跨仓共享 Skill**：落维护者本机全局目录（如 `~/.agents/skills/` 或 `~/.gemini/config/skills/`），与 Matt 套件平级；不把同一份方法 Skill 拷贝进每一个 DSH 插件仓里各自漂移。
- **仓内只读采集脚本**：若某个仓库需要持续观测（例如监控测试巨石膨胀或归档计数），只在那个仓库自己的只读观测目录（如 `probes/`）保留一份极小的采集脚本即可。

---

## 5. 正式升格前的 3 条实证门槛（防止过早抽象）

在调研结果直接写进全局 Skill 前，必须先过这 3 道硬验证：

1. **双仓实跑门槛**：至少在 **2 个治理风格不同的 DSH 插件仓**（例如一个采用 `openspec/` 体系的仓，和一个采用 `notes/` ADR 体系的仓）用 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 跑通“四维体检 → 填 4 槽 → 落地 1 个 P0/P1 切片”，验证哪些环节真的通用、哪些其实是单仓特例。
2. **`no-ops` 与 `Evaluate total work` 实测裁剪**：依据 Matt `writing-for-agents` 的 `no-ops` 测试逐句修剪——删掉不改变模型默认行为的指令；同时依据 DSH `agent-experience` 的 `Evaluate total work`，确认触发该 Skill 后的总步数与准确率确实优于直接让智能体按手册工作。
3. **零硬编码与指针完备**：确认主 `SKILL.md` ≤ 60 行、零任何单仓专属路径硬编码、所有 `references/` 文件由路由表 1 跳覆盖，并在升格后用一轮 `/retro` 完成定稿验收。
