# Issue: 用户方法论没有落点（U 平面被配置关掉了）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Feature

## 问题与期望结果

24 §3.1 把 "经验" 的落点写成四种：全局 AGENTS.md、skill 根、项目经验、结构化记忆。
BizSim 现在只有一个：**全局 AGENTS.md**（`agent-instructions` 的根没有被 preset
改掉，所以 `$DSH_HOME/AGENTS.md` 与 `~/.agents/AGENTS.md` 仍然进链）。用户自己的
"house method / 检查表"没有落点：

- `presets/lead/preset.patch.yml` 里 `skill-filesystem` 是
  `includeDefaultRoots: false` + 只给 `bundledSkillDir`，所以项目根、用户根、
  `customSkillDirs` 都没有被扫描；
- 只能每个 case 改一次 `method-library.md` 快照（漂移只警告），或者 fork pack。

期望：给出一个明确答案——不开、开、或只开 "数据" 不开 "技能"——并把它写进
67 的 deliberate exceptions。

## 当前情况

- `skill-filesystem` 的默认根是 project `.dsh/skills`(100)、`.agents/skills`(200)、
  `customSkillDirs`(300)、`$DSH_HOME/skills`(400)、`~/.agents/skills`(500)、
  bundled(600)。`includeDefaultRoots: false` 只关掉 project/user/bundled 默认，
  `customSkillDirs` 仍然会被扫描。
- 所以最小改法是一行 YAML：`customSkillDirs: [$DSH_HOME/bizsim/skills]`，加上
  `bsim setup` 建空目录与 doctor 一行；rank 300 会盖过 rank 600 的包内同名 skill。
- 代价：`agent_pack.behaviorDigest` 只算 pack，用户根一变，同一个 digest 的 case
  行为就变了；`accept-pack` 也看不见。
- 现状的 "确定性" 是刻意的：一个 case 的 procedure 完全由 pack 版本决定。

## 未决问题

已定：**A（不开）**，ethan1 2026-10-28 拍板。理由：

- 开 `customSkillDirs` 会让"同 schema + 同 digest = 同一 procedure"不成立，而这
  正是 case 身份承诺的地基；要开就必须同时把用户根纳入身份（见 T-020 的相邻问题）。
- 用户并非没有出口：case 的 `AGENTS.md` / 方法快照可改；deployer 也可以在 profile
  patch 里自己加 `skill-filesystem` 行（受支持的覆盖方式）。
- 这个选择不是永久关闭：T-021 给出可观察的复开条件。

## 下一步

已落地：67 的 deliberate exceptions 第 7 条、67 的 R7、80 的 "User extension has
exactly two doors"、D77、T-021。0 change，本卡 `已结` 归档。

## 方案与取舍

- **A 不开（选定）**：零风险；用户每次改快照；"可复用经验"仍然没有一等公民。
- **B 只开数据不开技能**：需要一个新的 "house source" 配置项，等于给 `setup.json`
  长一个 knob，与 "setup.json 只记部署" 冲突；未选。
- **C 开 skill 根**：DSH 原生、一行 YAML；但会撕开 digest 承诺，除非同时记录用户
  根的内容哈希并在 case 里可见；留到 T-021 再评估。
- 不选 "把用户方法提交进 pack"：24 R7 明确说包只发只读、与版本绑定的知识。

## 验收标准

- 67 的 deliberate exceptions 有一条明确的 A/B/C 结论，且与 `behaviorDigest` 的
  文字一致。
- 80 的数据卡有对应的 "two doors" 段落，并指名 D77。
- 选 A 后没有预设外的 skill 被发现，`pnpm test` 的 preset 契约测试不变。
- 复开条件写在 `_backlog/triggers.md` T-021。

## 触发词扫描

活跃触发词逐条过：T-001/003/006/007/008/009/010/011/012/014/017/018/019 涉及
preset 拆分、分布/基线/咨询/执行/非 BP 输入、跨 run 偏好、重开、罗盘、树图、
run-protocol 拆分、retention、Windows——都与 "用户方法放哪" 无关，不触发。
本决策新建 T-021 作为复开条件；T-020 是相邻的身份问题，不因本卡触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 决定 A 是文档立场（67/80）+ 一条 D-line，没有可观察行为变化。
- not_split_because: 一个问题（house method 放哪）只有一个答案；拆开只会重复同一句。
- landing_order: 67 -> 80 -> D77 -> T-021 -> 关闭本卡。

## 落地关联
- change: none (decision A: 67/80 docs + D77 + T-021; no behavior change)
