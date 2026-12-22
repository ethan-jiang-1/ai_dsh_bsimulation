---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: Independent blocker-only review APPROVED after fixes; all per-card backlog:prove-red RED then GREEN verified.
---

# BUG-942: 缺少 workspace 的设置 GET 泄露绝对宿主路径且无稳定错误码

## 症状

真实 Cordis 中挂载的 BizSim 路由下，无认证 GET `/bizsim/run-settings?workspace=<绝对不存在目录>` 返回 HTTP 400 与 `{"error":"workspace /private/…/nonexistent-workspace does not exist; create it first or pass an existing directory"}`。原始回复含宿主绝对目录、无约定错误码 `code`。客户端收到的是不可直接本地化或分类的环境文字，违反 [读路由失败应为可移植且带错误码的合同](../../openspec/specs/cockpit/projection/spec.md#L154-L160)。

这是读设置接口的错误回执文本，不是更低层原值的写接口约定的全部 JSON 错误都应移除路径，也不是已报 `BUG-873` 的 `/bizsim/projection?detail=process` 泄漏。未发现宿主文件被读取、创建或改变。

## 根因

`runSettingsRoute` 的 GET 接受 workspace 后，`workspaceOfRequest` → `assertWorkspace` → `requireDirectory` 抛出的实际错误包含用户传的原始字符串，`routes.ts` 的 GET catch 把 `errorMessageOf` 原样发回，未带稳定 `code`。路径和错误字符串需要在这条响应边界收口；仅改 settings 缺文件的分支（它已给 portable text）不会覆盖路径解析失败。不能把任意已存在的合法绝对路径拒绝掉：条目仍把它作为输入，响应不能回传真实宿主路径。

边界：同一真实 host 的 authenticated POST 设置写入正确；认证拒绝 403 仍不写。只对 GET/path 输入缺失这个场景取证，未把普通用户正确看到 `dsh-default-workspace` 的行为算缺陷。

## 复现

2026-12-22，基线 `0fe378a5`，Node `v24.23.0`。`runtime/tmp/round4-hunt/host-services-r4/r4.spec.ts` 用真实 `Context`、agent-loop testkit、`connection.admit` 与 BizSim `register`，临时测试服务仅位于挂载边界；在真实注册路由的 handler 上直接作 GET，解析实际产品响应。捕获 res 的端方法是假体（保留响应字符串，不另起 HTTP 监听），不触碰 3080：

```sh
pnpm exec vitest run --config runtime/tmp/round4-hunt/host-services-r4/vitest.r4.config.ts -t 'r4 getRunSettings read with unavailable workspace leaks absolute path'
```

保留精确标题；无子串匹配时 Vitest 会 0 tests/skip，不应当成触发了缺陷。上面的用例名对应此报告复现时脚本标题的同一字符串。失败断言 `missing workspace must be portable`；`runtime/tmp/round4-hunt/host-services-r4/r4-first.log:42–52` 留有一次完整运行的实际响应（原始标题更新前后同一测试）：

```text
status: 400
body: {"error":"workspace /private/var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/round4-hoster-XCklmf/nonexistent-workspace does not exist; create it first or pass an existing directory"}
```

同文件整批包含其它未采纳候选，不应把这些失败也算成缺陷。临时路径的随机后缀不必逐字一致，根因断言为泄漏了这个绝对路径且缺 code。

## 本该红的检查

读路由有 damaged settings 的自制便携错误码覆盖，同时有 route authorization 和路径越界审计。此处加入能区分合法请求的 host 路由 fixture：缺目录应 400 + `code`、正文不出现路径，不能只检查“非 200 就算已拒绝”。本断言可红；不依赖命令的输出文本。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `GET /bizsim/run-settings refuses a missing workspace portably`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/cockpit/routes-adversarial.spec.ts` :: `GET /bizsim/run-settings refuses a missing workspace portably` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-942-run-settings-get-leaks-absolute-workspace` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.ts a/packages/bizsim-pack/src/cockpit/routes.ts
index 8fbe51c5..91591bc6 100644
--- b/packages/bizsim-pack/src/cockpit/routes.ts
+++ a/packages/bizsim-pack/src/cockpit/routes.ts
@@ -658,12 +658,7 @@ function runSettingsRoute(
         }
         send(res, 200, { settings: result.settings })
       } catch (error) {
-        const message = errorMessageOf(error)
-        emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.run-settings', message })
-        send(res, 400, {
-          error: /absolute/i.test(message) ? message : 'workspace is unavailable; create it first or pass an existing directory',
-          code: 'invalid-workspace',
-        })
+        send(res, 400, { error: errorMessageOf(error) })
       }
       return
     }
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` 的 GET catch 与 `workspaceOfRequest`；`packages/bizsim-pack/src/lib/workspace.ts` 的路径输入验证错误文字；共用写路由错误的同类处理需要 sweep 但未计入新 count。
