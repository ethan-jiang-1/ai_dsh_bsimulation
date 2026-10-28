# Issue: case 的身份钉住的是 pack，不是组合

> 立卡: 2026-10-28 | 状态: 已结 | 类型: 未定

## 问题与期望结果

24 §4 说 "智能体 = Host 共享的 loop + 会话选中的 preset + 该会话的数据"。BizSim 的
`state.agent_pack` 只钉住第一个：`pack-id.mjs` 的 `BEHAVIOR_SURFACE` 是
`package.json/cordis.patch.yml/presets/src/scripts`，算的是**已安装 pack 的字节**。

DSH 允许用户在 profile 的 `cordis.patch.yml` 里用 `- id: preset-lead` 整段覆盖
preset（67 的 D8 也承认用户会覆盖）。这种覆盖：

- 不改变 `agent_pack.digest`；
- `bsim accept-pack` 拦不住；
- `run_schema_version` 也不变。

所以 "同 schema + 同 digest = 同一个行为契约" 这句话今天只对 pack 成立，对组合不
成立。期望：要么把卡上的措辞降到 pack 级并承认这个边界，要么在 `bsim session` 时
记录组合（preset id + profile patch 指纹）作为审计字段。

## 当前情况

- `state.agent_pack` 在 `init` 时写入，`accept-pack` 只比较 pack identity。
- session 的第一条 `session` 事件带 `agentPreset`（`bsim trace` 已经在读它），
  profile patch 的位置由 `profile-patch.mjs` 解析（doctor 已在用）。
- 80 与 67 原来都没有写 "digest 覆盖到哪一层"。
- 80 的 "Migration and compatibility" 把 behavior digest 当作行为等价物。

## 未决问题

已定：**A（只降措辞）**，ethan1 2026-10-28 拍板。理由：

- `linked_profile` 在 link 时刻采样，无法诚实地说它是 "创建这条 session 的
  profile"；一个只能说 "linked" 的字段会给人虚假的精确感。
- 把 profile patch 纳入 `behaviorDigest` 更糟：每次 profile 配置变化都会要求
  `accept-pack`，把部署噪声变成 case 的兼容性事故。
- 因此先把 80/67/README 的措辞钉在 pack 级；真出现 "同一 case 在两个 profile 下
  结论不同" 时再按 T-020 做 B。

## 下一步

已落地：80 的 compatibility 段与 "Trust model"、67 的 R2 都写明 pack-level；
D78、T-020。0 change，本卡 `已结` 归档。

## 方案与取舍

- **A 只降措辞（选定）**：诚实、零成本；用户覆盖 preset 时 case 不会留下痕迹。
- **B 记录组合身份**：有痕迹，但采样时刻不精确；profile patch 是 DSH 拥有的文件，
  CLI 只能读、不能证明它就是 session 创建时的那份。留到 T-020。
- 不选 "把 profile patch 纳入 behaviorDigest"：见上。
- 不新增 session 事件类型；`agentPreset` 从既有事件读。

## 验收标准

- 80 的 compatibility 段与 67 的 R2 明确写 pack-level。
- pack README 的 Data 段同样写 pack-level。
- `docs/decisions.md` 没有新增 "digest 覆盖 profile" 的不实承诺。
- 复开条件写在 `_backlog/triggers.md` T-020。

## 触发词扫描

活跃触发词逐条过：T-001/003/006/007/008/009/010/011/012/014/017/018/019 涉及
preset 拆分、分布/基线/咨询/执行/非 BP 输入、跨 run 偏好、重开、罗盘、树图、
run-protocol 拆分、retention、Windows——都与 "身份是否覆盖组合" 无关，不触发。
本决策新建 T-020 作为复开条件；T-021 是相邻的用户根问题，不因本卡触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 决定 A 是 80/67/README 的措辞修正 + 一条 D-line，没有可观察行为变化。
- not_split_because: 一个问题（身份覆盖到哪一层）只有一个答案；拆开会让三处措辞
  各自漂移。
- landing_order: 80 -> 67 -> README -> D78 -> T-020 -> 关闭本卡。

## 落地关联
- change: none (decision A: pack-level wording + D78 + T-020; no behavior change)
