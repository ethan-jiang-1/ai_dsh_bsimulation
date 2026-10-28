# Issue: publish 证据的权威顺序与对账

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`bsim publish` 先认 `logs/present.jsonl`：有 receipt 就 `accept`，根本不读 session
log（`src/lib/publish.mjs` 的 `if (receipt) return accept(runDir, 'receipt')` 在
`describeSessionLookup` 之前）。但活规格 `run-protocol` 已经写了 "The session log
SHALL remain the primary evidence; when a readable log contains the present record,
publish SHALL use it"。**代码与自己的规格不一致。**

同时 `run-gates` 的 "Publishing requires a present record" 仍是 log-only：它说
`DSH_HOME` 未设置、日志缺失都必须失败——与 receipt 规则直接矛盾。2026-10-27 的
`portable-present-evidence` 只改了 `run-protocol` 和 `host-boundary`，没有回头改
`run-gates`，所以两个 capability 对同一条命令给出相反规则。

期望：一条规则。可读日志优先；receipt 是日志不可达时的可携带回退；两边都在时必须
对账，冲突 fail closed；只有 receipt-only 时 check log 明确写出来。

## 当前情况

- `publish.mjs`：receipt 命中即成功，`accept(..., 'receipt')`；日志分支在 receipt 之后。
- receipt（schema 1）存 `session_id`、`seq`、`call_id`、`turn`、case 相对 `path`；
  日志事件带 `seq`。对账所需字段都在，只是没做。
- 移动过的 case：日志记录的是旧绝对路径，按路径比对必然失败；所以对账要按
  `seq`/`call_id`，文件归属用 receipt 的 case 相对路径。
- `run-gates` 与 `run-protocol` 对同一命令给出相反规则；spec-trace 两行都指向
  `tests/lib/gates/publish.test.mjs`。
- 现有测试只覆盖 "receipt 在、log 不在" 与 "log-only"，没有 "两边都在且冲突"。

## 未决问题

已定，见方案与取舍。没有需要人的开放问题。

## 下一步

开 change `publish-evidence-authority`：先改两份 delta，再补红测试，再改
`publish.mjs`，最后更新数据卡与 spec-trace 两行。

## 方案与取舍

- **可读日志存在时它是证据。** 有 receipt 时按 `seq` 找事件：类型必须是
  `deliverables/presented`；双方都有 `call_id` 时必须相等；找不到或不一致 →
  fail closed，status 不变，FAIL 行同时写出 receipt 路径与日志路径。
- **日志不可达（缺失、不可读、未知 generation）时** 接受 receipt，detail 写
  `receipt-only`；若该 session 有未知 generation，detail 附带 generation 名。
- **两边都不在** 失败并同时点名两处。
- 不选 "冲突时 receipt 仍然通过"：那会让 receipt 成为比日志更高的权威，和
  24 的 "副本只能是派生" 以及 run-protocol 现有文字相反。
- 不选 "给 receipt 加签名"：包内没有密钥管理，本地签名不构成信任边界；D68 已把
  它定为 declaration，不是 attestation。
- 不新增 session 事件类型，不复制日志。

## 验收标准

- receipt 与日志一致（`seq` 命中）→ publish 通过，check log 写 `session log`，
  不写 `receipt`。
- receipt 与日志冲突（`seq` 缺失、类型不对、`call_id` 不同）→ publish 失败，
  status 不变，错误里同时出现 receipt 路径与日志路径。
- 日志只记了旧绝对路径、case 已移动 → 仍因 `seq` 命中而通过。
- 只有 receipt、日志不可达 → 通过，check log 写 `receipt-only`。
- 两边都没有 → 失败并点名两处。
- `pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿；spec-trace 两行随
  requirement 更新。

## Change map
- change_count: 1
- changes: publish-evidence-authority
- why_this_many: 一个 "present 证据" 契约；优先级、对账、标注是同一个可观察行为。
- not_split_because: 只改规格不改代码会留下现有违规；只改代码不改规格会让两个 capability 继续互相矛盾。
- landing_order: run-gates delta -> run-protocol delta -> 红测试 -> publish.mjs -> 数据卡/README/trace。

## 落地关联
- change: `publish-evidence-authority` (archived 2026-10-28)
