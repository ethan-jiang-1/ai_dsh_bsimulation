---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: v2 schema: observable claim + collected proof; the applied state is the predicate
---

# Issue: 把"完成"写进 schema：可观察断言、真入口证据、先红检查

> 立卡：2026-11-13 ｜ 类型：Task
>
> **结论/去向**：规则不写在散文里，写进 `openspec/schemas/bizsim/templates/`
> 的空格里——因为空格在动手之前就要求回答，而散文读过去就忘。1 个 change。

## 问题与期望结果

**问题。** 2026-11-13 的复盘发现：22 个 bug 涌现在一个"已验收归档"的波次里，而
归档记录自己写着"这条验收没有跑"。根因不是测试少，是**"完成"被定义成了"检查表
绿了"**——文件齐、字段满、覆盖率 97%，但没有人在真入口合过一次闸。

现有 `openspec` schema 问的是"proposal 有没有这几节 / Delivery Record 有没有这几
行"，不问"用户在哪个入口看到什么、你拿什么看见、弄坏了谁会红"。所以 schema 本身
在奖励形式主义。

**期望结果。** 任何一个 **schema v2** 的 change：

1. proposal 必须写出可观察断言（入口 / 看到 / 反例），缺一条不能 apply；
2. Delivery Record 必须写出证据坐标（命令 + 截图/会话 id）与先红检查（弄坏哪一行、
   哪个检查会红）；
3. 归档门拒绝空值、占位符与"写在测试文件里的伪入口"；
4. 已有 change 与 159 个归档不回溯重判（用 `schema_rev: 2` 切档）。

## 当前情况

- 三个刚归档的 change 都是手工做到这三点的（可参考
  [_archive/changes/2026-11-13-real-entry-evidence](../../openspec/changes/archive/2026-11-13-real-entry-evidence/proposal.md)），
  但**没有任何模板字段要求下一个 change 也这么做**。
- `checkChangeShape` 只校验 `PROPOSAL_SECTIONS` 的存在与 `DELIVERY_FIELDS` 的非空；
  见 [openspec.mjs](../../checks/gates/openspec.mjs) 的 `DELIVERY_FIELDS`。
- README 面向用户，不放流程规则；`AGENTS.md` 是路由表，只加半句；真正的位置是
  模板 + 门禁 + `openspec/AGENTS.md` 的四行表 + `CHARTER.md` 的一条不变式。

## 未决问题

- **实验结论（2026-11-13）**：v1/v2 模板的 fresh-agent 对照实验
  （[记录](../research/2026-11-13-why-bugs-escape/2026-11-13-schema-experiment.md)）
  显示三件事：
  1. 两组都诚实申报未验证——**诚实不是 schema 换来的**，生产里缺的是"有人问"与"有
     东西挡"；
  2. v1 的 `实际跑了什么: 无` 能过现有门禁，所以"什么都没跑"和"完成"在门禁眼里同价；
  3. v2 的 `证据坐标: Not collected` 同样能过——**"非空"不是判据**，必须判"已采集"。
- 因此本卡的验收加一条：**applied（任务全 `[x]`）状态下，`证据坐标`/`先红检查` 以
  `not collected|未采集|planned|not run` 开头即判红**；任务未完成时允许该状态。
- **开放问题（未决）**：两组的 agent 都自行发明了产品取舍（计数为 0 时显示什么、什么
  算 open），并写在对话的 GUESSES 里——proposal 没有"待确认"的位置，这些假设不会被
  任何读者看到。是否加一个 `## 待确认` 空格？本卡默认**不加**，留作下一张卡。
- 一个取舍已定：用 `schema_rev: 2` 切档，而不是按日期或全量回溯——后者会一夜之间把
  别人的在飞 change 判红。
- `_backlog` bug 卡的"先红检查"**不含**在本卡（会让在飞的 P1 卡立刻红），留给下一张。

## 下一步

```sh
pnpm openspec:new observable-done --issue 2026-11-13-observable-done --no-spec
```

## 方案与取舍

**S1（采用）· schema 切档 + 模板空格 + 门禁。**

- `templates/proposal.md`：新增 `## 可观察断言`（入口 / 看到 / 反例）。
- `templates/tasks.md`：新增固定的"Sighting"任务组 + Delivery Record 两字段。
- `checks/openspec/new-change.mjs`：新建的 change 写 `schema_rev: 2`。
- `checkChangeShape`：rev 2 才校验新字段；v1 与归档不动。
- `openspec/AGENTS.md` 一张四行阶段表；`CHARTER.md` 一条不变式；`AGENTS.md` 半句。

**S0 · 只在文档里写"要真实入口证据"。** 否决：上一轮已经写过
（[evaluation.md](../../docs/evaluation.md) 证据类别那节），下一个 change 照样可以不填；
文档不是空格。

**S2 · 全量回溯，把所有 change 都升级。** 否决：会立刻判红在飞的 change 与历史，
而且历史不可重写。

**S3 · 加"必须跑模型轮"的硬性要求。** 否决：贵、慢、必然被伪造；按接缝分级才可持续
（`ui`/`skill` 真入口，`lib` 性质测试，`distribution` 真安装）。

**关键取舍：** 规则要少（5 个新空格）、要机械、要能红；不加第四条文档。

## 验收标准

1. 用新版 `openspec:new` 建的 change 缺 `## 可观察断言` → `openspec:check` FAIL 并点名；
2. `可观察断言.入口` 为空或写成占位符 → FAIL；
3. rev 2 的 Delivery Record 缺 `证据坐标` / `先红检查` → FAIL；
4. **applied 状态（任务全 `[x]`）下，`证据坐标` / `先红检查` / `实际跑了什么` 以
   `not collected`、`未采集`、`planned`、`not run`、`无`、`none` 开头 → FAIL**（实验
   发现的漏洞：只判"非空"会被 "Not collected" 满足）；任务未完成时允许该状态；
5. 没有 `schema_rev: 2` 的旧 change → 仍然 PASS；
6. `pnpm test` / `verify:fast` / `openspec:check` 绿。

## Change map

- change_count: 1
- changes: `observable-done`
- why_this_many: 一处改动：change 的形状（模板 + 门禁 + 切档标记），owner 是
  `checks/gates/openspec.mjs` 与 schema 模板，一次 review 能读完。
- not_split_because: 模板、门禁、切档三者必须同批落地，否则新 change 会缺字段而旧
  change 会被误判；拆开没有可用的中间态。
- landing_order: `observable-done`

## 落地关联

- change: `observable-done` (archived 2026-11-13)
