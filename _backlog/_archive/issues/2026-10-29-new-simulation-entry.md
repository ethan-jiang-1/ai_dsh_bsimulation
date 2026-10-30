# Issue: 新建推演入口 — 新问题必须新建 case，而不是在旧 case 里开新会话

> 统一产品旅程研究：[`2026-10-29-bizsim-product-journey`](../../research/2026-10-29-bizsim-product-journey/README.md)。原始 `new-simulation-entry` change 已归档；本卡是已有 `/bizsim/cases/new` route 的完整性 follow-up owner，不得再开平行创建路由。Question/H0 decision semantics 归主 issue 的 `bizsim-question-checkpoints`；候选 PEV/retry 归主 issue 的 `bizsim-candidate-pev`。

> 立卡: 2026-10-29 | 状态: 已结 | 类型: Feature

> 关账（2026-10-30）：`case-entry-integrity` 已归档，前文列出的 case-entry 缺口均由其落地；
> live E2E 已补证自动挂接与 `bsim check --gate trace` PASS（research `2026-10-30-live-observations`）。
> 该 change 的 Delivery Record 仍记「12/14」与「暗色/窄屏未验」——这两项属 L4 视觉走查，
> 由 `2026-10-29-bizsim-product-journey` 承接，不当作本卡已通过。

## 问题与期望结果

归档的 `new-simulation-entry` 已实现“新建推演”入口的基本 Host/Client 路径。尚未证明的完整性边界是：提交之前有明确的 Decision Review 范围/材料/本地数据提示；同 slug 并发时失败方不能删除胜者的 case；新建 Lead session 创建后，其 `session_id` 必须通过现有 bsim linking contract 绑定到该 case，失败时给用户可执行恢复。

本 follow-up 保留 `/bizsim/cases/new` 唯一入口，不复制 state、不新增第二 route；不承载 H0/H1/H2 的业务 decision semantics。question 的 RUN persistence 和 H0-derived pending 由主 issue 的 `bizsim-question-checkpoints` change 拥有。

## 已实现基线

`new-simulation-entry` 已新增 Host `POST /bizsim/cases/new` 和 Start/Cases 创建入口；表单收 question、BP、slug、run type，成功后注册 workspace、创建并打开 Lead session。原 change 已归档，交付记录见 `openspec/changes/archive/2026-10-29-new-simulation-entry/tasks.md`。本 follow-up 仅加固此 route，不复制 route 或重做基础表单/空态。

本卡拥有唯一 case-entry integrity contract；产品定位和 run question/H0/H1/H2 mapping 由主 issue 的 `bizsim-question-checkpoints` 管理，候选 PEV/retry 由 `bizsim-candidate-pev` 管理。

## 当前未闭合的 case-entry 缺口

- 表单收集的 question 尚未由 `createCase()` 传入 `initRun()`；新 RUN 仍显示 `TBD in H0.`。Payload handoff 属于本卡，RUN persistence/H0 confirm 与 pending semantics 属于主 issue 的 `bizsim-question-checkpoints`。
- 表单当前仍显示 `quick_review|stress_test|decision_review` 类型选择，与 P-01 的首屏 Decision Review 任务不符。改为以 Decision Review 为默认首屏任务；更浅执行深度如需保留，应放在显式 advanced 控件并仍进入同一 case-create route，不创造第二入口语义。
- Host/Client 创建了 case/workspace/Lead session，但未验证用现有 `bsim session <case> --id <session>` contract 绑定 session；trace/publish 应可证明创建 session 的 cwd 属于该 case。
- `createCase()` 先做目录存在检查，随后调用会删除目标目录的 `initRun()` staging cleanup；两个并发相同 slug 时，失败者可能删除胜者已提交的 case。需用唯一 reservation/原子 create ownership，使失败方只清理自己拥有的 staging path。
- workspace registration/session creation/link failure 的用户提示、保留或补救行为尚未定义；当前 archived E2E 只证明成功创建并打开，不证明 session link。
- 原 `new-simulation-entry` 已完成 4.3 requirement/spec-trace 并归档；这张 follow-up 不重开原 change、不修改其历史 Delivery Record。

## 方案与取舍

- **同一 route 做 preflight**：提交前检查单一 Decision Review 问题、已有材料可读性/大小和 secret 声明；说明本地 case 位置、处理边界和显式删除方式。混合请求要求用户确认收窄。
- **Host 唯一写入并隔离 reservation**：并发同 slug 只能有一个 owner 获得目标创建权。每个失败请求只清理自己的临时/reservation 路径，不递归清理由其他请求可能已提交的最终目录。
- **question payload 无损交给 protocol owner**：这个 change 负责表单字段不丢失与错误呈现；RUN 持久化、H0 confirm/pending 只由 `bizsim-question-checkpoints` 定义与实现。
- **case/session 绑定先校验再记录**：Lead session 建立后通过 `bsim session` 现有接口验证 cwd 和绑定。后置步骤失败时保留唯一 case、显示准确 linked/unlinked 状态并提供在同 case 上恢复的操作；不重建目录。
- **不新增第二状态或入口**：case 目录/state.json 继续为唯一 authority；workspace 只是导航；不新增并行 POST 路由或第二答案路径。

## 实施顺序

1. 先以 keyless tests 固化 preflight、并发 slug reservation 与失败方 cleanup 的 red cases。
2. 在 Host `createCase`/route 内保证目标目录原子 ownership，并覆盖 init 失败和并发失败清理。
3. 扩展现有 Client form：默认 `decision_review`，先显示已批准边界/数据说明；保留问题内容送入唯一 create route，并区分 case create 成功与 workspace/session/link 后置状态。
4. 使用已存在的 `bsim session <case> --id <session>` 接口验证 session cwd 与 case path 后绑定；恢复操作复用该 case 与 session，不生成重复 case。
5. 运行 focused tests、`pnpm verify`、`pnpm test`、`pnpm openspec:check`；用隔离的 DSH home 做 live E2E 验证成功、失败恢复、并发与 case/session trace。

## 验收标准

- Preflight 在建 case 前显示 Decision Review 合格材料、硬拒绝边界、secret/restricted 提示、本地 case 存储与可删除说明；混合任务要求用户确认收窄，不静默截断。
- 表单提交携带 question、BP 与 `decision_review` 到唯一 Host route；question 持久化/H0 pending 的含义由 `bizsim-question-checkpoints` 决定，本 change 只负责把完整 payload 无损交接。
- 两个并发同 slug 请求最多一个成功；失败方不得删除、覆盖或改变成功方已创建的完整 case；init 中途失败只清理自己创建的 staging/reservation。
- 成功创建的 case 打开 Lead session 后，使用现有 `bsim session <case> --id <session>` 绑定；成功路径 trace gate 证明 session cwd 等于 case dir，错误的/无法验证的 session 不得绑定。
- workspace/session/link 任一后置步骤失败时，界面明确 case 是否已创建、是否已链接，并提供可执行恢复方式；不误报整个 case 创建失败，也不创建第二 case 或第二 workspace。
- keyless tests 覆盖 preflight、并发同 slug、半途失败清理、session attach 成功/拒绝与重复调用；live E2E 覆盖入口到 case/session linked，屏幕/暗色未实际走查时明确标未执行。

本卡拥有已存在的 `/bizsim/cases/new` route 完整性，不拥有 RUN question/H0 ledger semantics；后者由 product-journey issue 的 `bizsim-question-checkpoints` change 实现。

## Change map

- change_count: 1
- changes: `case-entry-integrity`
- why_this_many: One protected follow-up hardens the existing `/bizsim/cases/new` Host/Client landing: Decision Review preflight, failure-safe creation, and verified Lead-session handoff. It does not add a route.
- not_split_because: Preflight, creation integrity, and session recovery are one first-use entry path and share one end-to-end acceptance seam; RUN/H0 decision semantics remain in the protocol owner.
- landing_order: `bizsim-question-checkpoints` -> `case-entry-integrity` -> `bizsim-candidate-pev`

## 落地关联

- change: `new-simulation-entry` (archived 2026-10-29; original form/create behavior)
- change: `case-entry-integrity` (archived 2026-10-30)
- depends_on: `bizsim-question-checkpoints` defines question/pending semantics before this entry verifies payload handoff
- follow-up: `bizsim-candidate-pev` consumes linked cases after H1 set rows exist; this card remains the only `/bizsim/cases/new` route owner.
