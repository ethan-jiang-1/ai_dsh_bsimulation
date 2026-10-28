# Issue: 组合激活只有配置字符串，没有 schema/boot/disposer 证明

> 立卡: 2026-10-28 | 状态: 推敲中 | 类型: Task

## 问题与期望结果

FAQ 24 §07 的 T2 要求"组合/激活"有可重复证明：patch 被装载、行真的激活、卸载后
不残留。现在只有 `checks/release/profile-smoke.mjs` 对 `dsh --dump-config` 的
输出做字符串匹配——FAQ 自己说这不证明激活。

本卡从 `2026-10-28-acceptance-proof-gaps` 拆出（T0 已单独解决）。

## 当前情况

- `profile-smoke` 跑 `dsh plugin add` + `--dump-config` + `doctor`，不查
  `--dump-config-schema`，不 boot。
- 实测 `dsh --dump-config-schema` 需要 `--profile`，所以它只能放在已经有
  profile 的 `profile-smoke` 里，不能当纯 keyless 单测。
- 真 boot 只在 L4 手工探针里发生过（`_backlog/research/evidence/`），不是 gate。
- 没有 disposer/HMR 卸载残留检查。

## 未决问题

- schema 校验：`--dump-config-schema` 输出的是 JSON Schema 还是别的？先跑一次
  `dsh --profile <p> --dump-config-schema` 看输出，再决定断言形状。
- boot 用哪个面：`dsh web --port 0 --no-open` 起停，还是 `dsh headless` 空跑？
  前者更接近真实，后者更轻。
- disposer：卸载 bundle 后重跑 `--dump-config` 只能证明行消失，证明不了
  `ctx.effect` 清理；要不要在 boot 日志里断言 "disposed"？

## 下一步

先做 `--dump-config-schema`（一行，放 profile-smoke），再定 boot 面的成本；
够便宜就一条 change，否则只把 schema 项落地，boot/disposer 留本卡。

## 方案与取舍

- **schema only**：最便宜，覆盖"配置形状"而不是"激活行为"。
- **schema + boot**：中间态；起停一次 `dsh web --port 0`，超时杀掉，断言没有
  activation error。
- **加 disposer**：最贵，需要 HMR/重组场景；只在真有插件卸载路径时值得。
- 不把 live turn 纳入 CI：需要模型 key。

## 验收标准

- `profile-smoke` 对 `--dump-config-schema` 的非零退出或坏 schema 失败。
- 若做 boot：一次真实启动在没有激活错误时通过，并在插件抛错时失败。
- 67 的证明表有一行指向该证明。
