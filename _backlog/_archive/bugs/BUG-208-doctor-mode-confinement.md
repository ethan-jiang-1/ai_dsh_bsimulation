---
status: 已修
opened: 2026-11-22
severity: P1
fix: doctor-mode-confinement
review: agent
reviewed: 2026-11-22
reviewer: subagent:53571a1b-0037-48ed-9dc5-19ad2503a563
review_note: backlog:prove-red BUG-208-doctor-mode-confinement RED then GREEN; REVIEW PASS (subagent 53571a1b): exactly two new checks (mode, confinement), warning level for shared+unconfined, dedicated passes, existing ids and exit codes unchanged.
---

# BUG-208: doctor-mode-confinement

## 症状

`docs/guides/66-standalone.md:99-102` 说 `bsim doctor` 检查“……home/profile identity, **mode**,
pack version/digest, …, **workspace confinement**, workspace/run-set type and boundary, and port”，
并且“a shared profile without confinement is a WARN”。

实际 `bsim doctor` 在一个 `profileMode: "shared"`、`workspaceConfined: false` 的 setup 上
**没有任何 mode 行，也没有任何 confinement WARN**（本轮已复现：输出只有
home/dsh/setup-home/setup-profile/profile/pack-selected/pack-dependency/one-of-two/
pack-installed/pack-cli/workspace/run-set/port）。这两个字段只被 `lib/setup-record.mjs` 校验类型，
没有任何消费者。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 的检查表没有实现 mode 与 confinement 两项；
docs 是对用户的承诺，产品从未兑现。`setup.json` 已有 `profileMode`/`workspaceConfined` 数据，
只是没有检查读取它们。boundary：既有的 13 项检查与退出码不变；新增两项不改变其它输出；
`--json` 的 checks 数组多两项。

## 复现

1. 构造一个 `setup.json`：`profileMode: "shared"`、`workspaceConfined: false`、合法 port/pack；
2. `DSH_HOME=<home> bsim doctor --workspace <ws>`；
3. 期望（按 docs）：有 mode 行，且 shared+unconfined 出 WARN；实际：两者都没有。

## 本该红的检查

`tests/` 里没有 doctor 的检查表断言（只有 e2e 断言整体退出码）；docs 的这句话没有任何测试对照。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-207/209（目标解析）

## 修好判据

- 永久回归: `tests/cli/doctor-checks.e2e.mjs` :: `doctor names the profile mode and warns when a shared profile is unconfined`
- boundary: 既有 13 项检查与退出码不变；dedicated 记录出 PASS；缺省字段不误报 WARN。

## 红绿证据

- 先红: `db607c3e`（红测提交）的 `doctor names the profile mode and warns when a shared profile is unconfined`
  失败——`doctor --json` 的 checks 里没有 `mode`/`confinement`。
- 后绿: 同一用例 PASS；新增的 dedicated 反例也绿（setup/doctor 16/16）；`pnpm verify` 21 gates PASS。
- 变异: `pnpm backlog:prove-red BUG-208-doctor-mode-confinement` 在下面的反向补丁上 RED
  （两条 doctor 用例），HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
index 0c2734cf..339d8cb8 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -130,12 +130,2 @@ function setupRecordChecks({ setup, home, profile, allProfiles, add }) {
       : `setup.json records profile ${setup.profile}, selected ${profile}; rerun bsim setup`);
-    // The guide promises these two: a recorded mode, and a WARN when a shared
-    // profile is not confined to the workspace.
-    const mode = typeof setup.profileMode === 'string' ? setup.profileMode : 'dedicated (not recorded)';
-    add('mode', true, mode);
-    const shared = setup.profileMode === 'shared';
-    const confined = setup.workspaceConfined === true;
-    add('confinement', !shared || confined, shared && !confined
-      ? 'a shared profile without workspace confinement can write outside the project; rerun bsim setup with a dedicated profile or confinement'
-      : (confined ? 'workspace confinement is on' : 'a dedicated profile confines the workspace'),
-    'warning');
   } else if (allProfiles.length === 0 && fs.existsSync(setupPath(home))) {
```

## 修复关联

- owner: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`（`setupRecordChecks` 里新增
  `mode` 与 `confinement` 两项；shared+unconfined = `level: warning`）
- 数据源: `packages/bizsim-pack/src/lib/setup-record.mjs`（`profileMode` / `workspaceConfined`）
- 契约: `openspec/specs/deployment/spec.md` 新增 “Doctor reports the recorded mode and confinement”
- 回归: `tests/cli/doctor-checks.e2e.mjs`
- change: `doctor-mode-confinement`
