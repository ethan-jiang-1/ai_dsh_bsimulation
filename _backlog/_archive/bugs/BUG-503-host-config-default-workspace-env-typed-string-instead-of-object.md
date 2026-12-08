---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-host-config-and-credential-home
family: none
review: agent
reviewed: 2026-12-04
reviewer: agent
review_note: backlog:prove-red BUG-503 RED then GREEN; host-exports 5/5 pass
---

# BUG-503: host Config validates defaultWorkspace.env as string while bootstrapDefaultWorkspace expects an env object

## 症状

`packages/bizsim-pack/src/index.js` 中的 `Config['~standard'].validate` 将 `defaultWorkspace.env` 校验为 `'string'` 类型（传字符串 `'x'` 直接通过验证），而 `installDefaultWorkspaceBootstrap`（`packages/bizsim-pack/src/host/default-workspace.mjs`）会将该 `env` 传给 `bootstrapDefaultWorkspace`，后者按字典对象读取 `env.DSH_HOME` / `env.BSIM_WORKSPACE` 等属性。若传入字符串则静默全部读成 `undefined`，若传入字典对象又会被 `Config` 拒绝。

## 根因

`Config['~standard'].validate`（`packages/bizsim-pack/src/index.js`）里 `checkLeaf('defaultWorkspace', { ..., env: 'string' })` 误将环境变量映射对象声明成了 `'string'`。

- Boundary：`defaultWorkspace` 的其他字符串叶字段（`home`、`documentsDir`、`directoryName`）与 `enabled: 'boolean'` 校验不变。
- Falsification：若 `Config['~standard'].validate({ defaultWorkspace: { env: 'x' } })` 返回类型校验失败而 `{ defaultWorkspace: { env: { DSH_HOME: '/tmp' } } }` 通过，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { Config } from "./packages/bizsim-pack/src/index.js";
console.log("string env:", Config["~standard"].validate({ defaultWorkspace: { env: "x" } }));
console.log("object env:", Config["~standard"].validate({ defaultWorkspace: { env: { DSH_HOME: "/tmp" } } }));
'
```

实测输出：字符串 `'x'` 通过（`{ value: { defaultWorkspace: { env: 'x' } } }`），真实对象 `{ DSH_HOME: '/tmp' }` 反被拒绝。

## 本该红的检查

`tests/` 验证了 `defaultWorkspace.directoryName` 与已知键检查，未对 `defaultWorkspace.env` 传 string 与 object 做双向契约核对。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-478-host-config-rejects-credentials-inherit-and-sourcehome
- 同组: BUG-478-host-config-rejects-credentials-inherit-and-sourcehome, BUG-503-host-config-default-workspace-env-typed-string-instead-of-object, BUG-489-credentials-inherit-ignores-bsim-home-and-tilde

## 修好判据

- 永久回归: tests/contracts/host-exports.spec.mjs :: Config rejects string defaultWorkspace.env and accepts env dictionary object
- 边界保持绿色: `defaultWorkspace` 其余字符串/布尔字段校验保持不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="Config rejects string defaultWorkspace\\.env" tests/contracts/host-exports.spec.mjs` -> FAIL (`expected object type error, got {"value":{"defaultWorkspace":{"env":"x"}}}`)
- 后绿: 同一命令 -> pass (`tests/contracts/host-exports.spec.mjs`, 5/5 pass)
- 变异: `pnpm backlog:prove-red BUG-503`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/index.js
+++ b/packages/bizsim-pack/src/index.js
@@ -108,18 +108,15 @@ export const Config = {
           if (type === 'boolean' && typeof candidate !== 'boolean') {
             issues.push({ message: `$.${group}.${leaf} expected boolean`, path: [group, leaf] });
           }
-          if (type === 'object' && !isPlainObject(candidate)) {
-            issues.push({ message: `$.${group}.${leaf} expected object`, path: [group, leaf] });
-          }
         }
       };
 
       checkLeaf('hostLog', { logDir: 'string', home: 'string', enabled: 'boolean', maxBytes: 'number' });
       checkLeaf('credentials', { enabled: 'boolean', inherit: 'boolean', home: 'string', sourceHome: 'string' });
       checkLeaf('defaultWorkspace', {
         enabled: 'boolean',
         home: 'string',
-        env: 'object',
+        env: 'string',
         documentsDir: 'string',
         directoryName: 'string',
       });
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-host-config-and-credential-home/`
- `packages/bizsim-pack/src/index.js` (`Config['~standard'].validate`)
- `packages/bizsim-pack/src/host/default-workspace.mjs` (`installDefaultWorkspaceBootstrap`)
- `tests/contracts/host-exports.spec.mjs` (`Config rejects string defaultWorkspace.env ...`)
