---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-342: gate placeholder detection misses 待定 and TBD. while catching TBD

## 症状

占位符字典只匹配少量英文裸 token，同一个"未填"语义换个写法或语言就绕过门禁：

| 写法 | `bsim check --gate frame` 的额外错误 |
|---|---|
| `TBD` | `frame ## Objective is empty or a placeholder` |
| `待定` | 无（与真实内容等价） |
| `TBD.`（带句号） | 无 |
| 真实内容 | 无 |

FINAL 同理：`Open gaps = TBD` → 7 个错误；`Open gaps = 待定` → 6 个（等同干净版本）。

即：中文占位符（默认 `language=zh` 的案最常用）和带标点的英文占位符都能把"未填"伪装成已填。

契约出处：CHARTER §3「prose where a section is required must fail」——门禁必须能在它声称的形状上变红；占位符检测的意义正是"没填就红"。owner 初判：`packages/bizsim-pack/src/lib/gates/frame.mjs`、`src/lib/gates/final.mjs`，以及共用的 `src/lib/posture.mjs` / `src/lib/brief-core.mjs` 里的占位符判定。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
R=runtime/explore/c7-2026-12-02/ws/runs
for c in case-x1a-frame-en-tbd case-x1b-frame-zh-tbd-zh case-x1c-frame-en-tbd-dot case-x1d-frame-zh-filled; do
  echo "== $c"; pnpm -s bsim check $R/$c --gate frame 2>&1 | grep -E '^  - '
done
# x1a 多出 "frame ## Objective is empty or a placeholder"；x1b/x1c（待定 / TBD.）没有这条
pnpm -s bsim check $R/case-x9a-final-en-tbd --gate final 2>&1 | grep -c '^  - '   # 7
pnpm -s bsim check $R/case-x9b-final-zh-tbd --gate final 2>&1 | grep -c '^  - '   # 6
```

证据：`runtime/explore/c7-2026-12-02/evidence/case-x1*/`、`case-x9*/`。

## 本该红的检查

- **输入面**：占位符检测没有"同一语义的不同书写/语言"的负例；`待定`、`TBD.` 从未进过 fixture。
- **契约**：`run-playbook.md` 只举例 `TBD/TODO`，没有说明"占位符必须按语言覆盖"，门禁因此无从对照（文档缺口一并记）。

## 修复编组

- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

- 永久回归: <file> :: <test title>

## 红绿证据

- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。 -->
