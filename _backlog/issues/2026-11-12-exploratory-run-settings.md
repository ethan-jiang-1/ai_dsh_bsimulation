---
status: 待落地
opened: 2026-11-12
type: Task
---

# Issue: 推演设置的探索性测试：用可证伪假设找 run-settings 的 bug

> 立卡：2026-11-12 ｜ 类型：Task ｜ 毕业：做 ｜ 可关闭：是
>
> **结论/去向**：exploratory testing — 本卡按轮次探索 `run-settings` 波次及其相邻面；
> 发现缺陷另开 `_backlog/bugs/` 卡，本卡不改产品代码、不改契约、不改 vendor。
>
> **授权边界**：静态 / keyless / 真页面可自主；live 模型轮按每轮小预算、隔离 workspace
> 跑（入口与预算写在 Round 头）。不修产品代码；不改 vendor；不把「跑绿」当结论。
>
> **来源**：借鉴另一个项目 `ai_dsh_company` 的
> `ai_dsh_company/_backlog/issues/2026-11-12-deep-surface-continuous-bug-hunt.md` 的
> 「宪章 + 每轮可证伪假设 + 独立 oracle + 证据坐标」做法，缩到一个刚落地、证据最薄的
> 功能波次，而不是全仓长期扫描。

## 问题与期望结果

`run-settings` 波次在 2026-11-12 由三个 change 落地：`run-posture-contract`、
`run-start-at-h0`、`run-settings-surface`。三块都通过了当时的 keyless 门禁，也有一次 zh
界面的 live H0 建案，但**证据不是均匀的**：有的验收条目只做了页面截图，有的只做了
路由 happy path，有的写进了合同却没有消费者。刚修完已知问题不等于这个面已经可信。

具体地说，归档卡的验收表里这些条目没有实跑证据：

- **B3**：改一个值后输入框旁按钮文案跟着变（`设置 · 快`）。
- **B4**：页内没有语言选择，交付语言跟随界面（en 界面 → en 简报）。
- **B5**：H0 之后设置页只读；cockpit 简报仍只读。
- **A4**：自定义输入「两天内要结果」被映射到快/中速并复述。
- **A5**：创建后档位只读；再说「改快」时回答「要换档位请新建案件」，不改 state。
- **C2**：posture 随 `export/import` 保留；老 run 无 posture 仍绿。
- **X1**：`_run-settings.json` 的坏形状、并发、路径边界没有对抗夹具。

**期望结果：** 每轮只打一个面，先写 6–10 条可证伪假设与独立 oracle，再做 keyless /
真页面 / 小预算 live；每格给 `confirmed / refuted / unverified` 判决、证据坐标、
bug 卡或观察。不写「没有 bug」；未跑面逐条保留并标 owner。

## 当前情况

- 三个 change 已归档：
  [run-posture-contract](../../openspec/changes/archive/2026-11-12-run-posture-contract/proposal.md)、
  [run-start-at-h0](../../openspec/changes/archive/2026-11-12-run-start-at-h0/proposal.md)、
  [run-settings-surface](../../openspec/changes/archive/2026-11-12-run-settings-surface/proposal.md)。
- 源卡已归档：
  [_archive/issues/2026-11-12-run-settings.md](../_archive/issues/2026-11-12-run-settings.md)；
  B3/B4/B5/A4/A5/C2 的原文在「验收标准」一节。
- 已知实跑：`pnpm test`（交付记录 1032 pass）、`pnpm verify:fast`（15 gates PASS）、
  `pnpm openspec:check`；`frame` gate 的 negative cases；`CURRENT.md` 的 posture 行；
  设置页 zh / en 两张真页面截图；一次 zh 界面 H0 → 建案 → 绑定
  （`case-east-china-dc`，`session_id` + `workingDirectory`，`cwdMismatch:false`）。
- 已知未跑：上述 B3/B4/B5/A4/A5/C2；en 界面的 H0 建案；设置页值的持久化 + H0 消费；
  设置页会话切换；`export/import` 的 posture。
- 相邻未结卡：`2026-11-12-retire-new-case-form` 已经覆盖「旧表单入口」；本卡不重复它的
  范围，只在 X5 里确认它没有被这次探索误伤。其 change 已在探索期间归档：
  [retire-new-case-form](../../openspec/changes/archive/2026-11-13-retire-new-case-form/proposal.md)。
- 当前工作树：HEAD `878826c`（Land the run settings surface and its posture contract），
  另有未提交的归档/文档修正（`_backlog` 归档移动、D119 链接、`start` skill 文案）。
  探索期间工作树还出现了 `retire-new-case-form` 的归档改动（非本卡产生）；本卡证据
  取自独立临时目录，不受这些改动影响。

## 探索宪章（轮转面）

| ID | 面 | 为什么低置信 | 首批入口 |
|---|---|---|---|
| X1 | **设置存储 / 路由**（`_run-settings.json`、`GET/POST /bizsim/run-settings`） | 只有一条 happy-path 路由测试；normalize/atomic/坏形状/并发/路径边界都在固定夹具外；失败读会静默回落 | [`run-settings.mjs`](../../packages/bizsim-pack/src/lib/run-settings.mjs)、[`routes.mjs`](../../packages/bizsim-pack/src/cockpit/routes.mjs)、[`cockpit-cases.test.mjs`](../../tests/lib/cockpit/cockpit-cases.test.mjs) |
| X2 | **设置界面 / 入口** | 页面有本地 state + fetch + 保存状态 + 会话切换；B3/B5 没有消费者；槽位跨会话行为未跑 | [`54-surfaces-settings.js`](../../packages/bizsim-pack/src/client/parts/54-surfaces-settings.js)、[`60-registration.js`](../../packages/bizsim-pack/src/client/parts/60-registration.js)、[`cockpit-client.test.mjs`](../../tests/contracts/cockpit-client.test.mjs) |
| X3 | **H0 创建 / 绑定** | 创建由模型执行，客户端靠 `session_id` 轮询绑定；stop、重试、同会话多 run、`DSH_SESSION_ID` 缺失、绑定失败都不在固定夹具上 | [`start/SKILL.md`](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)、[`50-surfaces-brief.js`](../../packages/bizsim-pack/src/client/parts/50-surfaces-brief.js)、[`cases.mjs`](../../packages/bizsim-pack/src/cockpit/cases.mjs)、[`host/workspace.mjs`](../../packages/bizsim-pack/src/host/workspace.mjs) |
| X4 | **设置 → 运行**（pace / evidence / output / language） | 设置文件由模型读，不是确定性消费者；`custom` 的映射、证据枚举与 posture 枚举、语言跟随界面都跨层 | [`start/SKILL.md`](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)、[`init.mjs`](../../packages/bizsim-pack/src/lib/init.mjs)、[`state.mjs`](../../packages/bizsim-pack/src/lib/state.mjs)、[`posture.mjs`](../../packages/bizsim-pack/src/lib/posture.mjs) |
| X5 | **契约 / 生命周期 / 旧入口** | v10/v11 门槛、compass、export/import、旧 run、旧创建路由/组件与设置页并存；文档与代码有已知漂移 | [`frame.mjs`](../../packages/bizsim-pack/src/lib/gates/frame.mjs)、[`navigation.mjs`](../../packages/bizsim-pack/src/lib/navigation.mjs)、[`retire-new-case-form` change](../../openspec/changes/archive/2026-11-13-retire-new-case-form/proposal.md) |

**排除：**

- 修产品代码、改 contract / presets / scaffold / vendor；发现缺陷只开卡或记录。
- 重跑已经稳定的全量门禁（`pnpm verify` 的 pack-install 等）；只在需要的面抽样。
- 把单场 live 写成稳定；把未跑折成 PASS；把「页面能打开」当成「值能消费」。

## 方法（每轮固定）

1. **选面 + 先写期望**：从宪章选一个面，先写 6–10 条可证伪假设和独立 oracle；
   oracle 只能是归档验收 / design / D-line / 合同 / 用户可见承诺，不拿实现当 oracle。
2. **静态取证**：读代码、测试、probe、归档 change 的「未跑」；列出「测试只在固定夹具上
   成立」的判据。
3. **对抗夹具**：优先 keyless 真文件 / 真路由 / 真构造；每条关键断言做一次最小破坏，
   看现有 spec / 门禁是否真的会红。
4. **真实入口**：按面选择 dev GUI 页面 probe、`pnpm test` 的窄套件、或一次小预算 live H0；
   live 只在必须回答模型行为时跑，用隔离 workspace / home。
5. **判决 + 证据**：每格给 `confirmed / refuted / unverified`（执行面可另记
   PASS / FAIL）；FAIL 立刻开 `_backlog/bugs/` 卡（severity、复现、oracle 冲突、
   红→绿判据）；观察标 owner。
6. **回填**：追加 `## Round N`，不覆盖旧结论；同步 `pnpm backlog:status`；不改产品代码。

**证据落点：** `runtime/tmp/explore/`（gitignored，可复跑）+ 卡内 Round + 需要的真页面
截图 / 会话 id；命令面记原文，文件面记路径 / 大小 / 哈希 / mtime。证据 ≤ 8 MiB。

## Round 1（X1 设置存储/路由 + X2 入口标签 + X4 语言/自定义映射）

**选面理由：** 这是最便宜、最容易复跑的一轮，且正好覆盖归档验收里证据最薄的几条：
设置存储的坏形状、入口按钮 B3、语言 B4、custom 的消费。X3 的 live H0 和 X5 的
export/import 留到下一轮，不在本轮用模型调用代替 keyless 证据。

**本轮边界：** 只跑 keyless + 静态；不开 live 模型；不改产品代码；不跑全量 `verify`。

**先写假设（结果列在跑后回填）：**

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R1-H1 | 未知 `pace/evidence/output` 会被**拒绝**或以可识别方式报错，而不是静默回落 `auto` | `run-settings-surface` task 1.2「validate and normalize」；route 返回值应能解释写入 | **refuted** — 200 + 回落 `auto`，不报错；按 normalize 语义可接受 |
| R1-H2 | `custom` 档在没有 `pace_text` 时不会被持久化（或被当作 `auto`），因为 H0 无法复述一个空要求 | 归档卡 B2「选自定义才出现输入框」+ A4「自定义输入被映射并复述」+ `start` skill「`custom` uses `pace_text` and must be echoed」 | **confirmed** — [BUG custom](../_archive/bugs/2026-11-12-run-settings-custom-not-consumed.md) |
| R1-H3 | settings 文件损坏 / 不可读时，GET 不会把「损坏」伪装成「默认 auto」；至少与「从未设置」可区分 | 归档卡「数据只落两处」+ design「No existing file: defaults auto」只授权缺失，不授权损坏 | **confirmed（观察）** — 损坏/目录都读成默认 auto；design 只授权缺失，未判缺陷 |
| R1-H4 | 路由只接受真正的 workspace（或至少不会在任意目录创建 `runs/_run-settings.json`） | `run-settings-surface` design「bounded host route ... after `assertWorkspace`」；`workspaceOfInput` 的 workspace 语义 | **confirmed（观察）** — 普通目录被当 workspace，创建 `runs/_run-settings.json`；新项目可为空，未判缺陷 |
| R1-H5 | 两次并发 POST 不会留下半文件 / 临时文件，最终文件是其中一次完整写入 | task 1.2「atomic write」；`writeRunSettings` 的 rename 承诺 | **refuted** — 两次 200，最终完整，无 `.tmp` |
| R1-H6 | 带空格 / unicode / symlink 的 workspace 路径可读写，且不会写到链接外 | portability 规则；`assertWorkspace` / `canonicalPath` 先例 | **refuted** — 空格/unicode 读写通过、mode 600；symlink 写进真实目录 |
| R1-H7 | 设置入口按钮会反映当前档位（`设置 · 快`），而不是固定文案 | 归档卡 B3 原文 | **confirmed** — [BUG entry](../_archive/bugs/2026-11-12-run-settings-entry-label-static.md) |
| R1-H8 | H0 建案会把界面语言写进 `state.language`（en 界面 → en 交付），而不是永远 `zh` | 归档卡 B4「交付语言跟随界面」；D118；旧 `createCase` 的 `language` 参数 | **confirmed** — [BUG language](../_archive/bugs/2026-11-12-h0-run-language-not-following-ui.md) |
| R1-H9 | `evidence` / `output` 的 `custom` 与 `named_human` 在设置选项、posture 枚举、`start` skill 之间有确定的映射，不会出现「UI 可选、合同不可写」 | `run-settings.mjs` 的 `EVIDENCE_VALUES` / `OUTPUT_VALUES`；`posture.mjs` 的 `POSTURE_VALUES`；`start` skill 第 3 步 | **confirmed** — 与 H2 同一张 [BUG custom](../_archive/bugs/2026-11-12-run-settings-custom-not-consumed.md) |

**首批入口：**

- 路由：`registerCockpitRoutes` 的 `/bizsim/run-settings`，用真 `Readable` 请求 + 假
  `res`，不启动 HTTP server。
- 存储：`readRunSettings` / `writeRunSettings` / `runSettingsPath`。
- 语言：`initRun`（无 `--language` / `--language en`）+ `deriveCompass` + `start/SKILL.md`。
- 入口标签：`54-surfaces-settings.js` + `60-registration.js` 的静态数据流。
- 证据脚本：`runtime/tmp/explore/round1-settings.mjs`（本轮创建）。

### Round 1 结果（2026-11-12）

**本轮结果：** X1 的存储/路由 + X2 的入口标签 + X4 的语言/自定义映射跑完；**3 张 BUG 卡**；
无产品代码改动。X2 的会话切换、B5 只读、X3 的 live H0、X5 的 export/import 仍未跑。

**实跑：**

- `node runtime/tmp/explore/round1-settings.mjs` → 结果落
  `runtime/tmp/explore/round1-results.json`；覆盖路由默认/坏形状/并发/路径/标签/语言/枚举。
- `node runtime/tmp/explore/repro-custom-posture.mjs` → 证明 `custom` 照抄进 posture 会让
  `frame` gate 红。
- `node packages/bizsim-pack/scripts/bsim/cli.mjs init ...`（不带 / 带 `--language en`）
  → `state.language` 分别为 `zh` / `en`。
- 静态：`start/SKILL.md:32` 的 `bsim init` 无 `--language`；
  `60-registration.js:154` 的 entries label 固定 `t('settings.entry')`；
  `run-settings.mjs:6` 与 `posture.mjs:9` 的枚举表不一致。

**关键输出（原文摘录）：**

```text
R1-H1b: POST invalid -> status=200 pace=auto pace_text="two days" evidence=auto output=auto
R1-H2: custom persisted with empty text — status=200 pace=custom pace_text=""
R1-H3: corrupt file reads as default auto — status=200 pace=auto updatedAt=null
R1-H5: both 200, complete final, no tmp — final=slow tmp=0
R1-H7: entry label is static; no pace/· data flow — entry=label: function () { return t('settings.entry'); }
R1-H8b: start skill omits --language — - `bsim init --workspace <workspace> --slug <slug> --bp <file> --type <resolved> --question "<question>"`
R1-H9a: evidence enums diverge — settings-only=["auto","custom"] posture-only=["named_human"]
R1-H9b: output enums diverge — settings-only=["auto","custom"] posture-only=[]
```

**额外发现（H 表外）：**

- **R1-X5 重复 `## Run posture` 表被忽略**：在合法 v11 frame 后追加第二张表（含
  `family: platform` / `evidence: magic`），`runGate('frame')` 仍绿；`parsePosture`
  只读第一张表。合同没有明文禁止第二张表，但「一个 frame 一个 posture」与
  「gate 能红在形状上」的方向不一致。记录为观察，owner `run-protocol`；是否升 bug
  由下一轮决定。
- **R1-X1 设置文件不进入 case 列表**：`/bizsim/cases` 对带 `_run-settings.json` 的
  workspace 返回 `runs=0`，`_*` 未被误读成 run；符合预期。
- **R1-H3 观察**：settings 文件损坏或本身是目录时，GET 都静默返回默认 auto；
  design 只说「无文件 → 默认」，未说损坏；是否要求数据诚实由 owner 决定。
- **R1-H4 观察**：`assertWorkspace` 允许普通目录（无 `runs/`、无 `.bizsim.json`），
  POST 会创建 `runs/_run-settings.json`。新项目目录可以是空的，所以本轮不判缺陷；
  但「bounded route」的边界写的是 workspace，而实际只校验「不是 run set / 不在 pack
  或 home 内」。

**本轮未跑（留待后续轮或 owner）：**

- X2：B3 改值后的真页面（静态已证没有数据流，仍需一张 after 截图）；B5 H0 后只读；
  会话切换时 `SettingsTab.workspace` 是否跟随（静态只看到 `useState` 初始化，
  需要真页面/槽位生命周期判断）。
- X3：live H0 的 stop 不建案、confirm 建案、`bsim session` 绑定、同会话第二个 run、
  `DSH_SESSION_ID` 缺失、`/bizsim/session/enter` 失败后的重试。
- X4：A4 自定义「两天内要结果」的 H0 复述；A5 创建后说「改快」不改 state；
  evidence/output `custom` 的真模型映射（本轮只证枚举不一致和 gate 负例）。
- X5：`export/import` 是否保留 posture；v10 老 run；旧创建路由/组件与新 H0 共存；
  `retire-new-case-form` 落地后的回归。

## 未决问题

1. **语言来源用哪条**：首条消息的结构化可见前缀、DSH 会话元数据、还是客户端 bounded
   route？三个都能做到「不新增 state 字段」，但影响 `start` skill 与客户端契约；
   P1 修复前需要定一个。
2. **custom 的收敛方式**：是给 evidence/output 增加一张 settings→posture 映射表，
   还是干脆从设置页移除 `custom`、只保留可枚举值 + `auto`？`named_human` 是否要成为
   一级选项？这决定 B2 的「自由输入」是否还成立。
3. **B3 的默认证**：默认按钮是「设置」还是「设置 · 自动」？归档卡只写了改值后的
   `设置 · 快`，没写默认；修复时不要自造。
4. **B5 的语义**：`H0 之后设置页只读` 是指「当前 run 不可改」还是「页面整体禁用」？
   当前实现是 workspace 默认，仍可影响下一次 run；需要合同/用户确认，不能直接当 bug。
5. **重复 posture 表 / 普通目录**：是 hardening（下一轮观察）还是材料性缺陷？
   当前证据不足以判 P 级，先保留 owner。

## 下一步

1. **先分诊 3 张 BUG**：P1 语言优先；custom 的校验/映射与 B3 的入口标签可以并行，
   但不要合进一张 change（不同 owner：`run-protocol` / `cockpit`）。
2. **Round 2（X3）**：隔离 home + 临时 workspace 跑一次 live H0：先「停」确认
   `runs/` 不建；再确认建案；检查 `state.session_id`、客户端绑定、刷新后的面板。
   预算 ≤ 4 parent prompts，不碰真盘。
3. **Round 3（X5）**：`export/import` posture、v10 老 run、旧表单/新 H0 共存；
   需要真实 CLI 与临时 workspace，不需要模型。
4. **Round 4（X2 补）**：真页面 B3 after 截图、B5 语义、会话切换；如果槽位跨会话
   不重挂，再判 `SettingsTab.workspace` 是否 stale。
5. 每轮继续用 `runtime/tmp/explore/` 留证据；本卡不改产品代码，bug 修复走各自载体。

## 方案与取舍

**S1（采用）· 一张 0-change 探索卡 + 每轮假设表 + 独立 bug 卡**

- 本卡只做探索与证据；发现缺陷另开 bug 卡，修复走各自的 change 或 `fix: direct`。
- 0-change 的理由：探索本身不产生产品契约；如果写成 change，会把「找 bug」和
  「修 bug」混在一个批准边界里，也会让未跑面看起来像已交付。
- 收益：每轮可停、可复跑、可审计；bug 卡能独立分诊；不把探索写成第二套测试门禁。

**S2 · 只给 run-settings 补一组 keyless 测试**

- 否决。测试能证明已有断言，但不能发现「验收表里根本没写进测试」的缺口；B3/B4/B5
  正是这种缺口。测试是探索的产物，不是探索的替代。

**S3 · 直接开一个全仓 continuous bug-hunt**

- 否决。当前最薄的面是刚落的 run-settings 波次；全仓扫描会稀释证据，也会把
  owner 不明的基础设施问题混进来。先把这一波打透，再决定是否扩面。

**S4 · 把 B3/B4/B5 当成已知未做，直接修**

- 否决。先按 oracle 判「是缺陷还是验收没做」，再决定修复载体；否则会把
  「没实现」和「实现错了」混成一个补丁，也会跳过复现。

**关键取舍：**

- **为什么先 keyless 后 live**：语言、custom、路由、入口标签都能在无模型下判定；
  只有 H0 的「模型是否按设置复述」必须 live。先 keyless 能把 live 预算留给真问题。
- **为什么 bug 卡不写修复方案**：本卡不改产品代码；修复方案属于 bug 卡的 `## 修好判据`
  或后续 change，避免探索卡越权。
- **为什么保留未跑面**：单场 live 不写稳定；未跑面标 owner，下一轮继续，不用「没发现」
  结案。

## 验收标准

1. X1–X5 每个面至少跑一轮，或逐项写「未跑 + 原因 + owner」；每轮有选面理由、
   假设表、实跑证据、逐格判决。
2. 每格判决只能是 `confirmed / refuted / unverified`；confirmed 必须有 bug 卡或
   观察落点；unverified 必须写为什么没跑、下次从哪进。
3. 发现缺陷立即开 `_backlog/bugs/` 卡；本卡不改产品代码，bug 卡的 `fix` 由后续
   分诊决定。
4. 每轮追加 `## Round N` 并同步 `pnpm backlog:status`；`pnpm openspec:check` 保持 PASS。
5. 证据可复读：脚本路径、命令原文、文件路径/哈希、真页面截图或会话 id；不用
   「看起来对」或单场 live 代替稳定结论。
6. 收口时写审查记录；0-change 卡按 `none:` 理由关闭，不留下未分诊的 confirmed。

## 关闭条件

- X1–X5 每面至少一轮，或逐项写未跑原因与 owner。
- 每轮假设全部判决；所有 confirmed 已开 bug 卡或记录观察；没有悬空的 FAIL。
- `pnpm backlog:status` 无本卡阻塞；`pnpm openspec:check` PASS；证据可复读。
- 审查记录齐后按 0-change 关闭。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: 本卡是探索性测试，只产生证据与 bug 卡，不产生产品契约或代码改动。
- not_split_because: 一个探索宪章 + 每轮追加；按面拆成多张卡会让「未跑面」和 owner 分散。
- landing_order: none

## 已结 BUG（2026-11-13）

R1 的三张 confirmed BUG 已修复并归档（change + card 同一 closeout）：

- [H0 语言](../_archive/bugs/2026-11-12-h0-run-language-not-following-ui.md) →
  `run-language-at-h0`：接口 `locale` 记入 `_run-settings.json`，`bsim init`
  按 `--language` > `locale` > `zh` 解析并记录 provenance。
- [custom 与映射](../_archive/bugs/2026-11-12-run-settings-custom-not-consumed.md) →
  `run-settings-custom-contract`：空 custom 400 + 行内错误；`named_human`
  可选；`POSTURE_MAP` 覆盖三枚举，`custom` → 最近合法枚举 + `note`。
- [入口标签](../_archive/bugs/2026-11-12-run-settings-entry-label-static.md) →
  `run-settings-entry-pace`：入口按共享缓存渲染 `设置 · <档位>`，保存后即时更新。

本卡剩余面（X2 会话切换 / B5、X3 live H0、X5 export/import）不变；上面的
「先分诊 3 张 BUG」已完成。
