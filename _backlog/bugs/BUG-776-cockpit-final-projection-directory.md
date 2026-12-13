---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
---

# BUG-776: A FINAL.md directory reads as 'pending close' in the cockpit with no degraded state

## 症状

两个逐字节相同的已关闭案件，一个 `FINAL.md` 是文件，一个是目录：

~~~text
[OK ] projection {"final":{"path":"deliverables/FINAL.md","exists":true},"errors":[],"readErrors":[]}
[DIR] projection {"final":{"path":"deliverables/FINAL.md","exists":false},"errors":[],"readErrors":[]}
render OK : … 已关闭 | 阻塞 | 已关闭并交付 | …
render DIR: … 已关闭 | 阻塞 | 待关闭与交付 | …（无降级 banner、无 FINAL 链接）
bsim check <DIR> --gate final -> FAIL final - deliverables/FINAL.md is not a regular file inside the case
~~~

`/bizsim/final` 路由对该目录返回 400 `symlink-final`（另一面已拒绝）。契约：`cockpit/projection/spec.md` 要求所有 FINAL 消费者对可用性一致。

## 根因

`packages/bizsim-pack/src/cockpit/projection.ts` 的 `finalProjection` 只看 `finalFile().isFile`，不抛错就没有 `errors`；`process.ts` 的 `finalPresent` 同样。于是 rail 把「目录」当成「尚待交付」。边界：FINAL 缺失仍是 closed_pending；正常文件仍 delivered。

## 复现

~~~sh
node --import tsx/esm runtime/explore/client-explorer/verify-final.spec.ts
# 或运行 client-explorer 的 verify-final 套件
~~~

## 本该红的检查

gate-space：projection/process 的 FINAL kind；BUG-744/745 只改 gate 与 writer。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-752（glob 写受保护文件）、BUG-755（receipt 权威）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.ts` :: `a FINAL directory is a degraded deliverable, not a pending one`
- 边界: FINAL 缺失/正常文件的既有 label 不变；`/bizsim/final` 的 400 不变。

## 修复关联

`packages/bizsim-pack/src/cockpit/projection.ts`、`packages/bizsim-pack/src/cockpit/process.ts`、`tests/lib/cockpit/cockpit-process.spec.ts`。
