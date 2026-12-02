---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-354: consistency probe treats only blocked as terminal and flags an acceptable legacy run

> **探针缺陷（非产品缺陷）**。按作战卡「发现探针本身坏了，要单独记一条"探针缺陷"，不和产品缺陷混在一起」。

## 症状

`probes/e2e/consistency.mjs` 对真实不一致全绿，却把一例正常的 legacy run 判红：

```text
ok   case-multi-3            [human_review_needed/reviewed] hitl=candidate_disposition   ← BUG-353，探针放行
ok   case-superseded-intake  [superseded/intake]            hitl=frame_run               ← BUG-337，探针放行
FAIL case-legacy-reviewed    legacy brief but projection offers hitl.type=review_route   ← 误报
11/12 cases agree with their state.json
```

对 `case-legacy-reviewed`（schema=8）CLI 实际**接受** `review_route finalize`，投影给出该 HITL 是对的；探针假定 legacy run 一律不可作答。

## 根因

静态可读，两处：

- `hitlIsTerminal = (hitl) => hitl?.type === 'blocked'` —— 只把 blocked 当终态，`superseded` 等未覆盖，所以 BUG-337 的回归**永远不会**被它抓住；
- legacy 分支只按 `readiness.state === 'legacy'` 判"不可作答"，没有查 writer 是否真的接受该决策。

后果：这个探针是 C1 章程的主要 oracle 之一，盲区会让同类回归继续漏网。

## 复现

```sh
node probes/e2e/consistency.mjs --workspace runtime/explore/c1-2026-12-02/ws
# 11/12，case-legacy-reviewed FAIL，两个 superseded/reviewed 例被放行
```

## 本该红的检查

- **探针自检**：探针没有针对 BUG-333/BUG-337 家族的负例（superseded/closed 仍给 HITL）。
- **对账**：判定用"status 白名单"而不是"CLI 是否接受这个决策"，与它自己的 oracle 描述不一致。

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
