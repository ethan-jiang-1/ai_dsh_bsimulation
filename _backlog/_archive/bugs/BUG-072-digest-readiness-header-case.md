---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-document-header-identity
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-072 RED then GREEN; pnpm test 1206, verify:fast PASS.
---

# BUG-072: v2 basis digest 只按小写 readiness 表头规范化

## 症状

`basis_digest_version: 2` 本应让 readiness 变更不影响 digest；只有**小写**
`readiness` 表头生效，大写/混合大小写表头时 readiness flip 会改变 digest：

```text
Readiness stable? false
readiness stable? true
READINESS stable? false
```

而 `sources` gate 的 header 解析是大小写不敏感的（`sectionTable` 小写化），
所以 `Readiness` 表头的合法 run 会通过 sources 检查，却破坏 v2 digest 契约。

## 根因

`packages/bizsim-pack/src/lib/digest.mjs` 的 `canonicalBasisText`：

```js
const headerIndex = cells.indexOf('readiness');
```

直接比较原始 cell；没有 lowercase/trim，因此 `Readiness`/`READINESS` 永远不匹配。
`canonicalLedger` 对 JSON 的 key 仍按 `readiness`；JSON key 是固定小写，没问题。

## 复现

```sh
# v9 state + basis_digest_version 2；Sources header Readiness/readiness/READINESS；
# 改 basis.md + sources.json 的 readiness；只有 lowercase 稳定
```

## 本该红的检查

`tests/lib/gates/sources.spec.mjs:129` 的 v2 digest 测试只用小写表头；
`sources` gate 接受任意大小写表头，digest 没有对应负例。

## 修好判据

- 永久回归: tests/lib/gates/sources.spec.mjs :: a v2 digest ignores readiness with a mixed-case header
- `canonicalBasisText` 用 lowercase/trim 后的 header 匹配 readiness 列，与
  `sectionTable` 的 header 语义一致。
- v1 位置规则不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="a v2 digest ignores readiness with a mixed-case header" tests/lib/gates/sources.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-072-digest-readiness-header-case`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/digest.mjs a/packages/bizsim-pack/src/lib/digest.mjs
index df3e1c2..58af5cb 100644
--- b/packages/bizsim-pack/src/lib/digest.mjs
+++ a/packages/bizsim-pack/src/lib/digest.mjs
@@ -46,7 +46,7 @@ function canonicalBasisText(text, version = 1) {
     if (!inSources || !line.trim().startsWith('|')) continue;
     const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
     if (version >= 2 && readinessIndex < 0) {
-      const headerIndex = cells.map((cell) => cell.trim().toLowerCase()).indexOf('readiness');
+      const headerIndex = cells.indexOf('readiness');
       if (headerIndex >= 0) {
         readinessIndex = headerIndex;
         continue;
```

## 修复关联

- fix: `2026-11-14-document-header-identity`（同域 bug 共享一个 fix change）。
- oracle：`openspec/specs/simulation-basis/spec.md:116-128`（v2 digest 按 header
  名规范化）；`sources` gate 的 header 大小写不敏感。
- 落地: `packages/bizsim-pack/src/lib/digest.mjs`, `tests/lib/gates/sources.spec.mjs`
