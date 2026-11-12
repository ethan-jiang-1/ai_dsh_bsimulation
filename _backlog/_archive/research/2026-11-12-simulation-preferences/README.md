---
status: 已定性
opened: 2026-11-12
review: user
reviewed: 2026-11-13
reviewer: human:bowhead
review_note: 结论已由 2026-11-12/13 的落地与 live H0→建案→绑定证据确认。
---

# 推演偏好与做法：启动期的声明、默认与消费者

> 问题：商业推演启动时，哪些「偏好」和「做法」值得被声明？每个的取值、默认、载体、消费者是什么，
> v1 最小集合是哪几个？
> 消费者：仓库 owner（2026-11-12 直接点名研究）
> 产出的卡：[2026-11-12-run-settings](../../issues/2026-11-12-run-settings.md)（已结）
> 结论：v1 落成三处——frame 的 `## Run posture`（schema 11）、H0 后建案 + `start` 技能、右栏「推演设置」页（档位 自动/快/中速/慢/自定义 + 证据/交付，zh + en，无语言选择）。不做活覆盖、不做跨案例 profile、方法目录后置。live 证据：设置页 zh/en；`case-east-china-dc` 的 H0 建案与 session 绑定（`cwdMismatch: false`）。
> 归档：2026-11-13

## 读法

这题起于 company 仓的一张启动设置卡
（`company/_backlog/issues/2026-11-12-startup-settings-landing.md`，外部仓）。它的机制不能照搬，
但它的**问题**成立：BizSim 每个 case 起来时，「怎么推」的东西大部分靠模型问和猜。

建议按顺序读：

1. [现状盘点](2026-11-12-startup-inventory.md) — 今天有什么、缺什么（三缺一错位）。
2. [偏好判据](2026-11-12-preference-test.md) — 什么可以是偏好、什么不是（四分类、三判据、六轴）。
3. [方法族](2026-11-12-method-families.md) — 「多种做法」到底有哪几种、各换掉什么。
4. [载体与作用域](2026-11-12-carriers-and-scope.md) — 住哪、什么时候冻结、谁能改、S1/S2/S3。
5. [与 company 对照](2026-11-12-company-comparison.md) — 外部证据：取什么、不取什么。

时间紧时读[现状盘点](2026-11-12-startup-inventory.md) §0 与[载体篇](2026-11-12-carriers-and-scope.md) §0/§5。

## 暂定结论（待拍板，不是合同）

1. **对象不是「设置面板」，是「启动声明」。** 要补的是三样：目录（有哪些偏好/做法）、默认
   （不再每个 case 从零手写）、消费者（声明了有人读）。今天 BizSim 只有 `run_type` 与 `language`
   走完了「声明 → state → 注入」全链。
2. **先定判据，再定字段。** 偏好 = 合法的自由度：多种做法都成立、选择改变结论、人比模型有资格定。
   不变量（不做预测、不补数、人做决定）永远不做旋钮；案例事实（问题、约束、owner、案例特有取舍）
   禁止默认；风格（措辞、长度）不值得设。
3. **风险姿态不是口味。** 它是从「不可逆性 + 下行集中度」推出来的案例结论。跨案例只保留**倾向**
   （平局往哪落）和**程序**（保守档必须给 downside 与翻面触发），不保留值本身。
4. **方法族要定义，但 v1 不让人选。** 六族（承保财务 / 战略定位 / 运营可行 / 决策分析 / 尽调证伪 /
   情景规划）各换掉驱动树、证据最低集、镜头和 brief 重心；由模型在 H0 **推导后声明**，人确认。
   目录化（内容包）后置，等同一族被第二个真实 case 复用。
5. **载体是 frame，不是新文件。** 在 `frame/GOAL.md` 加一张 `## Run posture` 表（`field/value/source/note`），
   `source: derived` 必须写理由；gate 只查在场与枚举。**只做 S1a（H0 声明）；S1b（创建预填）不做。**
6. **必须冻结，不能活覆盖。** BizSim 的 case 可 `export/import`，「同一 case 同一程序」是 D77；
   预填（若做）发生在创建时，冻结发生在 H0，运行期不回看默认。改口径只能在 H0 前/中，
   framed 之后没有回退路径。
7. **三件不取 company 的：** 活覆盖、自持 modal/右栏编辑、profile 作用域。
8. **命名先别定。** `口径` 被单位/时间占用，`姿态` 被风险占用，`profile` 在退役名单里；
   落地前先在 `CONTEXT.md` 注册一个词，否则 `terms` gate 会在最后拦下。
9. **设置是右栏的一页，不是弹窗。** BP / 方案是对话输入，不进设置。输入框旁的「设置」按钮
   打开右栏「推演设置」页：档位（自动 / 快 / 中速 / 慢 / 自定义）、更多（证据、交付）。
   语言不单独选，跟随界面（中文界面 → 中文简报）。H0 仍在对话里把「自动」解成具体档位并复述；
   确认后才创建案件。**界面文案一律 zh + en 同一套键**（见[输入控件合同](2026-11-12-input-contract.md) §8）。
   草图：[v6 全流程](2026-11-12-flow-v6.svg)（现行）、[v5](2026-11-12-flow-v5.svg)（档位是浮层，已否）、
   [v4](2026-11-12-flow-v4.svg)（BP 在表单里，已否）。v1/v2/v3 是更早的迭代。
10. **所有输入框三层：智能默认 + 选项 + 自由输入。** 自定义是意图，映射到合法值并复述；
    存储值永远在枚举内。合同见 [输入控件合同](2026-11-12-input-contract.md)。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-12-startup-inventory.md](2026-11-12-startup-inventory.md) | 启动期变量盘点：载体、消费者、三处断点、真实 case 证据、`DP-*` 混装 | 2026-11-12 |
| [2026-11-12-preference-test.md](2026-11-12-preference-test.md) | 定义：四分类、三判据、六轴；纠正「风险姿态是口味」与「自动 = 不约束」 | 2026-11-12 |
| [2026-11-12-method-families.md](2026-11-12-method-families.md) | 六族方法：各换掉什么、证据最低集、镜头、brief 重心、与 run_type 正交 | 2026-11-12 |
| [2026-11-12-carriers-and-scope.md](2026-11-12-carriers-and-scope.md) | 六条硬约束、载体比较、冻结 vs 活覆盖、S1/S2/S3、S1 草案与验收 | 2026-11-12 |
| [2026-11-12-company-comparison.md](2026-11-12-company-comparison.md) | 与 company 启动设置逐项对照：可迁移、不可迁移、BizSim 更强的存量 | 2026-11-12 |
| [2026-11-12-flow-v6.svg](2026-11-12-flow-v6.svg) | **现行全流程草图**：输入框「设置」→ 右栏「推演设置」页（档位/证据/交付）→ H0 确认 → 简报 | 2026-11-12 |
| [2026-11-12-flow-v5.svg](2026-11-12-flow-v5.svg) | 上一版（已否）：档位是输入框上的浮层下拉，不是右栏一页 | 2026-11-12 |
| [2026-11-12-flow-v4.svg](2026-11-12-flow-v4.svg) | 上一版（已否）：BP 还在表单里，档位固定 | 2026-11-12 |
| [2026-11-12-input-contract.md](2026-11-12-input-contract.md) | 输入控件合同：智能默认 + 选项 + 自由输入；custom 的映射语义与验收 | 2026-11-12 |
| [2026-11-12-new-case-v3.svg](2026-11-12-new-case-v3.svg) | 档位细节：新建表单三档位 + 两个可选开关；H0 只确认 | 2026-11-12 |
| [2026-11-12-h0-card-v2.svg](2026-11-12-h0-card-v2.svg) | 中间稿（已否）：只剩确认，没有灵活度 | 2026-11-12 |
| [2026-11-12-h0-card.svg](2026-11-12-h0-card.svg) | v1 草图（已否）：框定塞进卡里、三个按钮，仍是选择题 | 2026-11-12 |

## 边界

- **不是实施授权。** 本线程只解释与准备；落地要么出 issue，要么由用户直接指派走 OpenSpec。
- **没有改任何代码、spec、preset、profile。** 没有跑 `pnpm test`；跑过 `pnpm verify:fast`
  （15 gates PASS，只有归档文件的既有 session-id 警告）与 `pnpm openspec:check`（PASS）。
  [现状盘点](2026-11-12-startup-inventory.md) §5 的 case 数据来自本机 `runs/`（gitignored dev 数据）。
- **外部证据只有 company 一个仓**，单一时间点；没有重跑它的命令。

## 落地结果

- 已落：`run-posture-contract`（frame 声明 + gate + compass）、`run-start-at-h0`
  （H0 后建案 + `session_id` 绑定 + `start` 技能）、`run-settings-surface`
  （右栏设置页 + `/bizsim/run-settings` + zh/en）。
- live：设置页 zh/en；`/private/tmp/bizsim-operator-project/runs/case-east-china-dc`
  的 H0 → 建案 → 绑定（`stress_test`、`session_id`、`workingDirectory`、`cwdMismatch: false`）。
- 后置：跨案例 profile（T-010）、方法族内容目录、旧「新建推演」表单退役
  （[2026-11-12-retire-new-case-form](../../issues/2026-11-12-retire-new-case-form.md)）。
- 未 live：自定义档位的映射、创建后不可改档、设置值保存后 H0 使用。
