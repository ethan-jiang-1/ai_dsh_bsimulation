---
status: 修就绪
opened: 2026-12-13
severity: P1
fix: artifact-file-kind-preflight
family: artifact-file-kind-preflight
---

# BUG-745: bsim brief --write 静默跳过目录化的 deliverables/FINAL.md，且 preflight 漏检目录化的 assessment/ASSESSMENT.md

## 症状

在 `reviewed` 阶段 `decision_review` 案件中将目标简报文件替换为目录后运行 `bsim brief <run> --write`：
1. 若 `deliverables/FINAL.md` 被替换为目录（`exists === true` 但不是常规文件），`bsim brief <run> --write` **返回退出码 0 并正常打印摘要**，静默跳过目录化的 `FINAL.md` 并进入 `ASSESSMENT.md` 与 `DECISION.json` 的提交路径；
2. 若将 `assessment/ASSESSMENT.md` 替换为可写目录，`bsim brief <run> --write` 通过了 `targetProblem` 预检并直到后续读取阶段才退出，且错误信息泄露宿主绝对路径：`bsim: /var/folders/.../assessment/ASSESSMENT.md: is a directory, not a regular file`。

违反 `openspec/specs/artifacts/decision-brief/spec.md`（"preflight `assessment/ASSESSMENT.md`, `deliverables/FINAL.md` (when present), and `assessment/DECISION.json` as existing writable regular files... Any preflight or commit failure SHALL leave all three documents byte-identical"）。

## 根因

`packages/bizsim-pack/src/lib/brief-render.ts` 存在两处预检漏洞：
1. `writeBrief` 仅凭 `if (final.isFile)` 决定是否校验并更新 `deliverables/FINAL.md`，把“`deliverables/FINAL.md` 不存在”与“`deliverables/FINAL.md` 是目录/非常规文件”混为一谈，从而在目录存在时静默跳过并完成其余两文件提交；
2. `targetProblem` 仅检查 `fs.existsSync(file)` 与 `fs.accessSync(file, fs.constants.W_OK)`（目录同样可写），未调用 `stat.isFile()`（或经 `caseFiles.kind()` 检查常规文件），放过目录化的 `ASSESSMENT.md` 并在提交前读取阶段抛出绝对路径错误。

- 边界（boundary）：H2 尚不存在 `deliverables/FINAL.md`（真正 `absent`）时 `bsim brief --write` 仍应正常跳过 `FINAL.md`；三份目标均为合法可写常规文件时原子写回不变。
- 证伪观察：只要 `deliverables/FINAL.md`（已存在时）或 `assessment/ASSESSMENT.md` 为目录，`writeBrief` 在预检期即以相对路径诊断 fail-closed，三份文档保持字节一致。
- 已查 `openspec/rejected/run.md`：预检失败原子保持文件不变是核心契约。

## 复现

在有效 `reviewed` 阶段 `decision_review` 案件运行真实 CLI：
1. `mkdir -p <run>/deliverables/FINAL.md && bsim brief <run> --write` -> **exit 0**，输出 sha256 摘要，忽略 `deliverables/FINAL.md` 为目录的异常；
2. `rm -rf <run>/deliverables/FINAL.md <run>/assessment/ASSESSMENT.md && mkdir <run>/assessment/ASSESSMENT.md && bsim brief <run> --write` -> exit 2，输出 `bsim: /var/folders/.../project/runs/case-run/assessment/ASSESSMENT.md: is a directory, not a regular file`。

## 本该红的检查

`tests/cli/commands.spec.ts` 与 `tests/lib/cockpit/` 中 `brief --write` 预检测试仅验证了只读权限（`chmod 0o444`）与缺失 `ASSESSMENT.md`，从未测试目标文件被替换为目录的场景。

## 修复编组

- 编组: cluster
- 共同契约: Regular-file artifact preflight and read diagnostics across `caseFiles`, gates, and `brief --write` (`openspec/specs/run/gates/spec.md`, `openspec/specs/artifacts/decision-brief/spec.md`) must reject directory-swapped artifacts fail-closed using relative artifact paths without leaking host absolute paths.
- 同组: BUG-744
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim brief --write preflight rejects directory-swapped deliverables/FINAL.md and assessment/ASSESSMENT.md atomically`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/read.ts`
- 测试: `tests/cli/commands.spec.ts`, `tests/lib/cockpit/brief-readiness.spec.ts`
- 契约: `openspec/specs/artifacts/decision-brief/spec.md`
