---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Incomplete fix of the archived doctor-skill-root bug: missing presets/ and missing per-role skills/ passed skill-root. Extracted skillRootCheck; both now FAIL naming the path/role; negative tests added (presets tree absent, role without skills/, empty skills/, complete install).
---

# Bug: doctor 在 presets/ 或 skills/ 整个缺失时仍 PASS skill-root

> 回归来源：[`2026-11-03-doctor-skill-root-unchecked`](../_archive/bugs/2026-11-03-doctor-skill-root-unchecked.md)。
> 那条卡的修复只覆盖「role 目录在、`skills/` 在、但里面没有 SKILL.md」；
> 规范要求的「empty or missing」还有两个缺口。

## 症状

装好的 pack 里整个 `presets/` 目录缺失（或某个 role 的 `skills/` 目录缺失）时，
`bsim doctor` 仍然全绿：

```text
PASS skill-root: every preset skill root holds at least one SKILL.md
doctor: PASS
```

真实后果与归档卡相同：preset 照常挂载、会话照常开始，但 Lead 手上没有任何
流程文件，用户看到「能聊，但不按规程走」。

## 根因

`scripts/bsim/commands/doctor.mjs` 的 `skill-root` 检查：

```js
const presetsDir = .../presets;
if (fs.existsSync(presetsDir)) {
  for (const role of fs.readdirSync(presetsDir).sort()) {
    const skillsDir = path.join(presetsDir, role, 'skills');
    if (!fs.existsSync(skillsDir)) continue;      // ← 缺 skills/ 被跳过
    ...
  }
}
add('skill-root', emptyRoles.length === 0, ...);  // ← 空集合 = PASS
```

- `presets/` 不存在 → 循环 0 次 → `emptyRoles` 为空 → PASS。
- role 目录在但 `skills/` 不在 → `continue` → 不进入 `emptyRoles` → PASS。

而 live spec 的 requirement 明确写：skill root「empty **or missing** SHALL be a
named `skill-root` error」，且「names the role」。归档修复的负例只造了
`presets/lead/skills/` 空目录这一种形态，两个 missing 分支没有测试。

## 复现

用 `tests/cli/setup.test.mjs` 的 fake profile 形态（或真实隔离 home）：

```sh
T=$(mktemp -d); H="$T/home"; W="$T/project"; mkdir -p "$H" "$W"; chmod 700 "$H"
# fake dsh + web profile + installed pack（略，见下方测试夹具）
node packages/bizsim-pack/scripts/bsim/cli.mjs doctor --home "$H" --workspace "$W" --dsh "$T/dsh" --no-port
# PASS skill-root

rm -rf "$H/profiles/bizsim/node_modules/dsh-bizsim-pack/presets"
node packages/bizsim-pack/scripts/bsim/cli.mjs doctor --home "$H" --workspace "$W" --dsh "$T/dsh" --no-port
# 期望：FAIL skill-root；实际：PASS skill-root，doctor: PASS
```

第二种形态：保留 `presets/lead/preset.patch.yml`、删掉 `presets/lead/skills/`
→ 同样 PASS。

## 修好判据

- 已安装 pack 的 `presets/` 不存在，或不存在任何 role 目录 → `FAIL skill-root`，
  文案点名缺失的 `presets/` 路径。
- `presets/<role>/` 存在但 `<role>/skills/` 不存在或无 SKILL.md → `FAIL skill-root`，
  点名 role（与现有空目录行为一致）。
- 完整安装（5 个 role 各有 ≥1 个 SKILL.md）→ `PASS skill-root`，其它检查不变。
- `tests/cli/setup.test.mjs` 增加两条负例（整个 presets 缺失、单个 role 的 skills
  缺失），保留现有空目录负例；`pnpm test`、`pnpm verify`、`pnpm openspec:check` 绿。
- `fix: direct`（现有 live requirement 已覆盖「empty or missing」，只是 detector 漏了）。
  不改规范、不改安装逻辑。

## 修复关联

`fix: direct` — `doctor.mjs#skill-root` 现在：
1. 读 `presets/` 的目录列表；`presets/` 缺失或没有 role 目录 → `FAIL skill-root`
   并点名 `node_modules/dsh-bizsim-pack/presets/`；
2. 对每个 role 要求 `skills/` 存在且至少一个 `SKILL.md`；缺失不再 `continue`
   跳过，而是点名 role。

证据（2026-11-13，隔离 fake home，删掉整个 `presets/` 后）：

```text
FAIL skill-root: no preset role under node_modules/dsh-bizsim-pack/presets/ in the installed pack; the preset mounts with no procedures
doctor: FAIL
```

新增负例（`tests/cli/setup.test.mjs`）：整个 `presets/` 缺失、单个 role 的
`skills/` 缺失；保留原有的空 `skills/` 负例与完整安装 PASS。回归来源：
[`2026-11-03-doctor-skill-root-unchecked`](../_archive/bugs/2026-11-03-doctor-skill-root-unchecked.md)。
