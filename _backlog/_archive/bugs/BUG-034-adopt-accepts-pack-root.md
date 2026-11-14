---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-034: bsim adopt 接受 pack 根目录作为 workspace

## 症状

`bsim adopt <case> --workspace <packRoot>` 成功，并在 pack 根下创建
`runs/.gitignore` 与 `runs/<case>`：

```text
adopt status 0
target: /tmp/bsim-packcopy/runs/case-src
copy runs: [ '.gitignore', 'case-src' ]
```

这违反“run bundle 必须位于用户 workspace，pack 外”的边界；`bsim init` 和
`POST /bizsim/cases/new` 都会拒绝 pack 内的 workspace，只有 adopt 不拒绝。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs` 调用：

```js
const workspace = assertWorkspace(path.resolve(workspaceFlag), { home: ... });
```

没有传 `packRoot: packRoot()`。`assertWorkspace` 的 pack 守卫是可选项
（`packages/bizsim-pack/src/lib/workspace.mjs:130`），所以 pack 根/内部路径被当成
普通 workspace；随后 `ensureRunsDir` 在 pack 里写入。

## 复现

把 pack 复制到临时目录（避免污染真实 pack），用副本 CLI 建一个 case，再 adopt 回
副本根：

```sh
cp -R packages/bizsim-pack /tmp/bsim-packcopy
node /tmp/bsim-packcopy/scripts/bsim/cli.mjs init --workspace <tmp>/src --slug src --bp tests/fixtures/bp/sample.md --type quick_review --question 'Q?'
node /tmp/bsim-packcopy/scripts/bsim/cli.mjs adopt <tmp>/src/runs/case-src --workspace /tmp/bsim-packcopy
# status 0; /tmp/bsim-packcopy/runs/case-src exists
```

## 本该红的检查

`tests/cli/adopt.e2e.mjs` 覆盖了 DSH home（`adopt refuses a workspace inside the DSH
home`），但没有 pack 根；`bsim init` / 新路由的测试覆盖 pack，adopt 没有。

## 修好判据

- 永久回归: `tests/cli/adopt.e2e.mjs` :: `adopt refuses a workspace inside the pack`；
  用副本 pack 或注入 packRoot，断言非零且 pack 下没有 `runs/`。
- `adopt` 的 `assertWorkspace` 传入 `packRoot: packRoot()`，与 `bsim init` 一致。
- 检查 `adopt` 的 `--move` 路径同样不越过边界。

## 修复关联

- 期望 `fix: direct`（一行守卫 + 测试）。
- oracle：`openspec/specs/deployment/spec.md` 的 `Case data stays outside the pack`
  （“A run bundle SHALL live inside a user-owned workspace, outside the pack root”）
  与 `docs/design/80-case-data.md` 的 “Package is not data”。
- 证据（2026-11-14，direct）: `tests/cli/adopt.e2e.mjs` :: adopt refuses a workspace inside the pack 先红后绿；`pnpm test` 全lane通过。
