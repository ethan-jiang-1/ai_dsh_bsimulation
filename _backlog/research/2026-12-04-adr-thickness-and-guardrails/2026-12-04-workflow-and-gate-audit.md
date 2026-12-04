---
topic: adr-thickness-and-guardrails
intent: 现行消费面、门禁迁移与 _backlog/openspec 事前防错接缝盘点（定性版：面向 openspec/rejected/ 落地与 docs/reference/decisions.md 退役）
---

# 消费面迁移、门禁切口与 `_backlog` / `openspec` 接入盘点

## 1. 退役 `docs/reference/decisions.md` 必须同步迁移的全部消费面与门禁

实测全仓共 42 个活跃文件引用 `decisions.md` / `decision-homes.md` / `ledger-routing`（另有 24 个活跃文件直接引用 `D1..D153`、16 个历史 `protected` 提案在 `Approval.decision_id` 中引用 `D<n>`）。落地 Change 1（建立 `openspec/rejected/` 并原子退役 `decisions.md`）时，必须同步处理以下所有消费面：

| 文件 | 现行强依赖 | 迁移与替代方案 |
|---|---|---|
| [checks/gates/ledger-routing.mjs](../../../checks/gates/ledger-routing.mjs) & [checks/gates/index.mjs](../../../checks/gates/index.mjs) | 解析 `docs/reference/decisions.md` 两张 3 列表并锁死 `TARGET_BYTES = 15,360` / `MAX_BYTES = 20,480` | **退役 `ledger-routing.mjs`**，替换为单一门禁 `checks/gates/<rejected>.mjs`（挂载至 `GATE_LIST`）：统一解析 `openspec/rejected/<domain>.md`（6 域与 `CAPABILITIES.md` 5 域 + `repo` 1:1 锁定、全局唯一 `R-NNN`、Active 五字段完整性、单卷 ≤ 35 KB、`## Superseded` 墓碑格式），并禁止 `docs/reference/decisions.md` / `decision-homes.md` 复活。 |
| [checks/gates/openspec.mjs](../../../checks/gates/openspec.mjs) | `decisionExists(root, id)`（L216–L222）仅从 `decisions.md` Active 表校验 `protected` 变更的 `Approval.decision_id` | 在 `x-schema-rev: 4` 划清边界：已归档 v1/v2/v3 变更不回溯重判（沿用 D51）；新 `protected` 变更保留人类 `Approval`（`approver`/`date`/`decision: approved`/`conditions`）并用 `rejected_impact: R-NNN... \| none: <reason>` 校验每个 cited `R-NNN` 存在且合法；Change 2 再叠加 `design.md` 的 `Checked rejected` / `Promote to openspec/rejected/` 强校验。 |
| [checks/gates/archive-status.mjs](../../../checks/gates/archive-status.mjs) & [openspec/changes/archive/STATUS.md](../../../openspec/changes/archive/STATUS.md) | 校验 `STATUS.md` `Superseded or amended` 表中所有 `D<n>` 均解析到 `decisions.md` | 将 `STATUS.md` 既有 20 条 `Superseded or amended` 行的替代者改指向现行 `openspec/specs/`、`R-NNN` 或归档 change ID；`archive-status.mjs` 改校验其中的 `R-NNN` 解析到 `openspec/rejected/` 全集（Active + Superseded），同时顺手评估将 `STATUS.md` 过胖的 `Process-only`（51.5 KB）保持合规或另案瘦身。 |
| [tools/openspec/archive-index.mjs](../../../tools/openspec/archive-index.mjs) | 扫描 `decisions.md` + `decision-homes.md` 生成 `openspec/changes/archive/INDEX.md` 最后一列 | 改为扫描 `openspec/rejected/<domain>.md` 的 `Origin` 归档变更引用，生成 `Rejected`（`R-*`）列，重跑 `pnpm openspec:index` 刷新。 |
| [checks/gates/docs-links.mjs](../../../checks/gates/docs-links.mjs) | 校验全仓 Markdown 链接、`<a id="...">` 锚点及反引号路径 | 继续复用其原生 `<a id="r-NNN">` 锚点校验；同步刷新全部指向 `docs/reference/decisions.md` / `decision-homes.md` 的 42 个活跃文件，防止断链。 |
| [checks/terms.mjs](../../../checks/terms.mjs) | `FROZEN = new Set(['docs/reference/decisions.md'])` 豁免退役词汇扫描 | 移除已退役路径；对 `openspec/rejected/<domain>.md` 中明确标注为“被拒绝的历史术语/旧路线引用”提供清晰精确的行级或 `Superseded` 豁免策略（避免 Active 自由散文重新引入退役术语）。 |
| [docs/reference/surface-redirects.md](../../../docs/reference/surface-redirects.md) | 记录所有已退役维护路径 → 现行路径（由 `surface` 门禁校验） | 新增 `docs/reference/decisions.md`、`docs/reference/decision-homes.md`、`checks/gates/ledger-routing.mjs` 的退役重定向行，指向 `openspec/rejected/` 与 `checks/gates/<rejected>.mjs`。 |
| [tests/contracts/doc-contract.spec.mjs](../../../tests/contracts/doc-contract.spec.mjs)、[doc-structure.spec.mjs](../../../tests/contracts/doc-structure.spec.mjs)、[archive-authority.spec.mjs](../../../tests/contracts/archive-authority.spec.mjs)、[authority.spec.mjs](../../../tests/contracts/authority.spec.mjs) | 分别断言 `decisions.md` 编号递增、160 字上限、表格结构、`docs/` 禁链接 `_backlog/`、权威白名单 | 更新契约测试：移除失效的 `decisions.md` 160 字断言，新增四格单权威边界契约（`openspec/rejected/` 归属权威层、`docs/` 不允许重建平行决策台账、`openspec/rejected/` 不逆向依赖 `_backlog/`）。 |
| [tests/checks/gates/ledger-routing.test.mjs](../../../tests/checks/gates/ledger-routing.test.mjs) & 其余关联测试 | 覆盖原 `ledger-routing`、`openspec-flow`、`archive-index`、`status-audit`、`artifact-clean` | 替换为 `tests/checks/gates/<rejected>.test.mjs`（含完整真红→真绿负向用例），并同步更新上述 4 套测试与 `checks/test/suite-census.json`。 |

---

## 2. `_backlog` 与 `openspec` 事前防犯错接入设计（Change 2 范围）

遵循 `CHARTER.md` §8（Disclosure is a budget）与 §13（`checks/`=judge、`probes/`=show、`tools/`=operate）：

### 2.1 只读查询面（Show face）
- 新增 `probes/analyze/<rejected>.mjs`（注册 `package.json` 脚本 `openspec:rejected`，并登记在 `docs/engineering/surfaces.md` 与 `probes/README.md`）：
  - 支持 `--domain <platform|agent|run|artifacts|cockpit|repo>`、`--seam <seam>`、`--cap <domain/cap>`、`--json`；
  - 一次性联查该域 `openspec/rejected/<domain>.md` 的全部 Active `R-NNN`（标题 + `Rejected` 一句话 + `Reopen when`）以及 `openspec/triggers.md` 里相关的 Active `T-NNN`；
  - 典型输出控制在 15–35 行内，零噪音，方便人读与 Agent 调用。

### 2.2 四处流程挂钩（事前暴露 → 设计对账 → 门禁闭环）

1. **`_backlog` 模板与 `tools/backlog/move.mjs`（推敲/诊断阶段）**
   - [tools/backlog/templates/issue.md](../../../tools/backlog/templates/issue.md) 的 `## 方案与取舍` 与 [tools/backlog/templates/bug.md](../../../tools/backlog/templates/bug.md) 的 `## 根因` 注释提示：定案前先查 `pnpm openspec:rejected --domain <d>` 与 `openspec/triggers.md`。
   - `tools/backlog/move.mjs` 在把 issue 推进到 `待落地`、或把 bug 推进到 `修就绪` 时，若正文未见 `R-\d+` 或显式 `openspec/rejected` / `none` 核对痕迹，打印一条**非阻断提醒**（附查询命令），不给小修制造形式主义阻塞。
2. **`tools/openspec/new-change.mjs`（建变更时自动亮红线）**
   - 根据 `--conforms-to <domain>/<cap>::<req>`、新增可选 `--domain <d>` 或 source card 提到的域，在创建输出末尾自动打印该域 Active `R-*` 禁区列表与相关 Active `T-*` 触发器；无法自动推断域时打印一行 `pnpm openspec:rejected --domain <d>` 提示。
3. **`openspec/schemas/bizsim/templates/design.md`（设计时显式对账 + 主动升格判断）**
   - 在 `## Context` 下增加固定行：`Checked rejected: R-..., ... | none: <checked domain(s)>`（如需推翻旧禁区，同节写 `Supersedes: R-...`）。
   - 在 `## Alternatives` 末尾增加固定行：`Promote to openspec/rejected/: yes (<domain>: <route>) | no (<why local-only>)`。
   - 同步更新 `openspec/schemas/bizsim/schema.yaml`、`openspec/config.yaml` 与 `openspec/AGENTS.md` 中的规则说明。
4. **`checks/gates/openspec.mjs` & `tools/openspec/archive-change.mjs`（硬防线闭环）**
   - 在 `x-schema-rev: 4` 新变更上强制校验：
     - 非 `skip_specs` 或触及受护缝隙（`gate|protocol|state|host-boundary|ui|distribution`）的变更，`design.md` 必须填写非空非占位的 `Checked rejected:` 与 `Promote to openspec/rejected/:`；
     - `Checked rejected:` 中引用的每个 `R-NNN` 必须在 `openspec/rejected/` 中为 **Active**（引用已 `Superseded` 的 `R-NNN` 直接红灯报错并输出其替代线索）；
     - 若 `design.md` 声明 `Supersedes: R-NNN`，归档前 `R-NNN` 必须已迁入对应域文件的 `## Superseded` 墓碑区；
     - 若 `design.md` 声明 `Promote to openspec/rejected/: yes (<domain>: ...)`，归档前对应域文件 `## Active` 中必须已新增该变更作为 `Origin` 的 `R-NNN` 记录。
