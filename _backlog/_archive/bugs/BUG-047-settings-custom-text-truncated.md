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

# BUG-047: run-settings 的 custom 文本被静默截断到 500 字

## 症状

POST `/bizsim/run-settings` 的 custom 文本超过 500 字时返回 **200**，但响应和
`runs/_run-settings.json` 都只存前 500 字，尾部静默丢失：

```text
{"status":200,"sentChars":768,"returnedChars":500,"storedChars":500,
 "tailKept":false,"lostChars":268,"responseField":"custom"}
```

页面随后渲染被截断的 requirement，H0 把它复制进 posture `note`——用户以为完整
要求已被消费。次要问题：`{locale:" en "}` 因为不 trim 被当成未知值，静默保留旧
locale，而不是记录 `en` 或拒绝。

## 根因

- `packages/bizsim-pack/src/lib/run-settings.mjs:76-78`：`textOf` =
  `trim().slice(0,500)`；`slice` 没有报错/标记，`normalizeRunSettings` 与 route 都
  以为完整。
- `run-settings.mjs:188-189`：`requested === 'zh' || requested === 'en'` 不 trim
  `" en "`，于是回落到 recorded。

## 复现

```sh
node runtime/tmp/explore/audit-server/04-settings-truncation.mjs
# 768 -> 500 stored; tail lost; locale " en " -> null
```

## 本该红的检查

`tests/lib/cockpit/run-settings.spec.mjs` 测了空 custom 与映射，没有“超长 custom
必须拒绝或完整保存”的断言；locale 只测了 `null`/非法值，没测前后空格。

## 修好判据

- 永久回归: `tests/lib/cockpit/run-settings.spec.mjs` ::
  `an over-long custom is refused with a field error, not truncated`，以及
  `a locale with surrounding whitespace records the trimmed value`。
- 二选一：把 custom 长度上限变成显式 validate（400 + `code/field` + 页面提示），
  或去掉 `slice` 存完整文本；不能 200 静默丢数据。
- locale 先 trim 再判定；非法值仍保留 recorded。

## 修复关联

- 期望 `fix: direct`（textOf 上限 + locale trim）。
- oracle：`openspec/specs/cockpit/spec.md:483-499`（file stores the custom text）、
  `:524-540`（custom text copied into posture note）；run-protocol v11 posture 要求
  真实 `note`。
- 证据（2026-11-14，direct）: `tests/lib/cockpit/run-settings.spec.mjs` :: an over-long custom is stored in full, not truncated 先红后绿；`pnpm test` 全lane通过。
