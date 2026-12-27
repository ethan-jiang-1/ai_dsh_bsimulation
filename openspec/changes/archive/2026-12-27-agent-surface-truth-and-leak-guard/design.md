# Design

## Context

- 涉及平面：both（deterministic host refusal strings & budget gates + model-visible `presets/`/`scaffold/` plane）。
- 历史逃逸考古：`doc-command-truth`（12）、`preset-instruction-truth`（8）、`BUG-1061`、`BUG-1211` 合计 22+ 起逃逸均指向模型可见面与硬运行态代码脱节。
- Checked rejected: `R-001`, `R-014`, `R-015`, `R-017`, `R-018`, `R-049`, `R-050`, `R-054`, `R-062`
- Supersedes: none

## Goals / Non-Goals

- Goals:
  - 消除 6 处运行态活体矛盾（含 3 处 `egress.ts` 围栏报错诱导执行 `bsim research approve`）和 6 处发版包仓内符号外泄。
  - 将常驻预算常量（`6200 / 16500 / 2200`）收口到 `tools/evidence/surface.ts` 的 `RESIDENT_SURFACE_BUDGETS`，消除 `surface-source.ts` 的 `6800` 双轨分裂与过时 `basis/SKILL.md: 4730` 豁免。
  - 在 `tests/contracts/carrier-consistency.spec.ts` 建立单源对账（直接导入 `PROTECTED_WRITE_FILES` 与 `caseCliVerdict`）、扩强封闭 `REPO_LEAK_RE`（零误报）与 `COMMUNICATION*.md` 用户示范块禁词锁。
  - 一次性无 key 刷新 `snapshots/surface/assembled.json`、`snapshots/session/lead-short/` 与 `snapshots/session/lead-bsim-init/workspace.expected/`。
- Non-Goals:
  - 不改 `vendor/dsh/`；不新增第 33 道门禁；不在无带 key L3.5 `repeat >= 3` 消融前删减既有合法提示词护栏（Track 3 锁入 `T-034`/`R-062`）。

## Decisions

1. **预算单一事实源放在 `tools/evidence/surface.ts`**：`checks/gates/surface-source.ts`、`checks/release/profile-smoke.ts` 与 `tests/contracts/presets.spec.ts` 全部已经可直接导入 `tools/evidence/surface.ts`（符合 `dependency-direction.test.ts` 单向依赖约束，且不触碰 `packages/bizsim-pack/` 零依赖边界）。
2. **直接导出 `PROTECTED_WRITE_FILES` 与 `caseCliVerdict` 供契约测试导入**：守 `R-018` 单一事实源原则，绝不在测试里手抄受保护路径清单或被禁命令名单。
3. **封闭 `REPO_LEAK_RE` 精确边界**：`\b(?:R-\d{3}|T-\d{3}|BUG-\d+|D\d{2,3})\b`（3 位连字符 / 无连字符两位以上 `D` 号）、`\bcheck\.mjs\b`、`\.\/bin\/bsim\s+init\b`、`\bcomparisonSet\s*\(`、`\bthe decision-brief spec\b`；经 `PM-3` 全量标定对合法业务标识（`B-01`、`D-1`、`D-12`、`SRC-1`、`T+1`、`R&D`）0 误报。
4. **`COMMUNICATION*.md` 示范块禁词扫描仅限 ```` ```text ```` 围栏块**：章节标题（如 `### H0`、`### H1`、`### H2`）是给代理路由阅读的合法结构锚点（`carrier-consistency.spec.ts` 已有断言保护），面向用户的 ```` ```text ```` 示范体绝不能印出内部词 `H0`/`H1`/`H2`/`PEV`/`gate`/`schema`/`fixture`。
5. **`lead/preset.patch.yml` L21 修正严格控字节**：按 `deliver/SKILL.md` 对齐为 `交付：v9+（`run_schema_version >= 9`）先写 `assessment/DECISION.json` 并跑 `./bin/bsim brief <run> --write`，再写 `FINAL.md`、过 `brief`/`final` 门禁并 `advance --to closed`，最后 `present` 声明后 `publish`。`；并确认 `lead.patchBytes <= 6200` 且 `totals.patchBytes <= 16500`。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `REPO_LEAK_RE` + `typed-tools` denial scan | 扫 `presets/`（`.yml+.md`）、`scaffold/`（`.md`）及 `typed-tools.ts` 拒绝提示 | 命中 `R-033`/`T-006`/`D89`/`BUG-12`/`check.mjs`/`./bin/bsim init`/`comparisonSet(` 判红 | 合法 `B-01`/`D-1`/`D-12`/`SRC-1`/`T+1`/`R&D` 0 误报 | 未来新增仓内规则号或内部函数签名立即判红 | 纯静态无状态 | 清除仓内符号后转绿 |
| `PROTECTED_WRITE_FILES` ↔ `OWNERS.md` / `egress.ts` parity | 直接导入 `egress.ts` 常量与 `caseCliVerdict` | `OWNERS.md` 若宣称 Lead 可直写受保护文件，或围栏提示推荐 `a|b` 中任一被 `caseCliVerdict` 拒绝的子命令，立即判红 | `decisions/DECISIONS.md` / `journal.md` 标记为 `bsim decide`/`bsim journal` 独占 | 新增受保护文件或围栏命令报错自动纳入扫描 | 纯静态无状态 | 对齐硬围栏文案后转绿 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `carrier-consistency.spec.ts` / `surface-source.ts` | 沿用现有 `fs.readdirSync` / `readFileSync` 对仓库已跟踪源文件的读取，不跨越仓外 | 缺失文件在 `surface-source.ts` 与测试中直接 fail loud |

## Alternatives

- **拆分成两个 change（`agent/orchestration` 与 `platform/host-runtime`）**：否决，`egress.ts` 围栏报错与 `OWNERS.md` / `OPERATIONS-HITL.md` 同属一套对账测试，拆分会导致中间态失配。
- **直接删除 `analyst`/`critic` 未挂载工具禁令换取 `16,500 B` 余量**：否决，违背 `R-054` / `R-062`（未经 L3.5 `repeat >= 3` 消融不得删减既有合法提示词护栏）。
- Promote to openspec/rejected/: `no (durable guardrails already codified in R-014, R-015, R-018, and R-062)`

## Risks / Trade-offs

- **无 key L3.5 行为边界**：本变更只把撒谎文案与错误工序对齐硬代码，不删减任何既有护栏；仍诚实记录带 key L3.5 `repeat >= 3` 未执行（仅执行 keyless `pnpm probe:eval -- --self-check`）。
- **KV Cache 影响**：仅修订静态 `lead/preset.patch.yml` L21 与 `scaffold/AGENTS.md` L17–18 的确定性规则文字，不引入任何动态时间戳/变量，保持前缀可缓存（`kv-cache prefix risks: 0`）。

## Migration Plan

无运行态 schema 迁移；变动 `presets/` 与 `scaffold/` 后一次性无 key 刷新 `snapshots/surface/assembled.json`、`snapshots/session/lead-short/` 与 `snapshots/session/lead-bsim-init/workspace.expected/`。
