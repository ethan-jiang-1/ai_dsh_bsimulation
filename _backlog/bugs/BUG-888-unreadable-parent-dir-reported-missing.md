---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-888: an unreadable parent directory is reported as a missing artifact instead of unreadable

## 症状

`chmod 000 <runDir>/basis` 后，`runGate(runDir,'all')` 把 basis 报告成 `basis: missing basis/BASIS.md`（assessment、scenarios、frame、panel、human 同样）。目录/文件其实存在，只是不可读；契约说「A gate that reads a case artifact SHALL report a wrong file kind (a directory or an unreadable entry) as data naming the artifact」，且「a missing artifact keeps its missing notice」——「missing」是另一类诊断。

## 根因

`read.ts` 的 `caseFiles.exists` 用 `fs.existsSync`；EACCES 的父目录让它返回 false，gate 分支（`if (!files.exists(file)) errors.push('missing …')`）便报 missing，无法区分「不存在」与「不可读」。readTextResult 本有 `unreadable` 分类，但被 exists 的 false 绕过。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F6 段）

## 本该红的检查

hostile matrix 没有 chmod 000 的父目录形状；也没有「存在但不可读 ≠ missing」的断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/hostile-artifact-matrix.spec.ts :: `an unreadable basis directory is reported as unreadable, not missing`
- 必须保持：真正缺失的 artifact 仍报 missing。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/read.ts`（`caseFiles.exists` / `readTextResult`）
- 契约：`openspec/specs/run/gates/spec.md`
