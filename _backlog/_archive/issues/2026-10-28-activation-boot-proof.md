# Issue: 组合激活只有配置字符串，没有 schema/boot/disposer 证明

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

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
- 真 boot 只在 L4 手工探针里发生过（`_backlog/_archive/research/evidence/`），不是 gate。
- 没有 disposer/HMR 卸载残留检查。

## 未决问题

已定（2026-10-28）：

1. **schema 路线被宿主挡住。** 在干净临时 profile 上实测 `--dump-config-schema`
   退出 1，报 `unrecognized Loader tree carrier`（entry 186-197，正好是 preset
   行）。schema proxy 走进 preset config 里的嵌套 `plugins` 列表后丢了
   EntryGroup 身份。所以不能把它当 gate；已在 67 写明，等宿主修。
2. **boot 用 `dsh web`。** 起 `--profile bizsim --port <动态> --no-open`，等端口
   接受 TCP，断言输出无 activation error，再 SIGTERM 收掉。`headless` 需要模型，
   不适合当 keyless 证明。
3. **disposer 不做。** 正常 run 没有插件卸载路径；HMR/重组场景没有可观察入口。
   把它记为限制而不是假装覆盖。

## 下一步

已落地：`profile-smoke` 增加真实 boot（端口 + 无激活错误），由
`install-gate` 在 `pnpm test` 里执行；67 的证明表与 schema 限制说明同步。0 change。

## 方案与取舍

- **schema only**：最便宜，覆盖"配置形状"而不是"激活行为"。
- **schema + boot**：中间态；起停一次 `dsh web --port 0`，超时杀掉，断言没有
  activation error。
- **加 disposer**：最贵，需要 HMR/重组场景；只在真有插件卸载路径时值得。
- 不把 live turn 纳入 CI：需要模型 key。

## 验收标准

- `profile-smoke` 在 profile 起不来、端口不接受、或输出 activation error 时失败。
- `install-gate` 在 `pnpm test` 里执行这条 boot。
- 67 的证明表有一行指向它，并写明 `--dump-config-schema` 被宿主挡住。

## 触发词扫描

活跃触发词逐条过：T-001/003/006/007/008/009/010/011/012/014/017/018/019/020/021
都与"profile 是否真的激活"无关，不触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 只改 release smoke 的验收方式与文档，没有可观察的产品行为。
- not_split_because: boot 证明与 schema 限制说明是同一件事的两面。
- landing_order: profile-smoke -> install-gate -> 67 -> 关闭本卡。

## 落地关联
- change: none (test-only boot proof; schema route blocked by the host)
