---
status: 已修
opened: 2026-11-23
severity: P1
fix: pack-output-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:9dd3bca4-508c-42e0-8988-6bb138a85d51
review_note: backlog:prove-red BUG-215-pack-target-inside-case RED then GREEN. Review PASS (subagent 9dd3bca4): the guard refuses inside and link-into targets, export's local rule is deleted not duplicated, no gate bent. Nits fixed before archive: duplicate scenario removed, created parent covered.
---

# BUG-215: bsim pack --out can overwrite a case file and destroy its state

## 症状

`--out` 指向案例内部的现有文件时，`bsim pack` 直接覆盖它：

```text
$ bsim pack /tmp/case-c2-e2e --out /tmp/case-c2-e2e/state.json
/tmp/case-c2-e2e/state.json
exit 0

$ head -3 /tmp/case-c2-e2e/state.json
# 决策包
- 问题：(H0 pending)
- 建议：有条件进入
```

原来 `state.json` 的 JSON 被替换成 Markdown，案例随即不可读（`bsim status` /
`bsim check` 都失败）。`--out` 也可以指向 `RUN_RECORD.md`、`CURRENT.md`、
`deliverables/FINAL.md` 等任何案例内文件。`bsim export` 对“输出目标在案例内”有
显式拒绝；`bsim pack` 只拒绝目标叶子是 symlink，没有 inside-case 边界。

## 根因

触发：`bsim pack <case> --out <case>/<file>`。
机制：`packages/bizsim-pack/scripts/bsim/commands/pack.mjs` 对 `--out` 做
`path.resolve` + `lstat` 只判 symlink，然后 `fs.mkdirSync(dirname)` +
`fs.writeFileSync(file)`；没有比较 `file` 是否在 `runDir` 内，也没有 `--force`。
`case-export.mjs` 的 `exportCase` 有 `lexicalInside` 拒绝，`pack` 没有复用这条规则。
owner：`packages/bizsim-pack/scripts/bsim/commands/pack.mjs`（`--out` 目标边界）。
boundary：案例外的普通输出路径仍应写成功；输出目标叶子是 symlink 仍拒绝；案例内目标
（含 `state.json`/`FINAL.md`/任意文件）应拒绝并保持案例字节不变；stdout 无 `--out`
路径不变。
证伪：若 `pack --out <case>/state.json` 被拒绝且 state.json 不变，本判断不成立。

## 复现

```sh
cp -R runs/case-c2-e2e /tmp/pack-target
node packages/bizsim-pack/scripts/bsim/cli.mjs pack /tmp/pack-target \
  --out /tmp/pack-target/state.json
head -3 /tmp/pack-target/state.json   # -> # 决策包
```

本轮的临时证据：`runtime/e2e-quality/pack-target`（state.json 已被覆盖，gitignored）。
复核 2026-11-23：`runtime/verify-wave/a` 复现，exit 0，`state.json` 首行变成 `# 决策包`。

## 本该红的检查

`tests/cli/commands.spec.mjs` / `tests/cli/export.e2e.mjs` 测了 export 的 inside-case
拒绝，没有测 pack 的 `--out` 边界；`tests/lib/delivery/pack.e2e.mjs` 测渲染内容，不测
目标路径。检查面停在“pack 输出是只读渲染”，没覆盖“输出目标可以写进案例”。

## 修复编组

- 编组: solo
- 共同契约: a renderer's `--out` must not target a file inside the case it is rendering; the case is input, not output.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/cli/commands.spec.mjs` :: `pack --out refuses a target inside the case`
  以及 `tests/cli/commands.spec.mjs` :: `pack --out still writes outside the case`。
  必须覆盖：state.json/FINAL.md/任意案例内文件被拒绝且字节不变；案例外普通文件仍写；
  symlink 叶子仍拒绝。
- boundary: `bsim pack` 的 stdout 模式、`--json`、渲染内容、`case-export` 行为均不变。

## 红绿证据

- 先红: `tests/cli/commands.spec.mjs` 的 `pack --out refuses a target inside the case`
  失败（`Missing expected exception`）：`pack.run` 返回 0，`state.json` 被渲染页覆写。
- 后绿: 同一用例 PASS；`commands.spec` 全绿、`case-export.spec` 9/9、`export.e2e` 10/10、
  `pack.e2e` 全绿；真实 CLI sighting：案内目标 exit 2 且 `state.json` 哈希不变，案外目标
  exit 0 并写出 `# 决策包`。
- 变异: `pnpm backlog:prove-red BUG-215-pack-target-inside-case` 在下面的反向补丁上 RED
  （`not ok 1 - pack --out refuses a target inside the case`），HEAD 上 GREEN。
- 反向补丁（删掉 `pack.mjs` 的 inside-case 守卫）：

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/pack.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/pack.mjs
@@ -22,7 +22,7 @@
     const out = optionalText(flags, 'out', null);
     if (out) {
       // The case is input, not output: a target inside it would overwrite state.
-      const file = assertOutputOutsideCase(runDir, out, { label: 'pack target' });
+      const file = path.resolve(out);
       let stat = null;
       try {
         stat = fs.lstatSync(file);
```

## 修复关联

- owner: `packages/bizsim-pack/scripts/bsim/commands/pack.mjs`
- guard: `packages/bizsim-pack/src/lib/paths.mjs`（`assertOutputOutsideCase`）
- 对照: `packages/bizsim-pack/src/lib/case-export.mjs`（同一 `assertOutputOutsideCase`，本地 `lexicalInside` 已删）
- 相邻: `packages/bizsim-pack/scripts/bsim/commands/export.mjs`
- 本地证据: `runtime/e2e-quality/pack-target/`（gitignored）
