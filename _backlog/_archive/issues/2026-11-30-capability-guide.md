---
status: 已结
opened: 2026-11-30
type: Task
review: agent
reviewed: 2026-12-01
reviewer: subagent:a0bf41df-20ec-4c71-a541-afe2b4b60bc4
review_note: RED (pre-impl): capability-guide.spec.mjs not ok x5 (openspec/CAPABILITIES.md ENOENT). GREEN (post-impl): 5/5, repo-gates 48/48 (incl. missing-guide fixture), process gate PASS on the real tree, verify gates green. APPROVE by subagent:a0bf41df; 3 nits fixed pre-archive (D152 row order, missing-guide fixture, D152 home link re-pointed to the archive path in the closeout commit).
---

# Issue: openspec capability 选择与新建指引：一个醒目的入口

## 问题与期望结果

来了一个新 change，它的 capability 不是工具算出来的，而是作者按 discovery
协议**选**出来的——但本仓库没有任何一个醒目入口回答"怎么选、没有现成
capability 时怎么新建"。指引散落在桥接方法文档中部、config 注入规则和模板
注释里（9 处，见当前情况），fresh agent 落地后没有一眼可见的"从这读"，人
浏览仓库也猜不到目录在哪。更关键的缺口：**新建 capability 只有半句规则**
（"create a new capability only when no current owner exists"），没有可执行
程序——什么行为值得独立成 capability、怎么命名、放哪个 domain、Purpose 怎么
写、catalog 行何时同步，全部缺失。

期望：一个想找就不会错过的单一入口（fresh agent 从 entry chain ≤2 跳可达；
人 `ls openspec/` 直接可见），内容覆盖：选择流程（复用 / skip_specs / 新建
三分）、新建完整程序、catalog 唯一家、演进边界。

## 当前情况

已有材料分散且不醒目；"新建程序"完全缺失：

| # | 位置 | 现有内容 |
|---|---|---|
| 1 | [issues-to-openspec.md](../../openspec/methods/issues-to-openspec.md) Step 2（L59–L113） | 17 行 5 列 Capability Catalog + "create a new capability only when no current owner exists" + 演进/9 步受控重基线 |
| 2 | [openspec/config.yaml](../../openspec/config.yaml) | context 能力段（L24–L34）+ rules.proposal 两步 discovery（L63）+ operations.archive 1:1 要求（L92） |
| 3 | [schema.yaml](../../openspec/schemas/bizsim/schema.yaml) proposal instruction（L40–L52） | 两步 discovery + "name a durable, independently evolvable contract"（openspec:new 时注入） |
| 4 | [templates/proposal.md](../../openspec/schemas/bizsim/templates/proposal.md) | New/Modified Capabilities 骨架（`<none unless no existing owner>`） |
| 5 | [templates/spec.md](../../openspec/schemas/bizsim/templates/spec.md) | 新 capability 的 Purpose 注释（50+ 字符，owns/refuses） |
| 6 | [new-change.mjs](../../tools/openspec/new-change.mjs) L190 | 脚手架提示（list/show 命令） |
| 7 | [process.mjs](../../checks/gates/process.mjs) L16 | parseCapabilityCatalog 锚定 `## Step 2`，与 `openspec/specs/` 1:1 |
| 8 | [repo-gates.test.mjs](../../tests/checks/gates/repo-gates.test.mjs) L401 | 闸门 fixtures |
| 9 | 根 [AGENTS.md](../../AGENTS.md) entry chain | backlog/OpenSpec 行无任何 capability 入口 |

目录本身藏在 302 行桥接文档的中部；根 entry chain 与 `openspec/` 顶层都
不指向它。上游消化稿（本机 OpenSpec 仓库的 `spec-driven-capability` 系列：
01 切分四信号与命名、03 catalog 协议、04 演进治理、capability-governance-template）
表明：capability path 是 discovery/校验/delta/archive 全链路的唯一硬身份，
catalog 是 agent 按需选上下文的唯一导航——材料齐全，只差一个醒目落点。

## 未决问题

1. **已决（2026-11-30，用户拍板）**：落点取 `openspec/` 顶层的
   `CAPABILITIES.md`（`ls openspec/` 可见，entry chain 直指）。
2. **已决（2026-11-30，用户拍板）**：17 行 catalog 随迁进新指引；
   `process.mjs` 闸门锚点（现锚 issues-to-ops `## Step 2`，见当前情况 #7）
   与 repo-gates fixtures 同 change 更新。
3. **已裁决（2026-12-01，落地时顺手）**：`docs/glossary.md` 不登记 capability
   词条——它是上游 OpenSpec 术语，不是本仓库造词；glossary 的 governance
   指针补 `openspec/CAPABILITIES.md`，并在该行注明"capability 是上游术语"。

## 下一步

2026-11-30 重启：用户指示清空 live issues、不留静默，"暂不落地"的封存到此为止。
按序：`pnpm backlog:move 2026-11-30-capability-guide --status 待落地` →
`pnpm openspec:new capability-guide --issue 2026-11-30-capability-guide --no-spec`
落地并同步全部引用点；glossary 词条（未决问题 3）在落地时顺手裁决并记录。

## 方案与取舍

推荐：新建 `openspec/` 顶层 `CAPABILITIES.md` 作为唯一家，六块内容——

1. 一句话模型：capability = 可独立演化的行为合同切片；path = 身份；
   catalog 只导航、main spec 是行为真相。
2. "新 change → 哪个 capability"决策流：无可观察行为变化 → skip_specs
   （停）；否则两步 discovery → 命中既有 path → 复用（MODIFIED/ADDED）；
   无 owner → 走新建程序；边界不清 → 停回卡，禁止悄悄造近义 path。
3. **新建程序**（本仓库目前缺失的部分）：四个正向信号（可观察 / 独立演进 /
   独立验证 / 独立发现价值）；命名规则（`<domain>/<capability>` kebab-case、
   用领域概念不用实现名、垃圾桶名禁令）；domain 放置（现有 platform / agent /
   run / artifacts / cockpit 五域 + 开新域门槛）；delta 必写 Purpose；
   catalog 行同一 change 同步；mechanics（openspec:new 建目录、delta 同路径、
   archive 创建 main spec）。
4. 17 行 catalog（迁入）。
5. 日常迭代 vs 受控重基线（迁入）。
6. runtime 强制 vs 人类维护：delta 与 main 同相对路径 = 硬契约；proposal 的
   Capabilities 段 = 软契约，靠 process 闸门 + review 维持。

布线（同一 change）：根 AGENTS.md entry chain 行、
[openspec/AGENTS.md](../../openspec/AGENTS.md) What lives here + Pointers、
methods/README.md、issues-to-ops Step 2 改薄指针、config.yaml×3、
schema.yaml×1、new-change.mjs×1、process.mjs + repo-gates fixtures。
历史（changes/archive）不动。

落选方案：并入 `openspec/AGENTS.md`（拒：契约文档应精简，塞入 17 行目录变
胖）；`methods/capability.md`（拒：子目录层级，醒目度不足，恰是原问题）；
catalog 原地保留（拒：最高频导航物要两跳）；复制进 config.context（前序
[openspec-control-plane-and-catalog](../../openspec/changes/archive/2026-11-30-openspec-control-plane-and-catalog/proposal.md)
已拒：成为第二份漂移副本）。目录随迁将取代该前序 change 的放置决定，须在
新 change 的 design.md 记录取代关系。

## 验收标准

- AC1: fresh agent 从根 AGENTS.md entry chain 出发 ≤2 跳内到达该指引并拿到
  完整新建程序；`ls openspec/` 直接可见。
- AC2: catalog 唯一家在新指引；process 闸门锚点更新，与 `openspec/specs/`
  （含 active deltas）1:1 校验保持绿。
- AC3: 新建程序可判定：4 个正向信号、命名规则（含垃圾桶名禁令）、domain
  放置规则、Purpose 要求、同 change 目录行要求，逐条落文。
- AC4: 旧引用（config.yaml、schema.yaml、new-change.mjs、issues-to-ops、
  openspec/AGENTS.md、根 AGENTS.md）全部更新且链接可解析。
- AC5: `pnpm verify` / `pnpm test` 绿（含更新后的 repo-gates fixtures）。

## Change map

- change_count: 1
- changes: capability-guide
- why_this_many: 落点与 catalog 随迁已用户拍板（未决问题 1/2）；1 个 docs/tooling change（skip_specs: true）承载新指引 + 全部引用点布线 + 闸门锚点迁移，是同一文档/工具事务
- not_split_because: 单一交付物——新指引文件与它的引用点、`process.mjs` 锚点、repo-gates fixtures 是同一事务的最小 diff，无独立落地边界
- landing_order: 1/1

## 落地关联

- change: `capability-guide` (archived 2026-12-01)
- AC1: `tests/contracts/capability-guide.spec.mjs :: the guide is reachable within two hops from the root entry chain`（根 entry chain 一跳）+ `openspec/CAPABILITIES.md` 位于 openspec/ 顶层（`ls openspec/` 可见，六块结构由同套件 :: the capability guide exists with its six blocks 断言）
- AC2: `tests/contracts/capability-guide.spec.mjs :: the catalog table in the guide lists exactly the live spec capabilities`（catalog 唯一家 + 1:1）+ `checks/gates/process.mjs` 新锚点（真实树 `checkProcess` 实跑 PASS）+ `tests/checks/gates/repo-gates.test.mjs` 改写后 fixtures 48/48 绿
- AC3: `tests/contracts/capability-guide.spec.mjs :: the new-capability procedure is complete: four signals, naming, domains, Purpose, same-change catalog row`（四信号/kebab-case+垃圾桶名禁令/domain 放置/Purpose/同 change 目录行逐条落文）
- AC4: `tests/contracts/capability-guide.spec.mjs :: no wired file still locates the Capability Catalog in issues-to-openspec.md` + docs-links 门绿（AGENTS.md、openspec/AGENTS.md、config.yaml×3、schema.yaml、new-change.mjs、issues-to-ops、methods/README 全部指向新家且链接可解析）
- AC5: `pnpm verify` + `pnpm test` 绿（含改写后的 repo-gates fixtures）——见 change Delivery Record
- triggers: 未触发——纯治理文档与闸门锚点，不涉 run/模型面/交付面；T-028 未到审计点（无发布切版、无 capability 增删，17 行 1:1 保持）；其余 active 触发器条件均未出现
