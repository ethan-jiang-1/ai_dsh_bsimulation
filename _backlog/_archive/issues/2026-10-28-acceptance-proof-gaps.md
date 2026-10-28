# Issue: 验收矩阵的 T0 证明（T2/T4 已拆出）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

第二轮对 FAQ 24 §07 的验收矩阵，发现三条"已有实现、没有可重复证明"的面。
本卡收口 T0（技能目录解析），T2（组合激活）与 T4（模型可见回放）各自拆成独立
卡，因为它们需要不同的证明手段和不同的成本：

- T2 → [`2026-10-28-activation-boot-proof`](2026-10-28-activation-boot-proof.md)
- T4 → [`2026-10-28-model-visible-replay`](2026-10-28-model-visible-replay.md)

T0 的问题：`tests/contracts/presets.test.mjs` 原来只 grep `bundledSkillDir:`
这一行，没有对 `!!js` 表达式求值，也没有断言解析出来的目录里真的有 skill。如果
`baseUrl` 的假设错了，bundled root 会静默为空。

## 当前情况

新增测试 `every preset bundledSkillDir resolves to a real skill root`：

- 对五个 preset 分别取出 `bundledSkillDir: !!js "…"` 表达式；
- 在临时目录里模拟已安装 profile（`node_modules/dsh-bizsim-pack/presets/<role>/skills`）；
- 用 `pathToFileURL(<profile>/cordis.patch.yml)` 作为 `baseUrl` 求值；
- 断言解析结果以 `<role>` 结尾、目录存在、至少有一个 `SKILL.md`；
- 同时断言每个 preset 仍然 `includeDefaultRoots: false`（D77 的回归守卫）。

## 未决问题

none: T0 已有 keyless 证明；T2/T4 的开放问题在各自卡上。

## 下一步

关闭本卡；T2/T4 按各自卡的下一步推进。

## 方案与取舍

- **求值 + 目录断言，而不是 grep 表达式**：grep 证明不了运行时解析；求值能抓住
  `baseUrl` 布局变化和空 root。
- **临时目录 + 复制 skills，而不是 symlink**：避免 Windows 权限与跨平台差异。
- **不把 DSH 的 catalog 拉进测试**：那需要挂载 `skill-filesystem`；本测试证明的
  是"根解析正确"，catalog 的装载由 T2 卡负责。

## 验收标准

- 当 `bundledSkillDir` 解析为空或指向不存在的目录时，测试失败并指出角色。
- 五个 preset 都保持 `includeDefaultRoots: false`。
- `pnpm test` 的 preset 契约套件通过；67 的证明表指向这条测试。

## 触发词扫描

活跃触发词逐条过：T-001/003/006/007/008/009/010/011/012/014/017/018/019/020/021
都与"技能根在安装后能否解析"无关，不触发。T-021 是相邻的用户根问题，不因本卡
触发（本卡只证明包内根）。

## Change map
- change_count: 0
- changes: none
- why_this_many: 纯测试补充，没有可观察行为变化，也不需要契约措辞。
- not_split_because: 一条测试断言一个解析性质；拆开只会重复 setup。
- landing_order: presets 测试 -> 67 证明行 -> 关闭本卡。

## 落地关联
- change: none (test-only T0 proof; T2/T4 split into 2026-10-28-activation-boot-proof and 2026-10-28-model-visible-replay)
