# Design

## Context

- egress deny 先例：`tools/pre-execute` 返回 `{kind:'deny', reason}` 即拒绝（restricted web/shell 两半），模型收到 reason 为工具错误结果。
- 现钩子以 `runDir` 为门槛——事故的 Ask 在 H0（无 run），故新谓词必须**在 run 门槛之前**。
- preset 行：`tool-ask-user config: mode: timed / timeout: 600`；timed schema 允许 per-call 覆盖且引导 `-1`。

## Goals / Non-Goals

- Goals：`-1` Ask 在执行前被拒并指明补救；提示（persona+H0 技能）从源头禁止传 timeout；契约用例锁配置与提示，AgentLoop 用例锁 deny。
- Non-Goals：composer 绑定 pending-ask / 提问卡收附件 / schema 钳制（vendor gap → issue 卡）；不动 600s；不 deny 其他 timeout 值（正数覆盖仍属产品允许范围，预设提示已禁）。

## Decisions

- 谓词放 `hitl/egress.mjs`（与 shell/web 决策同屋，index.js 只接线）；run 无关、tool 无关早退。
- deny 理由写成给模型的可操作补救（"call it without timeout so the preset's 600s timed budget returns pending"）——deny+retry 即修复路径。
- 提示侧只加一句不新起段（字节预算）；persona 一处 + start 技能 H0 卡一处（事故现场）。

## Alternatives

- 等待宿主提供 preset 级 `-1` 钳制：拒绝——vendor 排期不可控，且 deny hook 今天就能落地。
- 只写提示不加 deny：拒绝——`-1` 的 schema 文案就在引导模型违规，提示无牙时无任何红线。
- deny 一切 per-call timeout（含正数）：拒绝——超出卡内断言（无限等待才是钉死机制），扩大拒绝面无证据支持。

## Risks / Trade-offs

- 模型收到 deny 后重试不传 timeout：多一步往返，换来回合必然有界。
- pre-execute 在高频率路径上：谓词为两个早退比较，零 I/O。

## Migration Plan

- none: 纯增量行为。

## Open Questions

- none
