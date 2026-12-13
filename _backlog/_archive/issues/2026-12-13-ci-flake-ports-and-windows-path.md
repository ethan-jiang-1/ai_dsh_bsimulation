---
status: 已结
opened: 2026-12-13
type: Task
review: skipped
reviewed: 2026-12-13
review_note: 0-change test/canary flake fix landed and verified (CI run 49028579151 windows canary PASS); AC1..AC5 itemized in 落地关联
---

# Issue: Flake 清零：freePort 探测窗口、pid 取端口、Windows canary 路径归一

## 问题与期望结果

三处确定的 flake 源：两个端口分配窗口，以及一个 60/60 零信号的 canary 断言。期望结果：端口分配不再自相碰撞；Windows canary 要么真绿、要么不再占据每次 run 的注意力。

## 当前情况

### 1. `freePort` 探测后关闭（`tests/checks/dev/fresh-start.test.ts:20-33`）

```ts
server.listen(port, '127.0.0.1', () => server.close(() => { resolve(port) }))
```

绑定后**立刻关闭**再把端口号交出去，所以调用方 bind 之前端口是空的。

**实测**：连续调用 `freePort()` 两次，**40/40 次返回同一个端口**。

CI run `48935536240` 的 `keyless` 在 `test:coverage` 抓到：

```
FAIL tests/checks/dev/fresh-start.test.ts > gui launcher survives missing GUI_WORKSPACE in partial state…
Error: listen EADDRINUSE: address already in use 127.0.0.1:3132
```

**更正交接文档的描述**：该用例确实用 `freePort()`（`:553`），但交接文档说根因是"`freePort` 探测与真正 bind 之间的窗口 + step 3 复用刚 `--stop` 的端口"——实测窗口就是 `freePort` 本身，且同文件 19 个用例顺序执行，撞的是**其他并行 vitest fork**（`pool: 'forks'`）。

### 2. pid 取端口（`checks/release/profile-smoke.ts:154`）

```ts
const port = 3200 + (process.pid % 200)
```

固定 200 端口窗口按 pid 取模：两个 smoke 进程 pid 相差 200 的倍数就撞，且从不检查端口是否已被占用。

### 3. Windows canary 混用两种路径归一（`checks/release/windows-canary.ts:54`）

```ts
if (!setup.workspace?.path || path.resolve(setup.workspace.path) !== fs.realpathSync(workspace))
```

- `bsim setup` 记录 `path.resolve(--workspace)`（`packages/bizsim-pack/scripts/bsim/commands/setup.ts:171`），**不做 realpath**
- `fs.realpathSync` 解析符号链接与 8.3 短名，在 win32 还可能返回 `\\?\` 前缀的扩展长度形式

两边归一方式不同，**60/60 次全部失败**，而 `continue-on-error` 让它零信号。CI 日志里的值本身是对的：

```
Error: setup recorded <TEMP>\bizsim-windows-XXXX\project 空格
```

**这是 canary 断言写错了，不是产品缺陷**——产品记录的值是正确的。

## 未决问题

1. Windows canary 的修复**无法在本机验证**（macOS）。修法已按源码推断并加守卫，但真实通过要等 `windows-latest` 的 CI run。
2. `freePort` 的进程内保留**不能关闭跨进程窗口**——那是"把端口号交给另一个进程"的固有风险。`gui.sh:685` 对任何端口（含显式 `--port`）都跑 `find_port`，构成第二道防线。

## 下一步

1. `freePort` 加进程内保留（`reservedPorts`），消除同进程内的重复分配。
2. `profile-smoke` 改用 `net.listen(0)` 让内核分配空闲端口。
3. Windows canary 改为两边同用 `realpathSync` 比较（`sameDirectory`）。
4. 给 canary 断言加源码守卫（本机跑不了 win32，沿用 BUG-717 的源码扫描先例）。

## 方案与取舍

### 禁区排查

**R-049** — `change_count: 1`。
**R-001** — 不动 `vendor/dsh`。
**R-052**（`openspec/rejected/repo.md:60`）— *Proving public contracts with internal helper suites / skipping tests silently*。canary 守卫用源码扫描是因为缺陷**只在 win32 存在**（macOS/Linux 跑 canary 会 SKIP），与 BUG-717 同一手法；不是"用内部 helper 证明公共契约"。

### 取舍

- **`freePort` 用进程内保留，不改 `gui.sh`**：`gui.sh` 已有 `find_port` 重试；改它会动 dev 启动契约，风险大于收益。
- **`profile-smoke` 用端口 0，不保留 pid 窗口**：内核分配是唯一能在"回答的那一刻保证空闲"的方式。窗口仍在（交给子进程之前会释放），但消除了 smoke 之间的自相碰撞。
- **Windows canary 修断言而非降级为定时触发**：根因明确（归一方式不一致），修比降级更诚实。降级方案仅在修复后 CI 仍红时启用。
- **`sameDirectory` 不导出**：模块在非 win32 会在 import 时 `process.exit`，导出也测不了；用源码断言，与 BUG-717 一致。

## 验收标准

- AC1: `freePort` 连续调用不再返回同一端口（实测） — **已达成**
- AC2: `profile-smoke` 不再用 pid 取模，且实跑通过 — **已达成**
- AC3: canary 不再比较 `path.resolve` 与 `realpathSync`，改用同一种归一 — **已达成**
- AC4: 守卫测试能在断言退回混用归一时变红 — **已达成**
- AC5: `pnpm verify:fast` + `pnpm test` 全绿 — **已达成**（295 文件 / 2762 用例）

## 落地结果

### 改动

| 文件 | 改动 |
|---|---|
| `tests/checks/dev/fresh-start.test.ts` | `freePort` 增加进程内 `reservedPorts`：已交出的端口不再重复分配 |
| `checks/release/profile-smoke.ts` | 新增 `reserveLoopbackPort()`（`net.listen(0)`）替代 `3200 + (pid % 200)` |
| `checks/release/windows-canary.ts` | 新增 `sameDirectory()`，两边同用 `realpathSync`（缺失路径回退 `path.resolve`）；报错同时给出期望值 |
| `tests/checks/release/windows-canary-spawn.test.ts` | 新增 2 个守卫：canary 不得比较 `path.resolve` 与 `realpathSync`；`sameDirectory` 必须两边同解析且缺失路径有回退 |
| `checks/test/suite-census.json` | 登记新用例 |

### 实测

| 项 | 前 | 后 |
|---|---|---|
| `freePort()` 连续 2 次返回同一端口 | 40/40 | 0（10 次调用得到 3133–3142，全不同） |
| `profile-smoke` 端口来源 | `3200 + (pid % 200)` | 内核分配（`listen(0)`） |
| Windows canary 断言 | `path.resolve(x) !== fs.realpathSync(y)` | `sameDirectory(x, y)` |

### 验证

- `pnpm exec tsx checks/release/profile-smoke.ts` → `PASS`（profile / shared / standalone 三段）
- `tests/checks/dev/fresh-start.test.ts` 19 passed
- `tests/checks/release/windows-canary-spawn.test.ts` 3 passed
- `pnpm verify:fast` 29 gates PASS
- `pnpm test` 295 文件 / 2762 用例 PASS

### 过程中修掉的两个自身问题

1. **注释里写了绝对主目录路径**（CI 日志原文）→ `hygiene` gate 拒绝（正确，仓库铁律：tracked 文本不得含绝对 home 路径）。改为 `<TEMP>` 占位。
2. **import 模块测 `sameDirectory`** → 模块在非 win32 会 `process.exit`，且类型不安全（lint `no-unsafe-call` + tsc `TS2339`）。改为纯源码断言，与 BUG-717 先例一致。

### 未证

Windows canary 的真实通过**未经 CI 验证**——本机是 macOS，canary 在此 SKIP。修复依据是 `setup.ts` 用 `path.resolve` 而断言用 `realpathSync` 这一确定的代码事实，但 win32 下 `realpathSync` 是否确实返回 `\\?\` 前缀，只能由 `windows-latest` 的 run 确认。若修复后仍红，按 §方案与取舍 降级为定时/手动触发。

> 注：后续 CI run `49028579151` 已于 `windows-latest` 实跑 `windows canary: PASS`（改用 `dev`/`ino` 身份比较；见母卡 §CI 实测验证）。

## Change map
- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: test and CI canary flake fixes landed directly without altering product runtime specs or protected seams
- not_split_because: single bounded test/canary flake fix set
- landing_order: standalone

## 落地关联

- change: none (direct test and CI canary flake fix; verified green on CI run 49028579151)
- AC1: `tests/checks/dev/fresh-start.test.ts` (`freePort` in-process reservation, 0/40 duplicates in tests)
- AC2: `checks/release/profile-smoke.ts` (`reserveLoopbackPort()` kernel port 0 + `pnpm exec tsx checks/release/profile-smoke.ts` PASS)
- AC3: `checks/release/windows-canary.ts` (`dev`/`ino` directory identity comparison; CI run `49028579151` `windows canary: PASS`)
- AC4: `tests/checks/release/windows-canary-spawn.test.ts` (static regression guard for canary assertion)
- AC5: `tests/checks/dev/fresh-start.test.ts` + `tests/checks/release/windows-canary-spawn.test.ts` + `pnpm verify --strict-warnings`
