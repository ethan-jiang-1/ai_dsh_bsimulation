---
status: 已修
opened: 2026-11-02
severity: P1
fix: cockpit-empty-projection
review: agent
reviewed: 2026-11-02
reviewer: agent
review_note: reviewed the archived cockpit-empty-projection Delivery Record and the card's three-round page/test evidence; no fresh page or model run
---

# BUG-002: 决策/Brief/过程 tab 在还没案件的会话里显示 `projection HTTP 404`

> 现象（用户原文）：「暂时读不到这个案件: projection HTTP 404 / 发现 Bug: 换到决策 tab，里头出现这么个东西」

## 症状

在一个**还没有绑定案件**的会话里切到 **决策** tab（Brief、过程同款），面板显示一个红色错误框：

```text
暂时读不到这个案件: projection HTTP 404
```

用户看到的是一句开发者文本 + 一个 HTTP 状态码。真实情况是"这个会话还没有案件"，
不是故障。**新用户第一次打开产品时必然经过这个状态**（还没建推演），所以它属于首屏体验，
不是边角情况。

## 根因

一条四段拼接的链路，每段单独看都合理：

| # | 位置 | 行为 |
|---|---|---|
| 1 | `src/client/client.js` 的 `cwdKey` / `projectionUrl` | 有 sessionId 时发 `?session=<id>`。这是有意设计：客户端不该知道 run 路径。 |
| 2 | `src/cockpit/routes.mjs` 的 `bindRoute` | **只有**会话已绑定 run 时才把 `?session=` 改写成 `?run=`；解不出绑定就原样放行。 |
| 3 | 同文件 `runFrom` | 只读 `?run=`，于是 `run = null`。 |
| 4 | 同文件 `projectionRoute` | `!run` → `404 { error: 'run bundle not found' }`。 |
| 5 | `client.js:1315 / :1438 / :2044` | `!p` → 错误框，拼上 `view.error`，而它是 `load()` 抛出的 `'projection HTTP 404'`。 |

拆开是三个独立缺陷：

- **甲（语义）**：宿主把"这个会话没有绑定案件"与"你给了一个不是 run 的路径"回成同一个 404，
  客户端无法区分空状态与失败。
- **乙（呈现）**：客户端把 HTTP 状态码直接展示给终端用户。即使是真的故障，`projection HTTP 500`
  也不是给管理者看的话。
- **丙（接线）**：第一版修复在 store 里记了 `failure`，但 `snapshot()` 只挑
  `loading/data/error` 三个字段发给订阅者 —— code 被丢在中间。**页面上一看还是红框**，
  这正是"只跑单测不够、必须看屏幕"的例子（见下方证据第二轮）。

## 复现

1. `dsh --profile bizsim --port 3132`，打开页面，选一个项目目录，**不新建推演**。
2. 切到决策 tab → 面板出现 `暂时读不到这个案件: projection HTTP 404`。
3. Network：`/bizsim/projection?session=<id>` 返回 404。

命令行等价（T，2026-11-02）：

```sh
curl -s -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:3132/bizsim/projection?session=nope'   # 404
curl -s -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:3132/bizsim/projection'                # 404
```

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 缺少对 `store` `snapshot()` 携带分类失败对象 `failure`（如 `no-run`）的断言，client 把空状态展示成 `HTTP 404` 红框。

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: the store snapshot carries the classified failure

1. 没有案件的会话切到决策/Brief/过程：显示**空状态 + 下一步**（"这个会话还没有打开案件"，
   给出到 Cases/新建的指引），**不是**错误色，**不含**任何 `HTTP <code>` 文本。
2. 真故障（非 `no-run`）：显示一句人话（"暂时读不到这个案件，请稍后重试"），状态码只进 `console`/诊断，
   不进界面。
3. 宿主读路由对"没有绑定 run"回一个可判别的 `code`，对"给了 run 但它不是 run bundle"回另一个 `code`；
   两者都有测试。
4. 三个 tab 的空状态与错误态各有 keyless 测试；页面证据：无案件会话切到决策 tab 出现空状态。
5. `pnpm verify` / `pnpm test` 全绿。

**实际证据（2026-11-02，本地 3132 真机 + headless Chrome CDP）：**

| 轮次 | 页面文本 | 判定 |
|---|---|---|
| 修复前 | `暂时读不到这个案件: projection HTTP 404`，红色框 | 复现 |
| 第一版修复后 | `暂时读不到这个案件，请稍后重试`，仍是红色框 | **未达标**：状态码没了，但空状态没生效（丙） |
| 补 `snapshot()` 后 | `这个会话还没有打开案件` / `从 Cases 打开一个，或新建推演；这里会显示它的决策简报`，中性色 | 达标 |

截图：`runtime/e2e/decision-empty-after2.png`（gitignored，本地证据）；探针
`probes/e2e/cockpit-shot.mjs --view decision`。

## 修复关联

- change: `cockpit-empty-projection` (2026-11-02, archived)
- 追修：`snapshot()` 未携带 `failure`，在第一版修复后用页面复看发现；补字段 +
  `tests/contracts/cockpit-client.test.mjs` 的 `the store snapshot carries the classified failure`
  钉住它（同一 change 范围内的落地补丁，未另开 change —— 它不改变契约，只让契约真的生效）。
- 探针：`probes/e2e/cockpit-shot.mjs` 增 `--view decision`，主区域视图 tab 才能被驱动到。
