---
status: 已结
opened: 2026-11-12
type: Feature
review: user
reviewed: 2026-11-12
reviewer: human:bowhead
review_note: User approved the card scope and directed landing on 2026-11-12; protected approvals are D117/D118. Implementation verified by full pnpm verify (17 gates), pnpm test (1021+ tests after the final rerun), and live zh-CN/en page observations; no separate line-by-line user review.
---

# Issue: 中英文双语：界面默认中文，案件交付语言可选

> 立卡：2026-11-12 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论：现在做；方案已定；两个 protected 变更创建时需 `human:bowhead` 按 D-line 复核 ｜ 可关闭：否
> 来源：用户 2026-11-12 指令——插件应同时支持中文和英文，缺省用中文启动；先彻底审视代码，再提交 issue 准备落地。
> 关联：[D42/D65/D94/D79](../../docs/decisions.md)、[host-boundary spec](../../openspec/specs/host-boundary/spec.md)、[45-cockpit-copy](../../docs/design/45-cockpit-copy.md)、[2026-10-23 bilingual live check](../../_backlog/_archive/research/2026-10-23-bilingual-locale/observation.md)。

## 问题与期望结果

用户要求：这个插件同时支持中文和英文，缺省启动时用中文。

这句话今天不能直接落成“把文案翻译一遍”，因为产品里有三个不同的语言面，外加一条必须写进入口链的文案纪律，现状各不相同：

1. **界面**（shell + cockpit）：`zh`/`en` 两套字典已经完整（各 250 个 key），切换机制也接好了；但**没有默认值**，DSH 在浏览器语言不匹配时回退 `en`，所以全新安装默认是英文。更麻烦的是 [host-boundary spec](../../openspec/specs/host-boundary/spec.md) 仍写着“dedicated `bsim setup` 加 `locale.preference: zh`”，而 [setup 代码](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs) 早已不写 profile row——**spec 与代码相反**。
2. **案件交付物**：Lead/Analyst/Critic/Panelist/Validator 五个 preset 把“面向用户的文字用简体中文”写死（如 [lead:26](../../packages/bizsim-pack/presets/lead/preset.patch.yml)），[COMMUNICATION.md:8](../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md) 也只有中文模板；`state.json` 没有 `language` 字段，所以英文案件**无法被创建或稳定复现**。`bsim pack` 的一页纸（[pack.mjs:153](../../packages/bizsim-pack/src/lib/pack.mjs)）写死中文；`bsim brief` 的标记块（[brief-render.mjs:109](../../packages/bizsim-pack/src/lib/brief-render.mjs)）则是英文结构——两者不是一个语言轴的产物。
3. **既有案件**：全部按中文写；没有 `language` 字段；用户要求的是“支持两种语言”，不是“把历史案件翻译一遍”。

期望结果（可观察、可验收）：

- **默认中文**：全新 Web profile、没有任何 `locale` 设置、浏览器不是中文时，页面 `lang=zh-CN`，shell 和 cockpit 都是中文；用户在 Settings 选 English 后持久生效，再切回中文也生效。安装 **不写** profile patch，也不调用 `setLocale`。
- **案件语言可选**：新案件记录 `language`（`zh`|`en`）；首次安装默认 `zh`，之后默认取创建时的界面语言（界面语言不可得时 `zh`）。中文案件从决策卡、五行简报、verdict 理由到一页纸都是中文；英文案件同一套结构用英文。界面语言与案件语言可以不同（中文界面 + 英文交付物是合法组合）。
- **既有案件不迁移**：没有 `language` 的案件按 `zh` 读；`CURRENT.md`、`bsim pack` 的输出与今天一致（除多一行 `language: zh`）。不重写 `state.json`，不做自动翻译。
- **结构标识符不翻译**：`FINAL.md` 的章节名、`FINAL`/`DECISION.json`/`B-*`/`D-*`/`DEC-*`/`PEV`/`run`/`schema`、文件路径、哈希、枚举值保持英文；翻译的是**面向用户的正文和标签**。
- **Day-one 文案纪律**：UI 字典已经先天双语，但“以后每一个界面字符串都必须双语”目前只散落在 [45-cockpit-copy](../../docs/design/45-cockpit-copy.md) 和 [client README](../../packages/bizsim-pack/src/client/README.md)，入口链（`AGENTS.md`/`CHARTER.md`）没有一行，测试也只测两本字典 key 集相等——新增一个只进 `zh` 的 key 或一个 `tr(t, 'missing.key')` 仍然会绿。本卡把这条纪律落到**唯一 owner + day-one 入口 + 可红的检测器**，不新建 docs 页面。

明确不做（本卡边界，理由见 `## 方案与取舍`）：

- 不翻译内部 agent 程序：五个 preset 的中文 persona、英文 skill 文件、case 手册（`AGENTS.md`/`README.md`/`PHASES.md`/`OPERATIONS.md` 等）是给模型看的程序，不是交付物；只把“输出语言规则”改成案件语言。
- 不翻译 `FINAL.md` / `bsim brief` 的结构标题：`final` gate 按 `## Decision brief` 等英文标题检查（[final.mjs:9](../../packages/bizsim-pack/src/lib/gates/final.mjs)），把标题翻成中文会破坏 gate 和审计；一页纸 `bsim pack` 才是给人看的本地化页面。
- 不在本卡做 CLI 文案双语（`bsim --help`、错误、`setup`/`doctor` 输出）；CLI 是 operator/agent 面，英文错误是技术标识，另卡处理。
- 不在本卡做 README/安装手册的双语文档对；本卡只改因行为变化而失真的**事实句**。
- 不为“模型是否真的用对了语言”新增 gate；语言是写作契约，靠 preset/reference/审阅，不靠机器判定。

## 当前情况

### 1. 界面：字典完整，默认值和文案纪律缺席

| 证据 | 现状 |
|---|---|
| [10-dictionaries-zh.js](../../packages/bizsim-pack/src/client/parts/10-dictionaries-zh.js) / [11-dictionaries-en.js](../../packages/bizsim-pack/src/client/parts/11-dictionaries-en.js) | 各 250 个 key，键集一致；`cockpit-client.test.mjs` 断言 parity |
| [60-registration.js:15](../../packages/bizsim-pack/src/client/parts/60-registration.js) | `ctx.locale.register(NS, { zh: ZH, en: EN })`，注册完整 |
| [60-registration.js:6](../../packages/bizsim-pack/src/client/parts/60-registration.js) | `localeId()` 返回 host 当前 active；没有插件侧默认 |
| [40-helpers.js:19](../../packages/bizsim-pack/src/client/parts/40-helpers.js) | 只有 `Intl.RelativeTimeFormat` 在缺 locale 时回退 `'zh'`；`t()` 不适用 |
| [cordis.patch.yml](../../packages/bizsim-pack/cordis.patch.yml) | 没有 `locale` 行；注释明确“does not choose the profile's default preset or locale” |
| [locale-default.test.mjs:11](../../tests/contracts/locale-default.test.mjs) | 当前契约是“bundle 不得设置 locale”；与用户新要求相反，必须同 diff 改 |
| [CHARTER.md](../../CHARTER.md) | 9 个 invariant，没有 copy/bilingual invariant；入口链不会在 day one 提醒“界面字符串必须双语” |
| DSH [locale client:109](../../vendor/dsh/packages/client/locale/src/client/index.ts) | `FALLBACK_LOCALE = 'en'`；浏览器无匹配语言时就是英文 |

已具备、不要重做：`locale/zh.json` 与 `locale/en.json` 的 `meta`、client 的 250-key 双字典、`ctx.locale.register/bind`、以及 [45-cockpit-copy](../../docs/design/45-cockpit-copy.md) 的“prose 本地化 + 标识符英文”规则。缺的是**默认值**和**案件语言**，不是字典；本卡把 45 的固定“Chinese”参数化为 case language，不另起一套文案规范。

但“以后每个界面字符串都必须双语”没有强制：`cockpit-client.test.mjs` 主要断言两本字典的 key 集相等，外加少量具体 key/标题（[cockpit-client.test.mjs:251](../../tests/contracts/cockpit-client.test.mjs)）；如果新代码写 `tr(t, 'new.someLabel')` 而只往 `zh` 加 key，测试仍然绿，界面在 `en` 下直接显示 key（`tr` 的 fallback 就是 key，见 [20-style.js:31](../../packages/bizsim-pack/src/client/parts/20-style.js)）。`10-dictionaries-zh.js` 之外的中文字面量也没有扫描。入口链 `AGENTS.md`/`CHARTER.md` 没有一行指向 45，新 agent 改 UI 时不会在 day one 看到这条纪律。这不是字典缺口，而是**纪律缺口**。

历史不是没做过：2026-10-23 的 `bilingual-locale` 曾用 bundle 顶层 `- id: locale` + `config.preference: zh`，live check 得到 `lang=zh-CN`、中文 shell/cockpit；profile patch 的 `en` 能覆盖它（[observation](../../_backlog/_archive/research/2026-10-23-bilingual-locale/observation.md)）。D65 以“shared profile 会被改变”为由把它降为 setup 的职责；D94 又以“profile 属于用户、locale 是 Settings 字段”为由让 setup 只记录、不写 row。两次收紧之后，**默认中文的机制完全消失了**，而 spec 没有跟着改。

### 2. 案件交付：输出语言写死在 prompt 里

| 证据 | 现状 |
|---|---|
| [lead:26](../../packages/bizsim-pack/presets/lead/preset.patch.yml)、[analyst:21](../../packages/bizsim-pack/presets/analyst/preset.patch.yml)、[critic:22](../../packages/bizsim-pack/presets/critic/preset.patch.yml)、[panelist:20](../../packages/bizsim-pack/presets/panelist/preset.patch.yml)、[validator:20](../../packages/bizsim-pack/presets/validator/preset.patch.yml) | 五个 preset 都写“面向用户的文字用简体中文；标识符…English” |
| [executive-language.test.mjs:19](../../tests/contracts/executive-language.test.mjs) | 测试把这条中文规则钉死；英文案件会被同一测试判为违规 |
| [COMMUNICATION.md:8](../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md) | 只有中文五行模板与 H0/H1/H2 卡片模板；没有英文对 |
| [state.mjs:62](../../packages/bizsim-pack/src/lib/state.mjs) | `newState()` 没有 `language`；`validateState` 也不校验 |
| [init.mjs:139](../../packages/bizsim-pack/src/lib/init.mjs) | `initRun` 只收 `runType`/`question`；`bsim init` 没有 `--language` |
| [navigation.mjs:196](../../packages/bizsim-pack/src/lib/navigation.mjs) | 实时 compass `deriveCompass` 不带 language；模型只能从 prompt 得到固定中文 |
| [pack.mjs:7](../../packages/bizsim-pack/src/lib/pack.mjs) / [pack.mjs:153](../../packages/bizsim-pack/src/lib/pack.mjs) | 一页纸的 enum 与标题全中文（`进入`/`决策包`/`未提供`） |
| [brief-render.mjs:109](../../packages/bizsim-pack/src/lib/brief-render.mjs) | brief 标记块标题全英文；这是 `FINAL` 的结构，不是本轮要翻译的对象 |

本地实测（2026-11-12，临时 workspace + `runtime/lang-probe`）：

- `bsim init ...` 输出的 JSON 没有 `language`；`state.json` 没有该字段。
- 生成的 `CURRENT.md` 是英文（`# CASE`、`## Where this is`、`## Next`）。
- 同一案件的 `bsim pack` 输出中文 `# 决策包`；`bsim brief` 的缺件错误是英文 `bsim: brief: missing assessment/DECISION.json`。
- 三个面同时存在，正好说明“语言”不是一个开关，而是三个 owner。

### 3. spec / docs / code 三个说法互相矛盾

| 载体 | 它说 | 代码实际 |
|---|---|---|
| [host-boundary spec:106](../../openspec/specs/host-boundary/spec.md) | dedicated `bsim setup` 加 `locale.preference: zh` 和 `agent-preset-registry.default: lead` | [setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs) 只写 `setup.json`；[profile-smoke.mjs:143](../../checks/release/profile-smoke.mjs) 断言安装和 setup 都不写 profile patch |
| [40-cockpit.md:148](../../docs/design/40-cockpit.md) | “client renders `zh` when the user has expressed no preference” | `localeId()` 返回 host active；无偏好时 DSH 回退 `en`；`'zh'` 只存在于 relativeTime 的兜底 |
| [45-cockpit-copy.md:66](../../docs/design/45-cockpit-copy.md) | `locale-default.test.mjs` “pins the bundle default and the no-forced-locale rule” | 该测试断言 bundle **没有** locale 行，只保留 no-forced-locale |
| [67-dsh-pack-conformance.md:22](../../docs/guides/67-dsh-pack-conformance.md) / [pack README:16](../../packages/bizsim-pack/README.md) / [_dist/安装手册.md:98](../../_dist/安装手册.md) | bundle 不设 locale 默认；中文界面是用户设置 | 与代码一致，但与用户新要求相反；行为变更后这些事实句必须改 |
| [D42](../../docs/decisions.md) → D65 → [D94](../../docs/decisions.md) | D42 曾用 bundle 默认 zh；D65 改成 setup；D94 让 setup 只记录 | 结果是谁都不设默认；D94 的理由是“locale 是 Settings 同一个字段，setup 写了用户改完留一条修不掉的行” |

这不是单纯缺功能，而是**当前 spec 有一条未实现的 requirement**。本卡必须先决定默认机制，再谈翻译；否则会把一个假 spec 当成现状继续叠。

### 4. DSH 提供的语言能力与边界

读 vendor（`vendor/dsh` 只读）后确认：

- **默认链**：schema defaults → composition base → user layer（[settings types:29](../../vendor/dsh/packages/settings/settings/src/types.ts)）。bundle patch 的 `config` 是 **base**；Settings 的写入是 **user**，永远覆盖 base。`- id:` 覆盖整行；profile patch 在 bundle 之后，所以 profile 的 `en` 也覆盖 base。[profile-smoke.mjs:193](../../checks/release/profile-smoke.mjs) 正是这个场景：shared profile 显式 `en` 安装后仍是 `en`。
- **无强制写入**：`setLocale()` 是唯一用户写入入口（[locale client:255](../../vendor/dsh/packages/client/locale/src/client/index.ts)）；插件不应调用它。bundle base 不需要写任何用户文件。
- **注册完整字典**：`register(ns, {zh, en})` 要求同 ns 的 key 集一致（[locale client:400](../../vendor/dsh/packages/client/locale/src/client/index.ts)）；本 pack 已满足。
- **自定义 preset 的 name/description 不能本地化**：[agent-preset schema:19](../../vendor/dsh/packages/preset/agent-preset/src/index.ts) 是 `z.string()`，[presetDisplayText](../../vendor/dsh/packages/preset/agent-preset-registry/src/display.ts) 只对内置 preset 走字典。五个 preset 的 `description` 是中文（如 [lead:8](../../packages/bizsim-pack/presets/lead/preset.patch.yml)），英文界面会显示中文描述——这是 host 缺口，本卡不 vendor edit，也不假装已解决。
- **Node 侧没有 locale 服务**：`bsim` 在 Host 进程外运行，只能自己拥有一个极小的 `zh`/`en` 文案表；不能读 `ctx.locale`。

### 5. 相关决策的现状

- **D42**：bundle 默认 zh；profile/user 覆盖；标识符英文。**机制被 D65 取代，但机制本身是 live-verified 的。**
- **D65**：bundle 是 polite guest，不设 global default preset/locale；dedicated setup 才设。动机是“装进已有 profile 会改到无关 session”。
- **D94**：profile 属于用户；setup 只记录，不写 row；locale 是 Settings 的用户设置。动机是“setup 写的 row 和 Settings 同字段，用户改完留下修不掉的行”。
- **D79**：用户可见 run 输出固定简体中文 + 英文标识符；五行简报/三张卡由 preset 规则 + `COMMUNICATION.md` 承载。

关键区别：**D94 反对的是 setup 写用户 profile 的 `locale` row；bundle 的 `config.preference` 是 composition base，不是用户文件，也不是 `setLocale`。** 它不会留下修不掉的 row，用户 Settings 一改就覆盖。D65 的“shared profile 会变”仍然成立，但只在“shared profile 且用户从未选过语言”时发生；这正好是用户要的默认。新的 D-line 需要把这个区别写清楚，而不是笼统地恢复 D42。

### 6. 已跑过的检查（不是模型行为声明）

- `node --test tests/contracts/locale-default.test.mjs tests/contracts/executive-language.test.mjs`：5/5 pass（现状被测试钉住）。
- 临时 workspace 跑 `bsim init`/`status`/`pack`/`brief`：确认无 `language`、CURRENT 英文、pack 中文、brief 错误英文。
- 静态读 [profile-smoke.mjs](../../checks/release/profile-smoke.mjs) 的 shared/standalone 场景：bundle 默认 locale 不会写 profile patch；显式 profile `en` 会覆盖 base。落地后应把“shared profile 无偏好”补成显式场景。

## 未决问题

无阻塞。以下四项已按推荐定；若要改，只改参数，不改 `## Change map`：

1. **shared profile 的默认**：接受“装进一个用户从未选过语言的日常 profile，shell 会变中文”，并在安装手册写明“要英文就在 Settings 选一次”。不自建 dedicated-only 启动补丁，因为那会破坏“唯一原生启动顺序”；替代方案 `bsim start --patch` 只覆盖一条路径，弱于 bundle base，不选。
2. **新案件语言的默认**：默认 = 创建时的界面语言；界面语言不可得时 `zh`。默认安装（界面中文）因此仍是中文；用户主动切英文后，新建案件自然英文。若要“不管界面语言都默认 zh”，把这一条改成固定 `zh` 即可。
3. **CLI/文档/preset description 的范围**：本卡不做 CLI 文案、不做 README/手册双语、不解决 host 的 preset description 本地化（只记录缺口）。要一起做需要额外 change，超过 3 个的上限。
4. **`run_schema_version`**：不 bump。`language` 是可选字段，缺省读 `zh`，老案件自然兼容；bump 会把一次文案/入口变更变成所有在飞案件的兼容事件。

## 下一步

1. 按 `## Change map` 创建 `bilingual-default-locale`（`protected`，带新 D-line，取代 D65/D94 的 locale 条款），落地并用 `probes/e2e/dsh-page.mjs` 做 controlled observation：fresh isolated home + 英文浏览器 → `lang=zh-CN` 与中文 cockpit；再在 Settings 切 English → `lang=en`。
2. 创建 `bilingual-run-language`（`protected`，带新 D-line 修订 D79）：先红后绿改 `executive-language` / `state` / `pack` 契约测试，再改 preset、`COMMUNICATION.md`、`state`/`init`/`CURRENT`/`pack`；同 diff 改 `run-protocol`/`decision-brief` spec 与 docs。
3. 创建 `cockpit-language-contract`（`contract`）：新表单 selector、route 校验、字典 key parity，以及 day-one 文案纪律（CHARTER invariant + AGENTS 一行 + 45 规则 + client README how-to + cockpit spec requirement + 检测器）；依赖 2 的 state/route 契约。
4. 三个 change 各自 archive；最后更新 `docs/spec-trace.md`，按 `openspec:archive --close --review` 关本卡。protected 变更的审批在 change 创建时按 D-line 走 `human:bowhead`；本卡 `待落地` 不是授权。

## 方案与取舍

### 语言模型：两条语言轴，一条结构协议

| 轴 | owner | 值 | 默认 | 持久化 | 何时可变 |
|---|---|---|---|---|---|
| 界面语言 | DSH host `locale` | `zh` / `en` | `zh`（bundle base） | DSH user settings；profile patch 可覆盖 | Settings 随时切，live |
| 案件交付语言 | BizSim `state.json#language` | `zh` / `en` | 创建时的界面语言，兜底 `zh` | 案件目录，随 export/import 走 | 创建时一次；不自动翻译 |
| 结构/标识符 | 产品协议 | 英文 | 固定 | `FINAL.md`、`DECISION.json`、id、enum | 永不翻译 |

**为什么是两条轴**：界面语言是“我现在用哪种语言操作”，案件语言是“这份交付物给谁读”。中文顾问给英文投资人做一份英文简报，是真实组合；把所有东西绑成一个开关会把这个场景做死。两条轴不是两个 UI 语言轴：界面只有 host 一个 locale，案件语言只在创建时选一次。

**分工要写死**：cockpit 自己的标签、按钮、错误跟**界面语言**（`t()`），不跟案件语言；案件语言只影响模型写给人的正文（决策卡、五行简报、verdict 理由、FINAL prose）和 `bsim pack` 的一页纸。这样英文界面看中文案件时，按钮英文、内容中文，是预期而不是 bug。

### 默认中文：选 bundle base（A），不选 setup row（B）

| 选项 | 做法 | 优点 | 代价 | 结论 |
|---|---|---|---|---|
| **A. bundle base** | [cordis.patch.yml](../../packages/bizsim-pack/cordis.patch.yml) 顶层 `- id: locale` + `config.preference: zh` | 一个公开 entry；用户/Profile 覆盖；不写 profile/settings；2026-10-23 live-verified | shared profile 且无偏好时 shell 变中文；需要新 D-line 取代 D65/D94 的 locale 条款 | **选** |
| B. setup 写 row | `bsim setup` 往 profile patch 写 `locale.preference: zh` | 只影响 dedicated profile | D94 已证明：和 Settings 同字段，用户改完留一条修不掉的 row；且不跑 setup 就没有默认 | 否决 |
| C. client 端兜底 | BizSim 面在 host active 为 `en` 时自己渲染 zh | 不改 profile | shell 英文 + cockpit 中文，混合语言；无法区分“用户显式选 en”与“DSH 回退 en” | 否决 |
| D. `bsim start --patch` | 只在那一条启动路径注入 locale | 作用域小 | `dsh --profile bizsim` 原生启动绕过它；破坏唯一启动顺序 | 否决（仅作为 #1 被拒时的备选） |
| E. 首次运行问用户 | 弹一次语言选择 | 显式 | 不是默认；多一步；新用户先看英文问题 | 否决 |

A 的边界要写进 spec：

- bundle **只设 base**；profile patch、Settings user layer、CLI `--patch` 都在它之后，永远覆盖。
- 插件**不调用** `setLocale`，**不写**用户 settings/profile patch。
- shared profile 无偏好时的中文默认是**已知且接受**的效果；安装手册给一句“要英文：Settings → General → Language → English”。
- 旧 setup 写过的 `locale` legacy row 仍由 `uninstall --legacy-rows` 清理（[uninstall.mjs](../../packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs)），不受影响。

### 案件语言：state 字段 + 动态输出规则，不翻译结构

- `state.json` 增加可选 `language: 'zh' | 'en'`；`newState` 默认 `zh`；`validateState` 对存在值校验；缺省读 `zh`。
- `bsim init --language zh|en`；不传默认 `zh`；校验在第一次写之前（和 `runType`/slug 一样）。
- `CURRENT.md` 增加 `- language: zh|en`（[deriveCompass](../../packages/bizsim-pack/src/lib/navigation.mjs)）；这是模型唯一必读的 compass，不需要扫 `state.json`。
- 五个 preset 的规则从“用简体中文”改为“用案件的 delivery language；读 `CURRENT.md` 的 `language`，缺省 `zh`；标识符英文”；subagent 任务书同样写明。`COMMUNICATION.md` 改成一对模板：中文一套（现状）+ 英文一套（同结构、同标签数、同 `(Recommended)` 位置）；顶部规则说明“按案件语言选一套，不要混用”。
- `bsim pack` 的文案表从“只有中文”改成 `zh`/`en` 两套，读 `state.language`；`legacy`/`not_ready` 页也走同一套。
- `FINAL.md` / `bsim brief` 的章节标题**不动**：它们是 gate/审计结构（`final` gate 按英文标题检查），一页纸才是本地化的人读页面。`DECISION.json` 的 prose 值由模型按案件语言写；`bsim brief --write` 只替换标记区，不改结构。
- 不做 `run_schema_version` bump：`language` 可选、缺省 `zh`，老案件不迁移；如果 change 设计坚持必填，再单独评估兼容事件。
- 文档同 diff：`docs/design/50-run-state.md` 的 state 字段表加 `language`，`docs/design/80-case-data.md` 的 `phase, status, iteration, digests` 行加 `language`，`docs/guides/61-run-playbook.md` 说明英文案件的 H0 label 是 `Confirm (Recommended)`（`human/ANSWERS.json` 按卡片实际 label 选）。

### 新案件入口：一个基础字段，默认跟随界面语言

- 在 `新建推演` 表单加一个 `语言 / Language` 选择：`中文` / `English`，默认 `localeOf(props)`（host active；兜底 `zh`）。
- 表单把 `language` 放进 `POST /bizsim/cases/new`；`createCase` 校验并传给 `initRun`；非法值 400，不创建残留目录。
- 为什么不在 host 侧从 `Accept-Language` 猜：浏览器语言不等于用户想给这份交付物的语言；显式字段可审计、可复现。
- 为什么不让它“永远 zh”：默认安装仍是 zh；但英文界面的用户创建英文案件是自然预期，避免每案手改。

### 文案纪律：写在哪、怎么保证 day one

结论：**不新建 docs 页面**。用现成的五层，一层只放一种东西，避免第五份重复：

| 载体 | 写什么 | 为什么是这里 |
|---|---|---|
| [CHARTER.md](../../CHARTER.md) 新增 invariant #10 | “任何 user-facing client string 都是 `bizsim` 字典 key，`zh`/`en` 同一次改动同时存在；无字面量文案；owner 45，detector 见下” | CHARTER 是“改行为前必读”的 invariant 索引；有 owner + detector 才不是口号。[第 8 节](../../CHARTER.md) 明确反对“一条规则抄四个载体” |
| [45-cockpit-copy](../../docs/design/45-cockpit-copy.md) | 唯一 owner：定义 user-facing（label/button/空态/错误/恢复文案/tooltip/aria-label/tab 标题/表单字段与选项/相对时间），加“新增字符串：两本字典同 diff + `tr` + 跑测试”的 3 步 | 它已经是 copy 边界的 owner（“Chinese prose, English identifiers”），规则细节只应在这里 |
| [AGENTS.md](../../AGENTS.md) Rules | 一行：“Any user-facing client string ships in both `zh` and `en`; owner 45; parity/missing-key test is the detector.” | AGENTS 是每个 agent 的第一个入口；只放指针，不复制 45 的细节 |
| [client README](../../packages/bizsim-pack/src/client/README.md) | 代码级 how-to：key 进 `10-dictionaries-zh.js` + `11-dictionaries-en.js`，用 `tr(t, key)`，不要写字面量，跑 `cockpit-client` | 改 UI 的人看的是代码地图，不是 CHARTER |
| [cockpit spec](../../openspec/specs/cockpit/spec.md) | normative requirement + 两个 scenario：新 key 只进一边失败；`tr` 的 key 在 `zh`/`en` 都可解析；`10-dictionaries-zh.js` 之外无 CJK 字面量 | 契约；spec 是“应该怎样”的唯一权威 |
| [cockpit-client.test.mjs](../../tests/contracts/cockpit-client.test.mjs) | detector：key 集相等（已有）+ 每个静态 `tr(t, '…')`/`t('…')` key 在两本字典都存在（动态 key 用前缀白名单或运行时记录覆盖）+ 扫描 `parts/*.js` 的 CJK 字面量（zh 字典除外） | 这才让“day one 就知道”变成“day one 就红”；文档靠人读，测试靠机器 |
| [60-dev-loop](../../docs/guides/60-dev-loop.md) | 可选一行 checklist：“改 UI 文案 → 两本字典 + parity/missing-key 测试” | 只有不和 CHARTER/45 重复时才加；否则不加，避免第四份 |

这条纪律覆盖的是 **cockpit/client 的界面字符串**，不覆盖 `FINAL` 结构标题、CLI 错误、agent 内部 prompt/skill。后三者各自有 owner 和边界（见“明确不做”）；如果以后要把 `bsim` CLI 也纳入，另开一条 CLI copy 规则和 detector，不能靠这条 UI 纪律外推。

“Day one”不是靠一句“请注意”，而是靠三件事同时成立：**入口链能看到（CHARTER + AGENTS 一行）→ 改代码时知道怎么做（45 + client README）→ 不做就红（测试）**。缺任何一件，界面一调整就会回退到“key 直接显示在页面上”的现状。

### 被否决的替代

- **只做 UI 默认，不做案件语言**：英文用户仍只能得到中文 FINAL/卡片；不算“支持英文”。
- **案件语言跟随界面语言、每次渲染时决定**：同一个案件在不同浏览器会变语言，历史交付物无法复现；必须持久化。
- **从用户消息或 BP 语言自动推断**：不可复现，混合语言 BP 无解；语言是创建时的显式选择。
- **翻译五个 preset/skills/case manual**：内部程序，版本绑定，翻一遍没有产品收益，还会让 skill 与上游 DSH 文档脱节；只改输出规则。
- **把 `FINAL` 标题翻成中文**：会破坏 `final` gate 和既有审计格式；如要做，是另一个 change（gate + 全量模板 + 兼容），不在本卡。
- **CLI 全量 i18n**：operator/agent 面，英文错误 + 英文表头是技术标识；`bsim pack` 已作为人读页面本地化。需要时另卡。
- **preset description 双语**：host schema 是 `z.string()`，没有本地化能力；双语字符串会同时出现在两种界面，违反“prose 一种语言”的规则。记录为 host 缺口，不在 pack 里造假。

### 风险与缓解

| 风险 | 缓解 |
|---|---|
| shared profile 无偏好时 shell 变中文 | 明确写入安装手册/Settings 提示；用户选一次 English 即持久；D-line 记录这是有意的默认 |
| 模型不遵守案件语言 | preset + `COMMUNICATION.md` 双规则，`executive-language` 测试钉住两种模板；靠审阅/read-through，不新增假 gate |
| `FINAL`/brief 与 pack 语言不一致 | 明确边界：FINAL 结构英文、prose 案件语言；pack 全本地化；验收分别测 |
| `human/ANSWERS.json` 选错 label | 英文案件 H0 标签是 `Confirm (Recommended)`；更新 [61-run-playbook:43](../../docs/guides/61-run-playbook.md)，说明“用卡片上实际显示的 label” |
| 大量测试钉死中文字符串 | 同 change 更新 `pack`/`brief`/`executive-language`/`cockpit-client` 的断言；先红后绿，不删除覆盖 |
| bundle base 后 `--dump-config` 的 `rowBlock('locale')` 可能出现分层/合并差异 | 在 change 里先用临时 profile 跑 `dsh --profile shared --dump-config` 确认是 resolved 单行；smoke 断言 effective `preference`，并补“shared 无偏好得到 zh、显式 en 保持 en”两个场景 |
| spec/docs 再次漂移 | 本卡把 host-boundary 的假 requirement 一起修；`docs/spec-trace.md` 每个 requirement 一行；`pnpm openspec:check` |

## 验收标准

每条都标证据类；不把静态检查冒充模型行为或人工验收。

1. **默认中文（controlled observation）**：fresh isolated Web profile，无 locale 偏好，浏览器语言为非中文；页面 `document.documentElement.lang === 'zh-CN'`，shell 与 cockpit 显示中文；无 console error。
2. **用户覆盖（controlled observation + deterministic test）**：Settings 选 English 后 reload 仍为 `en`；再切回中文成功；bundle base 不覆盖用户选择。`profile-smoke` 增加“shared profile 显式 en 保持 en”的确定性断言。
3. **不写 profile / 不 setLocale（deterministic test）**：安装、`bsim setup` 后 profile `cordis.patch.yml` 字节不变；client source 不出现 `setLocale(`；`locale-default.test.mjs` 改为断言 bundle base zh 且 no-forced-locale。
4. **state/init（deterministic test）**：`bsim init` 无 `--language` 写 `language: "zh"`；`--language en` 写 `en`；非法值在第一次写之前失败；无 `language` 的旧 state 读出 `zh`；`CURRENT.md` 有 `- language:`；`statusOf` 带 `language`。
5. **输出规则（deterministic test）**：五个 preset 都含“案件 delivery language + 缺省 zh + 标识符英文”的规则，且不再无条件写“用简体中文”；`COMMUNICATION.md` 同时有 zh/en 五行模板与 H0/H1/H2 卡片；`executive-language.test.mjs` 断言两套模板。
6. **一页纸（deterministic test）**：同一 fixture，`language: zh` 的 `bsim pack` 输出中文标题/enum；`language: en` 输出英文；legacy/not-ready 页也跟着语言；不依赖进程 locale 环境变量。
7. **新案件入口（deterministic test + controlled observation）**：中文界面默认 `中文`，英文界面默认 `English`；选择 English 创建的案件 `state.json#language === 'en'`；非法 `language` 返回 400 且不留下 `runs/case-*`；两个字典新增 key 后仍 parity。
8. **既有案件（deterministic test）**：v10 且无 `language` 的 fixture，`bsim status`/`pack` 按 `zh`；`state.json` 不被改写；只重生成 `CURRENT.md`（多一行 language）。
9. **文档/spec（accepted-contract consistency）**：`host-boundary` 的默认机制改为 bundle base + user override；`40-cockpit` 的假句、`45-cockpit-copy` 的测试说明、`67`、pack README、`_dist/安装手册.md` 的事实句同步；新 D-line 记录 D65/D94 locale 条款被取代；`docs/spec-trace.md` 每个改动 requirement 一行。
10. **门禁（deterministic test）**：`pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿；如改 `_dist`，`pnpm export-dist` 由模板生成、不手改生成物。
11. **不声称**：英文案件的 prose 质量、模型是否遵守语言，只记 controlled observation/审阅；不写成 gate 或 L4 证据。
12. **Day-one 文案纪律（deterministic test + accepted-contract consistency）**：新增一个只进 `zh` 的 key，`cockpit-client` 红；静态 `tr(t, 'missing.key')`/`t('missing.key')` 在两本字典都找不到，红；`10-dictionaries-zh.js` 之外出现 CJK 字面量，红；CHARTER #10、AGENTS 一行、45 的“新增字符串”段、client README 的 how-to、cockpit spec 的 requirement 同时存在；没有新增第五份 copy 文档。动态 key 用前缀白名单或运行时记录覆盖；英文界面字面量是 review 规则（key test 只能抓“用了 key 但没翻译”，抓不到完全写死的英文），在交付记录里如实写“靠审阅”，不冒充机器证明。

## Change map
- change_count: 3
- changes: `bilingual-default-locale`, `bilingual-run-language`, `cockpit-language-contract`
- why_this_many: 三个独立 capability/contract 边界：`host-boundary` 的界面默认（可单独上线、单独回滚、需 D-line）；`run-protocol` + `decision-brief` 的案件语言（state/compass/输出规则/一页纸，两个 capability 但同一交付语言契约）；`cockpit` 的新建入口 + day-one 文案纪律（依赖案件语言字段，是独立 UI 契约，包含 CHARTER/spec/test）。前两个是 protected，第三个是 contract，审批/评审边界也不同。
- not_split_because: 三者共同构成“默认中文 + 案件可选英文 + 以后每个界面字符串必须双语”的一个用户可见语言承诺；按文件/层拆会把 state、prompt、入口、纪律拆成不能独立验收的碎片。不合并成一个 change 是因为跨了三个 capability，且默认 locale 的 D-line 反转必须单独可审；文案纪律放在 cockpit change 里，因为它检测的正是 client 字典和界面字符串。
- landing_order: 1) `bilingual-default-locale`；2) `bilingual-run-language`；3) `cockpit-language-contract`（3 依赖 2 的 state/route 契约；1 与 2 可并行，但按此顺序给用户可见的完整路径）。

## 落地关联

- change: `bilingual-default-locale` (archived 2026-11-12)
- change: `bilingual-run-language` (archived 2026-11-12)
- change: `cockpit-language-contract` (archived 2026-11-12)
