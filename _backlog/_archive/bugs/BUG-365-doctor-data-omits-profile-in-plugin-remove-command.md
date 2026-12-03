---
status: 已修
opened: 2026-12-03
severity: P2
fix: upgrade-migration-and-smoke-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:196beb82-2b41-46ac-a275-07fbc17e3f78
review_note: Landed in upgrade-migration-and-smoke-integrity (6f7e610c); backlog:prove-red RED->GREEN PASS; independent review PASS
---

# BUG-365: bsim doctor --data prints invalid delete command missing --profile <name>

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 症状

运行 `bsim doctor --home <h> --profile bizsim --no-port --data --json`，`profile` 与 `pack` 两行给出的删除命令均缺少 `--profile <profile>` 参数：
- `profile.delete`: `"dsh plugin remove dsh-bizsim-pack; the profile stays"`
- `pack.delete`: `"dsh plugin remove dsh-bizsim-pack"`

在 pinned DSH `0.2.1-rc.5` 上原样执行该命令直接以 **exit 1** 失败且未移除插件：

```text
error: required option '--profile <name>' not specified
```

对照：`packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs` 正确输出了 `dsh plugin --profile ${profile} remove dsh-bizsim-pack`。

预期行为出处：`openspec/specs/platform/deployment/spec.md` §Doctor（"`doctor --data` (`--json`) SHALL print every deployment fact with path, mode, owner, and delete note"）；`docs/distribution/contract.md`。

## 根因

- **trigger**：执行 `bsim doctor --data`（含 `--json`）查看 `profile` 与 `pack` 的删除提示命令。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 硬编码 `dsh plugin remove dsh-bizsim-pack`，遗漏 pinned DSH 必需的 `--profile ${profile}` 参数（对照 `commands/uninstall.mjs` 已携带 `--profile ${profile}`）。
- **symptom**：用户照抄删除命令在 pinned DSH 上直接报 `error: required option '--profile <name>' not specified`。
- **boundary**：对默认 `bizsim` 与任意自定义 `--profile <name>` 均输出 `dsh plugin --profile <profile> remove dsh-bizsim-pack`。

## 复现

```sh
bash runtime/explore/c9-r2-2026-12-02/repro/05-doctor-data-missing-profile-flag.sh
# 实际：doctor --data 输出不含 --profile；原样执行 dsh plugin remove dsh-bizsim-pack exit 1
```

证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-05-doctor-data-missing-profile-flag.sh.log`。

## 本该红的检查

- `doctor --data` 测试未校验输出的删除命令字符串在真实 pinned `dsh` CLI 上可执行（或未断言包含 `--profile <profile>`）。

## 修复编组

- 编组: cluster
- 共同契约: 跨版本升级、accept-pack、migrate-case、pre-v11 兼容与发布冒烟全链路一致可用（Family F7）
- 同组: BUG-361, BUG-362, BUG-363, BUG-364, BUG-365, BUG-366, BUG-367
- 不并组: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`（独立未决契约 issue，待人工拍板）

## 修好判据

- 永久回归: tests/cli/setup-data.e2e.mjs :: doctor --data delete hints include --profile <name> for default and custom profiles

## 红绿证据

- 先红: `node --test --test-name-pattern="doctor --data delete hints include --profile <name> for default and custom profiles" tests/cli/setup-data.e2e.mjs` -> AssertionError: `dsh plugin remove dsh-bizsim-pack` missing `--profile custom-p`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-365-doctor-data-omits-profile-in-plugin-remove-command`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
--- a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -360,8 +360,8 @@ export const doctor = {
         dataRow('run-set', runSet, 'product data inside your project', 'delete one run directory manually; bsim never deletes a run'),
       ] : []),
       dataRow('sessions', path.join(home, 'sessions'), 'DSH session logs', 'do not delete from bsim; DSH has no session delete API'),
-      dataRow('profile', dir, 'DSH profile', `dsh plugin --profile ${profile} remove dsh-bizsim-pack; the profile stays`),
+      dataRow('profile', dir, 'DSH profile', 'dsh plugin remove dsh-bizsim-pack; the profile stays'),
       dataRow('profile-patch', path.join(dir, 'cordis.patch.yml'), 'DSH config; the user owns this file', 'edit the profile patch; the product writes no rows'),
-      dataRow('pack', installed, 'installed package', `dsh plugin --profile ${profile} remove dsh-bizsim-pack`),
+      dataRow('pack', installed, 'installed package', 'dsh plugin remove dsh-bizsim-pack'),
       dataRow('cli', path.join(installed, 'scripts', 'bsim', 'cli.mjs'), 'data CLI inside the pack', 'remove the pack from the profile'),
     ] : null;
```

## 修复关联

- 怀疑 owner：`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`
- 对照参考：`packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs`
