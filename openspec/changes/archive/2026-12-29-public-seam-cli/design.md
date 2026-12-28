# Design

## Context

- Touched plane: deterministic CLI/gate surface（`scripts/bsim/commands/check.ts`, `src/lib/gate-hints.ts`, `src/lib/basis-render.ts`）+ tests。No prompt/skill change (that is `public-seam-skills`).
- Evidence: W2 basis T3 的 `check --gate sources` 文本输出只有裸 errors → 下一调用 `grep node_modules/dsh-bizsim-pack`；W2 basis T3 的 `basis --write` 后 `## Sources` 仍 stale → `SRC-1 owner disagrees`；W2 basis T2 的 `basis/sources.json schema must be 1` 没有 hint。
- Checked rejected: `R-034`（single-owner projection：sources.json 是 `## Sources` 的 owner）、`R-015`（不把完整流程塞 resident prompt）、`R-054`（不动 eval 量尺）、`R-062`（不改 prompt）。

## Goals / Non-Goals

- Goals: 文本 `bsim check` 失败时附上与 `--json`/`bizsim_check` 同源的 `deriveGateHints()`（≤5）；`basis --write` 从 `basis/sources.json` 重新投影 `## Sources`；`sources.json schema must be 1` 得到顶层 `schema` 的 hint。
- Non-Goals: 不改 skill（`public-seam-skills`）；不改 oracle / `probes/eval`；不改 legacy；不新增 gate；不改变任何 schema 版本。

## Decisions

1. **文本 hint 复用同一个 `deriveGateHints()`，不另写枚举。** `check.ts` 文本分支在 errors 之后追加 `deriveGateHints(result.gate, result.errors, result.parts ?? [])`（已有 `MAX_GATE_HINTS = 5`）。新增 `formatGateHint(hint)`（`gate-hints.ts`）把 `{file, section_or_key, allowed_values?, command?}` 渲染为一行：`<file> :: <section_or_key> [allowed: a,b,c] (run: ...)`；`--json` 的 shape 不变；新增 `schema` hint 规则会让它的 `hints` 多一条（预期）。
2. **`## Sources` 的唯一 owner 是 `basis/sources.json`。** `writeBasisProjection` 在 `## Basis Items` 投影之后，若 `basis/sources.json` 存在且 `BASIS.md` 有 `## Sources` 节，读取并校验（`schema === 1`, `sources` 数组, 每项 object）后调用已有 `renderSourcesTable(sources)`，用 `replaceSectionTable(..., 'Sources', ...)` 替换；`sources.json` 缺失或没有 `## Sources` 节则跳过（不要求先 seed、不凭空造节）；坏 JSON / 非法 schema 失败关闭。不 seed `SRC-1`（那是 `seedBasisSources` 的职责），不动 `## Coverage`（作者判断）。
3. **`schema` 错误的 hint。** 在 `SOURCES_HINT_RULES` 增加 `/\bschema\b/i` 规则：`file: 'basis/sources.json'`, `section_or_key: 'schema (top-level; number 1, not schema_version)'`, `command: './bin/bsim check <run> --gate sources'`。`deriveGateHints` 的首条匹配仍优先于它（kind/readiness 等已有规则）。
4. **不新增检查。** 修改只让已有 `bsim check` / `bsim basis --write` 的输出/投影更完整；guard 不新增。

## Alternatives

- 在 skill 里再写一遍枚举：拒绝——`R-015`，且第二份枚举会漂移；用 gate owner 的 `deriveGateHints()`。
- 让 `basis --write` 也 seed SRC-1：拒绝——那是 `seedBasisSources` 的职责，会改变 `--seed-sources` 与 `--write` 的边界。
- 把 `## Sources` 也交给 `## Coverage` 一起投影：拒绝——Coverage 是作者判断（requirement/route 不是 sources.json 的字段）。
- Promote to openspec/rejected/: no (existing owner rules already recorded; no new rejected route)

## Risks / Trade-offs

- 文本输出新增 hint 行可能让现有断言 `^FAIL basis\n` 仍成立（我们在其后追加），但会改变完整输出的字节：e2e 只做 `match` 的断言不受影响；新断言覆盖 hint。`--json` 的 shape 不变，但 `hints` 内容因新增 schema 规则而多一条（预期）。
- `writeBasisProjection` 读取 `sources.json` 新增失败面：缺失时跳过，坏 JSON/schema 失败关闭，与 `seedBasisSources` 的既有校验一致；不动 phase/freeze 守卫。
- `schema` hint 的 `/schema/` 正则可能命中其它 sources 错误：作为 fallback 规则放最后，已有更具体的规则先匹配；只影响 hint 文案，不影响 gate 结果。

## Migration Plan

none (no schema/version migration; no data moves).

## Open Questions

none
