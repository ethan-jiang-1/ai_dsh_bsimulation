---
status: 已修
opened: 2026-12-03
severity: P2
fix: client-lifecycle-and-case-scoping
review: agent
reviewed: 2026-12-03
reviewer: subagent:33c1bce9-3ab2-4889-860e-2110fd0f2c06
review_note: C7a client-lifecycle-and-case-scoping verified on ab6f9b33: 165/165 client tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-412: CaseDocActions cachedBriefText ignores runRoot and copies an unrelated cached case brief to clipboard while reporting Copied

> 严重度暂以 `P2` 占位，待人工分诊定级（涉及跨案件数据串写到剪贴板并误报成功，建议重点分诊）。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。

## 症状

当 `store` 缓存有先前查看的 `case-A`（如 `CONFIDENTIAL CASE A REASON`）时，用户在 `case-B/deliverables/FINAL.md` 点击「一页纸 / Copy」按钮：如果 `GET /bizsim/final?run=/ws/runs/case-B` 返回 404 或失败，`doc-actions.mjs` 的 `cachedBriefText(t)` 不接收也不匹配 `runRoot`，直接遍历 `Object.keys(store)` 抓取第一个带 `brief.call` 的缓存条目，将 **`case-A` 的简报内容写入剪贴板**，同时按钮文案显示 **`已复制`**（`copiedWrongCaseBrief: true`）。

预期行为出处：`openspec/specs/cockpit/ui/spec.md`（scoped read-only actions）、`openspec/specs/cockpit/projection/spec.md`、`CHARTER.md` §5（禁止跨案混用数据）。

## 根因

- **trigger**：`store` 中已缓存案件 A 的投影，用户在案件 B 的 `deliverables/FINAL.md` 点击复制一页纸按钮且 `GET /bizsim/final?run=<case-B>` 返回非 200 或空内容。
- **mechanism**：`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs::cachedBriefText(t)` 不接收也不比对 `runRoot`，遍历 `Object.keys(store)` 返回第一个带 `brief.call` 的缓存条目；且无匹配内容时仍将空占位文案写入剪贴板并报告 `copied`。
- **symptom**：跨案件泄露 `case-A` 的简报内容到剪贴板并向用户显示 `已复制` / `Copied`。
- **boundary**：当 `store` 中存在 `p.run.path`（或非 `session:` 的键）精确匹配规范化 `runRoot` 的缓存条目时，仍允许作为本案件回退复制；无匹配时不得写入剪贴板也不得显示 `已复制`。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave1b-docactions-and-copy.mjs
# 实际：copiedWrongCaseBrief=true, copiedText="case-A\nno_go\nCONFIDENTIAL CASE A REASON", 按钮显示 "已复制"
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave1b-docactions.json`。

## 本该红的检查

- `doc-actions` 测试未覆盖多案件缓存存在且目标 `/bizsim/final` 404 时的回退行为。

## 修复编组

- 编组: cluster
- 共同契约: 客户端异步生命周期、dispose 隔离、generation 守卫与按 runRoot 严格隔离的缓存回退（Family F9a）
- 同组: BUG-407, BUG-408, BUG-409, BUG-410, BUG-412
- 不并组: BUG-352/372/411/413/414（C7b：UI 状态路由、双语词典完整度与错误文案本地化）

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: CaseDocActions cachedBriefText scopes fallback strictly to runRoot and refuses cross-case copy

## 红绿证据

- 先红: `node --test --test-name-pattern="CaseDocActions cachedBriefText scopes fallback strictly to runRoot and refuses cross-case copy" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> FAIL (`must never copy case-A cached brief when case-B /bizsim/final fails`)
- 后绿: 同一命令 -> pass (1/1); 全部客户端契约测试 165/165 pass
- 变异: `pnpm backlog:prove-red BUG-412-doc-actions-copy-final-leaks-other-case-brief`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
@@ -36,6 +36,3 @@
     if (!p || !p.brief || !p.brief.call) continue;
-    var runPath = normalizeRunKey(p.run && p.run.path);
-    var keyPath = /^session:/.test(key) ? null : normalizeRunKey(key);
-    if (runPath !== target && keyPath !== target) continue;
     var summary = [
       p.run && p.run.id ? p.run.id : '',
```

## 修复关联

- 修复 change：`client-lifecycle-and-case-scoping`
- 落地系统路径：`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-expert-onboarding.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`cachedBriefText(runRoot)` 仅匹配 `p.run.path` 或非 `session:` 键等于规范化 `runRoot` 的本案缓存；无匹配时返回 `null`，`copyOnePager` 不写剪贴板且将按钮置为 `docActions.emptyFinal` 而非 `docActions.copied`。
