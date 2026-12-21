---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-870: bsim setup --create leaves the newly created workspace behind when the setup-record write fails

## 症状

`bsim setup --home <home> --workspace <new-ws> --create --dsh <fake-dsh> --json` 在 `$DSH_HOME` 只读时 exit 2：

```text
status= 2
stderr= bsim: EACCES: permission denied, mkdir '.../home/bizsim'
workspace-created= true
setup-record-exists= false
```

symlink 的 `$DSH_HOME/bizsim` 触发同样结果。契约明确「It SHALL NOT … leave a created workspace on failure」，而新 workspace 留在盘上且没有 setup 记录。

## 根因

`setup.ts` 的 `executeSetupInner` 在 `writeSetup(home, record)` 之前调用 `assertWorkspace(wsCandidate, { create: true })`。Round 1 的 `executeSetup` 回滚（BUG-45 修复）只删新建的 home/profile，不删这次新建的 workspace；任何 `writeSetup` 的晚失败（只读 home → EACCES；symlinked home/bizsim → write guard）都会留下无记录的 workspace。

## 复现

`node runtime/round2-hunt/cli-tooling/probe-setup-leftover-readonly.mjs`
（另一个触发：`node runtime/round2-hunt/cli-tooling/probe-setup-leftover.mjs`）

## 本该红的检查

缺一条「让 setup-record 写在 `--create` 之后失败，断言新 workspace 不存在」的 fault-injection e2e；Round 1 回归只断言 home/profile 清理。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/setup-leftover.e2e.ts :: `a failed setup removes a workspace it created`
- 必须保持：成功 setup 的 workspace 创建与 record。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/setup.ts`（`executeSetupInner` / 回滚）
- 契约：`openspec/specs/platform/deployment/spec.md` "Setup validates the profile…"
