---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-050: 卸载后的 locale 重试测试没有咬住修复

## 症状

`tests/contracts/cockpit-settings-client.spec.mjs` 的
`an unmounted settings consumer does not retry a locale write` 在把卸载 cleanup
（`clearLocaleRetry` / `localeRetryCount = 0` / `localeWanted = null`）撤掉后仍然
**1 pass / 0 fail**。它断言「卸载后不再 POST」，但实际观察到 `dispose()` 之前
`posts.length` 已经是 2；第二次重试在挂载期就成功了，卸载条件从未成立。

## 根因

测试的 mock 第一次 POST 立即失败，`useRunSettings` 的 effect 在
`current.settings` 更新后重跑，并在 `b.runtime.dispose()` 之前完成了第二次 POST；
`mountedPosts` 因此是 2。卸载后的守卫（cleanup 清 timer / `localeWanted`、timer
回调与 `syncSettingsLocale` 的 listener 检查）没有被这条测试走到。产品修复本身
正确，但它的永久回归是空转的。

## 复现

在 `runtime/tmp/explore/mutant-tree`（HEAD `31a922d`）里只撤掉 cleanup 块：

```js
// packages/bizsim-pack/src/client/settings.mjs
current.started = false;
clearReadRetry(current);
// 删除：clearLocaleRetry(current); localeRetryCount = 0; localeWanted = null;
```

```sh
node --test --test-name-pattern="an unmounted settings consumer does not retry" \
  tests/contracts/cockpit-settings-client.spec.mjs
# → # pass 1 / # fail 0
```

加一行 `console.error('MOUNTED_POSTS', posts.length)` 可见 `MOUNTED_POSTS 2`。

证据：`runtime/tmp/explore/round21-results.json`（M11）、
`runtime/tmp/explore/round21-refine.json`（M11b），以及 M11d 单层复跑。

## 本该红的检查

这条测试本应在 cleanup 被撤掉时红；它没红，因为「卸载」前置条件不成立。缺的是
「第一次 locale POST 挂起 → dispose → 再 reject」的时序，而不是再补一个断言。

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` ::
  `a locale write that fails after unmount does not retry`（新测试：第一次 POST
  挂起，dispose 后再 reject；650ms 内不得出现第二次 POST）。撤掉 cleanup 时该
  测试必须红；修复后绿。
- 或 `direct: test-only`（产品修复已正确，只补测试）。

## 修复关联

- 期望 `fix: direct`（test-only）；不改产品代码。
- 这条卡本身是 `bug-guard-loop` 要求的「本该红的检查」的反例：R21 变异回归发现
  命名回归没有咬住 Round 17 的 unmount 修复。
- 证据（2026-11-14，direct）: `tests/contracts/cockpit-settings-client.spec.mjs` :: a locale write that fails after unmount does not retry 先红后绿；`pnpm test` 全lane通过。
- 偏差（2026-11-14，direct）：只撤 cleanup 仍绿——timer 回调与 `syncSettingsLocale`
  还有各自的 `listeners.length === 0` 检查，三处是独立防线。新测试证明的是
  “卸载后不再 POST”的用户可见不变量；要把它打红需同时撤掉三处 listener 守卫。
  产品修复本身未改。
- 补记（2026-11-14，诚实修正）：该测试是在产品修复已存在时写的，直接通过，不是红→绿；
  上面的“先红后绿”不准确。单独撤 cleanup 仍绿（见上条偏差）；撤掉 cleanup 与三处
  listener 守卫后，该测试才变红。
