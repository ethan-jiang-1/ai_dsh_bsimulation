# Issue: 落进 case 的证据文本带绝对路径

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

67 R6 写的是 "no absolute path is written into a case"，但第二轮实测不成立：

- `logs/checks.md` 的 FAIL 行把 case 的绝对路径写进去（例如
  `no matching receipt at /var/folders/.../case/logs/present.jsonl`）；
- `TRACE.md` 的 `session log:` 行写 `$DSH_HOME/sessions` 的绝对路径，DSH_HOME
  未设时还会展开成 `/Users/<name>/.dsh/sessions`；
- 两者都会进 `bsim export` 的 tar，收件人能看到发送者的机器布局。

期望：`bsim` 写进 case 的证据文本一律用 case 相对路径和 `$DSH_HOME` / `~`
记号；CLI 抛出的错误和 stdout 仍保留真实路径，方便操作者定位。

## 当前情况

- `src/lib/ledger.mjs` 的 `appendCheckLog` 原样写 `detail`；`fail()` 把
  `${receiptFile}` / `${lookup.log}` 拼进 detail。
- `src/lib/trace.mjs` 的 `writeTrace` 原样写 `traceRun(runDir)`；`logLine` 使用
  `lookup.sessions` 的绝对路径。
- 已有的测试只断言 PASS 行不含 `/Users/`，没有覆盖 FAIL 行与 TRACE。
- `cell()` 只做表格转义，不处理路径。

## 未决问题

已定：在持久化边界统一清洗，不改抛出的错误文本；不逐个改 gate 的错误消息。

## 下一步

开 change `case-evidence-portability`：先加红测试（FAIL 行、TRACE），再加
`portableCaseText`，最后更新 67 R6 的措辞与数据卡。

## 方案与取舍

- **一个 helper，两个写入口。** `paths.mjs` 增 `portableCaseText(runDir, text)`：
  依次把 case 根（resolve 与 canonical 两种）、`$DSH_HOME`、`os.homedir()`
  替换成 `.`、`$DSH_HOME`、`~`。`appendCheckLog` 与 `writeTrace` 各调用一次。
- **错误文本不动。** 操作者需要真实路径；只有落盘的副本要可携带。
- **不做全量 path 抽象。** 每个 gate 的消息改相对路径会漏；边界清洗是单点。
- 不选 "export 时清洗"：那会让 case 文件和导出件不一致，且 archive/purge 仍留着
  脏文本。
- 不在 `TRACE.md` 里删掉 session 定位信息：保留 `$DSH_HOME/sessions` 记号，仍然
  可操作。

## 验收标准

- 一个 publish FAIL 行包含 `./logs/present.jsonl`，不包含 case 根、`$DSH_HOME`
  或 home 的绝对路径。
- `bsim trace --write` 的 `TRACE.md` 不含 `os.homedir()` 与 case 根；定位行使用
  `$DSH_HOME` / `~`。
- PASS 行、`state.json`、`CURRENT.md` 行为不变。
- `pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿；spec-trace 有新行。

## Change map
- change_count: 1
- changes: case-evidence-portability
- why_this_many: 一个 "落盘证据可携带" 契约；check log 与 TRACE 是同一类文本。
- not_split_because: 只修 check log 会留下 TRACE 这个同类漏洞；只修 TRACE 会让失败行继续泄露。
- landing_order: run-gates delta -> run-protocol delta -> 红测试 -> paths/ledger/trace -> docs/trace 行。

## 落地关联
- change: `case-evidence-portability` (archived 2026-10-28)
