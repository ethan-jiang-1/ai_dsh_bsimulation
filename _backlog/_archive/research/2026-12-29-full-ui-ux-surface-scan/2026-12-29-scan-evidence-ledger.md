---
topic: full-ui-ux-surface-scan
intent: 2026-12-29 全界面扫描实测数据、6 合 1 Oracle 指标、静态审计明细、Playwright 冒烟证明与逐屏视觉走查台账
---

# 全界面扫描证据账本（2026-12-29）

> 所有二进制截图与原始 JSON 报告均位于已 gitignore 的 `runtime/tmp/ui-scan-2026-12-29/`，`.gitignore` 已新增 `*.png`/`*.jpg`/`*.jpeg`/`*.webp` 拦截（仅保留 `!docs/assets/*.png`）。本文按仓库 hygiene 规则不嵌入绝对主目录路径、完整会话 UUID 或指向 `runtime/` 的 Markdown 链接。

## 一、环境与执行命令

- 目标实例：隔离开发态 BizSim Web GUI（`http://127.0.0.1:3132`，`mode=built`，`dsh-bizsim-pack@0.7.3`，工作区 `runtime/default-bsim-workspace`，严格只读未改动任何状态）。
- 隔离沙盒：`runtime/tmp/ui-scan-2026-12-29/sandbox-home` + `workspace` + `empty-workspace`（端口 `0`，挂载 `--inspector`）。
- 执行脚本（均在 `runtime/tmp/ui-scan-2026-12-29/`）：
  - `pnpm exec tsx runtime/tmp/ui-scan-2026-12-29/static-audit.ts` → `static-audit.json`
  - `pnpm exec tsx runtime/tmp/ui-scan-2026-12-29/scan-live.ts` → `live/report.json` + 21 步截图
  - `pnpm exec tsx runtime/tmp/ui-scan-2026-12-29/scan-live-sessions.ts` → `live/sessions-report.json` + 7 步截图
  - `pnpm exec tsx runtime/tmp/ui-scan-2026-12-29/scan-matrix.ts` → `matrix/report.json` + `matrix/inspector-snapshot.json` + 14 步截图
  - `pnpm exec tsx runtime/tmp/ui-scan-2026-12-29/pw-smoke.ts` → `pw-smoke/`（DSH 原生 Playwright 冒烟）
- `.gitignore` 校验：`git check-ignore -v test.png _backlog/research/foo.png shot.webp` 均命中 `.gitignore:72-75`；`docs/assets/readme-first-screen.png` 保持未忽略。

## 二、Layer 4 静态审计与宿主日志摘要

| 检查项 | 实测结果 | 备注 |
|---|---|---|
| CSS `--dsw-*`/`--ds-*`/`--dsh-*` Token | 使用 **30** 个，缺失 **0** 个 | 全部在 `vendor/dsh` 存在定义 |
| 客户端硬编码 hex/rgb/hsl | **0** 处 | 符合 `R-042` |
| 宿主选择器 `aria-label="Show coding view"` | **已存在** | 位于 `vendor/dsh/packages/client/ui-settings-general/src/client/locales.ts:149`（初筛因单引号漏检，已人工纠偏） |
| zh/en 字典 Key 对齐 | **897 / 897** | 单边 key=0、占位符错配=0、en 泄漏 CJK=0 |
| zh 字典原始术语命中 | **1** 处 | `dossier.candidatesTitle`: `候选方案与 PEV-C` |
| 潜在未引用字典 Key | **32** 个 | 如 `ambient.openCases`、`cases.guide`、`new.submitting`、`quickstart.pill.*` 等（待复核动态引用后清理） |
| 注册槽位总数 | **19** 个 | `registration.tsx` + `enhancements.tsx` + `tool-views.tsx` |
| 后端 `bizsim_*` 工具 vs 客户端 UI 卡片 | **6 注册 / 3 缺失** | **缺失：`bizsim_case`、`bizsim_project`、`bizsim_transition`**（均在 `src/host/deep-tools.ts`） |
| `bizsim-host.jsonl` 近期异常 | 重启时 **5× `agent/disposed`** + **5× `pack mismatch`** | `bizsim-pack/src/` 无 `agent/disposed` 监听（宿主/他插件侧）；历史 2,121× `EPERM` 均来自 `2026-12-16` 旧路径残留 |

## 三、DSH 原生 Playwright 冒烟证明

- 命令：`pnpm exec tsx runtime/tmp/ui-scan-2026-12-29/pw-smoke.ts`
- 结果：**`ok: true`**，耗时 **`10,513 ms`**，零新依赖直接解析 `vendor/dsh/apps/web/package.json` 的 `playwright` 并驱动本机 Chrome。
- 产出（位于 `runtime/tmp/ui-scan-2026-12-29/pw-smoke/`）：
  - `quickstart.aria.yml`（7 行精准无障碍树语义快照）
  - `quickstart-crop.png`（组件精准裁剪）
  - `specimen-fullpage.png`（整页截图）
  - `trust-strip-dark-crop.png`（暗色模式组件精准裁剪）

## 四、隔离沙盒 8 态投影 API 与 `--inspector` 摘要

| 夹具 | `/bizsim/projection` | `&detail=studio` | `phase` | `schema` | `legacy` | `readiness` | 关键发现 |
|---|---|---|---|---|---|---|---|
| `draft` | 200 | 200 | `intake` | 14 | `false` | `not_ready` | 正常 |
| `hitl` | 200 | 200 | `reviewed` | 14 | `false` | `not_ready` | 测试脚本直接改 `DECISION.json` 未补 `protocol_option` / digest（待 Wave 0 改为合法 CLI 生成） |
| `blocked` | 200 | 200 | `validated` | 14 | `false` | `ready_with_gaps` | 测试脚本未同步 `DEC-003` 与 `round 2 pass`（待 Wave 0 完善夹具） |
| `closedFull` | 200 | 200 | `closed` | 14 | `false` | `ready_with_gaps` | 正常（来自 `specimens/cafe-payback`） |
| `legacyV7` | 200 | 200 | `closed` | 7 | `true` | `legacy` | 正常报错引导迁移 |
| **`futureV15`** | **200** | **`400`** | `retro` | **15** | **`true`（误标）** | **`legacy`（误标）** | **未来版本被错标为旧版 `legacy`，且 `studio` 返回 HTTP 400** |
| `malformed` | 200 | 200 | `closed` | 14 | `false` | `not_ready` | 正常捕获 JSON 截断错误 |
| `cashflow` | 200 | 200 | `closed` | 14 | `false` | `ready_with_gaps` | 缺少 `timeseries.json`（触发降级红条 `crossCheck.scenarios`，顺带暴露了降级提示漏出内部校验器名） |

- **`--inspector` 快照**（`matrix/inspector-snapshot.json`）：`ok: true`, `mode: "dsh-web-cdp"`, `host.contextCount: 849`, `host.fiberCount: 479`, `host.maxDepth: 23`, `truncated: false`, `clientCount: 0`（无浏览器 inspector tab 附着，符合预期）。
- **`POST /bizsim/run-settings` 空 custom 校验**：脚本顶层传参格式非 `{ settings: ... }`，返回 `400 invalid-settings-payload`（正确拒绝非法 payload）。

## 五、WCAG 对比度实测不达标清单（摘自 `live/report.json`）

| 表面 / 元素类名 | 文本示例 | 主题 | 字号 | 实测对比度 | AA 目标 |
|---|---|---|---|---|---|
| `.bsim-tag--success` | `已验真` | 浅色 | 11px | **`2.09:1`** | 4.5:1 |
| `.bsim-composer-placeholder` | `拖入或粘贴商业计划书…` | 浅色 | 14px | **`2.13:1`** | 4.5:1 |
| `.bsim-tag--warn` | `待补齐` / `含条件假设` | 浅色 | 11px | **`2.58:1`** | 4.5:1 |
| `.bsim-time`（选中行蓝底） | `20天前` | 浅色 | 11px | **`3.15:1`** | 4.5:1 |
| `.bsim-guide-limit` / `.bsim-sens-sub` | `毛利扣固定成本…` | 浅色 | 11–12px | **`3.42:1`** | 4.5:1 |
| `.bsim-tag--info` / `.bsim-ref-chip` / `.bsim-filter-pill--active` | `已收口` / `B-02` / `全部` | 浅色 | 11–12px | **`3.60:1`** | 4.5:1 |
| `.bsim-tag--danger` / `.bsim-sens-val--neg` | `反对 1` / `-52.2 万元/期` | 深色 | 11–12px | **`3.68:1`** | 4.5:1 |
| `.bsim-section-title` / `.bsim-meta-k` / `.bsim-time` | `待你决定` / `负责人` | 浅色 | 11px | **`3.71:1`** | 4.5:1 |
| `.bsim-composer-placeholder` | `拖入或粘贴商业计划书…` | 深色 | 14px | **`3.76:1`** | 4.5:1 |
| `.bsim-button--primary` | `打开` / `先看推演成品示例` | 浅色 | 12px | **`3.60–4.23:1`** | 4.5:1 |
| `.bsim-tag--info` / `.bsim-ref-chip` / `.bsim-button--primary` | `已收口` / `B-02` / `打开` | 深色 | 11–12px | **`4.39:1`** | 4.5:1 |

## 六、逐屏视觉走查记录（高分 PNG 人工复核）

| 截图（位于 `runtime/tmp/ui-scan-2026-12-29/`） | 观察到的 UI / UX 问题 |
|---|---|
| `live/01-landing-1440-light.png` / `02-dark.png` | 整体结构干净，但暴露裸目录名 `default-bsim-workspace`；第 3 张卡片句号与前 2 张不统一；浅色占位符发灰 |
| `live/05-landing-390-light.png` | 副标题出现硬断词 **`理清依 / 据`**；移动端整体无横向溢出 |
| `live/06-guide-1440-light.png` | 排版清晰，但主按钮对比度偏低（`4.23:1`），`4 条硬约束` 序号圆圈与标题偏淡 |
| `live/07-specimen-top-1440-light.png` / `07d-dark.png` | 首屏强塞 `本轮对比（第 0 轮 → 第 1 轮）`，满屏 `M-BREAKEVEN`/`M-NET`/`M-PAYBACK`/`M-TARGET` + 英文单位 + `cfo/cmo/ops`；主标题双层重复 |
| `live/07b-specimen-mid-1440-light.png` | 情景矩阵全英文 ID (`base`/`pilot_3_stores`/`expand_10_stores`) + `M-*`；3 张专家卡重复同一句 `静态内置示例不包含在线子会话记录…` |
| `live/07c-specimen-bot-1440-light.png` | 示例挂 `暂无活跃问题卡` 与黄牌 `已收口但尚未正式发布` + `完整决策简报` 链接；底部重复引导页 3 张说明卡 |
| `live/08-cases-list-1440-light.png` | **`已关闭` 分组末尾混入 `[候选]` 案件且与上方咖啡店案件标题完全重复**；时间与分组文字发灰 |
| `live/09-cases-detail-0.png` / `09c-dark.png` | 右预览标题双倍重复；显示 **`建议终端命令：bsim accept-pack <run>`** 与裸英文 `agent pack compatible_drift` 且溢出圆角框 |
| `live/09b-cases-detail-0-bottom.png` | 选项暴露 `(finalize)`/`(candidates)`/`(stop)`；5 行记录却写死 **`4 阶梯人类意图与决策台账`**；暴露 `FEEDBACK.md` 与“非权威”翻译腔 |
| `live/09-cases-detail-1.png` | 游戏智能体案同时显示 **`[已测算][系统推演中]`** 与 **`block requested: a human must record block_disposition`**（自相矛盾 + 溢出圆角框） |
| `live/09-cases-detail-2.png` | 上海 OPC 案上方 `证据覆盖 [待补齐]`、`盲评与验证 [已验真]`，底部又并列 `可靠性：证据 23/31 · 独立评审 5 席 · 验证通过`（两套进度口径视觉重叠） |
| `live/09d-cases-detail-0-390.png` | 手机端详情头顶 `打开 / 收起预览` 几乎 0px 贴顶边；英文报错同样掉出圆角框外 |
| `live/12-live-fde-chat.png` / `12b-dark.png` / `13-game.png` | **`CaseProgressDock` 右边缘截断 `[版本需适配`**；**右栏顶栏截断 `[有已记录的`**；`当前核验动作` 堆叠 5 个彩色 pill；`DeliverableTurnCard` 左侧图标被压成 2px 黑点；左下工具栏为空 (`leftButtons: []`) |
| `live/12c-live-fde-desk.png` | `决策台` 底部宿主输入框直接压在 `结论` 卡片正下方；上方重复 `Trust Strip` + `现在` + `建议终端命令` |
| `live/14-live-5m-chat.png` | 已关闭案件顶部与 dock 仍挂黄牌 `版本需适配确认`，但右栏无任何适配按钮 |
| `live/14b-live-5m-final-doc.png` / `14c-900.png` | **`FINAL.md` 原样渲染 `<!-- bizsim:brief:start -->`、`brief_digest`、`schema: decision-brief/1`、`outcome_kind: adopted`、`recommendation: conditional_go`**；900px 下右栏状态 tag 被压成 **`[有]`**（17px）、dock 裁成 **`[有条`**、`操作 ▾` 右边缘被切半 |
| `matrix/m02-cases-list-zh.png` | 冷启动首帧整页闪英文（`BizSim` / `New Session` / `Cases` / `No sessions yet`），随后才切换为中文 |
| `matrix/m05-specimen-whatif-default.png` / `m05b-max.png` | `日均杯数 (B-02) [B-02]` 重复 ID、`44808 CNY/month / monthly` 重复单位无千分位、**`每杯售价 (B-03)` 行错配 `18.97 months / per store`**、`units/day` vs `cups/day` 混用、`单项指标 · 不绘对比柱`；拖拽滑块到 `480` 后重算联动正常（`164616 CNY/month`、`5.16 months`） |
| `matrix/m09-active-closed-chat.png` | 右栏顶栏截成 `[有已记录的缺`；降级红条暴露内部校验器名 **`crossCheck.scenarios`** |
| `matrix/m09b-active-process.png` / `m09c-tech.png` | `过程` tab 显示 **`混合：0 模拟 / 0 人工`**、小写 `cfo`/`cmo`/`ops`、**`第 iter-1 轮验证`**；展开的 `技术明细` 排版散落无对齐 |

## 七、Oracle 关键 JSON 实测摘录

- `live/sessions-report.json`：`bsim-header-level` `sw=968 → cw=40`；`bsim-tag bsim-tag--warn` `sw=91 → cw=17`（`14c-live-5m-final-doc-900`）；`bsim-dock-question` `sw=1002 → cw=320`；`toolbarDump.leftSlot=true, leftButtons=[]`。
- `live/report.json`：案件预览 `copyFindings` 检出 `PEV-C`、`DP-1`、`FM-1..FM-7` 直接暴露在 `<details>` 外。
- `matrix/report.json`：`m05`–`m12` 检出 `M-BREAKEVEN`、`M-PAYBACK`、`M-TARGET` 裸露；全过程 0 JS exception、0 HTTP 错误。
