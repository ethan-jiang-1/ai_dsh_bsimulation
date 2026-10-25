# Issue: bridge-repair — 把 backlog→OpenSpec 的状态、链接和治理收口

> 立卡: 2026-10-25 | 状态: 已结 | 类型: Task

## 问题与期望结果

`_backlog` 到 `openspec` 的桥已经能拦截 change 的形状，但卡片状态、card↔change 链接和治理口径仍有真实缺口：

- `pnpm backlog:move` 在 archive 后无法解析 dated change，并且多 change 卡片 close 时会覆盖第一条 `- change:`；
- `毕业门` 没有被 gate 要求，也不校验枚举；`推敲中` 的卡片可以直接开 change；
- `0` 同时表示“没有 change / skip_specs change / 被别的卡承载 / 还没决定”，`backlog:status` 会给出不真实的 `0 change(s)`；
- card 的 `Change map` 只检查 `change_count`/`changes`，`why_this_many`、`not_split_because`、`landing_order`、`落地关联` 都没被检查；
- capability map 只能是 archive 后的 `openspec/specs/`，新 capability 在 change 期间无法注册；
- envelope/index 只数 ADDED/MODIFIED，不数 REMOVED；拆分规则的表述散落在多个载体。

期望：用三个独立可验证的 change 收口——A `bridge-closeout`（工具正确性）、B `bridge-contract`（卡片状态与双向链接）、C `bridge-governance`（capability map、envelope/index、split rule 与文档）。不改产品行为，不重写 archive。

## 当前情况

- 仓库没有 active change；live backlog 有 5 张 issue 和 2 张 bug，全部处于 planned/pending 状态。
- 已复现：同一张卡 `checkCardShape` 通过，`moveCard --change change-a` 在 `archive/2026-10-22-change-a` 下抛 `change not found: change-a`。
- 已复现：三 change 卡 close 第三个 change 时，`setChangeLink` 覆盖第一条链接。
- 已复现：缺少 `毕业门`、`毕业门: 随便`、`毕业门: 已过` + `状态: 推敲中` 均能通过 card gate。
- 已复现：`已结` 无 `落地关联`、comment-only `验收标准`、只有 count/names 的 Change map 都能通过 card gate。

## 方案与取舍

- **A 先修工具，不动语义。** 先把 dated archive、多 change link、覆盖保护、archive wrapper 做对，否则 B/C 的 close 都不可信。
- **B 删 `毕业门`，用派生状态。** `状态` 继续表示内容生命周期；`Change map` 用 `pending | 0 | 1 | N` 和 `carried_by` 表达“未决定/无 change/自有 change/被承载”。`backlog:status` 负责把其中关系显示出来，不再保留一个没人检查的第三态字段。
- **C 把 capability map 改成 delta ∪ specs 的双向检查。** 新 capability 在 change 的 delta 里就能注册，不用等 archive 后再补行；method 明确标为 process contract，`_backlog` 的 non-authoritative 只适用于 cards/research。
- **envelope 口径。** 保留 A/M ≤ 4，总块数 A+M+R ≤ 6；index 显示 A/M/R。`run-protocol-slim` 的 6 块 move 仍可通过，纯 REMOVED 10 条会被拦住。
- **不做的。** 不重写 archive，不重判 v1 shape，不把 backlog 变成 workflow engine，不为判断力加 gate。

## Change map

- change_count: 3
- changes: `bridge-closeout`, `bridge-contract`, `bridge-governance`
- why_this_many: 工具正确性、卡片合同、治理口径是三个独立可验证边界；A 先修 close，B 再改语义，C 最后改 map/envelope。
- not_split_because: 再拆会把同一套 card parser、temp fixture 和 docs 复制到多个 change，变成 change factory。
- landing_order: 1/3 closeout → 2/3 contract → 3/3 governance

## 验收标准

- A：dated archive 下 close 成功；三 change 卡三条链接都保留；重复 close 幂等；归档目标已存在时拒绝覆盖。
- B：live card 的 `pending / 0 / 1 / N / carried_by` 都能表达且 gate 能区分；`已结` 必须有 `落地关联`；`new-change` 拒绝 `pending`/未完备卡；card↔proposal 双向可解析。
- C：新 capability 在 active change 的 delta 中存在时即可通过 process gate；index 显示 A/M/R；A/M ≤ 4 且总块数 ≤ 6；split rule 只有一个 owner。
- `pnpm verify`、`pnpm test`、`pnpm openspec:check` 绿；archive index 当前；不改 `vendor/dsh`。

## 落地关联

- change: `bridge-closeout` (archived 2026-10-25)
- change: `bridge-contract` (archived 2026-10-25)
- change: `bridge-governance` (archived 2026-10-25)

## 下一步

1. 建 `BUG-003`，记录 close 的两个缺陷。
2. 开 `bridge-closeout`，先写红测试，再修 resolver / link / wrapper。
3. A archive 后开 `bridge-contract`，迁移 5 张 live card。
4. B archive 后开 `bridge-governance`，做 capability union、index/envelope、split rule 和文档收口。
