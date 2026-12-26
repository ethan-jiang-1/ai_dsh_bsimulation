# Design

## Context

- Plane: deterministic software plane（零模型提示改动）。
- Checked rejected: `R-001`, `R-037`, `R-042`, `R-043`, `R-049`（运行 `pnpm openspec:new --domain cockpit` 输出全部 10 条 cockpit 禁区已逐一核对）。
- 1/3 `ingest-coverage-contract` 已在 `packages/bizsim-pack/src/shared/ingest-contract.ts` 沉淀 `IngestFileRecord` / `IngestSummary` / `validateIngestManifestShape` / `coverageItemMatchesFile` / `deriveIngestFileNotices` / `isGatingIngestNotice`。
- 审稿人 `f390042b` 留下的 2 条非阻断 follow-up 直接在本片闭环：复用 `validateIngestManifestShape` 并显式展示 `bp_assembled_truncated`；严禁把 `input/materials/raw/...` 渲染为案卷内可点链接（`bsim init --inbox` 不拷贝 `raw/`）。

## Goals / Non-Goals

- Goals:
  - 唯一归类函数 `classifyIngestFileReadability` + 唯一裁剪投影构造函数 `buildMaterialsReadability` 落在 `src/shared/ingest-contract.ts`，后端与前端复用同一语义。
  - `RunProjection.materials` 与 `StudioSourceItem.readability`/`notices` 严格只读，对坏 JSON、子字段非法与软链 fail-closed。
  - `QuickstartDock` 导入回执条诚实区分「全部完整读取（calm ready）」与「含盲区 / 截断 / 未解析 / 跳过（warn + 可展开明细）」，完全双语、仅用 `--dsw-*` token。
- Non-Goals:
  - 不渲染决策台 `SRC-*` 徽标 UI（与卡 `06` 1/3 `cockpit/decision-ui` 同批交付）。
  - 不改动 `start/SKILL.md`（由 3/3 `ingest-h0-skill-disclosure` 交付）。
  - 不新增 `POST`/`GET` 路由，不改变 `projectionFingerprint` 忽略 `observed_at` 的既有行为。

## Decisions

1. **共享零 `node:*` 契约扩展（`shared/ingest-contract.ts`）**
   - `MaterialReadabilityLevel = 'full' | 'partial' | 'unreadable'`
   - `classifyIngestFileReadability(file)`: `scanned_pdf` / `raw_only` / `rawOnly === true` / `skipped` → `'unreadable'`；含任一 gating notice（含 `bp_assembled_truncated`）→ `'partial'`；其余 `converted` → `'full'`。
   - `buildMaterialsReadability(manifest, maxFiles = 40)`: 汇总 `total`、`full`、`partial`、`rawOnly`、`scannedPdf`、`skipped`、`bpTruncated`、`omittedFromBp`、`truncated`（超出 `maxFiles`）与有界 `files[]`（不含 `rawRel`）。若 `omittedFromBp` 命中已有文件，合并 `'bp_assembled_truncated'` 并将 `'full'` 降为 `'partial'`；若 `bpTruncated === true` 且无文件已携带 `'bp_assembled_truncated'`，追加一条合成 `BP.md`（仅提示截断，不虚构 `extractedRel`）。
2. **宿主投影 fail-closed 分层（`cockpit/projection-enrichment.ts` & `projection.ts`）**
   - `collectMaterialsReadability(runDir, readErrors)` 调用 `readJsonObject(runDir, 'input/materials/manifest.json', { rejectSymlinks: true })`：
     - `absent` → 返回 `null`，不写错误；
     - `escaped` / `corrupt` / `unreadable` → 写入 `readErrors`（去重 `input/materials/manifest.json:` 前缀），返回 `null`；
     - `validateIngestManifestShape` 报错 → 写入 `sink.gate`（归属 `errors`，不混入 `readErrors`），返回 `null`。
   - `StudioDetail` 读取 `input/materials/manifest.json`（同样 `{ rejectSymlinks: true }` + `validateIngestManifestShape`），在 `readSources()` 中按 `coverageItemMatchesFile(locator, file.relPath)` 或归一化 `extractedRel` 匹配，命中时附加 `readability` 与（非空时）`notices`；未命中或无 `manifest.json` 时保持原结构不破坏旧快照断言。
3. **Client 图谱与回执 UI（`intake-actions.tsx` & `quickstart.tsx`）**
   - `intake-actions.tsx` 从 `../../shared/ingest-contract.ts` 导入并再导出 `IngestFileRecord` / `IngestSummary` / `classifyIngestFileReadability`，确保 `src/client/intake/quickstart.tsx` 只依赖 `../contract/*`（符合 `verify-client-domain-graph`）。
   - `IntakeImportResult` 使用 `Partial<IngestSummary>`、`files?: readonly IngestFileRecord[]`、`bpTruncated?: boolean`、`omittedFromBp?: readonly string[]`，兼容既有旧 mock。
   - `QuickstartDock` 的 ready cue：有任一 `rawOnly > 0`、`scannedPdf > 0`、`skipped > 0`、`'partial'`/`'unreadable'` 文件或 `bpTruncated === true` 时使用 `bsim-intake-cue--warn` 并渲染 `<details className="bsim-intake-receipt-details">`；否则使用 `bsim-intake-cue--ready` 附加 `intake.importAllClear`。
   - 双语新增 14 键（`dictionaries-zh-intake.ts` & `dictionaries-en-intake.ts`）：`intake.importRawOnly`、`intake.importPartial`、`intake.importTruncated`、`intake.importAllClear`、`intake.importDetailsToggle`、`intake.importTip` 及 `intake.notice.{pdf_image_pages,pptx_embedded_images,docx_embedded_images,xlsx_uncached_formulas,spreadsheet_truncated,raw_only_spreadsheet,scanned_pdf,bp_assembled_truncated}`。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake`（目录导入 clean） | 无变化 | 无变化 | 无变化 | 无变化 | `bsim-intake-cue--ready` 显示转换数与「文本与原生图表均已完整读取」，无展开警告抽屉 |
| `blank_intake`（目录导入含盲区/截断/`raw_only`） | 无变化 | 无变化 | 无变化 | 无变化 | `bsim-intake-cue--warn` 显示分类计数 + 可展开 `<details>` 文件与双语原因清单（零 `raw/` 链接） |
| `ready` / `not_ready+HITL`（含 `manifest.json`） | 无变化 | 无变化 | `sources[]` 投影携带 `readability` 与 `notices`（UI 徽标归卡 `06` 1/3） | 无变化 | 无变化 |
| `legacy`（无 `manifest.json`） | 无变化 | 无变化 | `materials === null`，`sources[]` 无多余字段 | 无变化 | 无变化 |
| `error`（`manifest.json` 损坏或软链） | 无变化 | 无变化 | `materials === null`，`errors` / `readErrors` 精确归类 | 无变化 | 无变化 |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `conversation.input.dock` + `DshButton` | `packages/bizsim-pack/src/client/contract/dsh-primitives.tsx`（沿用既有适配） | 原生 `<details>/<summary>` 与 `bsim-intake-cue` 不接管 composer，不触发宿主弹窗 |
| `uiWorkspace.pickDirectory` | 既有 `importFolderForSession` 调用 `POST /bizsim/intake/import` | 响应已返回 `summary.rawOnly`、`files[]`、`bpTruncated`、`omittedFromBp` |

- [x] Failure & degraded error paths (`corrupt`/symlink/`absent` manifest) verified without unhandled rejection
- [x] Rapid double-click / race concurrency unchanged (沿用既有 `LatestActionController`)
- [x] 390x820 + 1280x800 zero horizontal overflow & token-only `--dsw-*` CSS (`flex-wrap`, `overflow-wrap: anywhere` on file paths)
- [x] Keyboard Enter / Escape focus retention preserved (原生 `<details>/<summary>`)

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `collectMaterialsReadability` (`projection.ts` / `studio.ts`) | 无 `manifest.json` 返回 `null` 且无报错 | 损坏 JSON 写 `readErrors`；非法子字段写 `gate`（`errors`）并返回 `null` | 旧 `manifest.json`（无 `signals`/`notices`/`rawOnly`）正常归一且不报错 | 含 `signals`/`notices`/`rawOnly`/`bpTruncated` 全量归一并裁剪至 40 条 | 只读无会话态，按 `runDir` 实时读取 | 外部修复文件后下次轮询/刷新自动恢复 |
| `QuickstartDock` 回执分类 | 仅带 `summary.converted` 旧响应走 `ready` + `allClear` | 缺失字段安全回退 `0` / `[]` 不抛错 | `status: 'converted'` + `rawOnly: true` 仍判 `'unreadable'` | `raw_only` / `pdf_image_pages` / `bp_assembled_truncated` 走 `warn` + `<details>` | 按 `sessionId` 隔离 `intakeBySession` | 点「清除」或重新导入覆盖旧态 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `collectMaterialsReadability` | `{ rejectSymlinks: true }` 拦截内外软链并写入 `readErrors`，返回 `null` | 权限/EISDIR/损坏 JSON 写入 `readErrors`，不抛异常、不泄宿主绝对路径 |

## Alternatives

- 将 `SRC-*` 决策台徽标 UI 一并塞入本片：放弃——需额外改动 `cockpit/decision-ui`，会突破 `R-049` 单变更 `<= 2` capability 上限；归位卡 `06` 1/3 与 `deriveTrustProof` 协同交付。
- 在 `QuickstartDock` 中渲染 `input/materials/raw/...` 下载链接：放弃——`bsim init --inbox` 不拷贝 `raw/`，会产生死链。
- Promote to openspec/rejected/: no (local-only receipt projection and UI copy aligned with existing R-037/R-042/R-049)

## Risks / Trade-offs

- `projectionFingerprint` 会自然覆盖 `materials`，仅在 `manifest.json` 真实变化时触发刷新（无抖动，因不含时间戳）。
- `StudioDetail` 读盘增加 1 次小文件 `manifest.json` 读取（`absent` 即返回，成本可忽略）。

## Migration Plan

none

## Open Questions

none
