---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-872: pre-push path router classifies a rename by destination only and skips the pack lane

## 症状

在临时 git 仓库里 `git mv packages/bizsim-pack/src/gate.ts docs/gate.md` 并 commit 后，pre-push 路由只看到 `changedPaths = ["docs/gate.md"]`，选出 docs lane：

```text
changedPaths = ["docs/gate.md"]
plan = docs [["verify:fast"],["test:docs"]]
```

`verify --strict-warnings`、`test:spec`、`test:client:whole`、pack-artifact、pack-install 全部跳过。契约（`docs/engineering/dev-loop.md`）规定 pack 变更必须跑 `verify --strict-warnings + test:spec + test:client:whole`。

## 根因

`tools/dev/pre-push.ts` 用 `git diff --name-only base..HEAD`（以及 porcelain 的 `.split(' -> ').pop()`）取路径；git 默认 rename detection 对重命名只报目的地。移出 `packages/bizsim-pack/**` 的 rename 于是只命中 docs。需要把 rename 记录展开为旧路径 + 新路径（如 `--name-status -M` / `--no-renames`）。

## 复现

`node runtime/round2-hunt/cli-tooling/probe-prepush-rename.mjs`（真实临时 git 仓库：`git mv` + commit）

## 本该红的检查

现有 routing 测试用手写路径数组；没有从真实 git rename 生成 changedPaths 的用例。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/dev/pre-push-route.test.ts :: `a pack source renamed into docs keeps the pack lane`
- 必须保持：普通新增/修改路径的既有分类。

## 红绿证据

未修（调查中）。

## 修复关联

- `tools/dev/pre-push.ts`（`changedPaths` / `selectPrePushPlan`）
- 契约：`docs/engineering/dev-loop.md` push 路由表
