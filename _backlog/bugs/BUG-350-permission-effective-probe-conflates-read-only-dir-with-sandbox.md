---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-350: permissionEffective reports caller-sandbox when the probe directory is merely read-only

## 症状

`permissionEffective` 的探针 oracle 是"`BSIM_GUI_PROBE_DIR` 这个目录可写"，不是"调用方 reach"：

- **正向（已证明的报告失真）**：探针目录落在调用方可写区时，`--json`/state 报 `permissionEffective: danger-full-access`；但同一个 shell 写 `~/Documents` 得到 `Operation not permitted`（本会话实测），而宿主继承这个断面（`gui.sh` 注释与 BUG-331 都说明宿主只能写到调用方写得到的地方）。即报告的 reach 大于真实 reach。
- **反向（机制缺陷，本环境无法证明为假报）**：把探针目录 `chmod 555` 后，`gui.sh --check` 打印 `permission-effective: caller-sandbox (the host inherits this shell's sandbox …)`。本会话的调用方确实受限，所以这句话恰好为真；但它是从"目录不可写"推出来的，无法区分"目录权限"与"调用方被沙箱"——在一个未受限的 shell 上会得到同样的结论（未实测，只作为同一 oracle 的机制缺陷记录）。

两个方向都是把"一个可写性样本"当成 reach 的结论；文档 `docs/engineering/dev-environment.md` 称 `permissionEffective` 是 reach。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

## 复现

```sh
# 反向：只读探针目录被报告成沙箱化
BD=$(mktemp -d); chmod 555 "$BD"
BSIM_GUI_PROBE_DIR="$BD" bash tools/dev/gui.sh --check
#   permission-effective: caller-sandbox (…)
# 正向：可写探针目录 + 实测同一个 shell 的 reach
BSIM_GUI_PROBE_DIR=$(mktemp -d) bash tools/dev/gui.sh start --json   # danger-full-access
touch ~/Documents/.bsim-reach-probe 2>/dev/null || echo 'DENIED (host would inherit this)'
```

证据：`runtime/explore/c4-2026-12-02/evidence/09-*`（`--json`、`--check`、`~/Documents` 的 DENIED 读数）。

## 本该红的检查

- **可观测性**：探针只有一个"目录可写"样本，没有"报告值 ↔ 实测 reach"的双向断言。
- **语义**：`read-only`（目录权限）与 `caller-sandbox`（调用方被沙箱）被同一分支产出，无法区分。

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
