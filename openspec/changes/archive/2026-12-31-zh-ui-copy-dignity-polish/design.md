# Design

## Context

- Plane: deterministic software plane（驾驶舱中文 UI 词典、预置示例展示文案、文案规范文档与契约测试）。
- Checked rejected: R-037, R-038, R-039, R-040, R-041, R-042, R-043, R-044, R-045, R-046（重点遵守 R-042：所有面向用户文案留在双语词典中保持 1:1 键对等，零中文硬编码到组件）。

## Goals / Non-Goals

- Goals:
  1. 清零全量中文 UI 词典中的商业忌讳词与生死/暴力隐喻（`验尸`、`解剖`、`死穴`、`杀伤`、`最致命`、`活下来`、`翻车`、`吞钱`）。
  2. 消除自媒体/江湖/挑衅口语（`闯过`、`硬核`、`端上`、`拍脑袋`、`脑补`、`侃侃而谈`、`锁底牌`、`糊涂账`、`挂黄牌`、`专门拆台`、`挑刺`、`挑衅`、`不和稀泥`、`折中废话`、`落锤`、`家底`、`人话公式`、`贴 BP`、`读不了`、`被生产出来`、`未跑`）。
  3. 软化面向业务读者的研发黑话（`真实产出工件`、`上下文隔离`、`回灌引擎施压`、`只读不写盘`、`量纲`、`探索型新业务`、`重跑血缘`、`确定性算账`）。
  4. 将禁用正则扩展至全量 `ZH` 词典并写入 `docs/architecture/cockpit-copy.md` Rule 12。
- Non-Goals:
  - 不新增/删除词典键，保持 `zh`/`en` 键集合完全一致。
  - 不改动 Rule 10 过程七词（`完成 / 进行中 / 返工 / 阻塞 / 待走 / 未走 / 不适用`）。
  - 不改动 `vendor/dsh/` 与任何运行时逻辑。

## Decisions

1. **第 3 关中文定位**：统一采用「独立反方压力审查」（`guide.gate.3.title`）与「独立反方压力审查（与主对话独立隔离）」（`guide.art.redTeamKicker`），精准保留独立隔离 + 压力验真语义，同时消除商业忌讳。
2. **全量 `ZH` 词典禁词门禁**：将 `tests/contracts/cockpit-intake-concierge.spec.ts` 中的禁用正则覆盖范围从仅 `hero.* / intake.* / guide.*` 扩大到整张 `ZH` 词典（包含 `ZH_INTAKE` 与 `ZH_METHODS`），覆盖商业忌讳与江湖/挑衅口语。
3. **预置示例一致性**：将 `bp-chain-expansion` 展示问题中的「450 万家底」同步改为「450 万可用资金」，不触碰任何数值、公式、ID 或 `state.json` 字段，确保 `specimen.spec.ts` 全 14 项内容/协议门禁保持绿灯。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | 仅润色 `案件无法读取` / `提交 BP` 文案，布局与交互不变 | 仅润色 `评估结论文件无法读取`、`推演轮次`、`程序确定性测算` 文案，布局不变 | 仅净化 `studio.causal.*`、`studio.whatIfStressLabel` 与 5 关引导页文案，滑块/压力测试/账本交互不变 | 仅润色 `查看这份结论的推导过程`、`未执行`，保留 Rule 10 七词 | 无改动，保持零草稿污染与原生 composer |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| DSH client dictionary registry (`apply` -> `dictionaries`) | `packages/bizsim-pack/src/client/contract/dictionaries-{zh,en}*.ts` | `zh`/`en` 键集合严格 1:1，组件全部通过 `t(...)` / `tr(...)` 读取 |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection（未改动错误路径代码，保持既有单测覆盖）
- [x] Rapid double-click / race concurrency guarded（未改动异步/点击处理代码）
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap（文案更精炼简短，并在全客户端装配测试与 3132 页面验证）
- [x] Keyboard Enter / Escape focus retention verified（由 `dsh-whole-client-assembly.vitest.ts` 保持验证）

## Alternatives

- 仅替换「验尸」一词、保留其余江湖口语（`死穴`/`拆台`/`挑刺`/`翻车`/`吞钱`/`和稀泥`）：被否决——商业决策者点开引导页或沙盘仍会连续遇到轻佻/不吉利措辞，违背 Rule 12。
- Promote to openspec/rejected/: no (local copy-hygiene standard enforced by docs/architecture/cockpit-copy.md Rule 12 and cockpit-intake-concierge.spec.ts rather than an architectural route)

## Risks / Trade-offs

- 既有测试中直接断言旧文案子串（`拆依据`、`贴 BP`、`事前验尸`）会随净化同步更新为新文案断言，并在 `cockpit-intake-concierge.spec.ts` 新增全量 `ZH` 禁词门禁，净防护强度提升。

## Migration Plan

none
