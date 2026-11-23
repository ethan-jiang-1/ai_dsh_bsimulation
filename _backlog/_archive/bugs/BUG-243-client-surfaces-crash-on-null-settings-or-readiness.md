---
status: 已修
opened: 2026-11-23
severity: P2
fix: client-null-state-guards
review: agent
reviewed: 2026-11-24
reviewer: agent:lead
review_note: pnpm backlog:prove-red BUG-243-client-surfaces-crash-on-null-settings-or-readiness: RED -> GREEN; 82/82 cockpit+contract specs pass
---

# BUG-243: client-surfaces-crash-on-null-settings-or-readiness

## 症状

Cockpit 前端两个核心视图组件在非空/降级响应边界下会直接解引用 `null` 崩溃（均被 `tsc --strictNullChecks` 静态命中，也均可在组件渲染时复现）：
1. `SettingsTab`（`packages/bizsim-pack/src/client/surfaces/settings.mjs`）：当 `/bizsim/run-settings` 返回缺少 `settings` 字段的 200 JSON 导致 `view` 为 `{ loading: false, error: null, settings: null }`（见 `settings.mjs:88`：`current.settings = data && data.settings ? data.settings : null`）时，`SettingsTab` 落入 `else` 分支把 `settings: null` 传给 `SettingsGroup`，渲染直接抛出 `TypeError: Cannot read properties of null (reading 'pace')`。
2. `ProcessTab`（`packages/bizsim-pack/src/client/surfaces/process.mjs`）：同函数第 24 行已防御 `p && p.readiness && p.readiness.state`，但第 44 行写成了 `else if (p.readiness.state === 'not_ready' && !d)`；当 `p.readiness` 为 `null` 或缺省时，渲染直接抛出 `TypeError: Cannot read properties of null (reading 'state')`。

实测输出：
- `SettingsTab({ t: k => k, locale: 'zh' })` 在 `loading: false, error: null, settings: null` 下递归渲染 -> `TypeError: Cannot read properties of null (reading 'pace')`
- `ProcessTab({ ... })` 在 `p = { run: { id: 'case-1', as_of: null }, readiness: null }` 下渲染 -> `TypeError: Cannot read properties of null (reading 'state')`

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: `SettingsTab` 收到 `loading === false && error === null && settings === null`（例如 `/bizsim/run-settings` 返回 `{}`）；或 `ProcessTab` 收到 `p` 存在但 `p.readiness` 为 `null`/缺省的投影对象。
- **mechanism**: `packages/bizsim-pack/src/client/surfaces/settings.mjs` 的状态分支仅检查 `!workspace`、`view.loading && !settings`、`view.error`，漏掉了 `!settings`，将 `null` 直接透传到 `SettingsGroup` 执行 `props.settings[field]`；`packages/bizsim-pack/src/client/surfaces/process.mjs` 虽然在构造 header tag 时检查了 `p && p.readiness && p.readiness.state`，但在渲染主体的分支条件中漏掉 `p.readiness &&`。两个组件都位于尚未纳入 `STRICT_FILES` 的 `src/client/` 下，因而逃过了 `strictNullChecks` 静态检查。
- **owner**: `packages/bizsim-pack/src/client/surfaces/settings.mjs`（`SettingsTab`）与 `packages/bizsim-pack/src/client/surfaces/process.mjs`（`ProcessTab`）。
- **boundary**: `settings` 正常返回对象以及 `p.readiness` 为 `{ state: 'ready' | 'not_ready' | ... }` 时的全部 UI 渲染、保存、i18n 与错误提示分支保持完全不变。
- **falsifier**: 在 `SettingsTab` 分支判断 `!settings`（渲染错误/空态而非 `SettingsGroup`）、并在 `ProcessTab` 第 44 行改为 `p.readiness && p.readiness.state === 'not_ready' && !d`；重新运行同一组件渲染不再抛 `TypeError`。

## 复现

```sh
node --input-type=module - <<'EOF'
import { setReact } from './packages/bizsim-pack/src/client/react.mjs';
import { SettingsTab } from './packages/bizsim-pack/src/client/surfaces/settings.mjs';
import { ProcessTab } from './packages/bizsim-pack/src/client/surfaces/process.mjs';

function makeReact(override) {
  return {
    useState(init) { return [override(typeof init === 'function' ? init() : init), () => {}]; },
    useEffect() {},
    useMemo(fn) { return fn(); },
    useRef(v) { return { current: v }; },
    createElement(type, props, ...children) {
      const ch = children.length > 0 ? (children.length === 1 ? children[0] : children) : props?.children;
      return { type, props: { ...(props || {}), ...(ch !== undefined ? { children: ch } : {}) } };
    },
  };
}
function walk(n) {
  if (!n || typeof n !== 'object') return;
  if (Array.isArray(n)) return n.forEach(walk);
  if (typeof n.type === 'function') return walk(n.type(n.props || {}));
  if (n.props?.children) walk(n.props.children);
}

setReact(makeReact((v) => v === '' ? '/tmp/ws' : (v && typeof v === 'object' && 'settings' in v ? { ...v, loading: false, settings: null, error: null } : v)));
try { walk(SettingsTab({ t: (k) => k, locale: 'zh' })); } catch (e) { console.log('SettingsTab:', e.name, e.message); }

setReact(makeReact((v) => v && typeof v === 'object' && 'data' in v && 'loading' in v ? { loading: false, failure: null, error: null, data: { run: { id: 'case-1', as_of: null }, readiness: null } } : v));
try { ProcessTab({ t: (k) => k, sessionId: 's1', useSessions: (s) => s({ byId: { s1: { cwd: '/ws' } } }) }); } catch (e) { console.log('ProcessTab:', e.name, e.message); }
EOF
```

实际观察：分别输出 `SettingsTab: TypeError Cannot read properties of null (reading 'pace')` 与 `ProcessTab: TypeError Cannot read properties of null (reading 'state')`。

## 本该红的检查

- **类型面**：`src/client/surfaces/settings.mjs` 与 `src/client/surfaces/process.mjs` 均不在 `checks/gates/document-only.mjs` 的 `STRICT_FILES` 集合内，导致这两个已被 `tsc --strictNullChecks` 捕获的可能为 `null` 的解引用未被既有门禁阻断。

## 修复编组

- 编组: solo
- 不并组: BUG-232: different seam/contract (backend `egress.mjs`)

## 修好判据

- 永久回归: `tests/lib/cockpit/reachability.spec.mjs` :: `SettingsTab and ProcessTab render without throwing when settings or readiness is null`
- boundary: `tests/lib/cockpit/` 全部现有组件、可及性与 i18n 文案门禁保持绿色。

## 红绿证据

- 先红: `node --test --test-name-pattern="SettingsTab and ProcessTab render without throwing when settings or readiness is null" tests/lib/cockpit/reachability.spec.mjs` -> fail (`TypeError: Cannot read properties of null (reading 'pace')`)
- 后绿: `node --test tests/lib/cockpit/*.spec.mjs tests/contracts/cockpit-client.spec.mjs` -> pass (82/82)
- 变异: `pnpm backlog:prove-red BUG-243-client-surfaces-crash-on-null-settings-or-readiness`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/process.mjs a/packages/bizsim-pack/src/client/surfaces/process.mjs
index 7dda74b3..542d07d9 100644
--- b/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -41,7 +41,7 @@ export function ProcessTab(props) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, label: tr(t, 'brief.final') }));
-      } else if (p.readiness && p.readiness.state === 'not_ready' && !d) {
+      } else if (p.readiness.state === 'not_ready' && !d) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.notReady')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, label: tr(t, 'brief.final') }));
diff --git b/packages/bizsim-pack/src/client/surfaces/settings.mjs a/packages/bizsim-pack/src/client/surfaces/settings.mjs
index 57fd0e7f..f854932d 100644
--- b/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -103,8 +103,6 @@ import { fill, tr } from '../style.mjs';
         body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'common.loading'));
       } else if (view.error) {
         body = React.createElement('p', { className: 'bsim-state bsim-state--error' }, view.error);
-      } else if (!settings) {
-        body = React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.entryUnread', tr(t, 'settings.entry')));
       } else {
         body = React.createElement('div', { className: 'bsim-form' },
           React.createElement(SettingsGroup, {
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/settings.mjs` (`SettingsTab`, `SettingsGroup`)
- `packages/bizsim-pack/src/client/surfaces/process.mjs` (`ProcessTab`)
- `packages/bizsim-pack/src/client/settings.mjs` (`loadSettings`)
- `tests/lib/cockpit/reachability.spec.mjs`
