---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-873: projection?detail=process leaks the absolute run directory in errors[]

## 症状

把 `<runDir>/logs/checks.md` 换成目录后，`buildProcessDetail(runDir, state)` 返回：

```text
errors: ["<runDir>/logs/checks.md: logs/checks.md: is a directory, not a regular file"]
```

`GET /bizsim/projection?run=<runDir>&detail=process` 的 200 响应体含绝对 `<runDir>`。违反 `openspec/specs/cockpit/projection/spec.md`「A `/bizsim/*` read route SHALL NOT answer raw parser text, an OS errno name, or an absolute host path」。

## 根因

cockpit/process.ts 的 `buildProcessDetail`（`readBounded`、`readPev`）把传给 `readBounded` 的绝对路径 `path.join(runDir, 'logs/checks.md')` / `path.join(dir, latest, 'VALIDATE.md')` 前缀进 `errors`；Round 1 的 portability scrub 只改了 cockpit/projection.ts。改为 run-relative label + `fsFailureClauseOf` 即可。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E1 段；含 in-memory host 的 route 断言）

## 本该红的检查

没有 `detail=process` 的 portability 断言；Round 1 回归只扫 `buildProjection().errors/readErrors/blockers`。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/process-detail-portability.spec.ts :: `detail=process errors never carry the absolute run directory`
- 必须保持：合法 detail=process 的输出形状。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.ts`（`buildProcessDetail` / `readBounded` / `readPev`）
- 契约：`openspec/specs/cockpit/projection/spec.md` "Read-route failures are coded, portable refusals"
