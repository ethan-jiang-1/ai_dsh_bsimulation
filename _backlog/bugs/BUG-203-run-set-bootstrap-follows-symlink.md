---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: run-set-bootstrap-write
---

# BUG-203: run-set bootstrap writes follow a dangling symlink

## 症状

`bsim init` / `bsim cases new` 在 workspace 的 `runs/` 里写两个一次性引导文件
（`.gitignore`、`.bizsim.json`）。如果它们是**悬空 symlink**，`existsSync` 返回 false，
`writeFileSync` 会跟随链接，把内容写到案件外的目标文件。

本轮已最小复现：`runs/.gitignore -> /tmp/victim`（目标不存在），调用 `ensureRunsDir`
后 `/tmp/victim` 出现内容 `*`。契约：产品写入保持在 workspace 内（W1 的 run set 包含、
write channel G17–G20 拒绝 symlink 叶子）。

## 根因

`packages/bizsim-pack/src/lib/case-create.mjs` 的 `ensureRunsDir` / `writeRunSetMarker`
用 `fs.existsSync` + `fs.writeFileSync`，没有 `wx`/`lstat` 判定；悬空 symlink 让
`existsSync` 为 false，写就跟随链接。`checks/gates/document-only.mjs` 的
`raw file write` 规则把 storage-channel 文件整体豁免，所以这条裸写不会被 gate 抓到。
boundary：正常首次引导仍各写一次；已有普通文件不重写；marker 仍不重写。

## 复现

1. `mkdir -p ws/runs && ln -s /tmp/victim ws/runs/.gitignore`（victim 不存在）；
2. `bsim init --workspace ws ...`（或调用 `ensureRunsDir(ws)`）；
3. 期望：不创建/不写 `/tmp/victim`，或明确拒绝 symlink；实际：写入 `*`。

## 本该红的检查

没有测试在引导文件名上放 symlink；静态规则的豁免是文件级，没有“一次性创建也要 wx”的断言。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-199/200/201/204（读路径）；BUG-202（谓词）

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.mjs` :: `a dangling run-set bootstrap symlink is not followed`
- boundary: 正常首次引导仍写一次；已有普通文件不重写；marker 不重写；`runs/` 的 W1 拒绝不变。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-create.mjs`（`ensureRunsDir` / `writeRunSetMarker`）
- 回归: `tests/cli/init-workspace.e2e.mjs`
- 同类扫描: `lib/case-archive.mjs` 的 `_audit.jsonl` append（同一 symlink 跟随模式，修复时一并处理或记残留）
