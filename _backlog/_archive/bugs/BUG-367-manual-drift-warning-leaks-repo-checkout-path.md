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

# BUG-367: Installed pack emits checkout-relative repo path packages/bizsim-pack/scaffold in manual-drift warnings

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 症状

在完全隔离、已安装发布 tarball 的 profile 下，对含过期手册的案件执行 `bsim status <case>`，stderr 输出了仓库源码相对路径：

```text
bsim: run manual does not match the pack (stale AGENTS.md, reference/COMMUNICATION.md, reference/OPERATIONS.md, reference/PHASES.md, reference/method-library.md); compare packages/bizsim-pack/scaffold before trusting this run
```

在终端用户机器上根本不存在 `packages/bizsim-pack/scaffold`（实际路径在已装包内的 `scaffold/`）。

预期行为出处：`openspec/specs/platform/distribution/spec.md` §The release artifact is reproducible, data-free, and single-owned（"SHALL exclude ... checkout-relative repo paths"）；`docs/distribution/contract.md`。

## 根因

- **trigger**：对含过期或缺失手册的案件调用 `describeManualDrift(runDir)`（例如 `bsim status`）。
- **mechanism**：`packages/bizsim-pack/src/lib/manual.mjs::describeManualDrift` 硬编码输出仓库源码相对路径 `packages/bizsim-pack/scaffold`。
- **symptom**：终端用户安装的 tarball 在 manual-drift 警告中泄露本机不存在的仓内路径 `packages/bizsim-pack/scaffold`。
- **boundary**：保留 stale/missing/unreadable 明细，仅将指引替换为指向已安装包内 `scaffold/` 手册或 `bsim migrate-case`。

## 复现

```sh
bash runtime/explore/c9-r2-2026-12-02/repro/06-migrate-reclaim-and-manual-drift-path.sh
# 第 1 段在隔离已装 tarball 下运行 bsim status，stderr 出现 compare packages/bizsim-pack/scaffold
```

证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-06-migrate-reclaim-and-manual-drift-path.sh.log`。

## 本该红的检查

- 既有 `pack-artifact` 检查只扫描发布 markdown 文档中的仓内路径泄漏，未扫描 `packages/bizsim-pack/src/` 运行时输出文案。

## 修复编组

- 编组: cluster
- 共同契约: 跨版本升级、accept-pack、migrate-case、pre-v11 兼容与发布冒烟全链路一致可用（Family F7）
- 同组: BUG-361, BUG-362, BUG-363, BUG-364, BUG-365, BUG-366, BUG-367
- 不并组: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`（独立未决契约 issue，待人工拍板）

## 修好判据

- 永久回归: tests/lib/case/portability.e2e.mjs :: describeManualDrift warning never leaks checkout-relative packages/bizsim-pack/scaffold path

## 红绿证据

- 先红: `node --test --test-name-pattern="describeManualDrift warning never leaks checkout-relative packages/bizsim-pack/scaffold path" tests/lib/case/portability.e2e.mjs` -> AssertionError: output matched `/packages\/bizsim-pack\/scaffold/`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-367-manual-drift-warning-leaks-repo-checkout-path`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/manual.mjs b/packages/bizsim-pack/src/lib/manual.mjs
--- a/packages/bizsim-pack/src/lib/manual.mjs
+++ b/packages/bizsim-pack/src/lib/manual.mjs
@@ -75,5 +75,5 @@ export function describeManualDrift(runDir) {
   if (stale.length > 0) parts.push(`stale ${stale.join(', ')}`);
   if (missing.length > 0) parts.push(`missing ${missing.join(', ')}`);
   if (unreadable.length > 0) parts.push(`unreadable ${unreadable.join(', ')}`);
-  return `run manual does not match the pack (${parts.join('; ')}); compare the installed pack's scaffold/ manual or migrate the case before trusting this run`;
+  return `run manual does not match the pack (${parts.join('; ')}); compare packages/bizsim-pack/scaffold before trusting this run`;
 }
```

## 修复关联

- 怀疑 owner：`packages/bizsim-pack/src/lib/manual.mjs`
- 关联契约：`openspec/specs/platform/distribution/spec.md`
