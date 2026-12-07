---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 评估本次合流方法论中哪些内容值得升格为跨仓可复用 Skill、采用何种触发形态与目录结构、哪些内容绝不应塞进 Skill，以及正式升格前的实证门槛
---

# 跨仓 Skill 升格蓝图：哪些值得做成 Skill，哪些坚决不做

> **适用范围**：跨仓泛化层（Portable · 升格蓝图），基于 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md)，按 Matt `writing-for-agents`（含 `SKILL-MECHANICS.md`）与 `vendor/dsh` 的 `dsh-doc` 路由样板设计后续 Skill 化方案。当前仍属调研蓝图，**尚未创建任何实装 Skill**。

---

## 1. 升格总原则：Two-loads 权衡与“合同不进 Skill”

把成熟方法升格为 Skill 前，必须同时过两道硬守则：

1. **Matt `SKILL-MECHANICS.md` 的双负载约束**：每增加一个 **Model-invoked** Skill，其 `description` 就会永久进入每轮请求的 **Context load**；而 **User-invoked**（`disable-model-invocation: true`）则是**零常驻上下文税**，仅由人类显式触发（且 `description` 缩成面向人类的一句话摘要，去掉模型触发分支表）。
2. **DSH `vendor/dsh/.agents/notes/archived/process/2026-07-04-doc-tiers-and-budgets.md` 的职责边界**：**合同住文档、工作流住 Skill**；绝不能把硬规则正本藏进 `SKILL.md`，否则未触发该 Skill 的会话看不见规则，且载体间必然漂移。

**结论**：只把高频复用的“跨仓四维体检与路由编排”升格为 **1 个极薄的 User-invoked Skill**（内置零依赖只读扫描脚本）；底层写作力学、深模块设计与单仓门禁不抄进新 Skill，一律通过指针路由到已有工具箱与目标仓本地文档。

---

## 2. 升格决策矩阵：做什么 vs 坚决不做什么

| 类别 | 建议形态 | 原因与落位 |
|---|---|---|
| **跨仓双智能体体检编排**（建议命名如 `dsh-plugin-context-audit`） | **升格为 1 个 User-invoked Skill**（`disable-model-invocation: true`） | 零常驻 Context load；固化“发现已有探针 → 跑四维扫描 → 识别压行与汇流根因 → 填 4 槽 → 分派 Matt×DSH 下游 Skill”的标准编排 |
| **便携四维扫描器**（`<skill-dir>/scripts/scan-surfaces.mjs`） | **随 Skill 附带零第三方依赖的纯 Node 只读脚本** | 统计文件行数/字节、`Bytes/Line`、`>160ch`（区分代码与内联字符串）、`git log` 热点税和归档足迹是确定性计算；避免智能体每次手拼临时命令 |
| **文档/提示词编写力学** | **绝不新建 Skill** | 已有 Matt `writing-for-agents` 与 `vendor/dsh` 的 `dsh-doc-writing`、`dsh-prose-standard`、`dsh-trim-cot-leakage`、`agent-experience`，直接路由引用 |
| **代码深模块重构与减法精简** | **绝不新建 Skill** | 已有 Matt `improve-codebase-architecture`、`codebase-design` 与 `vendor/dsh` 的 `dsh-find-simplifications` |
| **单仓预算数字、门禁名与变更流** | **绝不写进跨仓 Skill** | 属于目标仓自身的 `AGENTS.md`、`docs/` 与 `checks/`；跨仓 Skill 只保留 Slot 1–4 空白模板供当前仓现查填入 |

---

## 3. 候选 Skill 的推荐骨架（对齐 `dsh-doc` 41 行样板）

对齐 `vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/SKILL.md`（41 行主路由 + 完整 `references/` 映射 + 显式禁止目录枚举）与 Matt `SKILL-MECHANICS.md`，推荐目录结构如下：

```text
<skills-root>/dsh-plugin-context-audit/
  SKILL.md                          ← 40–60 行主干（disable-model-invocation: true，
                                      description 为一行人类摘要）：
                                      ① 只读边界、排除目录与目标仓既有观测探针发现
                                      ② 运行 scripts/scan-surfaces.mjs 产出四维基线
                                      ③ 按完整 references 路由表按需读取（禁止枚举目录）
                                      ④ 强制输出：4 槽填表 + 活跃热点优先拆/留单 + 下游 Skill 建议
  scripts/
    scan-surfaces.mjs               ← 零第三方依赖只读 Node 采集器（体量/密度/热点税/归档足迹）
  references/
    four-dim-audit.md               ← 四维指标口径、生成物豁免与 Goodhart 压行（代码 vs 内联字符串）判据
    matt-dsh-routing.md             ← Matt × vendor/dsh 分面路由矩阵、无安装兜底与宿主原语核查表
    adapter-slots-template.md       ← Slot 1–4 填表模板与常见治理形态对照（openspec/ vs notes/）
    anti-patterns.md                ← 六大跨仓反模式与「真该治 vs 别乱拆」校准例
```

### 这个骨架的三个设计要点

1. **自身即渐进披露示范**：`disable-model-invocation: true` 保证平时零字节常驻；触发时主 `SKILL.md` 仅 40–60 行，按当前问题跳入对应 `references/`，不整包吞下。
2. **脚本自带便携、与仓内探针互补**：`<skill-dir>/scripts/scan-surfaces.mjs` 保证任意 DSH 仓开箱可扫；若目标仓已自带专门观测探针（例如模型常驻面与 KV-cache 审计），`SKILL.md` 第 ① 步要求直接复用其输出而非重算。
3. **只做路由与填表，自带降级兜底**：`references/matt-dsh-routing.md` 保留最小化无外部 Skill 降级清单，环境缺少 Matt 套件或某个 DSH Skill 时仍可完成诊断。

---

## 4. 落位分工：全局共享 Skill vs 仓内持续观测探针

- **跨仓共享 Skill（含通用扫描器）**：落维护者本机全局目录（`~/.agents/skills/` 或 `~/.gemini/config/skills/`），与 Matt 套件平级；不往每个 DSH 插件仓里拷贝副本以免漂移。
- **仓内持续观测探针**：仅当某个具体仓库需要把 Consumer A 热点税或归档阈值纳入长期自检（`probes/`）时，在该仓保留聚焦本仓口径的轻量只读探针，并与既有运行时探针分工互补。

---

## 5. 正式升格前的 3 条实证门槛（防止过早抽象）

在把调研蓝图实装为全局 Skill 之前，必须先通过以下 3 条验证：

1. **双仓实跑门槛**：至少在 **2 个治理风格不同的 DSH 插件仓**（例如一个采用 `openspec/` 四象限体系的仓，和一个采用 `docs/` + `notes/` ADR 体系的仓）用 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 跑通“四维体检 → 填 4 槽 → 落地 1 个 P0/P1 切片”，区分真通用与单仓特例。
2. **`no-ops` 与 `Evaluate total work` 实测裁剪**：按 Matt `writing-for-agents` 的 `no-ops` 测试逐句删除不改变默认行为的废话；按 DSH `agent-experience` 的 `Evaluate total work`，实测触发该 Skill 后的总步数与诊断准确率确实优于无 Skill 基线。
3. **零硬编码与指针完备**：确认主 `SKILL.md` ≤ 60 行、`description` 为单行人类摘要、零任何单仓专属路径硬编码、`<skill-dir>/scripts/scan-surfaces.mjs` 零第三方依赖、所有 `references/` 由路由表 1 跳覆盖，并在升格后用一轮 `/retro` 定稿验收。
