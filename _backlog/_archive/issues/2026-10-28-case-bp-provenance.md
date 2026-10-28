# Issue: 冻结 BP 的来源标签

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

case 把 BP 冻结成 `input/BP.md` 并记 `bp_sha256`，但没有任何地方写 "它来自哪个
文件"。24 的数据卡要求 "用户内容只存引用：路径 + 版本/哈希"；我们选择冻结内容
（为了可携带），那就至少要在冻结物旁边放一个来源标签。现在只能回答 "这份内容和
这个哈希是否一致"，不能回答 "这是哪份 BP"。

期望：`bsim init` 在 `input/BP.source.json` 写
`{schema: 1, name, sha256, captured_at}`；`name` 只用 basename（67 R6 不许 case
里出现绝对路径），`sha256` 与 `state.bp_sha256` 一致；旧 case 缺这个文件照常可读。

## 当前情况

- `src/lib/init.mjs` 读 `bpPath`、算 `bpSha`、复制文本；`state` 没有 `bp_name`，
  `RUN.md` 只渲染 `BP_SHA256`。
- 67 R6 与发布清单要求 case 和 tarball 不含绝对机器路径，所以不能直接存 `bpPath`。
- 数据卡（`docs/design/80-case-data.md`）的 input BP 行只有 `bp_sha256`。
- 没有 gate 依赖这个文件，所以它是纯新增件，不需要 bump `run_schema_version`。

## 未决问题

已定：不用 `state.json` / `RUN_RECORD.md` 承载（那是身份记录，加字段会变成
protected 的身份变更）；不加 gate；不做 "从哈希反查文件"。

## 下一步

开 change `case-bp-provenance`：加一条 spec requirement、写测试、改 `init.mjs`、
补数据卡与 README 行。

## 方案与取舍

- **放 `input/BP.source.json`**：与冻结物同目录，随 case 走，export/import/archive
  自动带上；不碰 state/identity，因此不是 protected，也不用升 schema。
- 只存 basename + 哈希 + 捕获时间。目录不进 case：它会泄露机器路径，case 移动后
  本来也不再成立。
- 不选 "把 path 放进 state/RUN_RECORD"：`RUN_RECORD.md` 是 write-once identity，
  加字段是身份契约变更；为一个审计标签付 protected 审批不值得。
- 不选 "只写 RUN.md"：RUN.md 是生成视图，不是权威，`bsim status` 也读不到。
- 旧 case 不补写、不 gate：缺文件是兼容态，不是错误。

## 验收标准

- 新 case 的 `input/BP.source.json` 存在，`schema: 1`，`name` 等于传入 BP 的
  basename，`sha256` 等于 `state.bp_sha256`，`captured_at` 是 ISO 时间。
- 用绝对路径 init 后，note 里不出现该绝对路径；case 内 grep 不到 home 前缀。
- 删除 note 后，旧 case 的 `bsim status`/`check` 行为不变。
- `bsim export` 后再 `bsim import`，note 仍在。
- `pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿；spec-trace 有新行。

## Change map
- change_count: 1
- changes: case-bp-provenance
- why_this_many: 一个由 `init` 写入、随 case 走的审计件。
- not_split_because: note 必须和冻结副本在同一次原子 init 里写；分开写会允许两者不一致。
- landing_order: spec -> 红测试 -> init.mjs -> 80/README -> trace。

## 落地关联
- change: `case-bp-provenance` (archived 2026-10-28)
