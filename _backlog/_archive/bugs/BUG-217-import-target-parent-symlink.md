---
status: 已修
opened: 2026-11-23
severity: P2
fix: case-move-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:5b566b3a-79f8-4a3b-8dcc-234adc34300b
review_note: backlog:prove-red BUG-217-import-target-parent-symlink RED then GREEN (own reverse patch; see the card). Review PASS (subagent 5b566b3a).
---

# BUG-217: bsim import follows a symlinked target parent and writes the case outside the named target

## 症状

`bsim import <tar> <ws>/link/case-imported`，其中 `<ws>/link` 是指向 `<ws>` 外目录的
symlink。命令成功，但案件落在链接目标（lexical 路径仍是 `<ws>/link/...`）：

```text
$ ln -s /tmp/outside /tmp/ws/link
$ bsim import /tmp/case.tar /tmp/ws/link/case-imported
imported case-c2-e2e to /tmp/ws/link/case-imported
exit 0

$ ls /tmp/outside
case-imported
$ ls /tmp/ws/link
case-imported     # 同一物，经链接
```

`importCase` 的 `assertCaseTarget(target)` 只做 lexical 检查（`assertCaseRoot` 看
pack/home；import 的目标本身不要求是 run-set 子目录），没有对目标父目录做 `realpath`/
`assertContainedPath`；随后 `fs.mkdirSync(parent)`、`mkdtempSync(parent)`、
`renameSync(staging,target)` 全部跟随父 symlink。命令报告 lexical 路径，真实落点在
`<ws>` 外；与 `restore --to` 的 run-set 边界（BUG-209）不是同一条规则，但同样缺少
`realpath` 父路径检查。

## 根因

触发：import 目标的某个父目录是 symlink。
机制：`packages/bizsim-pack/src/lib/case-export.mjs` 的 `importCase` 只用
`assertCaseTarget`（lexical）；`packages/bizsim-pack/src/lib/paths.mjs` 的
`assertContainedPath`/`canonicalPath` 没有进入 import 的父路径检查。命令报告的还是
lexical 路径，用户看不到真实落点。
owner：`packages/bizsim-pack/src/lib/case-export.mjs`（`importCase` 目标边界）。
boundary：普通目标仍创建（包括合法的 `<ws>` 外目标）；目标在 pack/home 仍拒绝；
非空/已存在仍拒绝；目标父目录是 symlink 时应拒绝或明确 canonicalize 并显示真实路径；
import 的 manifest/hash 校验不变。
证伪：若 import 对 symlinked 父目录拒绝且 `/tmp/outside` 无 `case-imported`，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws
bsim init --workspace /tmp/ws --slug x --bp tests/fixtures/bp/sample.md --type quick_review
mkdir -p /tmp/outside
ln -s /tmp/outside /tmp/ws/link
bsim export /tmp/ws/runs/case-x --out /tmp/case.tar
bsim import /tmp/case.tar /tmp/ws/link/case-imported
ls /tmp/outside        # case-imported
```

本轮证据：`runtime/e2e-quality/import-link-ws/link` -> `import-link-out`（gitignored）。
复核 2026-11-23：`runtime/verify-wave/c` 复现，exit 0，案件落在链接目标
`outside/case-imported`。

## 本该红的检查

`tests/lib/case/case-export.spec.mjs` 测了 manifest/hash/traversal/非空目标，没有目标
父目录 symlink；`tests/cli/export.e2e.mjs` 用普通目录。BUG-209 的 run-set 边界只在
restore 上落了 case。

## 修复编组

- 编组: cluster（carried）
- 共同契约: see BUG-216-archive-destination-symlink — a case command judges only
  the path components it was named; a symlinked target parent may not silently
  relocate an import.
- 同组: BUG-216-archive-destination-symlink（主）, BUG-218-restore-target-parent-symlink,
  BUG-219-archive-symlink-source
- 不并组: BUG-209 (restore target) is fixed; BUG-221 shares `importCase` but is
  imported identity, not a path.
- 落地顺序: 1/1（change `case-move-containment`）

## 修好判据

- 永久回归: `tests/lib/case/case-export.spec.mjs` :: `import refuses a symlinked target parent`
  以及 `tests/cli/export.e2e.mjs` :: `import does not write through a symlinked parent`。
- boundary: 普通 import、manifest 校验、非空目标、run-set 外合法目标（如 `/tmp/case`）
  的行为由 owner 明确；不能只修 symlink 而破坏正常目标。

## 红绿证据

- 先红: `tests/lib/case/case-export.spec.mjs` 的 `import refuses a symlinked target parent`
  失败（`Missing expected exception`）：`importCase` 经父链接把案件写到 `<ws>` 外。
- 后绿: 同一用例 PASS；`case-export.spec` 8/8、`export.e2e` 10/10。
- 变异: `pnpm backlog:prove-red BUG-217-import-target-parent-symlink` 在下面的反向补丁上 RED
  （`not ok 1 - import refuses a symlinked target parent`），HEAD 上 GREEN。
- 反向补丁（删掉 `importCase` 的父路径守卫）：

```diff
--- a/packages/bizsim-pack/src/lib/case-export.mjs
+++ b/packages/bizsim-pack/src/lib/case-export.mjs
@@ -106,7 +106,6 @@
   assertCaseTarget(target);
   // The import names its target parent: a symlinked parent may not silently
   // relocate the new case. Missing ancestors are created as real directories.
-  assertRealPath(path.dirname(path.dirname(target)), target, { label: 'import target' });
   if (fs.existsSync(target)) {
     if (!fs.statSync(target).isDirectory()) throw new Error(`import target is not a directory: ${target}`);
     if (fs.readdirSync(target).length > 0) throw new Error(`import target is not empty: ${target}`);
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-export.mjs`（`importCase`）
- 对照: `packages/bizsim-pack/src/lib/paths.mjs`（`assertContainedPath`/`canonicalPath`）
- 相邻: `packages/bizsim-pack/scripts/bsim/commands/archive.mjs`（restore 的 run-set 边界，不同规则）
- 本地证据: `runtime/e2e-quality/import-link-ws/`、`import-link-out/`（gitignored）
