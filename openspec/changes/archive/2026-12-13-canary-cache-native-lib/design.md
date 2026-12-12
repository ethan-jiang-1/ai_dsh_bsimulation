# Design

## Context

- Checked rejected: `R-001`（`vendor/dsh` 只读）、`R-012`（tagged/上游范围不重切）。本变更只改 CI 缓存路径与 key，不触 vendor 内容。
- 触及面：deterministic CI 接线；无 model-visible 面。

## Goals / Non-Goals

**Goals**

1. 缓存命中时恢复的 vendored 树能加载 `node-addon-system`（`native/system/packages/entry/lib`）。
2. 用一个可回归的文本断言锁住"每个缓存块都覆盖 native JS 产物 + key 版本"。
3. 首次 v3 run 重新构建，回填完整缓存。

**Non-Goals**

- 不修 Windows canary（`T-019`）。
- 不改变构建脚本的产物断言。
- 不删旧 v2 缓存（GitHub 会按 LRU 淘汰；新 key 不再命中它）。

## Decisions

**D1 · 增加 `native/system/packages/*/lib`，而不是只加 `entry/lib`。** 缓存块用通配符匹配同层的平台包（`darwin-arm64` 等）与 entry；将来新增 package 不需要再改缓存。

**D2 · key 从 v2 升到 v3。** 仅改路径而不换 key 会让旧缓存继续命中，修复不会生效；v3 强制一次完整构建并写入完整缓存。

**D3 · 守卫断言路径与 key，而不是运行一次假缓存。** 在 `checks` lane 对 workflow 文本做确定性断言，能看见"路径被删/ key 被退回"；真正的 boot 由远端 `keyless` 观察。

## Alternatives

- **只加 `native/system/lib`**：该目录不存在（`entry` 包在 `packages/` 下），会继续漏。
- **在 `pnpm install` 后强制 `pnpm --dir vendor/dsh run build`**：每个 run 都付完整构建成本，且与缓存设计冲突。
- **在 `vendor-build.sh` 加无缓存断言**：命中缓存时脚本根本不运行，看不见问题。
- Promote to openspec/rejected/: no (CI 缓存接线，不改变产品路线)

## Risks / Trade-offs

- 首次 v3 run 变慢（完整构建）；之后命中完整缓存。
- 缓存体积略增（`native/system/packages/*/lib` 很小）。
- 守卫是文本断言，若 workflow 结构大改需同步；测试会以具名错误提示。

## Migration Plan

- none：GitHub Actions 按 key 自动分流；旧 v2 缓存不再命中。

## Open Questions

<!-- 无 -->
