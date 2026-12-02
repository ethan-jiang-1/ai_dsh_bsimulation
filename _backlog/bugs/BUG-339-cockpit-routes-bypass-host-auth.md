---
status: 已落修
opened: 2026-12-02
severity: P1
fix: cockpit-route-authorization
---

# BUG-339: unauthenticated write routes create and modify product state; the documented limit covers only the read path

## 症状

宿主页面要求登录 token，但 pack 注册的 8 条 `/bizsim/*` 路由全部不鉴权（其中 7 条已用无 cookie 请求逐条实测，含 `GET /bizsim/final` 吐出 837B 正文）。**读侧**是写下来的产品限制（见下），本卡只主张**写侧**：

- `POST /bizsim/cases/new`（无 cookie）→ **201**，并在请求指定的任意目录生成完整 case bundle；
- `POST /bizsim/run-settings?workspace=<另一个 home 的工作区>`（无 cookie）→ **200**，落盘 `runs/_run-settings.json`（**跨 home 写**）；
- `POST /bizsim/session/enter`、`POST /bizsim/workspace/default` 同样无需凭据。

对照：首页 `/` → 401；同一个 host 上 `GET /bizsim/workspace`、`GET /bizsim/projection?run=…` → 200（无 cookie）。

`docs/architecture/cockpit.md` 的 Limits 段落只覆盖读侧，逐字：

> The host route is a local dev **read path** and validates only a run bundle; it is not an authenticated multi-tenant API.

同一文件同一节把 `POST /bizsim/cases/new`、`POST /bizsim/session/enter`、`GET/POST /bizsim/run-settings` 明确列为 **write routes**。即写路由不在该限制范围内，"免凭据可创建案件/改设置"没有成文授权；而读侧越界按章程归 issue（"缺成文约束"与"已有 seam 未使用"分开记）。

（顺带一个文档缺口：该段落说 "registers seven routes ... plus two write routes"，实际注册 8 条，`POST /bizsim/workspace/default` 未被文档点名——`docs/architecture/cockpit.md:53` 对比 `packages/bizsim-pack/src/cockpit/routes.mjs` 的 8 个 `register`。）

契约出处：宿主为插件提供了统一鉴权 seam —— `vendor/dsh/packages/host/open-in-app/src/index.ts` 在 handler 开头调用 `connectionOf(ctx).requestRejection(req)`，注释写明 "browser authentication (the login-token cookie) gates every caller"；`vendor/dsh/packages/experimental/inspector/src/host/plugin.ts` 用 `ctx.connection.authorizeIndex`。即宿主能力存在，是 pack 注册路由时没有调用。

## 根因

**触发**：无 cookie 请求任意 `/bizsim/*` 写路由。

**机制**：8 条路由都在 `routes.mjs::registerCockpitRoutes` 里经同一个 `observeRouteErrors(ctx, path, handler)` 注册；`ctx` 在注册时可得，但 wrapper 只做错误观测，从不调用宿主的拒绝 seam。宿主 open-in-app 在 handler 开头调 `connectionOf(ctx).requestRejection(req)`（信任栅栏 403 + cookie/Peer 401 一次做完），inspector 用 `ctx.connection.authorizeIndex`——能力就在 pack 已经拿到的 `ctx` 上，插件却只 `inject(['webServer'])`，注册骨架少了一步。

**症状**：`POST /bizsim/cases/new` 201 并在任意目录建 case；`POST /bizsim/run-settings` 200 跨 home 落盘；页面 `/` 401。

**边界**：带 cookie 的页面与 `probes/e2e/*` 的既有访问必须仍 200；读路由的根集合是另一个 issue（`2026-12-02-cockpit-route-run-root-set-contract`），本卡不动。

**证伪**：反向补丁去掉 wrapper 里的 seam 调用，"无 cookie 必须 401 且不落盘"的回归必须红。

## 复现

```sh
P=<隔离 dev host 端口>          # 任一台 `bash runtime/explore/bin/isolate.sh up <dir> --port $P` 起的宿主
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$P/"                     # 401
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$P/bizsim/workspace"     # 200（无 cookie）
curl -s "http://127.0.0.1:$P/bizsim/projection?run=<另一个 home 的 run 绝对路径>" | head -c 200
curl -s -X POST -H 'content-type: application/json' -d '{"settings":{"locale":"en"}}' \
  -w '\n%{http_code}\n' "http://127.0.0.1:$P/bizsim/run-settings?workspace=<已存在的目录>"   # 200 并落盘
ls <已存在的目录>/runs/_run-settings.json
```

会话证据：`runtime/explore/c2-2026-12-02/evidence/1[0-4]-*`（无 cookie 与带 cookie 的对照、跨 home 投影响应体、写路由落盘快照）。

## 本该红的检查

- **入口**：宿主的 `requestRejection` seam 从未被 pack 的路由测试覆盖；`tests/lib/cockpit/routes-adversarial.spec.mjs` 的 fake ctx 没有 `connection`，所以每条路由都等于"无调用方"。
- **契约**：`openspec/` 没有写"`/bizsim/*` 写路由与页面同级鉴权"，gate 也无从检查——本条在 change 的 delta 里补齐。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract（每一个写入 `/bizsim/*` 的入口都必须先经过宿主的已认证调用方判定）
- 同组: none
- 不并组: BUG-351-projection-400-on-escaped-ledger-symlink: 同一模块家族，但那是读侧降级；读路由的根集合归既有 issue
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/routes-adversarial.spec.mjs :: an unauthenticated write route is rejected by the host seam and writes nothing
- 边界: 带 cookie 的读写路径必须保持 200/201；`GET /bizsim/workspace` 与投影仍按文档工作。

## 红绿证据

- 先红: `node --test --test-name-pattern="unauthenticated write route" tests/lib/cockpit/routes-adversarial.spec.mjs` -> `unauthenticated case creation returned 400`，`400 !== 401`（请求进入了 handler）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card>`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -439,9 +439,2 @@
   return function observedRoute(req, res) {
-    if (isWrite && isWrite(req)) {
-      const refusal = callerRefusal(ctx, req);
-      if (refusal !== undefined) {
-        send(res, refusal, { error: 'unauthorized', code: 'unauthorized' });
-        return;
-      }
-    }
     let status = 200;
```

## 修复关联

- fix change: `openspec/changes/cockpit-route-authorization`
- 落地: `packages/bizsim-pack/src/cockpit/routes.mjs`（`callerRefusal` + `observeRouteErrors` 的 write 分支，8 条路由共用）、`docs/architecture/cockpit.md`（补齐 8 条路由与写侧规则）
- 扫过的同类位置: 读路由保持文档化的本地行为（根集合归既有 issue）；9 个 fake-ctx 测试夹具补上 accepting `connection`，对抗套件补上 refusing 的一个
