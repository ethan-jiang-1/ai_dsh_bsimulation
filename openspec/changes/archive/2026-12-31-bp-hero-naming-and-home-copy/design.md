# Design

## Context

- Plane: deterministic software plane（客户端双语字典、包元数据、词汇表与规格）
- Checked rejected: `R-038`, `R-039`, `R-040`, `R-042` — 全部遵守，无新增 DOM 侵入或字面量。

## Goals / Non-Goals

- **Goals**:
  1. Hero 主标题由 `商业推演工作台` / `Business Simulation` 升级为 `商业计划推演` / `Business Plan Simulation`（配 `BizSim` 徽标），6 字去虚词、精准锚定 BP。
  2. 副标题、3 张起步卡、默认/构思 `placeholder` 全面扣紧商业计划书（BP）推演主线，全站统一硬核动词族（推演/核对/实算/审查）。
  3. 草稿态提示明示「当前框内有未发送草稿（起步入口已暂隐）— 可直接发送，或清空返回首页」+ `清空草稿`。
  4. 左侧栏保持 `商业推演 · BizSim` / `BizSim`，确保 `SIDEBAR_MIN=264px` 零截断并遵守 `cockpit-copy.md` Rule 6。
- **Non-Goals**: 不修改 `vendor/dsh/`、不改侧栏名称、不改组件结构与 CSS。

## Decisions

1. **双层品牌锚定**：依据 `vendor/dsh/packages/client/ui-sidebar/src/client/SidebarRoot.tsx` 与列宽常量实测，264px 最窄侧栏下 `.brandName` 仅剩 ~175px（Win 167px），`商业计划推演 · BizSim`（≈185px）会触发硬裁切；因此侧栏维持 `商业推演 · BizSim`（≈149px），Hero 大标题直接点明 `商业计划推演` / `Business Plan Simulation`。
2. **纯字典与元数据更新**：零新增 React 状态或 CSS 规则，仅在 `dictionaries-{zh,en}-intake.ts`、`packages/bizsim-pack/locale/{zh,en}.json` 与 `docs/glossary.md` 同步精准双语表达，保持 1:1 键完整性。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` (empty) | Unchanged | Unchanged | Unchanged | Unchanged | Hero shows `商业计划推演` / `Business Plan Simulation` + BP subtitle; 3 slim BP cards; BP placeholder; sidebar stays `商业推演 · BizSim` / `BizSim` |
| `blank_intake` (idea active) | Unchanged | Unchanged | Unchanged | Unchanged | Focuses composer with 4-point commercial idea placeholder; zero `setDraft` |
| `blank_intake` (non-resume text draft) | Unchanged | Unchanged | Unchanged | Unchanged | Neutral cue explicitly states unsent draft is hiding start cards + `Clear draft` button |
| `ready` / `not_ready+HITL` / `legacy` / `error` | Unchanged | Unchanged | Unchanged | Unchanged | Unchanged (`QuickstartDock` & placeholder decline) |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| Sidebar brand row | `vendor/dsh/packages/client/ui-sidebar/src/client/SidebarRoot.tsx` + `columns.ts` | `SIDEBAR_MIN=264px` leaves ~175px (Win 167px) for `.brandName` (`nowrap` + clip); `商业推演 · BizSim` fits single-line without clipping |

- [x] Failure & degraded error paths unaffected (copy-only change)
- [x] Rapid double-click / race concurrency unaffected
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (shorter 6-char zh headline improves 390px fit)
- [x] Keyboard Enter / Escape focus retention unaffected

## Alternatives

1. **采用「商业计划推敲」作产品主称**：经红蓝对抗否决——「推敲」易联想到润色字句/改写 BP 文案，弱化确定性程序实算与反方压测核心定位。
2. **侧栏同步改为「商业计划推演 · BizSim」**：经 `SidebarRoot.tsx` 宽度实测否决——264px 窄侧栏必然触发硬截断。
- Promote to openspec/rejected/: no (属于本轮命名与文案取舍，不构成新的平台/架构禁区)

## Risks / Trade-offs

- 既有测试中直接断言旧字面量 `商业推演工作台` / `Business Simulation` 的 3 个契约测试需同步更新为新标题，确保零假红。

## Migration Plan

none
