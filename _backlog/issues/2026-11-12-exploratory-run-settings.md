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
| X1 | **设置存储 / 路由**（`_run-settings.json`、`GET/POST /bizsim/run-settings`） | 只有一条 happy-path 路由测试；normalize/atomic/坏形状/并发/路径边界都在固定夹具外；失败读会静默回落 | [`run-settings.mjs`](../../packages/bizsim-pack/src/lib/run-settings.mjs)、[`routes.mjs`](../../packages/bizsim-pack/src/cockpit/routes.mjs)、[`cockpit-cases.test.mjs`](../../tests/lib/cockpit/cockpit-cases.proc.test.mjs) |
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

## Round 2（X1/X2/X3/X5 修复回归 + 新面）

**选面理由：** Round 1 修完后，最大的未知不再是原实现，而是**修复本身**：新的共享
settings store、locale handoff、workspace guard、binding 路径和 posture parser 都是
刚写的行为；同时 X3 的 live H0 仍未跑。本轮先用 keyless/静态把修复面打穿。

**本轮边界：** 只跑 keyless + 静态；不开 live 模型；本卡不改产品代码；缺陷修复走
单独的 change。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R2-H1 | 第二个 session 不能把已属于别人的 run 抢走 | cockpit spec「A run created by another session SHALL NOT be bound」；D119 | **confirmed** → [BUG binding](../_archive/bugs/2026-11-12-session-binding-steals-run.md) |
| R2-H2 | run bundle / 文件系统根不能当 workspace | run-protocol「case only under `<workspace>/runs`」；D89/D90 | **confirmed** → [BUG workspace](../_archive/bugs/2026-11-12-workspace-guard-accepts-run-bundle.md) |
| R2-H3 | 设置 POST 缺 `settings` 不能重置已有值 | cockpit「Run settings persist as one workspace file」 | **confirmed** → [BUG reset](../_archive/bugs/2026-11-12-settings-post-missing-settings-resets.md) |
| R2-H4 | 设置写入失败不能留下 `.tmp` | 同一 requirement 的「write only that file」 | **confirmed** → [BUG temp](../_archive/bugs/2026-11-12-settings-write-failure-leaves-temp.md) |
| R2-H5 | 延迟的 locale POST 不能覆盖后发的用户保存 | cockpit「A settings save preserves the locale」+ D120 | **confirmed** → [BUG race](../_archive/bugs/2026-11-12-settings-locale-save-race.md) |
| R2-H6 | locale 写入失败要有有界重试，不能永远回退 zh | 归档卡 B4「交付语言跟随界面」；D120 | **confirmed** → [BUG retry](../_archive/bugs/2026-11-12-settings-locale-write-failure-not-retried.md) |
| R2-H7 | 设置读取失败后要能恢复，不能永久不可用 | 归档卡 B2/B3 的可用性 | **confirmed** → [BUG read](../_archive/bugs/2026-11-12-settings-read-failure-no-retry.md) |
| R2-H8 | cwd 清空后不能继续写旧 workspace | 设置页的 workspace 单一来源 | **confirmed** → [BUG stale](../_archive/bugs/2026-11-12-settings-workspace-stale-after-session-clear.md) |
| R2-H9 | 第二张 Run posture 表必须让 frame gate 红 | run-protocol「exactly one table」 | **confirmed** → [BUG posture](../_archive/bugs/2026-11-12-posture-duplicate-table-ignored.md) |
| R2-H10 | 非法 `--question` 必须在 run-set 写入前被拒 | deployment「A rejected init leaves the workspace unchanged」 | **confirmed** → [BUG question](../_archive/bugs/2026-11-12-init-question-failure-leaves-run-set.md) |

**实跑：**

- `runtime/tmp/explore/round2-session-link.mjs`、`round2-enter-session.mjs`：修复前
  `stolen:true` / `bound:[run]`；修复后 owner 不变、route 返回 refusal。
- `runtime/tmp/explore/round2-route.mjs`：缺 `settings` 从 200 改 400；失败 rename
  无 `.tmp`；run bundle / `/` 被拒。
- `runtime/tmp/explore/round2-store.mjs`：locale/save 竞态、读失败不重试、cwd 清空
  stale；修复后由 `cockpit-settings-client.test.mjs` 的 4 个新 hook 测试覆盖。
- `runtime/tmp/explore/round2-posture.mjs`：修复前 `{ok:true}`；修复后
  `Run posture appears more than once`。

**修复落点（10 个 confirmed，10 个已修）：**

| BUG | fix change | 状态 |
|---|---|---|
| binding steal | `session-binding-ownership` | 已应用，protected，待用户 review 后归档 |
| workspace guard | `workspace-guard` | archived |
| settings reset + temp | `settings-file-integrity` | archived（2 张卡同一 closeout） |
| locale race + retry + read retry + stale cwd | `settings-store-lifecycle` | archived（4 张卡同一 closeout） |
| duplicate posture | `posture-single-table` | archived |
| init question residue | `init-question-prestage` | archived |

**验证：** `pnpm test` 1106 pass / 0 fail；`pnpm verify:fast` 15 gates PASS；`pnpm openspec:check` PASS；两个 protected change 已归档（见 Round 19）。
新增的 `cockpit` / `run-protocol` requirement 的 spec-trace 行已补；两个 protected
change 已按用户授权的 closeout 归档。

**新发现但未立卡的观察：**

- settings 文件损坏/是目录仍静默读成默认 auto；本轮未改（上一轮已记录，设计只授权
  「无文件 → 默认」）。
- `settingsEntryLabel` 在「无缓存 + 读失败」时显示裸入口而不是 `未读取`；
  spec 只要求不声称档位，裸入口是合法 fallback，未升级为 BUG。
- 新增的 bounded retry 使用真实 timer；浏览器 live 的恢复时序仍待到 X2 真页面轮。

**未跑（下一轮）：** X3 live H0 的 stop / confirm / bind / 同会话重试；X5
`export/import` posture、v10 老 run、旧创建路由回归；X2 真页面 B3 after 截图、
B5 只读语义、真实会话切换。

## Round 3（X3 相邻：host auto-link 的 settle）

**选面理由：** Round 2 修了绑定 ownership，但 host auto-link 的**重试生命周期**还没打：
一个 session 在第一轮事件时没有 case，是否就被永久标记为 settled？

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R3-H1 | 第一轮无 case 的 session，在 H0 建案后仍能被 host auto-link 链接 | host-boundary「the host half binds a session」；D119 | **confirmed** → [BUG settle](../_archive/bugs/2026-11-12-session-link-settles-before-case.md) |

**实跑：** `runtime/tmp/explore/round3-session-link-settle.mjs`：修复前
`session_id:null`（第一轮无 case 即 `settled`，后续建案不再尝试）；修复后
`session_id:"session-later-0001"`。

**修复：** `session-link-retry`（archived）——no-case 分支不再写 `settled`；后续
`session/event` 继续解析。成功链接/owner 拒绝行为不变；host-session-link 测试 +
`pnpm test` 1082 pass / `verify:fast` PASS。

**未跑：** 同 Round 2 的 live H0 / export-import / 真页面；本轮只做了 host 监听器的
keyless 回归。

## Round 4（X1 相邻：locale 不能被一次保存丢掉）

**选面理由：** Round 2 修了 locale 的写入/竞态，但「一次保存能不能把已经记录的
locale 擦掉」还没判。规范写得很硬：`no save may drop it`。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R4-H1 | `locale: null` 或非法 locale 的保存不能覆盖已记录的 `en` | cockpit「Run settings persist as one workspace file」 | **confirmed** → [BUG locale-null](../_archive/bugs/2026-11-12-settings-null-locale-drops-recorded.md) |

**实跑：** `writeRunSettings({locale:'en'})` → `writeRunSettings({pace:'fast',
locale:null})` 后读回 `locale:null`；路由同样 200 并丢值。

**修复：** `fix: direct` — 只有合法 `zh`/`en` 输入才覆盖，`null`/空/未知值保留已记录
locale；新增 writer 测试。`pnpm test` 1083 pass / 0 fail；`verify:fast` 15 gates PASS。

**未跑：** 同前，live / 真页面仍留待后续轮。

## Round 5（X2 相邻：locale 重试的版本）

**选面理由：** Round 4 修了「null 不能丢 locale」，但重试 timer 捕获旧 locale；
界面语言在重试等待中切换时，旧 timer 可能写回旧值。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R5-H1 | 旧 locale 的重试不能覆盖新 locale 的写入 | D120「the interface locale the client last observed」 | **confirmed** → [BUG retry-stale](../_archive/bugs/2026-11-12-locale-retry-stale-after-switch.md) |

**实跑/修复：** 新增 hook 测试（en 写失败 → 切 zh → zh 也失败 → 放行）；修复前
最后一次成功 POST 为 en，修复后为 zh。`syncSettingsLocale` 记录 `localeWanted`，
切换时清旧 timer/计数，在旧请求落地后若 locale 已变则重新同步新 locale；timer
触发前再检查 `localeWanted`。`fix: direct`；`pnpm test` 1084 pass / 0 fail；
`verify:fast` 15 gates PASS。

**未跑：** live / 真页面仍待后续轮。

## Round 6（X3 相邻：客户端 bind 失败的恢复）

**选面理由：** host 侧的 bind 失败响应已被绑定守卫覆盖，但客户端如何对待一次
非 2xx 的 `/bizsim/session/enter` 还没判。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R6-H1 | bind 非 2xx 后不应永久保留 token，下一次投影轮询应能重试 | cockpit「The client binds the run created by its session」 | **confirmed** → [BUG bind-retry](../_archive/bugs/2026-11-12-bind-failure-no-retry.md) |

**实跑/修复：** `Brief` 原来不检查 `response.ok`，非 2xx 仍 reload 且保留 `bindRef`
token；effect 只依赖 `failure.code`，轮询无法重跑。改为检查 `ok`、失败清 token，
并把依赖改为 failure 对象；新增 source contract 测试。`fix: direct`；
`pnpm test` 1085 pass / 0 fail；`verify:fast` 15 gates PASS。

**未跑：** live H0 / export-import / 真页面仍待后续轮。

## Round 7（X3 live H0 首次实跑）

**做法：** 用已有 dev GUI（3132，operator workspace）+ headless Chrome
（`--no-sandbox`）打开真实页面，贴 `tests/fixtures/bp/sample.md`，等 H0 卡出现。

**观察（真实页面）：**
- 页面在 `bizsim-operator-project` 新会话；设置入口显示 `设置 · 自动`，没有案件；
- Lead 加载 `start`，给出 H0 卡：决策问题、成功标准、硬约束、`自动 → 中速（stress_test）`、
  `family=underwriting / evidence=public_research / output=board_memo`；
- 语言明确写「工作区无语言记录，回落简体中文」；
- 选项为 `确认 / 修订 / 停`；H0 卡是 1/2 多问题卡（Round 8 完成提交）；
- `runs/` 在 H0 前仍只有 `case-east-china-dc`、`case-operator-1`，**没有新建 case**。

**证据：** `runtime/tmp/explore/live-h0/{after.json,h0.png,stop2.json,stop2.png}`；
`before/after` case 列表一致。页面是 dev GUI（full-access overlay），不是 release 证据。

**判决：** 没有新 bug；`A1` 的「H0 确认前不建案」得到一次真实页面观察；`停` 的提交
和 goal 生命周期见 Round 8。

**未跑：** H0 确认建案/绑定、export-import、真页面 B3/B5/会话切换。

## Round 8（X3 live：停的提交与 goal 生命周期）

**做法：** 重新打开同一 H0 会话，选 `停` → `下一题` → `提交`，再读 case 列表与 goal 状态。

**观察：**
- `runs/` 仍是 `case-east-china-dc`、`case-operator-1`，没有新 case；模型明确回复
  「没有建案、没有写任何文件、也没有抓取任何资料」；
- 但 goal 仍活跃：03:52–03:53 页面连续出现 3 次「继续执行目标」，模型反复检查
  workspace，最终 goal 变成「受阻的目标」，本次会话 297K tok。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R8-H1 | H0 停后 run goal 不应继续自动续跑 | `start` step 5、D116「publish 完成 / 硬停 blocked」 | **confirmed** → [BUG H0-goal](../_archive/bugs/2026-11-12-h0-stop-leaves-goal-active.md) |

**修复：** `start` skill 第 5 步在 stop 时调用 `update_goal complete`（note
`H0 stopped; no case`），D123 修订 D116 的终止口径；skill contract 测试 +
`pnpm test` 1086 pass / `verify:fast` PASS。修复后的 live H0 停没有重跑（记录为未执行）。

**证据：** `runtime/tmp/explore/live-h0/{stop3.json,stop3.png,state.json}`；case
before/after 一致，`state.json` 含「继续执行目标」/「受阻的目标」。

## Round 9（X3 live：H0 确认建案 + bind 顺序）

**做法：** 新会话贴 sample BP，H0 选 `确认` → `提交`，等 case 目录出现后读 state /
frame / session log。

**观察：**
- 新建 `case-nordic-desk-dach`；state 最终 `phase: framed`、`session_id:
  session-a8e7b9fb-...`、`language: zh`、`run_type: stress_test`；frame 有合法
  `## Run posture`（family derived / evidence bp_only / output brief）。
- **但**：`start` 技能第 6 步的 `bsim session` 在 fresh session 上先失败：
  「has no working-directory/change; it is not yet bound」。模型自己读源码后发现
  要用 `working_directory` 工具把 cwd 切到 case，再 `./bin/bsim session .` 才成功。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R9-H1 | H0 建案路径按 `start` 技能即可完成 session 记录 | D119；`start` 第 6 步 | **confirmed** → [BUG bind-order](../_archive/bugs/2026-11-12-h0-bind-needs-working-directory.md) |

**修复：** `h0-bind-order`（protected，D124）—— skill 在建案后先用
`working_directory` 工具切到 run，再 `bsim session`；attach proof / client bind 不变。
skill contract 测试 + `pnpm test` 1086 pass / `verify:fast` PASS。修复后的 fresh
live H0 在 Round 10 复跑通过。

**证据：** `runtime/tmp/explore/live-h0-confirm/result.json`；session log
`session-<redacted>`（seq 83/85 失败，113/115 切 cwd，
125 成功）。

## Round 10（X3 live 复跑：bind order 修复验证）

**做法：** 用 Alpine Robotics 的另一份 BP 新建会话，H0 确认建案，检查模型是否按新
skill 先切 working directory 再 bind。

**观察：**
- 新 case `case-alpine-robotics-de`；最终 `phase: framed`、`session_id` 有值、
  `language: zh`、`run_type: stress_test`；
- session log seq 117/119：`working_directory` 工具切到 case；
- seq 129：`./bin/bsim session . --id "$DSH_SESSION_ID"` 第一次成功；
- 模型不再读源码找恢复路径，按 skill 顺序一次完成。

**判决：** `h0-bind-order` 的 live 修复验证 **PASS**；没有新 bug。证据：
`runtime/tmp/explore/live-h0-confirm2/result.json` 与
`runtime/tmp/explore/live-h0-confirm2` 的截图/session log（id 已 redact）。

## Round 11（X2 真页面：B3 after）

**做法：** 复用 dev GUI，headless Chrome 打开新任务页，点 composer 的
`设置 · 自动`，在右栏选「快」，观察入口与 settings 文件。

**观察：**
- 点开后入口是 `设置 · 自动`；
- 选「快」后入口立即变为 **`设置 · 快`**；
- `_run-settings.json` 的 `pace` 变为 `fast`；
- 截图：`runtime/tmp/explore/live-b3/b3.png`；JSON：`live-b3/b3.json`。

**判决：** B3 的「改值后按钮文案跟着变」**live PASS**；没有新 bug。页面在 2.5s
时仍显示「保存中…」（locale 同步可能还在队列），但文件已 fast；B5 / 会话切换
仍未跑。

## Round 12（X5：export/import + v10）

**做法：** v11 case（language en + 合法 posture）export → import，比较 language 与
`## Run posture`；v10 case 去掉 posture 后跑 `frame` gate。

**结果：**
- imported `state.language = en`；
- posture 行 source/imported 完全相同；
- v10 无 posture：`runGate(frame)` **ok**，没有把老 run 当 v11。

**证据：** `runtime/tmp/explore/round12-x5.mjs` 输出。没有新 bug；X5 的
export/import + v10 面 **PASS**。旧创建路由/旧表单回归仍留待后续。

## Round 13（X3 live：修复后的停 + 设置消费）

**做法：** 新会话重新贴 sample BP，等 H0 卡，选 `停` → `提交`；检查 case 列表、
goal 状态和 H0 文案是否消费了 Round 11 写入的 `pace: fast`。

**观察：**
- `runs/` before/after 完全一致，没有新 case；
- 页面 goal 状态 **complete**，没有「继续执行目标」/「受阻的目标」；
- 模型回复「H0 · 已停止；没有建立案件、没有写 state、运行预算已关闭」，5m15s 完成；
- H0 文案写「快节奏、中文交付」——Round 11 的 live 设置被真实消费（settings→H0）。

**判决：** D123 的 live 修复 **PASS**；没有新 bug。证据：
`runtime/tmp/explore/live-h0-stop-afterfix/result.json` + `stop.png`。

## Round 14（宪章覆盖表 / 收口判断）

**本轮不新增代码或 bug**；只读复核 X1–X5 的证据与未跑面。

| 面 | 状态 | 证据 / 未跑 |
|---|---|---|
| X1 设置存储/路由 | **covered** | 缺 payload、temp、locale-null 等 7 个 bug 已修；corrupt file 仍是 observation |
| X2 设置 UI/入口 | **partial** | B3 live PASS；B5 只读语义是设计歧义（页面写 workspace 默认，不写 run），需用户定；会话切换只有 keyless 修复，无真页面切换 |
| X3 H0 创建/绑定 | **covered** | live stop（无 case、goal complete）、live confirm（case framed/session id）、bind-order live PASS；旧 `/cases/new` 路由未回归 |
| X4 设置→运行 | **partial** | locale fallback 与 `pace: fast` H0 消费 live；custom mapping 有测试；A5 post-create「改快」未 live |
| X5 契约/生命周期 | **covered** | duplicate posture、export/import posture/language、v10 gate 均 PASS；旧创建路由回归未跑 |

**结论：** 探索宪章的主要面已有结论；剩余是 **B5 语义（用户决定）**、**真页面会话
切换**、**旧创建路由回归**。没有「没有 bug」的结论；未跑面保留 owner。

## Round 15（X2 收尾：saving 状态）

**观察：** live B3 保存后 `_run-settings.json` 是 fast，入口是 `设置 · 快`，但页面
10s 后仍显示「保存中…」。用真实 bundle 的 hook harness 同时挂载 entry + tab，
点击 fast 后页面显示「已保存」，不出现「保存中」；因此没有把它升级成 BUG，留作
host 时序/队列观察。

**测试：** 新增 `a successful settings save clears the saving status`（entry + tab
同时挂载），`pnpm test` 1087 pass / 0 fail。

## Round 16（X2 会话切换 + X5 旧路由回归）

- 新增 hook 测试 `the settings page follows a session workspace switch`：cwd A → B，
  页面读取 B 的 settings 并显示「慢」；**PASS**。
- 旧 `/bizsim/cases/new` 路由：`node --test tests/lib/cockpit/new-case.proc.test.mjs`
  **15 pass**；UI 退役后路由仍可用。
- `pnpm test`：**1088 pass / 0 fail**。
- 全局 `openspec:check` / `verify:fast` 仍因并发 session 的
  `closeout-evidence-gate` Delivery Record 为空而红；本卡的两个 active change
  单独验证 valid，没有改动那些文件。

没有新 bug；X2 会话切换和 X5 旧路由从 unverified 变为 keyless PASS。B5 语义仍
待用户决定。

## Round 17（X2 生命周期：卸载后的 locale 重试）

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R17-H1 | 设置组件卸载（listener 归零）后，locale 失败重试不应再写文件 | 设置页只对当前打开 workspace 生效；Round 5 的 bounded retry | **confirmed** → [BUG unmount-retry](../_archive/bugs/2026-11-12-settings-locale-retry-after-unmount.md) |

**修复：** listener 归零时清 locale timer/count/`localeWanted`；timer 和
`syncSettingsLocale` 都检查 `listeners.length`。新增 unmount hook 测试；
`pnpm test` 1094 pass / 0 fail。累计 17 个 bug，15 archived，2 protected。

**全局门禁：** `openspec:check`/`verify:fast` 仍被并发 `closeout-evidence-gate`
的空 Delivery Record 阻塞；本卡 active change 单独 valid。

## Round 18（收口判断）

- 无新 bug；Round 17 的 unmount locale retry 已修复/归档，`pnpm test` **1094
  pass / 0 fail**。
- X2 会话切换、X5 旧路由均已 keyless PASS；X1/X3/X5 covered。
- 全局 `openspec:check` / `verify:fast` 仍被并发 `closeout-evidence-gate` 的空
  Delivery Record 阻塞；本卡两个 active change 单独 `openspec validate` valid。
- 只剩用户决定：B5 语义、两个 protected change review。没有新的高置信未跑面。

## Round 19（bug 收口）

- `session-binding-ownership` 与 `h0-bind-order` 已按 protected 流程归档；两张 P1
  bug 卡同 closeout 关闭。
- closeout review 发现并修复两个新缺陷：Cases 打开已绑定案件被 owner guard 拒绝
  → `session-open-view`（D125，read-only `mode: view`）；UTC 日期导致凌晨建卡/归档
  倒签 → `fix: direct`（`localDate`）。两张卡已归档。
- 最终证据：`pnpm test` **1106 pass / 0 fail**；`pnpm verify:fast` **15 gates
  PASS**；`pnpm openspec:check` PASS；`status-audit` PASS。
- 34 张 bug 卡全部 `已修`，`_backlog/bugs/` 已无 live bug；本卡剩余面只有 B5
  语义与未跑面，不再是 bug 阻塞。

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

1. **B5 语义（用户决定）**：`H0 之后设置页只读` 是「当前 run 不可改」还是「页面整体
   禁用」；当前实现是 workspace 默认，仍影响下一次 run。需要合同决定，不能直接当
   bug。
2. **未跑面**：真页面 B5 / 跨会话切换；旧 `/bizsim/cases/new` 路由在 H0 退役后仍
   可用（`new-case.test.mjs` 15 pass），但没有新的真页面回归。
3. **收口**：本卡是 0-change 探索卡；bug 部分已全部归档（Round 19）。B5 决定后按
   `已结 --review` 归档，不再产生新的 bug 载体。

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
