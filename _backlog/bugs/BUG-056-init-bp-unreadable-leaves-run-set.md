---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-deployment-refusal-paths
---

# BUG-056: bsim init 的 BP 不可读仍留下 run set

## 症状

`bsim init` 的 BP 存在且是文件、但不可读（`chmod 000`）时，命令 exit 2，却已经在
空 workspace 创建了 run set：

```text
status 2
stderr: bsim: EACCES: permission denied, open '.../bp.md'
ws entries [ 'runs' ]
runs [ '.bizsim.json', '.gitignore' ]
```

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` 在 `ensureRunsDir` /
`writeRunSetMarker` 之前只检查 BP `existsSync` + `isFile`（:39-40），没有检查可读性；
真正 `readFileSync` 发生在 `initRun`（`src/lib/init.mjs:120`），此时 run set 已创建。
`init-question-prestage` 只把 question 校验前移，没有覆盖 BP 可读性。

## 复现

```sh
base=$(mktemp -d); mkdir "$base/ws"; printf '# BP\n' > "$base/bp.md"; chmod 000 "$base/bp.md"
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace "$base/ws" --slug probe --bp "$base/bp.md" --type quick_review --question Q
# exit 2; "$base/ws/runs/.bizsim.json" and .gitignore exist
```

## 本该红的检查

`tests/cli/case-creation.e2e.mjs` 覆盖 missing/non-file BP，没有“存在但不可读”；
`init-question-prestage` 的 rejected-init 矩阵没有权限失败。

## 修好判据

- 永久回归: `tests/cli/case-creation.e2e.mjs` ::
  `an unreadable BP leaves a fresh workspace without runs`。
- 在 `ensureRunsDir` 前读取/试验 BP（`fs.accessSync(R_OK)` 或读入 buffer），
  失败即拒绝；或把整个 init 写成 run set 的 staging+rename。
- 不改变正常 init。

## 修复关联

- 期望 `fix: direct`（init 预检）。
- oracle：`openspec/specs/deployment/spec.md:603-614`（rejected init leaves workspace
  unchanged）。
