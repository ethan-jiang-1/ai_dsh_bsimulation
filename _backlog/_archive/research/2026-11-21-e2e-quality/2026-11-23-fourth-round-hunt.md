---
topic: e2e-quality
intent: 指导第四轮缺陷发现与修复：目标 8–10 个真实新缺陷，主攻前几轮未走的面（J20–J26、keyless 回放、未扫模块矩阵）
---

# 第四轮缺陷发现与修复程序（目标 8–10 个真实缺陷）

> 状态：计划（2026-11-23）。执行：goal。
> 前三轮：14 + 8 = 22 个登记，21 个已修；BUG-185 走上游 issue。
> 本轮目标：**8–10 个新的、可复现、可修的真实缺陷**；找不到那么多就如实报数，不凑数。

## 相对第三轮的差异

第三轮主要扫了“读/写包含、谓词、gate 归因、e2e 探针”四个面，且 **J20–J26 未执行**。
本轮优先补上这些洞，按“新面优先、旧面复查”排序，避免重复登记同一事实。

### A. J20–J26 新旅程（真实 dev GUI + Chrome/CDP）

- **J20 多 run workspace / 会话绑定**：bind S1 → 新会话 S2 → projection 404 `no-run`；
  view/bind 只读边界；`case-view-transient` 后的行为。
- **J21 adopt**：把已有 runs set adopt 进新 workspace；`--move`/`--slug`；半套 run、symlink、
  lock 的拒绝；adopt 后 state/日志/手册是否一致。
- **J22 archive / export / import 往返**：`bsim archive` → `restore` → 内容逐字节一致；
  `export` → `import` → manifest/哈希/权限；archive 的 `_audit.jsonl`。
- **J23 publish / present**：FINAL → present → publish；receipt 与 session log 两条路径；
  失败态的页面文案。
- **J24 setup / init / doctor / clean**：fresh、只读目录、已有项目、坏 setup.json、
  缺 runs、`clean --yes` 的边界。
- **J25 HITL**：回答/egress/receipt；重复回答、越权 session、缺 receipt。
- **J26 刷新/并发/恢复**：settings 交错、cases/process/brief 刷新、失败态恢复、
  慢请求下的 latest-wins。

### B. keyless 回放与文档层（快，无模型）

`probes/dom-replay`、`probes/page-replay`、`tests/contracts/cockpit-documents.spec.mjs`。
页面/文档的“同事实多消费者”仍是高发类。

### C. 未扫的代码矩阵（前三轮只覆盖了一部分）

- `lib/case-archive.mjs`、`lib/case-export.mjs`、`lib/case-tar.mjs`（往返、权限、审计行）
- `lib/session-log.mjs`、`lib/trace.mjs`、`lib/present-receipt.mjs`（事件源一致性）
- `lib/publish.mjs`、`lib/check.mjs`、`lib/digest.mjs`、`lib/ledger.mjs`、`lib/decisions.mjs`
- `lib/case-adopt.mjs`、`lib/init.mjs`、`lib/setup-record.mjs`、`lib/compat.mjs`、`lib/migrate` 命令
- `hitl/answers.mjs`、`hitl/egress.mjs`、`host/credentials.mjs`、`host/receipts.mjs`、
  `host/session-link.mjs`
- `cockpit/new-case.mjs`、`cockpit/process.mjs`、`cockpit/routes.mjs` 的错误归因
- `scripts/bsim/commands/*`（adopt/archive/export/clean/compat/doctor/migrate/rerun/uninstall）

### D. 仓库自身信号

verify warning、mutants 存活、spec-trace 未覆盖 requirement、openspec 漂移、git log 回归点。

## 发现日志

- **第 1 轮 sweep（命令面：目标解析 / doctor / 往返）**：
  - 目标参数缺失或错位时静默回退到环境默认，`clean` 因此在**未被点名的 home** 上删除记录
    （`clean <home> --yes` 与不带 `--home` 两种形态都复现）；`index <path>` 把 INDEX.md 写进
    默认 run set → **BUG-207**（P1）。
  - `bsim doctor` 从不执行 docs 承诺的 mode 检查与“shared 且未 confine → WARN” → **BUG-208**（P2）。
  - `restore --to` / `migrate-case` 可把案件建到 run set 之外，之后 list/Cases 都看不到
    → **BUG-209**（P2）。
  - 扫过但**无缺陷**：archive/restore/purge 的 sidecar 与回滚；export→import 往返（manifest/哈希/
    权限/`bin/bsim`）、`export` 无 `--force` 拒绝覆盖、`--json` 错误走 stderr、
    `decide --owner robot` 拒绝、`advance` 无 frame_run confirm 拒绝、operator 决策记录
    `owner=operator`、`CURRENT.md` 手改后被重新派生、adopt `--move` 源删目标完整、
    `bsim calc` 跳过非数值行、文档里的 `bsim` 命令/flag 解析（仅历史文件命中，已豁免）。

- **第 2 轮 sweep（publish / accept-pack / compass / 数字漂移）**：
  - `tests/contracts/README.md` 开篇写 “Thirty-one suites”，目录实际 33 个；表格被 doc-maps 强制，
    只有这句手抄数字没有 guard → **BUG-210**（P2）。
  - 扫过但**无缺陷**：publish 的两条失败路径（未链接 session、已 published）与状态不变；
    `accept-pack` 记录 digest/behavior/assets/version/schema/at + checks 行；`advance` 在 pack 不匹配时
    点名 `accept-pack`；`CURRENT.md` 的 FINAL 行与实际文件一致（fresh case 为 “not yet”，无
    “exists before reviewed” 误报）；session-log 适配器是唯一一处（`SUPPORTED_GENERATIONS` v4/v3）；
    `/bizsim/session/enter` 的 4xx 映射与 body 校验；`bsim status` 的 stderr 警告纪律。

- **第 3 轮 sweep（keyless 回放 / host receipt / 404 code 分类）**：
  - `recordPresentEvent` 对同一 present 事件里的文件**没有 per-file 边界**：第一个文件所在案件
    只读时抛 G19，整批中断，后面正常案件拿不到 receipt → **BUG-211**（P2）。
  - `probes/e2e/dom-replay.mjs` 全绿（9 项 checks、265 个字典 key、无泄漏 key）；
    `projectionState` 对 `no-run` 判 empty、`not-a-run` 判 error（分类正确）；
    `sessionIdOf` 读 `header.id`/`id`（测试假对象须匹配）。
  - 扫过但**无缺陷**：dom-replay 的截图/无 undefined 文案；client 对 `run-set-as-workspace` 的
    runSet 面板；`/bizsim/session/enter` 的 4xx 映射（前轮）。

- **第 4 轮 sweep（枚举/常量 ↔ 规格）**：
  - run-gates 的 brief 要求仍写 “current `run_schema_version` (v10)”，而
    `RUN_SCHEMA_VERSION = 11`、`bsim init` 写 11、run-protocol 已有 v11 要求 → **BUG-212**（P2）。
  - 对照无缺陷：`PHASES`、`RUN_TYPES`、`FEEDBACK_ROUTES`（polish|rerun|new_run|new_project|
    human_decision）、`DECISION_TYPES`/options、`LANGUAGES` 与规格一致；
    `isSupportedSchema` 由 `RUN_SCHEMA_VERSION` 派生（v7..v11），不存在“v11 反而不受支持”
    的陷阱；`bsim brief --write` 对缺失/`null` brief 各给正确诊断。

- **第 5 轮 sweep（手抄清单 / 写包含）**：达到目标下限 **8 张**（207–214），转入修复。
  - `manualDrift` 的 `REFERENCE_FILES` 是手抄清单，漏了随每个 run 复制的
    `reference/COMMUNICATION.md`，改脏后 drift 报 null → **BUG-213**（P2）。
  - `bsim purge` 的审计行跟随 symlink：审计证据被写到工作区外、案件照删 → **BUG-214**（P2）。
  - 扫过但**无缺陷**：`MANUAL_FILES` 与 scaffold 根一致；client 字典的动态 key 前缀
    （`readiness.`/`phase.` 等）都不是缺失 key；`doc-maps` 的 17 个映射与其豁免面成立；
    `research`/`feedback`/`brief --write` 的 flag 与状态前置校验。

### 编组（8 卡 → 5 个契约家族）

| change | 卡 | 家族 |
|---|---|---|
| `cli-target-integrity` | 207（primary）+ 209 | 命令只作用于它被点名的目标；创建的目标必须是 run set 内的案件 |
| `doctor-mode-confinement` | 208 | doctor 的检查表必须覆盖它对用户承诺的项 |
| `derived-fact-guards` | 210（primary）+ 212 | 手抄的派生事实必须被 guard（或改为派生） |
| `receipt-batch-isolation` | 211 | 批量写入必须 per-item 隔离 |
| `archive-audit-containment` | 214 | 写入不得被 symlink 重定向 |

### 修复结果（change A + B）
- `cli-target-integrity` 归档，BUG-207/209 已修：`positionalMax` + dispatch 拒绝多余位置参数；`clean`/`uninstall`
  要求显式 `--home`；`assertRunSetChild` 限制 restore/migrate 目标。guard = `command-arity.e2e.mjs`
  （声明值 = usage 里的位置参数个数）。评审 PASS；残差：`<any>/runs/<case>` 只校验父目录名、不校验 marker；
  未记录的 `profileMode` 按 dedicated 通过。
- `doctor-mode-confinement` 归档，BUG-208 已修：doctor 新增 `mode` 与 `confinement`（shared 且未 confine →
  warning）。guard = `doctor-checks.e2e.mjs`（shared 告警 + dedicated 反例）。评审 PASS。

### 修复结果（change C）
`derived-fact-guards` 归档，BUG-210/212 已修。两个守卫对着源比较（目录里的 suite 数、
`RUN_SCHEMA_VERSION`）；README 改为 Thirty-three，run-gates 改为 v11（v10 作为 supported older
schema 保留场景）。评审 PASS；跟进：v11 当前 schema 场景补齐、schema 守卫在整句消失时也失败。

### 修复结果（change D）
`per-item-completeness` 归档，BUG-211/213 已修。receipt 批量 per-file 隔离（拒绝经 `onSkip` 上报，
不 throw into session）；drift 清单从 scaffold 派生（`referenceFiles()`，缺失目录=空集、其它读失败抛出）。
评审 PASS；跟进：批量测试断言“上报的一半”、`referenceFiles` 过滤普通文件并 fail-closed、
文档块合一、drift 用例消费派生清单。


## 第四轮结果（2026-11-23）

**实际数量：8 个真实缺陷（207–214），全部修复归档；0 个凑数。5 个 change 归档。**

| 卡 | 严重度 | 面 | change |
|---|---|---|---|
| BUG-207 | P1 | 命令面：多余/缺失目标参数静默回退（clean 删错 home） | `cli-target-integrity` |
| BUG-209 | P2 | 命令面：restore/migrate 可把案件建到 run set 之外 | 同上（carried） |
| BUG-208 | P2 | doctor 缺 docs 承诺的 mode / confinement 检查 | `doctor-mode-confinement` |
| BUG-210 | P2 | 手抄事实：contracts README 的 suite 数（31 vs 33） | `derived-fact-guards` |
| BUG-212 | P2 | 手抄事实：run-gates 说 current=v10，产品写 v11 | 同上（carried） |
| BUG-211 | P2 | 批量写：一个只读案件吃掉整批 receipt | `per-item-completeness` |
| BUG-213 | P2 | 手抄清单：drift 漏 `COMMUNICATION.md` | 同上（carried） |
| BUG-214 | P2 | 写包含：purge 审计行被 symlink 重定向到工作区外 | `archive-audit-containment` |

- **发现面执行情况**：主攻了第三轮未走的 archive/export/tar、session-log、publish、adopt/init/setup-record、
  HITL、host、`scripts/bsim/commands/*` 与文档↔代码常量对照；`dom-replay` 全绿。**J20–J26 新旅程仍未系统执行**
  （发现面已由命令面/模块矩阵饱和），这是本轮明确未覆盖的面。
- **证据**：每卡 own `prove-red` RED→GREEN；5 个 change 各自独立 subagent REVIEW PASS 后归档；用户在本轮
  授权 agent 代行人类评审。`verify` 21 gates、`test` 185 files 全绿；`openspec:index` 已重生成。
- **评审跟进（都在同一 change 内修掉）**：doctor 的 v11 场景与“整句消失也失败”、receipt 的 `onSkip` 断言、
  `referenceFiles` 的 fail-closed 与过滤、purge 审计的 `O_NOFOLLOW` 与非普通文件断言、
  `init` 的位置形式消息正则（由通用 arity 套件锁优先级）。
- **残差**：`import` 的目标规则未纳入 `assertRunSetChild`（同族但缺证据）；`<any>/runs/<case>` 只校验父目录名、
  不校验 `.bizsim.json` marker；未记录的 `profileMode` 按 dedicated 通过；`spec-trace` 的 schema 守卫只匹配
  固定措辞；`manual.mjs` 的非 Grammar 读错误仍归 missing。

## 缺陷门槛（同前，不放宽）


契约引用 + 确定性复现（test / CLI / e2e）+ 根因（机制，非位置）+ 边界 + falsifier。
不登记：风格、纯文案偏好、无契约依据的“应该”、需要新入口/新契约的产品决策（→ issue）。

## 编组与次序

- 先发现、凑够 8 张再编组；按契约家族编 2–5 个 change。
- 单卡 solo；同家族 primary ← carried，各自 prove-red。
- 每 change 一条机械 guard；删掉对应事实副本/调用者义务。
- 每卡：调查中 → 修就绪 → 已落修 → 已修；先红 → 修 → prove-red → 独立评审 → 同 closeout 归档。

## 完成判据

- 8–10 张新卡 `已修` 归档；对应 change 归档；`openspec:index` 已跑；verify 21 gates + test 全绿；
  无新增 warning；research thread 记录发现矩阵（面 × 结果）、实际数量、残差。
- 少于 8 个真实缺陷时如实报数并记录已穷尽的面。

## 自主边界

同前：不编辑 `vendor/dsh`、不写 `~/.dsh` 或 3080、不放松 spec/gate/test、不发明入口/契约、
不 push 远端、不做 L4/release 声明；BUG-185/上游 issue 不在范围；人类决策或契约缺口 → 停该卡。
