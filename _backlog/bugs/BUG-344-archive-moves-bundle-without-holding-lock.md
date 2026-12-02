---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-344: bsim archive only samples .bsim.lock, then renames the bundle out from under a live writer

## 症状

`bsim archive` 的并发保护是"看一眼 `.bsim.lock` 在不在，然后直接 `fs.renameSync`"，**不持有锁**：

```js
const lockFile = path.join(source, '.bsim.lock');
if (pathExists(lockFile)) throw new Error('refusing to archive a locked case; wait for bsim to finish: ' + lockFile);
```

与 `bsim decide` 并发时，写者可以在"检查通过之后、rename 之前"取得同一把锁并提交决策；archive 随后把整个 case 目录移进 `.archive/`，写者对旧路径的写入落空。同一脚本（SIGSTOP 只放大 OS 本可给出的窗口）实测到两种交错：

- 我复现到的分支（2/2 次）：writer 在提交中失败 `bsim: state.json missing in …/runs/case-ghost`（exit 2）；归档副本（revision 1、DEC-001）缺 DEC-002；`bsim restore` 成功，但客户看到的那次 `decide` 丢了，错误文本还指向 state.json 而不是"案例已被归档"。
- 会话证据里的最坏分支 `runtime/explore/c6-2026-12-02/evidence/ghost-repro/`：writer 成功打印 `DEC-002`（exit 0），却在原路径重建了一个只含 `state.json`/`CURRENT.md` 的幽灵目录（revision 2 / DEC-002，无 `DECISIONS.md`），而归档副本里有 DEC-002 行；`bsim restore` 报 `restore target is not empty`；`bsim check --gate record` 对两半都 PASS。

即并发写者与归档之间没有互斥；最坏情况把权威状态劈成两半，且现有 gate 看不见。

契约出处：CHARTER §2「One state writer」；作战卡 C6 的 Oracle「恰好一个写者成功 / revision 单调」；`openspec/specs/` 未见 archive 的并发条款（本身是缺口）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
node runtime/explore/c6-2026-12-02/repro/repro-ghost.mjs 40
```

脚本用 SIGSTOP 把 `bsim archive` 停在"已判定无锁、尚未 rename"的窗口（sidecar 即标记），再起真 CLI writer。**自然速率（不放大）**：`node runtime/explore/c6-2026-12-02/repro/archive-race.mjs 30 2` → 22/30 archive 成功、8/30 可读拒绝、**1/30 自然命中幽灵**（`evidence/ghosts/round-0/`，归档副本 `revision=0`、`restore` 报 `restore target is not empty`）。即该竞态不是只有 SIGSTOP 才成立。

另有两个同源事实（同一次修复应一并覆盖）：

- **归档副本带着写者的 `.bsim.lock`**：`rename` 把锁一起搬走，退出路径只在旧路径删锁（`evidence/ghost-repro/archived-bundle/.bsim.lock`），归档态是一个"带锁的 case"，靠 stale-lock 回收兜底。
- **失败方的错误不可读**：`withLock` 在 case 被移走后抛裸 `ENOENT … open '<run>/.bsim.lock'`，`readState` 抛 `state.json missing in <run>`；两者都不指向 `<runs>/.archive`、没有下一步（对照 archive 自己的可读文案 `refusing to archive a locked case; wait for bsim to finish: <lock>`）。证据 `evidence/archive-race.json → summary.writerErrors`（67 次失败尝试只有这两种文案）。

## 本该红的检查

- **并发入口**：现有并发测试不含 archive × writer 的交错；archive 的"无锁"检查没有被"持锁写者必须让 archive 等待"的断言覆盖。
- **一致性**：没有测试断言"归档副本的 `state.json` 与 `decisions/DECISIONS.md` 必须互相包含"。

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
