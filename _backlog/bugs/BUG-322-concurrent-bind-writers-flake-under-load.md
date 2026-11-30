---
status: 调查中
opened: 2026-11-30
severity: P2
fix: none
---

# BUG-322: 并发 bind 写者在全量测试下偶发双输（单跑稳定通过）

## 症状

`pnpm test` 全量（221 files，并行）中 `tests/cli/concurrency.e2e.mjs :: concurrent bind writers leave exactly one owner` 偶发红：

```
[{"status":2,"stderr":"bsim: run is locked by another bsim process: /var/folders/…/project/runs/case-run/.bsim.lock"},
 {"status":2,"stderr":"bsim: run is locked by another bsim process: /var/folders/…/project/runs/case-run/.bsim.lock"}]
```

两个并发写者**都**被锁拒绝（status 2），而用例要求恰好一个成功、一个被拒。单独跑该套件两次均 2/2 绿；全量复跑亦绿。违反的是 `docs/engineering/testing.md` 的 reliability 规则：「单跑才绿」是 spec 的缺陷，不是环境不稳。

观察日期：2026-11-30（0.5.6，本地 macos arm64，`pnpm test` 全量）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

未稳定复现。已观察：
- `pnpm test`（全量并行）1 次红，随后同样命令 1 次绿；
- `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs` 连续 2 次 2/2 绿。

候选放大条件（未验证）：全量运行时 e2e 车道 55 个套件并发，锁文件所在临时目录与进程调度更拥挤。

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: none
- 同组: none
- 不并组: none: 目前只有这一张卡

## 修好判据

- 永久回归: `tests/cli/concurrency.e2e.mjs` :: concurrent bind writers leave exactly one owner（须在 `pnpm test` 全量并行下连续多次稳定；单跑绿不算）
- 保持绿色: 同套件 `a held lock fails a second writer closed, then the writer proceeds`；`tests/lib/run/` 的锁与事务用例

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
