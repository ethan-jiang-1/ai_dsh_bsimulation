---
status: 已修
opened: 2026-11-12
severity: P2
fix: init-question-prestage
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Question validated before the run-set write; fresh-workspace test leaves no runs/.bizsim.json; pnpm test 1081 pass, verify:fast PASS
---

# BUG-017: 非法 --question 在 marker 之后才校验，拒绝后留下 run set

## 症状

`bsim init` 对非法 `--question`（空、换行）在写完 run set 之后才失败：

```sh
bsim init --workspace <fresh-project> --slug badq --bp <bp> \
  --type quick_review --question $'two\nlines'
# exit 2, stderr: question must be a non-empty single line
```

退出码非零，但 `<workspace>/runs/.bizsim.json` 和 `<workspace>/runs/.gitignore`
已经被创建，没有 case。规范
[`deployment`](../../openspec/specs/deployment/spec.md) 的「A rejected init leaves
the workspace unchanged」要求 workspace、slug、BP、run type 在创建任何 run-set
文件之前校验；question 不在列表里，但同一句「a rejected invocation SHALL leave
the workspace unchanged」显然覆盖它。这个空 run set 会让后续 `bsim list` /
`bsim setup` 把项目认成已初始化但没有案件。

## 根因

- [`lifecycle.mjs`](../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs)
  的 `init` 先校验 workspace、BP、runType、language、slug 和重复 case，然后
  `ensureRunsDir(workspace)` + `writeRunSetMarker(runs)`，最后才把
  `optionalText(flags, 'question', 'TBD in H0.')` 交给 `initRun`。
- [`initRun`](../../packages/bizsim-pack/src/lib/init.mjs) 在 staging 之前校验
  question（非空、单行），但此时 marker/`.gitignore` 已经落盘。
- 现有「rejected init」测试的坏输入列表只有 slug / missing BP / type /
  duplicate，没有 question。

## 复现

```sh
TMP=$(mktemp -d /tmp/bsim-initbad-XXXXXX)
mkdir -p "$TMP/project"
cp tests/fixtures/bp/sample.md "$TMP/bp.md"
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace "$TMP/project" --slug badq --bp "$TMP/bp.md" \
  --type quick_review --question $'two\nlines'
find "$TMP/project" -maxdepth 3 -print
# exits non-zero, but project/runs/.bizsim.json and .gitignore exist
```

## 修好判据

- `init` 在 `ensureRunsDir` / `writeRunSetMarker` 之前校验 question：非空、单行；
  空/换行都退出非零，且 `runs/`、`.bizsim.json`、`.gitignore` 都不创建。
- 负例：fresh workspace + 空 question / 换行 question；已有 run set 时 marker 与
  `.gitignore` 字节不变。
- 正常 question 的 init 路径不变；`initRun` 的直接调用仍保留自己的校验。
- 测试：`tests/cli/case-creation.test.mjs` 的 rejected-input 矩阵加入 question；
  `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: init-question-prestage`（已归档，2026-11-13；review: agent）。修复：`bsim init`
在 `ensureRunsDir` / `writeRunSetMarker` 之前校验 question（非空、单行）；fresh
workspace 上非法 question 退出非零且不创建 `runs/`、`.bizsim.json`、`.gitignore`。
证据：`tests/cli/case-creation.test.mjs :: init refuses an invalid question before
creating a run set` + rejected-input 矩阵；change 记录 `pnpm test 1081 pass /
verify:fast PASS`。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) X3 相邻面。
