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

# BUG-048: bsim setup --create 在校验前创建受保护目录

## 症状

`bsim setup --home <home> --workspace <home>/project --create` 在拒绝 workspace 之前
已经执行 `fs.mkdirSync(candidate)`，所以退出码 2 的失败命令仍然创建了
`<home>/project`：

```text
status 2
stderr: workspace .../home/project is inside the DSH home ...; choose a project directory outside it
home exists true
home entries [ 'project' ]
ws exists true
```

即“拒绝的 setup”在受保护根（home）里留下了目录；同样的路径若指向 pack 内部，
也会先在 pack 里建目录再拒绝。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/setup.mjs:132-136`：

```js
const candidate = path.resolve(requestedWorkspace);
if (flags.create === true && !fs.existsSync(candidate)) fs.mkdirSync(candidate, { recursive: true, mode: 0o700 });
wsTarget = assertWorkspace(candidate, { packRoot: pack.root, home });
```

创建发生在 `assertWorkspace` 之前；home/pack 守卫在创建之后才生效。

## 复现

```sh
base=$(mktemp -d)
node packages/bizsim-pack/scripts/bsim/cli.mjs setup \
  --home "$base/home" --workspace "$base/home/project" --create
# status 2; "$base/home/project" exists
```

## 本该红的检查

`tests/cli/setup*.mjs` 覆盖了 home/pack 的拒绝，但没有 `--create` 与受保护路径组合；
缺少“拒绝前后目录不出现”的断言。

## 修好判据

- 永久回归: `tests/cli/setup-boundaries.e2e.mjs` :: `a refused --create leaves the protected root untouched`；
  断言 `home/project` 与 pack 内目标都不存在。
- 顺序改为先对 `candidate` 做 `assertWorkspace`（或至少做 pack/home 包含检查），
  再 `--create` 建目录；`--create` 只应创建已验证路径。
- `--create` 的正常路径仍然创建 workspace。

## 修复关联

- 期望 `fix: direct`（setup 的一处顺序）。
- oracle：`openspec/specs/deployment/spec.md` 的 setup 要求
  “SHALL refuse a path that is ... inside the pack, the home, or a DSH-owned root”。
- 证据（2026-11-14，direct）: `tests/cli/setup-boundaries.e2e.mjs` :: a refused --create leaves the protected root untouched 先红后绿；`pnpm test` 全lane通过。
