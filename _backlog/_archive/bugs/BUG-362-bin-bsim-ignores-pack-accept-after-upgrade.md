---
status: 已修
opened: 2026-12-03
severity: P2
fix: upgrade-migration-and-smoke-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:196beb82-2b41-46ac-a275-07fbc17e3f78
review_note: Cluster C8 (BUG-361..367): 7/7 RED->GREEN regressions + real upgrade-smoke.mjs PASS (0.0.9->0.5.6) + 7/7 backlog:prove-red PASS + independent review PASS
---

# BUG-362: Run-local ./bin/bsim ignores state.pack_accept.version and exits 127 after upgrade

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 症状

用 `0.5.6` 创建案件 `case-upgtest`，就地升级 profile 至 `0.5.7`，按文档执行 `bsim accept-pack case-upgtest`（exit 0）：
- `state.json` 记录：`{ created_with: "dsh-bizsim-pack@0.5.6", agent_pack.version: "0.5.6", pack_accept.version: "0.5.7" }`
- `bsim check case-upgtest --gate pack` 返回 exit 0：`PASS pack (agent pack accepted: case dsh-bizsim-pack@0.5.6, current dsh-bizsim-pack@0.5.7 ...; writes continue under the accepted identity)`

但随后在真实安装环境（未设 `BSIM_PACK`）下执行案件内置入口 `./bin/bsim --which` 或 `./bin/bsim status <case>`，**全部 exit 127**：

```text
bsim: case records dsh-bizsim-pack@0.5.6, but DSH_HOME has bizsim@0.5.7; install the recorded pack or set BSIM_PACK
```

结果：所有同 schema 跨版本升级并显式 `accept-pack` 的旧案件，在 Lead / 子代理会话内通过 `./bin/bsim` 操作时会永久失败。

预期行为出处：`openspec/specs/run/lifecycle/spec.md` §A case records its agent pack and migrates or accepts compat explicitly；`docs/distribution/release.md` §Current state（"A same-schema run under a newer pack needs `bsim accept-pack <run>`"）。

## 根因

- **trigger**：同 schema 旧版案件在就地升级并执行 `bsim accept-pack` 后，于未设 `BSIM_PACK` 的真实安装环境中调用 `./bin/bsim` 或 `./bin/bsim.mjs`。
- **mechanism**：`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs::recordedVersion()` 只解析 `state.created_with` 而忽略 `state.pack_accept?.version`，拒绝匹配已接受的新版包。
- **symptom**：`accept-pack` 与 `check --gate pack` 均通过，但 `./bin/bsim --which` / `./bin/bsim status` 全部 exit 127。
- **boundary**：未 `accept-pack` 的旧案件仍严格按 `created_with` 拒绝不匹配版本；已 `accept-pack` 的案件优先解析 `state.pack_accept.version` 并回退 `created_with`。

## 复现

```sh
# 完整自包含复现脚本（隔离 DSH_HOME，构造 0.5.6 案件 → 升版 0.5.7 → bsim accept-pack → 不设 BSIM_PACK 调 ./bin/bsim）
bash runtime/explore/c9-r2-2026-12-02/repro/02-bin-bsim-ignores-pack-accept.sh
# 实际：accept-pack exit 0、check --gate pack exit 0，但 ./bin/bsim --which 与 ./bin/bsim status 均 exit 127
```

证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-02-bin-bsim-ignores-pack-accept.sh.log`。

## 本该红的检查

- 既有 resolver 回归（如 BUG-114）仅覆盖单版本或未 `accept-pack` 的 `created_with` 匹配，未在真实跨版本升级 + `bsim accept-pack` + 无 `BSIM_PACK` 环境下调用 `./bin/bsim`。

## 修复编组

- 编组: cluster
- 共同契约: 跨版本升级、accept-pack、migrate-case、pre-v11 兼容与发布冒烟全链路一致可用（Family F7）
- 同组: BUG-361, BUG-362, BUG-363, BUG-364, BUG-365, BUG-366, BUG-367
- 不并组: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`（独立未决契约 issue，待人工拍板）

## 修好判据

- 永久回归: tests/cli/resolver.e2e.mjs :: run-local bin/bsim honors state.pack_accept.version after upgrade without BSIM_PACK

## 红绿证据

- 先红: `node --test --test-name-pattern="run-local bin/bsim honors state.pack_accept.version after upgrade without BSIM_PACK" tests/cli/resolver.e2e.mjs` -> AssertionError: exit 127 (`case records dsh-bizsim-pack@0.5.6, but DSH_HOME has bizsim@9.9.9`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-362-bin-bsim-ignores-pack-accept-after-upgrade`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs b/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
--- a/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
+++ b/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
@@ -23,18 +23,14 @@ const viaNode = (branch, cli, note = '') => {
   process.exit(result.status ?? 1);
 };
 
-/** The pack version(s) this case accepts in state.json: pack_accept overrides created_with once accepted. */
-function recordedVersions() {
+/** The pack version this case records in state.json (write-once). */
+function recordedVersion() {
   try {
     const state = JSON.parse(fs.readFileSync(path.resolve(here, '..', 'state.json'), 'utf8'));
-    const versions = [];
-    const accepted = typeof state?.pack_accept?.version === 'string' ? state.pack_accept.version.trim() : '';
-    if (accepted) versions.push(accepted);
     const match = /^dsh-bizsim-pack@(\S+)$/.exec(String(state?.created_with ?? ''));
-    if (match && !versions.includes(match[1])) versions.push(match[1]);
-    return versions;
+    return match ? match[1] : null;
   } catch {
-    return [];
+    return null;
   }
 }
 
@@ -74,25 +70,15 @@ if (explicit) {
   viaNode('BSIM_PACK', cli);
 }
 
-const recorded = recordedVersions();
+const recorded = recordedVersion();
 const packs = installedPacks();
-if (recorded.length > 0) {
-  let matched = null;
-  let matchedVersion = null;
-  for (const version of recorded) {
-    const exact = packs.find((pack) => pack.version === version);
-    if (exact) {
-      matched = exact;
-      matchedVersion = version;
-      break;
-    }
-  }
-  if (matched) {
-    viaNode('INSTALLED_PACK', path.join(matched.dir, 'scripts/bsim/cli.mjs'), ` recorded=dsh-bizsim-pack@${matchedVersion}`);
+if (recorded) {
+  const exact = packs.find((pack) => pack.version === recorded);
+  if (exact) {
+    viaNode('INSTALLED_PACK', path.join(exact.dir, 'scripts/bsim/cli.mjs'), ` recorded=dsh-bizsim-pack@${recorded}`);
   } else if (packs.length > 0) {
     const found = packs.map((pack) => `${pack.name}@${pack.version ?? 'unknown'}`).join(', ');
-    const expected = recorded.map((version) => `dsh-bizsim-pack@${version}`).join(' or ');
-    fail(`case records ${expected}, but DSH_HOME has ${found}; install the recorded pack or set BSIM_PACK`);
+    fail(`case records dsh-bizsim-pack@${recorded}, but DSH_HOME has ${found}; install the recorded pack or set BSIM_PACK`);
   }
 } else if (packs.length > 0) {
   // A legacy/imported case records no version: `bizsim` first, then by name.
```

## 修复关联

- 怀疑 owner：`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`
- 关联契约：`openspec/specs/run/lifecycle/spec.md`
