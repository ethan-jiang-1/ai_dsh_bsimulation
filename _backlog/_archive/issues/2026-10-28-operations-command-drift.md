# Issue: case manual 的命令块落后于 CLI

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`reference/OPERATIONS.md` 是 agent 在 case 里的命令速查。它的命令块漏了实际
支持的 flag：`decide` 的 `--candidate`/`--note`、`feedback` 的
`--disposition`/`--route`/`--evidence`、`trace` 的 `--tail`、`export` 的
`--force`/`--json`；`index` 的 root 被写成必填；export 的排除集不完整。

期望：速查块与 `commands/*.mjs` 的 `usage`/`allowFlags` 一致；agent 照抄不会
撞 usage error，也不会漏掉 H2 的 `--candidate`。

## 当前情况

- `bsim decide ... --candidate` 默认 `none`；候选决策漏掉它会被 gate 拒绝。
- `bsim feedback` 的四个可选 flag 只在 `usage` 里出现。
- `trace --tail` 只在 `usage` 里出现。
- export 实际跳过 `.git/`、`node_modules/`、`manifest.json`、`*.tar`、`*.tgz`。

## 未决问题

none: 纯文档对齐。

## 下一步

已改 `reference/OPERATIONS.md` 的命令块与 export 说明。0 change。

## 方案与取舍

- **照 CLI 的 usage 写**：`usage` 是命令自己的字符串，最接近真实。
- 不动 `AGENTS.md` 的摘要块：它已接近 500 词预算，且明确指向 reference。
- 不新增 flag 校验测试：CLI 已有 `allowFlags` 的 runtime 校验。

## 验收标准

- 命令块的每个 flag 都能在对应 `usage`/`allowFlags` 找到。
- doc-contract 的命令/gate 测试通过；`pnpm test` 绿。

## 触发词扫描

活跃触发词逐条过：与 case manual 命令块无关，不触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 纯文档修正。
- not_split_because: 同一块速查的一张表。
- landing_order: OPERATIONS -> doc-contract -> 关闭本卡。

## 落地关联
- change: none (docs-only command reference fix)
