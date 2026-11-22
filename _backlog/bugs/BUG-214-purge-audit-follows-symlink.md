---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: archive-audit-containment
---

# BUG-214: purge writes its audit row through a symlink, outside the run set

## 症状

`bsim purge` 先把审计行写进 `<workspace>/runs/.archive/_audit.jsonl`（作为删除前的证据），再删案件。
该文件若是一个 symlink，`fs.appendFileSync` 会跟随它：

本轮已复现——把 `.archive/_audit.jsonl` 指向 `/tmp/victim.jsonl` 后 `bsim purge … --id … --yes`：

1. 审计行被写进**工作区之外**的 `/tmp/victim.jsonl`；
2. 案件照常被删除；
3. 结果是“证据在别处，案件已销毁”，恰好违反 purge 自己的设计注释
   （“The audit row is the purge's evidence: write it first”）。

契约：`docs/design/80-case-data.md` 的 purge-audit 行把该路径的所有者定为 `bsim`、
位置为 `<workspace>/runs/.archive/_audit.jsonl`；`openspec/specs/run-protocol/spec.md` 说
“a successful purge appends a row to `.archive/_audit.jsonl`”。

## 根因

`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `appendAudit` 用
`fs.mkdirSync` + `fs.appendFileSync`，没有 leaf 检查；悬空 symlink 让 append 跟随链接。
这与 BUG-203（引导文件 `wx` + `lstat`）同一类，但当时按“同类扫描”记为残留，未一并修。
boundary：正常 purge 行为不变（行仍写在 run set 内、先写再删）；非 symlink 的既有文件仍追加；
`--id` 不匹配仍拒绝。

## 复现

1. 建案件、`bsim archive <case> --yes`；
2. `ln -s /tmp/victim.jsonl <runs>/.archive/_audit.jsonl`；
3. `bsim purge <archived> --id <run_id> --yes`；
4. 期望：拒绝并点名 `.archive/_audit.jsonl`，案件保留；实际：写到 `/tmp/victim.jsonl` 并删除案件。

## 本该红的检查

`tests/lib/case/case-archive.spec.mjs` 只测正常 purge 与 `--id` 不匹配；没有 symlink leaf 用例。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: 其余

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `purge refuses a symlinked audit file and keeps the case`
- boundary: 正常 audit 行不变；`--id` 不匹配仍拒绝；失败时案件保留（先写后删的顺序不变）。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-archive.mjs`（`appendAudit`）
- 契约: `docs/design/80-case-data.md`（purge audit 行）、`openspec/specs/run-protocol/spec.md`
- 回归: `tests/lib/case/case-archive.spec.mjs`
- change: 待编组（solo）

