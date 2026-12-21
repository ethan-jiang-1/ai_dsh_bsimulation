---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-867: chmod 000 deliverables/ leaks raw EACCES and an absolute host path through brief/final/structure

## 症状

把 `<runDir>/deliverables` 设为 0o000 后，`runGate` 的 structure / brief / final（及 all、full、组合）都返回原始 Node 错误：

```text
{"ok":false,"errors":["EACCES: permission denied, lstat '/private/var/folders/.../case/deliverables/FINAL.md'"]}
```

既泄漏 kernel errno 与绝对宿主路径，也没有把 artifact 名当作分类错误。违反 gates spec「SHALL NOT surface a kernel errno … absolute path」与「wrong file kind (a directory or an unreadable entry) as data」。

## 根因

`read.ts` 的 `finalFile()` 对 `fs.lstatSync` 只把 ENOENT/ENOTDIR 映射为 absent，EACCES 原样 rethrow；`isArtifactReadError` 认出它（code+syscall）后 `evaluateGate` 直接返回 `errorMessageOf(error)` = 原始 Node 文案（含 lstat '<abs>'）。`assertContainedPath` 的 walk 同样吞掉 EACCES lstat。hostile matrix 没有 chmod 000 的 unreadable-parent 形状，也不检查 `EACCES:`/`lstat '`。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F2 段）

## 本该红的检查

没有 unreadable-parent（chmod 000）矩阵行；没有对 fs 失败断言「无 errno、无绝对路径、命名 artifact」。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: `unreadable deliverables directory is a contained gate error`
- 必须保持：FINAL.md 缺失/目录/合法三种已有行为。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/read.ts`（`finalFile`）
- `packages/bizsim-pack/src/lib/gates/structure.ts` / gates/brief.ts / gates/final.ts
- 契约：`openspec/specs/run/gates/spec.md` "Case artifact reads stay contained…"
