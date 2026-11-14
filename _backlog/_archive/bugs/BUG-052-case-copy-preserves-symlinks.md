---
status: 已修
opened: 2026-11-14
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-052: adopt/migrate 复制源 case 的符号链接到目标

## 症状

`bsim adopt` 与 `bsim migrate-case` 会把源 case 里的符号链接原样复制到目标，
即使链接指向 case 外部：

```text
adopt 0
target exists true
lstat symlink true
read target secret
```

源 `logs/leak.txt -> /tmp/secret.txt`，目标仍是 symlink，读取得到外部内容。目标
run bundle 不是自包含的，可把外部文件读进后续 projection/export。

## 根因

- `packages/bizsim-pack/src/lib/case-adopt.mjs`：`countTree` 跳过 symlink
  （`if (entry.isSymbolicLink()) continue`），`cpSync` 默认 `dereference:false`
  复制 symlink；前后计数都不计它，所以 verification 也发现不了。
- `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs` 的 `copyTree` 明确
  `fs.symlinkSync(fs.readlinkSync(from), to)`。
- 对照 `case-export.mjs` 的 `collect` 明确 `throw refusing to export a symlink`。

## 复现

```sh
bsim init --workspace <src> --slug s ...
ln -s <tmp>/secret.txt <src>/runs/case-s/logs/leak.txt
bsim adopt <src>/runs/case-s --workspace <dst>
# exit 0; <dst>/runs/case-s/logs/leak.txt is a symlink; readFile gives secret
```

## 本该红的检查

`tests/cli/adopt.e2e.mjs`/`tests/lib/case/*` 没有 symlink 源；`export` 的 symlink
拒绝没有复用到 adopt/migrate。

## 修好判据

- 永久回归: `tests/cli/adopt.e2e.mjs` ::
  `adopt refuses a symlink in the source case`（migrate 同）；
  或若产品选择 dereference，目标必须是普通文件且不能指向 case 外。
- adopt/migrate 在复制前遍历 `lstat`，拒绝任何 symlink（与 export 一致）；
- 失败时不留 staging/target（与现有 cleanup 一致）。

## 修复关联

- 期望 `fix: direct`（copy 路径的 symlink guard）。
- oracle：`case-export` 的「refusing to export a symlink」；run bundle 自包含。
- 证据（2026-11-14，direct）: `tests/cli/adopt.e2e.mjs` :: adopt refuses a symlink in the source case 先红后绿；`pnpm test` 全lane通过。
- 补充（2026-11-14）: `tests/cli/commands-errors.e2e.mjs` :: `migrate-case refuses a source symlink and leaves no target` 覆盖 migrate 的同一守卫（修复后补测；2026-11-14 变异验证：撤回后该测试变红）。
