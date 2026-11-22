---
status: 已修
opened: 2026-11-23
severity: P1
fix: case-move-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:5b566b3a-79f8-4a3b-8dcc-234adc34300b
review_note: backlog:prove-red BUG-218-restore-target-parent-symlink RED then GREEN (own reverse patch; see the card). Review PASS (subagent 5b566b3a).
---

# BUG-218: bsim restore --to follows a symlinked parent and moves the case outside the run set

## 症状

`restore --to <ws>/link/runs/restored`，其中 `<ws>/link` 是指向 run set 外的 symlink：

```text
$ bsim restore /tmp/ws/runs/.archive/case-x__... --to /tmp/ws/link/runs/restored
restored case-c2-e2e -> /tmp/ws/link/runs/restored
exit 0

$ ls /tmp/outside/runs
restored
```

`restoreCase` 的 `assertCaseTarget(target)` 只做 lexical 检查（父目录 basename 是
`runs` 即通过），没有对目标父路径 `realpath`/`assertContainedPath`；随后
`fs.renameSync(source,target)` 跟随 `link` 把案件移出 run set。BUG-209 修了
“restore target 必须在某个 run set 内”，但 symlinked 父目录仍然逃逸。

## 根因

触发：restore 的 `--to` 父路径中有 symlink。
机制：`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `restoreCase` 用
`assertCaseTarget(target)`（lexical）+ `renameSync`；没有校验 `target` 的真实路径是否
仍在目标 run set 的 canonical root 下。命令报告 lexical 路径，真实落点在 run set 外。
owner：`packages/bizsim-pack/src/lib/case-archive.mjs`（`restoreCase` 的目标边界）。
boundary：普通 `--to <workspace>/runs/<case>` 仍工作；非空目标仍拒绝；`--to` 不在
run set 内仍拒绝（BUG-209）；目标父目录是 symlink 时应拒绝或 canonicalize 后显示真实
路径；source 侧行为不变。
证伪：若 restore 对 symlinked 父目录拒绝且 `/tmp/outside/runs` 无 `restored`，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws
bsim init --workspace /tmp/ws --slug x --bp tests/fixtures/bp/sample.md --type quick_review
bsim archive /tmp/ws/runs/case-x --yes
ARCHIVED=$(ls -d /tmp/ws/runs/.archive/case-x__* | grep -v '\.json$')
mkdir -p /tmp/outside/runs
ln -s /tmp/outside /tmp/ws/link
bsim restore "$ARCHIVED" --to /tmp/ws/link/runs/restored
ls /tmp/outside/runs     # restored
```

本轮证据：`runtime/e2e-quality/archive-link-ws`、`import-link-ws/link`、
`import-link-out/runs`（gitignored）。
复核 2026-11-23：`runtime/verify-wave/d` 复现，exit 0，案件落在
`outside/runs/restored`。

## 本该红的检查

`tests/lib/case/case-archive.spec.mjs` 测了 restore 的 run-set 边界、非空目标、
sidecar，没有目标父目录 symlink；`tests/cli/archive.e2e.mjs` 用普通目录。BUG-209 的
permanent regression 只覆盖“target outside runset”，不覆盖“lexically inside but
physically outside”。

## 修复编组

- 编组: cluster（carried）
- 共同契约: see BUG-216-archive-destination-symlink — a case command judges only
  the path components it was named; a symlinked parent may not relocate a restore
  out of the run set it names.
- 同组: BUG-216-archive-destination-symlink（主）, BUG-217-import-target-parent-symlink,
  BUG-219-archive-symlink-source
- 不并组: BUG-209 (lexical run-set boundary) is fixed; BUG-214 is the purge audit leaf.
- 落地顺序: 1/1（change `case-move-containment`）
- 扫过: `bsim migrate-case --to` 走同一个 `assertRunSetChild`，同一 change 里加一条
  case 锁住（同一 guard，不另开卡）。

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `restore refuses a symlinked target parent`
  以及 `tests/cli/archive.e2e.mjs` :: `restore does not move through a symlinked parent`。
- boundary: 正常 restore、非空目标拒绝、run-set 外拒绝（BUG-209）均不变；目标不存在时
  创建 staging 的行为不变。

## 红绿证据

- 先红: `tests/lib/case/case-archive.spec.mjs` 的 `restore refuses a symlinked target parent`
  失败（`Missing expected exception`）：`restoreCase` 经 `<ws>/link` 把案件移出 run set。
- 后绿: 同一用例 PASS；`case-archive.spec` 13/13、`archive.e2e` 10/10。
- 变异: `pnpm backlog:prove-red BUG-218-restore-target-parent-symlink` 在下面的反向补丁上 RED
  （`not ok 1 - restore refuses a symlinked target parent`），HEAD 上 GREEN。
- 反向补丁（删掉 `restoreCase` 的目标链守卫）：

```diff
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -143,8 +143,6 @@
   if (to) assertRunSetChild(target);
   // The restore target names <workspace>/runs/<case>: judge all three components,
   // so a symlinked workspace or runs directory cannot relocate the move.
-  const workspace = path.dirname(path.dirname(target));
-  assertRealPath(path.dirname(workspace), target, { label: 'restore target' });
   if (fs.existsSync(target)) {
     if (!fs.statSync(target).isDirectory()) throw new Error(`restore target is not a directory: ${target}`);
     if (fs.readdirSync(target).length > 0) throw new Error(`restore target is not empty: ${target}`);
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-archive.mjs`（`restoreCase`）
- 对照: `packages/bizsim-pack/src/lib/paths.mjs`（`assertContainedPath`/`canonicalPath`）
- 相邻: `packages/bizsim-pack/src/lib/case-export.mjs`（import，BUG-217）
- 本地证据: `runtime/e2e-quality/archive-link-ws/`、`import-link-ws/link`（gitignored）
