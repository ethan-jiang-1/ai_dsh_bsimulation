---
status: 修就绪
opened: 2026-12-13
severity: P1
fix: artifact-file-kind-preflight
family: artifact-file-kind-preflight
---

# BUG-744: 目录替换门禁违规：panel/RUBRIC.md 为目录时 --gate panel 误判 PASS，panel/PANEL.md 为目录时报错泄露宿主绝对路径

## 症状

在 `reviewed` 阶段 `decision_review` 案件中将专家会审关键文件替换为同名目录后运行 `bsim check <run> --gate panel`：
1. 把 `panel/RUBRIC.md` 替换为目录后，门禁**返回退出码 0（`PASS panel`）**；
2. 把 `panel/PANEL.md` 替换为目录后，门禁失败并输出宿主完整绝对路径：
   `FAIL panel`
   `  - /var/folders/.../project/runs/case-run/panel/PANEL.md: is a directory, not a regular file`

违反 `openspec/specs/run/gates/spec.md`（"WHEN a required artifact path is a directory instead of a regular file THEN the gate fails with `<artifact> is a directory, not a regular file` and the error carries no errno, no absolute path, and no `crashed` prefix"）。

## 根因

1. `packages/bizsim-pack/src/lib/gates/panel.ts` 对 `panel/RUBRIC.md` 仅调用 `files.exists(rubric)`，既未校验文件类型也未读取内容，导致目录被当作有效文件通过；
2. 各门禁向 `packages/bizsim-pack/src/lib/read.ts` 的 `caseFiles(runDir).read(target)` 传入拼接后的绝对路径 `path.join(runDir, rel)`，而 `read.ts` 在遇到目录（或非常规文件）时直接将未剥离 `runDir` 前缀的 `${target}` 拼入报错信息 `is a directory, not a regular file`，造成宿主绝对路径泄露。

- 边界（boundary）：正常缺失文件（`ENOENT`）的报错名称，以及合法普通文件通过 `--gate panel` 的行为均须保持兼容不变；目录占位检查只报告 run-relative 路径。
- 证伪观察：`panel/RUBRIC.md` 为目录时 `--gate panel` 失败并报 `panel/RUBRIC.md: is a directory, not a regular file`；`panel/PANEL.md` 为目录时失败报错仅含 `panel/PANEL.md` 且不含宿主路径前缀。
- 已查 `openspec/rejected/run.md`（`R-025`）：保持通过 `caseFiles` 受控通道返回语义化错误。

## 复现

在有效 `reviewed` 阶段 `decision_review` 案件执行：
1. `rm <run>/panel/RUBRIC.md && mkdir <run>/panel/RUBRIC.md && bsim check <run> --gate panel` -> **exit 0（`PASS panel`）**；
2. `rm <run>/panel/PANEL.md && mkdir <run>/panel/PANEL.md && bsim check <run> --gate panel` -> exit 1，输出含真实宿主绝对路径 `.../runs/case-run/panel/PANEL.md: is a directory, not a regular file`（`leaksAbsPath: true`）。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.ts` / `tests/lib/gates/gates.spec.ts` 测试目录替换门禁时仅断言部分文件（如 `BASIS.md` / `STATE`）且未断言全门禁报错文本中不含宿主绝对路径或覆盖 `panel/RUBRIC.md`。

## 修复编组

- 编组: cluster
- 共同契约: Regular-file artifact preflight and read diagnostics across `caseFiles`, gates, and `brief --write` (`openspec/specs/run/gates/spec.md`, `openspec/specs/artifacts/decision-brief/spec.md`) must reject directory-swapped artifacts fail-closed using relative artifact paths without leaking host absolute paths.
- 同组: BUG-744, BUG-745
- 不并组: BUG-742 (pack degrade and scalar folding): a rendering rule, not a regular-file preflight.
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `directory-swapped panel/RUBRIC.md fails panel gate and caseFiles.read reports relative artifact path without leaking host absolute path`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`
- 测试: `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/method/read.spec.ts`
- 契约: `openspec/specs/run/gates/spec.md`
