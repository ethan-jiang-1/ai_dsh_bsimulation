---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: none
---

# BUG-173: purge deletes the case before the audit row and leaves the sidecar on failure

## 症状

归档一个 case 后，把 `.archive/_audit.jsonl` 做成目录，运行
`bsim purge <archived> --id <run> --yes --json`。exit 2，raw
`EISDIR ... _audit.jsonl`；archived 目录已经被删除，sidecar `<archived>.json`
还在，`.archive` 里没有 audit row。命令报告失败，但 case 已消失，sidecar
残留。

## 根因

[case-archive.mjs](../../packages/bizsim-pack/src/lib/case-archive.mjs) 的
`purgeCase` 先 `fs.rmSync(source)`，再 `appendAudit`，最后删除 sidecar；
audit 失败时没有回滚/清理，且错误是 raw EISDIR。owner：
`packages/bizsim-pack/src/lib/case-archive.mjs`。boundary：成功 purge 的
audit/sidecar 不变；run id mismatch/`--yes` 缺失仍拒绝；失败不得在删除后报告
“失败”，或至少清理 sidecar。证伪：audit 失败后 archived 目录还在，这个观察
就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §6：
archive；`rm -rf .archive/_audit.jsonl; mkdir .archive/_audit.jsonl`；
`bsim purge $ARCH --id case-x --yes --json` → exit 2，目录消失，sidecar 在。

## 本该红的检查

run-protocol 的 archive/restore/purge 是显式生命周期命令；move 和 audit row
是一个 action；成功 purge 追加 audit。现有
[case-archive.spec.mjs](../../tests/lib/case/case-archive.spec.mjs) 覆盖成功
purge 和 archive/restore audit failure，没有 purge audit failure。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `a failed purge audit leaves the case and names the failure`
  同时保持成功 purge、run-id mismatch、`--yes`、sidecar 清理。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `case-archive.mjs`。同类位置：
[BUG-131](../_archive/bugs/BUG-131-archive-append-failure-after-move.md) 的
archive/restore audit failure（已归档修复）。
