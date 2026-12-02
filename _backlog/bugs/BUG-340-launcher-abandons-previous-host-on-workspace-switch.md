---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-340: switching --workspace starts a second host, overwrites the only record, and leaves the old host running

## 症状

`tools/dev/gui.sh` 头注释宣称 "the launcher never starts a second host on the dev home"，实测换 `--workspace` 再 `start` 时会：新起一个宿主、覆盖唯一一条 state 记录、**不提旧 pid 也不停旧宿主**。重复换 workspace 三次后，同一个 dev home 上同时有三个 host 在监听（3144/3145/3147），state 只剩最后一个。`stop` 只停 state 里记录的那一个，其余继续运行，而启动器已经没有任何记录能找回它们（错误面：同一 home 上多宿主并发写 `storages/`，且 `gui.sh status` 永远只描述其中一个）。

```text
start --workspace a/ws --port 3144 → started pid 31786
start --workspace b/ws --port 3145 → started pid 32834      (stderr 未提 31786)
start --workspace a/ws --port 3147 → started pid 39514      (stderr 未提 32834)
gui.sh stop → stopped dev GUI pid 39514
lsof → 3144 与 3145 仍在 LISTEN，state 已删除
```

契约出处：`tools/dev/gui.sh` 头部 "Reuse-first: a healthy server recorded in `runtime/gui.state` ... is returned as-is, so the launcher never starts a second host on the dev home"。

同族：BUG-338（记录指向未验证的 pid）、BUG-348（记录指向别人的 URL）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/gui.state
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/a/ws --port 3144
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/b/ws --port 3145
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/a/ws --port 3147
lsof -nP -iTCP:3144 -iTCP:3145 -iTCP:3147 -sTCP:LISTEN   # 三个宿主都在
bash tools/dev/gui.sh stop
lsof -nP -iTCP:3144 -iTCP:3145 -sTCP:LISTEN              # 仍在监听，记录已丢
```

会话证据：`runtime/explore/c4-2026-12-02/evidence/05-*`（三次 `--json`、stop 前后 `lsof` 对比）。

## 本该红的检查

- **入口**：没有"换 workspace 后旧宿主必须被停、记录必须完整"的启动器测试；现有覆盖只测单条记录复用。
- **可见性**：state 只有单槽，没有 pid 清单，所以泄漏对 `status` 不可见。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
