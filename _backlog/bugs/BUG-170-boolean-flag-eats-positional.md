---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: none
---

# BUG-170: the flag parser gives a boolean flag the next positional

## 症状

从当前 run 里运行 `bsim adopt --move "$WANTED" --workspace "$W2"`。exit 0，
`source` 是当前 run 而不是 `$WANTED`，`target` 是当前 run 的 copy，
`moved:false`；`$WANTED` 没被动。`--move` 是 valueless boolean，却把
`$WANTED` 当成自己的值吃掉，adopt 再回退到 cwd。

## 根因

[args.mjs](../../packages/bizsim-pack/scripts/bsim/args.mjs) 的 parse 给每个
`--flag` 消费后面任意非 `--` token，即使该 flag 是 boolean；
[adopt.mjs](../../packages/bizsim-pack/scripts/bsim/commands/adopt.mjs) 的
`flags.move === true` 因此为 false，positional 也变成 `$WANTED`（被吞）。
owner：`packages/bizsim-pack/scripts/bsim/args.mjs`。boundary：需要值的
`--workspace/--profile/--home` 仍消费下一个 token；boolean 的 `--move/--yes/
--json` 不消费；缺值 usage error。证伪：`adopt --move <case>` 的 source 是
`<case>`，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §3：
`cd $CURRENT; bsim adopt --move $WANTED --workspace $W2` → exit 0，source 是
`$CURRENT`，`$WANTED` untouched。

## 本该红的检查

CLI 的 boolean/valued flag 解析。现有
[adopt.e2e.mjs](../../tests/cli/adopt.e2e.mjs) 和
[commands-errors.e2e.mjs](../../tests/cli/commands-errors.e2e.mjs) 只测缺值
text flag 和未知 flag，没有 boolean 在 positional 前。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/commands-errors.e2e.mjs` :: `a boolean flag does not consume the next positional`
  同时保持 `--workspace/--profile/--home` 的取值、缺值错误、`--json/--yes`。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `args.mjs`。同类位置：
[BUG-169](BUG-169-adopt-no-positional-cwd-move.md) 的 cwd 回退。
