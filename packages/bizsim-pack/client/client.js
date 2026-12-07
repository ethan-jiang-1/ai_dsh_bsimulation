// GENERATED FILE — do not edit. Source: src/client/**; run pnpm build:client.
window.__ModuleLoader__.load({
  id: 'dsh-bizsim-pack',
  factory: function (require) {
    const exports = {};
    const __cssEntries = [];
    function __mountStyle(key, css) {
      if (typeof document === 'undefined' || !document.head) return;
      const attr = 'dsh-bizsim-pack/' + key;
      const sel = 'style[data-plugin="dsh-bizsim-pack"][data-plugin-css="' + attr + '"]';
      let el = document.head.querySelector(sel) || document.querySelector(sel);
      if (!el) {
        el = document.createElement('style');
        el.setAttribute('data-plugin', 'dsh-bizsim-pack');
        el.setAttribute('data-plugin-css', attr);
        el.textContent = css;
        document.head.appendChild(el);
      } else if (el.textContent !== css) {
        el.textContent = css;
      }
    }
    function __registerStyle(key, css) {
      __cssEntries.push([key, css]);
      __mountStyle(key, css);
    }
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod, mod.exports), cb = null), mod.exports);
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
			key = keys[i];
			if (!__hasOwnProp.call(to, key) && key !== except) {
				__defProp(to, key, {
					get: ((k) => from[k]).bind(null, key),
					enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
				});
			}
		}
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));

//#endregion
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region packages/bizsim-pack/src/client/contract/brand.tsx
function BizSimMark(props) {
	const size = props.size ?? 24;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
		width: size,
		height: size,
		className: props.className || void 0,
		viewBox: "0 0 24 24",
		fill: "none",
		xmlns: "http://www.w3.org/2000/svg",
		"aria-hidden": "true",
		focusable: "false",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
				cx: 12,
				cy: 12,
				r: 8.5,
				stroke: "currentColor",
				strokeWidth: 1.6,
				opacity: .9
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
				d: "M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
				cx: 12,
				cy: 12,
				r: 1.1,
				fill: "currentColor"
			})
		]
	});
}
function BizSimName() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		style: {
			fontWeight: 600,
			letterSpacing: "0.01em"
		},
		children: "BizSim"
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/async-guard.ts
function createGeneration() {
	return { value: 0 };
}
function bump(generation) {
	generation.value += 1;
}
function begin(seq, generation) {
	seq.value += 1;
	return {
		seq: seq.value,
		generation: generation.value
	};
}
function isCurrent(seq, generation, token) {
	return token !== null && token.seq === seq.value && token.generation === generation.value;
}
function makeTaggedError(message, code) {
	const err = new Error(message);
	err.code = code;
	return err;
}
/**
* Latest-wins async action controller with optional bounded timeout recovery
* and stale-resolution/rejection suppression.
*/
function createLatestAction(options) {
	const defaultTimeoutMs = options && typeof options.timeoutMs === "number" && options.timeoutMs > 0 ? options.timeoutMs : 0;
	const generation = createGeneration();
	const seq = { value: 0 };
	let activeTimer = null;
	let activeCount = 0;
	const clearActiveTimer = () => {
		if (activeTimer !== null) {
			clearTimeout(activeTimer);
			activeTimer = null;
		}
	};
	return {
		isBusy: () => activeCount > 0,
		cancel: () => {
			bump(generation);
			seq.value += 1;
			activeCount = 0;
			clearActiveTimer();
		},
		run: (taskFn, runOptions) => {
			const limitMs = runOptions && typeof runOptions.timeoutMs === "number" && runOptions.timeoutMs > 0 ? runOptions.timeoutMs : defaultTimeoutMs;
			const token = begin(seq, generation);
			let settled = false;
			clearActiveTimer();
			activeCount += 1;
			const isActive = () => !settled && isCurrent(seq, generation, token);
			return new Promise((resolve, reject) => {
				const finishTimer = () => {
					if (isCurrent(seq, generation, token)) clearActiveTimer();
				};
				if (limitMs > 0 && typeof setTimeout === "function") activeTimer = setTimeout(() => {
					if (!isActive()) return;
					settled = true;
					activeTimer = null;
					activeCount = 0;
					bump(generation);
					reject(makeTaggedError("action timed out", "timeout"));
				}, limitMs);
				const handleResolve = (value) => {
					finishTimer();
					if (!isActive()) {
						resolve({
							stale: true,
							timedOut: false,
							value: void 0
						});
						return;
					}
					settled = true;
					activeCount = 0;
					resolve({
						stale: false,
						timedOut: false,
						value
					});
				};
				const handleReject = (error) => {
					finishTimer();
					if (!isActive()) {
						resolve({
							stale: true,
							timedOut: false,
							value: void 0
						});
						return;
					}
					settled = true;
					activeCount = 0;
					reject(error instanceof Error ? error : new Error(String(error)));
				};
				try {
					Promise.resolve(taskFn({
						isCurrent: isActive,
						token
					})).then(handleResolve, handleReject);
				} catch (syncError) {
					handleReject(syncError);
				}
			});
		}
	};
}
function resolvePickerTimeoutMs(explicitMs) {
	return typeof explicitMs === "number" && Number.isFinite(explicitMs) && explicitMs > 0 ? explicitMs : 0;
}
/**
* Classify a directory-picker rejection into a closed 3-way discriminator so
* callers never misreport a timeout as an unsupported environment.
*/
function classifyPickerError(error) {
	const code = error && typeof error === "object" && "code" in error ? error.code : void 0;
	if (code === "no-picker") return "no-picker";
	if (code === "timeout") return "timeout";
	return "error";
}
function unrefTimer(timer) {
	if (timer && typeof timer === "object" && "unref" in timer && typeof timer.unref === "function") timer.unref();
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/constants.ts
const ID = "dsh-bizsim-pack";
const KIND = "bizsim-cockpit";
const CASES_ID = "dsh-bizsim-cases";
const VIEW_ID = "bizsim-decision";
const NS = "bizsim";
const POLL_MS = 2e3;

//#endregion
//#region packages/bizsim-pack/src/client/contract/types.ts
function isArrayOf(value) {
	return Array.isArray(value);
}
function asList(value) {
	return isArrayOf(value) ? value : [];
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/viewer-tabs.ts
const STORAGE_KEY = "bizsim.activeViewers.v1";
const VIEWER_TTL_MS = 288e5;
const TAB_ID = `tab-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
let currentTabSessionId = "";
function withTabStorage(fn, fallback) {
	try {
		const storage = typeof globalThis !== "undefined" && "localStorage" in globalThis ? globalThis.localStorage : null;
		if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") return fallback;
		return fn(storage);
	} catch {
		return fallback;
	}
}
function readTabMap(storage) {
	const raw = storage.getItem(STORAGE_KEY);
	if (!raw) return /* @__PURE__ */ new Map();
	const parsed = JSON.parse(raw);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return /* @__PURE__ */ new Map();
	const now = Date.now();
	const out = /* @__PURE__ */ new Map();
	for (const [k, entry] of Object.entries(parsed)) {
		if (!entry || typeof entry !== "object") continue;
		const rec = entry;
		if (typeof rec.sessionId === "string" && rec.sessionId !== "" && typeof rec.ts === "number" && now - rec.ts < VIEWER_TTL_MS) out.set(k, {
			sessionId: rec.sessionId,
			ts: rec.ts
		});
	}
	return out;
}
function setTabActiveViewer(sessionId) {
	currentTabSessionId = typeof sessionId === "string" ? sessionId : "";
	return withTabStorage((storage) => {
		const map = readTabMap(storage);
		if (currentTabSessionId) map.set(TAB_ID, {
			sessionId: currentTabSessionId,
			ts: Date.now()
		});
		else map.delete(TAB_ID);
		if (map.size === 0 && typeof storage.removeItem === "function") storage.removeItem(STORAGE_KEY);
		else storage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(map)));
		return true;
	}, false);
}
function currentTabViewer() {
	return currentTabSessionId;
}
function otherTabActiveSessions() {
	return withTabStorage((storage) => {
		const map = readTabMap(storage);
		const active = {};
		for (const [k, entry] of map) if (k !== TAB_ID && entry.sessionId) active[entry.sessionId] = true;
		return active;
	}, {});
}
function trackTabMainView(ctx) {
	const list = (ctx && (ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0)))?.list;
	let sawMainViewRetain = false;
	const syncFromSnapshot = () => {
		if (!list || typeof list.getSnapshot !== "function") return;
		const snap = list.getSnapshot();
		const byId = snap?.byId;
		if (!byId) return;
		const ids = isArrayOf(snap.ids) ? snap.ids : Object.keys(byId);
		let activeId = "";
		for (const id of ids) {
			const s = byId[id];
			if (s?.retainedBy && (s.retainedBy.mainView ?? 0) > 0) {
				activeId = s.id || id;
				break;
			}
		}
		if (activeId) {
			sawMainViewRetain = true;
			setTabActiveViewer(activeId);
		} else if (sawMainViewRetain) {
			sawMainViewRetain = false;
			setTabActiveViewer("");
		}
	};
	syncFromSnapshot();
	const unsub = list && typeof list.subscribe === "function" ? list.subscribe(syncFromSnapshot) : null;
	const win = typeof globalThis !== "undefined" && "window" in globalThis ? globalThis.window : null;
	const clear = () => {
		sawMainViewRetain = false;
		setTabActiveViewer("");
	};
	if (win && typeof win.addEventListener === "function") {
		win.addEventListener("pagehide", clear);
		win.addEventListener("beforeunload", clear);
	}
	return () => {
		if (typeof unsub === "function") unsub();
		if (win && typeof win.removeEventListener === "function") {
			win.removeEventListener("pagehide", clear);
			win.removeEventListener("beforeunload", clear);
		}
		clear();
	};
}
/**
* Select blank workspace viewer candidates while sparing sessions retained in
* other tabs or external mainView mounts.
*/
function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath, onlyViewers, viewSessions, selfViewerId) {
	try {
		if (!workspace || !isArrayOf(workspace.sessionIds) || !workspacePath || !sessions) return {
			candidates: [],
			activeSessions: []
		};
		const wsSessionIds = workspace.sessionIds;
		const snapshot = sessions.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null;
		const byId = snapshot?.byId;
		if (!snapshot || !byId) return {
			candidates: [],
			activeSessions: []
		};
		const otherActive = otherTabActiveSessions();
		const ids = isArrayOf(snapshot.ids) ? snapshot.ids : Object.keys(byId);
		const archived = asList(listed?.archivedSessionIds);
		const matches = [];
		const rest = [];
		for (const id of ids) {
			if (id === keepId || archived.includes(id) || !wsSessionIds.includes(id) || otherActive[id]) continue;
			const summary = byId[id];
			if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
			const isSelfViewer = Boolean(viewSessions?.[id] || selfViewerId && id === selfViewerId);
			if (summary.retainedBy && (summary.retainedBy.mainView ?? 0) > 0 && !isSelfViewer) continue;
			const workingDirectory = summary.projectionValues?.workingDirectory;
			const boundElsewhere = typeof workingDirectory === "string" && workingDirectory !== "" && workingDirectory !== workspacePath;
			if (onlyViewers && !isSelfViewer && !boundElsewhere) continue;
			if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
			else rest.push(id);
		}
		return {
			candidates: matches.concat(rest).slice(0, 200),
			activeSessions: Object.keys(otherActive)
		};
	} catch {
		return {
			candidates: [],
			activeSessions: []
		};
	}
}
function isSummaryReadonlyViewer(id, summary, isViewFn) {
	if (id && typeof isViewFn === "function" && isViewFn(id)) return true;
	if (!summary || summary.blank !== true) return false;
	const wd = summary.projections?.values?.workingDirectory ?? summary.projectionValues?.workingDirectory ?? "";
	return Boolean(typeof wd === "string" && wd !== "" && summary.cwd && wd !== summary.cwd);
}
/** True when the active blank Hero slot is displaying a read-only case viewer. */
function isActiveReadonlyHeroViewer(props, isViewFn) {
	if (!props) return false;
	const list = props.sessions?.list;
	const snap = list && typeof list.getSnapshot === "function" ? list.getSnapshot() : null;
	const byId = snap?.byId ?? null;
	if (props.sessionId) return isSummaryReadonlyViewer(props.sessionId, byId ? byId[props.sessionId] : null, isViewFn);
	const tabViewer = currentTabViewer();
	if (tabViewer && typeof isViewFn === "function" && isViewFn(tabViewer)) return true;
	if (!byId || !snap) return false;
	const ids = isArrayOf(snap.ids) ? snap.ids : Object.keys(byId);
	for (const id of ids) {
		const s = byId[id];
		if (!s || s.blank !== true) continue;
		const isMain = Boolean(s.retainedBy && (s.retainedBy.mainView ?? 0) > 0);
		const isCurrent = Boolean(tabViewer && (s.id || id) === tabViewer);
		if (isMain || isCurrent || ids.length === 1) return isSummaryReadonlyViewer(s.id || id, s, isViewFn);
	}
	return false;
}
/** Re-render the blank Hero slot whenever viewer lock state or session projections change. */
function useViewHeroSync(reactHooks, sessions, subscribeViewSessions) {
	const [, setTick] = reactHooks.useState(0);
	reactHooks.useEffect(() => {
		const bumpView = () => {
			setTick((v) => v + 1);
		};
		const unsubView = typeof subscribeViewSessions === "function" ? subscribeViewSessions(bumpView) : null;
		const list = sessions?.list;
		const unsubSessions = list && typeof list.subscribe === "function" ? list.subscribe(bumpView) : null;
		return () => {
			if (typeof unsubView === "function") unsubView();
			if (typeof unsubSessions === "function") unsubSessions();
		};
	}, [sessions, subscribeViewSessions]);
}
const decisionViewCounts = /* @__PURE__ */ new Map();
const decisionViewListeners = /* @__PURE__ */ new Map();
function decisionViewKey(sessionId) {
	return sessionId || "*";
}
function isDecisionViewActive(sessionId) {
	return (decisionViewCounts.get(decisionViewKey(sessionId)) ?? 0) > 0;
}
/** Track open Decision View tabs per session so one session never hides another session's dock. */
function retainDecisionView(sessionId) {
	const key = decisionViewKey(sessionId);
	const prev = decisionViewCounts.get(key) ?? 0;
	decisionViewCounts.set(key, prev + 1);
	if (prev === 0) decisionViewListeners.get(key)?.slice().forEach((fn) => {
		fn(true);
	});
	return () => {
		const cur = decisionViewCounts.get(key) ?? 0;
		if (cur > 1) decisionViewCounts.set(key, cur - 1);
		else if (cur === 1) {
			decisionViewCounts.delete(key);
			decisionViewListeners.get(key)?.slice().forEach((fn) => {
				fn(false);
			});
		}
	};
}
/** Subscribe to per-session Decision View active state transitions. */
function subscribeDecisionView(sessionId, listener) {
	const key = decisionViewKey(sessionId);
	let list = decisionViewListeners.get(key);
	if (!list) {
		list = [];
		decisionViewListeners.set(key, list);
	}
	list.push(listener);
	return () => {
		const current = decisionViewListeners.get(key);
		if (!current) return;
		const next = current.filter((fn) => fn !== listener);
		if (next.length === 0) decisionViewListeners.delete(key);
		else decisionViewListeners.set(key, next);
	};
}
/** Clear all per-session Decision View counts and listeners on client store reset. */
function resetDecisionViews() {
	decisionViewCounts.clear();
	decisionViewListeners.clear();
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/store.ts
let store = {};
const storeGeneration = createGeneration();
const passiveBySession = /* @__PURE__ */ new Map();
const passiveSeeded = /* @__PURE__ */ new Map();
const passiveListeners = /* @__PURE__ */ new Map();
let autoOpenedSessions = {};
const resetHooks = [];
let subscribeHooks = [];
let dataHooks = [];
function useDecisionViewActive(sessionId) {
	const [active, setActive] = (0, react.useState)(() => isDecisionViewActive(sessionId));
	(0, react.useEffect)(() => {
		setActive(isDecisionViewActive(sessionId));
		return subscribeDecisionView(sessionId, setActive);
	}, [sessionId]);
	return active;
}
function hasAutoOpenedSession(sessionId) {
	return Boolean(sessionId && autoOpenedSessions[sessionId]);
}
function markAutoOpenedSession(sessionId) {
	if (sessionId) autoOpenedSessions[sessionId] = true;
}
function tryAutoOpenCockpitTab(sidebarRight, sessionId) {
	if (!sessionId || hasAutoOpenedSession(sessionId)) return true;
	if (!sidebarRight || typeof sidebarRight.openTab !== "function") return false;
	try {
		sidebarRight.openTab(KIND, { params: { section: "brief" } });
		markAutoOpenedSession(sessionId);
		return true;
	} catch {
		return false;
	}
}
function notifyPassive(sessionId) {
	const list = sessionId ? passiveListeners.get(sessionId) : null;
	if (list) list.slice().forEach((fn) => {
		fn();
	});
}
function usePassiveProjection(sessionId) {
	const [, setTick] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		if (!sessionId) return void 0;
		const fn = () => {
			setTick((v) => v + 1);
		};
		let listeners = passiveListeners.get(sessionId);
		if (!listeners) {
			listeners = [];
			passiveListeners.set(sessionId, listeners);
		}
		listeners.push(fn);
		return () => {
			const current = passiveListeners.get(sessionId);
			if (!current) return;
			const next = current.filter((item) => item !== fn);
			if (next.length === 0) passiveListeners.delete(sessionId);
			else passiveListeners.set(sessionId, next);
		};
	}, [sessionId]);
	return getCachedProjection(sessionId);
}
function onStoreReset(fn) {
	if (!resetHooks.includes(fn)) resetHooks.push(fn);
}
function onStoreSubscribe(fn) {
	if (!subscribeHooks.includes(fn)) subscribeHooks.push(fn);
	return () => {
		subscribeHooks = subscribeHooks.filter((item) => item !== fn);
	};
}
function onStoreData(fn) {
	if (!dataHooks.includes(fn)) dataHooks.push(fn);
	return () => {
		dataHooks = dataHooks.filter((item) => item !== fn);
	};
}
function projectionFingerprint(key) {
	const data = key ? store[key]?.data : null;
	if (!data || data.code === "no-run" || !data.run) return "";
	return [
		data.run.path ?? "",
		data.run.phase ?? "",
		data.run.iteration !== void 0 ? String(data.run.iteration) : "",
		data.run.updated_at ?? data.run.as_of ?? "",
		data.readiness?.state ?? "",
		data.ask?.hitl?.type ?? ""
	].join("|");
}
function getCachedProjection(sessionId) {
	if (!sessionId) return null;
	const passive = passiveBySession.get(sessionId);
	if (passive) return passive;
	const live = store[`session:${sessionId}`];
	if (live?.data && live.data.code !== "no-run") return {
		data: live.data,
		noCase: false
	};
	return null;
}
function refreshProjection(key) {
	const current = key ? store[key] : null;
	if (current && key && (current.started || current.listeners.length > 0)) load(key);
}
function refreshAllProjections() {
	Object.keys(store).forEach(refreshProjection);
}
function entry(key) {
	if (!store[key]) store[key] = {
		data: null,
		error: null,
		failure: null,
		loading: true,
		listeners: [],
		timer: null,
		started: false,
		seq: { value: 0 }
	};
	return store[key];
}
function snapshot(current) {
	return {
		loading: current.loading,
		data: current.data,
		error: current.error,
		failure: current.failure
	};
}
function notify$1(current) {
	const next = snapshot(current);
	for (const listener of current.listeners.slice()) listener(next);
}
function schedule(key) {
	const current = entry(key);
	if (current.timer) clearTimeout(current.timer);
	if (!current.started || current.listeners.length === 0) return;
	if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
	current.timer = setTimeout(() => {
		load(key);
	}, POLL_MS);
}
function pause(key) {
	const current = store[key];
	if (!current) return;
	if (current.timer) clearTimeout(current.timer);
	current.timer = null;
}
function projectionUrl(key, detail) {
	const base = /^session:/.test(key) ? `bizsim/projection?session=${encodeURIComponent(key.slice(8))}` : `bizsim/projection?run=${encodeURIComponent(key)}`;
	return detail ? `${base}&detail=${detail}` : base;
}
function load(key) {
	const current = entry(key);
	const token = begin(current.seq, storeGeneration);
	if (current.loading && !current.data) notify$1(current);
	if (typeof fetch !== "function") {
		current.loading = false;
		current.error = "fetch unavailable";
		notify$1(current);
		return;
	}
	fetch(projectionUrl(key), { cache: "no-store" }).then(async (response) => {
		if (response.ok) return await response.json();
		const body = await response.json().catch(() => ({}));
		const failure = new Error(body.error || "projection read failed");
		failure.code = body.code || "error";
		failure.status = response.status;
		if (typeof body.workspace === "string") failure.workspace = body.workspace;
		throw failure;
	}).then((data) => {
		if (!isCurrent(current.seq, storeGeneration, token)) return;
		current.data = data;
		current.error = null;
		current.failure = null;
		current.loading = false;
		if (/^session:/.test(key)) {
			const hitSid = key.slice(8);
			const miss = data.code === "no-run";
			passiveSeeded.delete(hitSid);
			passiveBySession.set(hitSid, miss ? {
				data: null,
				noCase: true
			} : {
				data,
				noCase: false
			});
			notifyPassive(hitSid);
		}
		notify$1(current);
		dataHooks.slice().forEach((fn) => {
			fn(key);
		});
		schedule(key);
	}).catch((err) => {
		if (!isCurrent(current.seq, storeGeneration, token)) return;
		const errObj = err && typeof err === "object" ? err : null;
		current.error = errObj?.message ?? String(err);
		current.failure = {
			code: errObj?.code || "error",
			status: errObj?.status ?? 0,
			...errObj?.workspace ? { workspace: errObj.workspace } : {}
		};
		current.loading = false;
		if (current.failure.code === "no-run") current.data = null;
		if (/^session:/.test(key) && (current.failure.code === "no-run" || current.failure.code === "no-case")) {
			const missSid = key.slice(8);
			passiveSeeded.delete(missSid);
			passiveBySession.set(missSid, {
				data: null,
				noCase: true
			});
			notifyPassive(missSid);
		}
		notify$1(current);
		schedule(key);
	});
}
function subscribe(key, listener) {
	const current = entry(key);
	current.listeners.push(listener);
	if (!current.started) {
		current.started = true;
		load(key);
		subscribeHooks.slice().forEach((fn) => {
			fn(key, true);
		});
	} else listener(snapshot(current));
	return () => {
		current.listeners = current.listeners.filter((item) => item !== listener);
		if (current.listeners.length === 0) {
			current.started = false;
			pause(key);
			subscribeHooks.slice().forEach((fn) => {
				fn(key, false);
			});
		}
	};
}
function cwdKey(props, cwd) {
	return props?.sessionId ? `session:${props.sessionId}` : cwd;
}
function useProjection(cwd) {
	const [view, setView] = (0, react.useState)({
		loading: Boolean(cwd),
		data: null,
		error: null,
		failure: null
	});
	(0, react.useEffect)(() => {
		if (!cwd) {
			setView({
				loading: false,
				data: null,
				error: "no-workspace",
				failure: null
			});
			return;
		}
		setView({
			loading: true,
			data: null,
			error: null,
			failure: null
		});
		const unsubscribe = subscribe(cwd, setView);
		const focus = () => {
			load(cwd);
		};
		const visibility = () => {
			if (typeof document !== "undefined" && document.visibilityState === "hidden") pause(cwd);
			else load(cwd);
		};
		if (typeof window !== "undefined") window.addEventListener("focus", focus);
		if (typeof document !== "undefined") document.addEventListener("visibilitychange", visibility);
		return () => {
			unsubscribe();
			if (typeof window !== "undefined") window.removeEventListener("focus", focus);
			if (typeof document !== "undefined") document.removeEventListener("visibilitychange", visibility);
		};
	}, [cwd]);
	return {
		loading: view.loading,
		data: view.data,
		error: view.error,
		failure: view.failure,
		reload: () => {
			if (cwd) load(cwd);
		}
	};
}
function normalizePath(value) {
	if (typeof value !== "string" || value === "") return null;
	const trimmed = value.replace(/\/+$/, "");
	return trimmed === "" ? "/" : trimmed;
}
function workspacePaths(items) {
	const seen = {};
	const paths = [];
	for (const item of items) {
		const current = normalizePath(item.path);
		if (!current || seen[current]) continue;
		seen[current] = true;
		paths.push(current);
		if (paths.length === 50) break;
	}
	return paths;
}
function workspaceSnapshot(workspaces) {
	return workspaces?.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
}
function useProcess(cwd) {
	const [view, setView] = (0, react.useState)({
		loading: Boolean(cwd),
		data: null,
		error: null
	});
	(0, react.useEffect)(() => {
		if (!cwd) {
			setView({
				loading: false,
				data: null,
				error: "no-workspace"
			});
			return;
		}
		setView({
			loading: true,
			data: null,
			error: null
		});
		let alive = true;
		const seq = { value: 0 };
		const fetchProcess = () => {
			const token = begin(seq, storeGeneration);
			fetch(projectionUrl(cwd, "process"), { cache: "no-store" }).then(async (response) => {
				if (!response.ok) throw new Error(`process HTTP ${response.status}`);
				return await response.json();
			}).then((data) => {
				if (!alive || !isCurrent(seq, storeGeneration, token)) return;
				setView({
					loading: false,
					data,
					error: null
				});
			}).catch((err) => {
				if (!alive || !isCurrent(seq, storeGeneration, token)) return;
				setView((current) => ({
					loading: false,
					data: current.data,
					error: err instanceof Error ? err.message : String(err)
				}));
			});
		};
		let lastFp = projectionFingerprint(cwd);
		fetchProcess();
		const offData = onStoreData((changedKey) => {
			if (changedKey !== cwd) return;
			const nextFp = projectionFingerprint(cwd);
			if (!nextFp) return;
			if (!lastFp) {
				lastFp = nextFp;
				return;
			}
			if (nextFp !== lastFp) {
				lastFp = nextFp;
				fetchProcess();
			}
		});
		const focus = () => {
			fetchProcess();
		};
		if (typeof window !== "undefined") window.addEventListener("focus", focus);
		return () => {
			alive = false;
			offData();
			if (typeof window !== "undefined") window.removeEventListener("focus", focus);
		};
	}, [cwd]);
	return view;
}
function useCases(workspaces, refresh, sessionId) {
	const [version, setVersion] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		const list = workspaces?.list;
		if (!list || typeof list.subscribe !== "function") return void 0;
		return list.subscribe(() => {
			setVersion((value) => value + 1);
		});
	}, [workspaces]);
	const wsSnap = workspaceSnapshot(workspaces);
	const items = wsSnap?.items ?? [];
	const paths = workspacePaths(items);
	const key = paths.join("\n");
	const [view, setView] = (0, react.useState)({
		loading: true,
		rows: [],
		error: null,
		currentRun: void 0
	});
	(0, react.useEffect)(() => {
		const reqPaths = key ? key.split("\n") : [];
		if (reqPaths.length === 0) {
			setView({
				loading: false,
				rows: [],
				error: null,
				currentRun: void 0
			});
			return;
		}
		if (typeof fetch !== "function") {
			setView({
				loading: false,
				rows: [],
				error: "fetch unavailable",
				currentRun: void 0
			});
			return;
		}
		let alive = true;
		const seq = { value: 0 };
		const token = begin(seq, storeGeneration);
		setView((current) => ({
			loading: true,
			rows: current.rows,
			error: null,
			currentRun: current.currentRun
		}));
		fetch("bizsim/cases", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(sessionId ? {
				paths: reqPaths,
				session: sessionId
			} : { paths: reqPaths }),
			cache: "no-store"
		}).then(async (response) => {
			if (!response.ok) throw new Error(`cases HTTP ${response.status}`);
			return await response.json();
		}).then((data) => {
			if (!alive || !isCurrent(seq, storeGeneration, token)) return;
			const obj = data && typeof data === "object" && !Array.isArray(data) ? data : null;
			const rows = Array.isArray(data) ? data : obj && Array.isArray(obj.cases) ? obj.cases : [];
			const currentRun = obj && "currentRun" in obj ? typeof obj.currentRun === "string" ? obj.currentRun : null : void 0;
			for (const ws of rows) for (const run of ws.runs ?? []) {
				if (!run.isRun || !run.sessionId) continue;
				const prev = passiveBySession.get(run.sessionId);
				if (prev && !prev.noCase && !passiveSeeded.get(run.sessionId)) continue;
				const canRec = run.ready === "ready" || run.ready === "ready_with_gaps";
				passiveSeeded.set(run.sessionId, true);
				passiveBySession.set(run.sessionId, {
					noCase: false,
					data: {
						run: {
							id: run.slug,
							path: run.path,
							question: run.question ?? null
						},
						readiness: { state: typeof run.ready === "string" ? run.ready : "not_ready" },
						brief: canRec && run.recommendation ? { call: { recommendation: run.recommendation } } : null,
						ask: { hitl: run.pending ? { type: run.pending } : null }
					}
				});
				notifyPassive(run.sessionId);
			}
			setView({
				loading: false,
				rows,
				error: null,
				currentRun
			});
		}).catch((err) => {
			if (!alive || !isCurrent(seq, storeGeneration, token)) return;
			setView((current) => ({
				loading: false,
				rows: current.rows,
				error: err instanceof Error ? err.message : String(err),
				currentRun: current.currentRun
			}));
		});
		return () => {
			alive = false;
		};
	}, [
		key,
		refresh,
		version,
		sessionId
	]);
	return {
		view,
		items,
		paths,
		snapshot: wsSnap
	};
}
/** Drop every cached projection and its poll timer; a fresh client starts empty. */
function resetStore() {
	bump(storeGeneration);
	Object.keys(store).forEach((key) => {
		pause(key);
	});
	store = {};
	passiveBySession.clear();
	passiveSeeded.clear();
	passiveListeners.clear();
	autoOpenedSessions = {};
	resetDecisionViews();
	subscribeHooks = [];
	dataHooks = [];
	resetHooks.forEach((fn) => {
		fn();
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/style.ts
function text(value, fallback) {
	if (value === null || value === void 0 || value === "") return fallback;
	if (typeof value === "string") return value;
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return fallback;
}
function tr(t, key, fallback) {
	const value = t ? t(key) : null;
	return value && value !== key ? value : text(fallback, key);
}
function fill(template, params) {
	let out = template;
	for (const [key, val] of Object.entries(params ?? {})) out = out.split(`{${key}}`).join(String(val));
	return out;
}
function trParams(t, key, params, fallback) {
	return fill(tr(t, key, fallback), params);
}
function reliabilityText(t, reliability) {
	if (!reliability) return tr(t, "process.reliabilityUnknown");
	const parts = [];
	const evidence = reliability.evidence ?? {};
	if (evidence.state === "ok" || evidence.state === "gaps") parts.push(trParams(t, "process.reliabilityEvidence", {
		usable: (evidence.usable ?? 0) + (evidence.conditional ?? 0),
		total: evidence.total ?? 0
	}));
	else parts.push(tr(t, "process.reliabilityUnknown"));
	const panel = reliability.panel ?? {};
	if (panel.state === "na") parts.push(tr(t, "process.reliabilityNa"));
	else if (panel.state === "ok") parts.push(trParams(t, "process.reliabilityPanel", { seats: panel.seats ?? 0 }));
	else parts.push(tr(t, "process.reliabilityMissing"));
	const validation = reliability.validation ?? {};
	if (validation.state === "na") {
		if (panel.state !== "na") parts.push(tr(t, "process.reliabilityNa"));
	} else if (validation.state && validation.state !== "missing") parts.push(trParams(t, "process.reliabilityValidation", { verdict: tr(t, `process.verdict.${validation.state}`, validation.state) }));
	else parts.push(tr(t, "process.reliabilityMissing"));
	return parts.join(" · ");
}
function summaryText(t, summary) {
	if (!summary || !summary.key) return "";
	return trParams(t, `process.summary.${summary.key}`, summary.params ?? {}, summary.key);
}
function exceptionText(t, exception) {
	if (!exception || !exception.key) return "";
	return trParams(t, `process.exception.${exception.key}`, exception.params ?? {}, exception.key);
}
function verdictLabel(t, verdict) {
	if (!verdict) return "—";
	if (verdict === "support" || verdict === "strong_support") return tr(t, "verdict.support");
	if (verdict === "conditional") return tr(t, "verdict.conditional");
	if (verdict === "oppose" || verdict === "strong_oppose") return tr(t, "verdict.oppose");
	return tr(t, "verdict.other");
}
function reversibilityLabel(t, value) {
	if (!value) return "—";
	return tr(t, `reversibility.${value}`, value);
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/cases.ts
function caseQuestion(t, question) {
	const q = typeof question === "string" ? question.trim() : "";
	if (!q || q === "(H0 pending)") return tr(t, "cases.pendingQuestion");
	return q;
}
function isEmptyDefaultBsimWorkspace(pathValue, row) {
	if (!row || row.error || row.legacyRun || !isArrayOf(row.runs) || row.runs.length > 0) return false;
	if (row.isDefaultWorkspace === true) return true;
	const parts = (pathValue || "").replace(/\\/g, "/").replace(/\/+$/, "").split("/");
	return parts[parts.length - 1] === "default-bsim-workspace" && parts[parts.length - 2] === "deepseek-harness";
}
function joinCases(items, rows, paths) {
	const byPath = {};
	const posted = {};
	for (const row of rows) {
		const rowPath = normalizePath(row.path);
		if (rowPath) byPath[rowPath] = row;
	}
	for (const p of paths) posted[p] = true;
	const cases = [];
	let notRun = 0;
	const caseWorkspaces = {};
	const seen = {};
	for (const item of items) {
		const itemPath = normalizePath(item.path);
		if (!itemPath || !posted[itemPath] || seen[itemPath]) continue;
		seen[itemPath] = true;
		const row = byPath[itemPath];
		if (!row) continue;
		if (!row.isWorkspace || !isArrayOf(row.runs)) {
			if (!isEmptyDefaultBsimWorkspace(itemPath, row)) notRun += 1;
			continue;
		}
		if (row.runs.length > 0) caseWorkspaces[itemPath] = true;
		for (const run of row.runs) cases.push({
			workspace: item,
			row: run
		});
	}
	cases.sort((left, right) => (right.row.updatedAt ?? "").localeCompare(left.row.updatedAt ?? ""));
	return {
		cases,
		notRun,
		workspaceCount: Object.keys(caseWorkspaces).length
	};
}
function isClosedCaseRow(row) {
	return Boolean(row && (row.phase === "closed" || row.status === "superseded"));
}
/**
* Check whether a linked session ID is currently live in DSH stores
* (`!archived && summary && summary.blank === false && !summary.archived`).
*/
function isLinkedSessionLive(sessionSnapshot, listed, sessionId) {
	if (typeof sessionId !== "string" || !sessionId) return false;
	if (asList(listed?.archivedSessionIds).includes(sessionId)) return false;
	const byId = sessionSnapshot?.byId;
	if (!byId) return false;
	const summary = byId[sessionId];
	return Boolean(summary && summary.blank === false && !summary.archived);
}
/**
* Shared liveness verdict for a case row: `'live' | 'stale' | 'unlinked'`.
*/
function sessionLivenessOf(row, sessionSnapshot, listed) {
	if (!row || row.session === "unlinked" || !row.sessionId) return "unlinked";
	if (asList(listed?.archivedSessionIds).includes(row.sessionId)) return "stale";
	const byId = sessionSnapshot?.byId;
	if (!sessionSnapshot || !byId) return row.session === "linked" ? "live" : "unlinked";
	const summary = byId[row.sessionId];
	if (summary) return summary.blank !== true && !summary.archived ? "live" : "stale";
	return isArrayOf(sessionSnapshot.ids) || sessionSnapshot.phase === "ready" || Object.keys(byId).length > 0 ? "stale" : row.session === "linked" ? "live" : "unlinked";
}
function unreadableRowHint(t, row) {
	const err = row?.error ?? "";
	return /^decisions\/DECISIONS\.md:/i.test(err) ? tr(t, "cases.unreadableDecisionsHint") : tr(t, "cases.unreadableHint");
}
function rowNeedsHuman(row) {
	return Boolean(row && (row.pending || !isClosedCaseRow(row) && row.status === "human_review_needed"));
}
function groupCases(cases, currentCwd) {
	const groups = {
		needsYou: [],
		active: [],
		closed: [],
		unreadable: []
	};
	const current = normalizePath(currentCwd);
	for (const item of cases) if (item.row.error) groups.unreadable.push(item);
	else if (rowNeedsHuman(item.row)) groups.needsYou.push(item);
	else if (isClosedCaseRow(item.row)) groups.closed.push(item);
	else groups.active.push(item);
	for (const list of [
		groups.needsYou,
		groups.active,
		groups.closed,
		groups.unreadable
	]) list.sort((left, right) => {
		const leftCurrent = normalizePath(left.row.path) === current ? 0 : 1;
		const rightCurrent = normalizePath(right.row.path) === current ? 0 : 1;
		if (leftCurrent !== rightCurrent) return leftCurrent - rightCurrent;
		return (right.row.updatedAt ?? "").localeCompare(left.row.updatedAt ?? "");
	});
	return groups;
}

//#endregion
//#region \0optional:dsh-ui-primitives
var require__optional_dsh_ui_primitives = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	let _mod = {};
	try {
		_mod = require("@deepseek-ai/dsh-client-ui-primitives") || {};
	} catch {
		_mod = {};
	}
	module.exports = _mod;
}));

//#endregion
//#region packages/bizsim-pack/src/client/contract/dsh-primitives.tsx
var import__optional_dsh_ui_primitives = /* @__PURE__ */ __toESM(require__optional_dsh_ui_primitives(), 1);
function hasAnyPrimitive(mod) {
	return Boolean(mod && typeof mod === "object" && (isHostPrimitive(mod.Button) || isHostPrimitive(mod.Tag) || isHostPrimitive(mod.StateDot) || isHostPrimitive(mod.Input)));
}
let PRIMITIVES = hasAnyPrimitive(import__optional_dsh_ui_primitives) ? import__optional_dsh_ui_primitives : null;
let strictPrimitivesCheck = false;
function isHostPrimitive(comp) {
	return typeof comp === "function" || comp !== null && typeof comp === "object" && "$$typeof" in comp;
}
function hasDshPrimitives() {
	return Boolean(PRIMITIVES && (isHostPrimitive(PRIMITIVES.Button) || isHostPrimitive(PRIMITIVES.Tag) || isHostPrimitive(PRIMITIVES.StateDot)));
}
function mergeClass(...classes) {
	const out = classes.filter((item) => Boolean(item));
	return out.length ? out.join(" ") : void 0;
}
function dshIcon(name, props) {
	const icon = PRIMITIVES?.[name];
	if (isHostPrimitive(icon)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(icon, { ...props ?? { size: 16 } });
	if (strictPrimitivesCheck && PRIMITIVES) throw new Error(`bizsim: unknown DSH primitive icon: ${name}`);
	return null;
}
function applyOptionalButtonProps(target, props) {
	if (props.buttonRef !== void 0) target.ref = props.buttonRef;
	if (props.role !== void 0) target.role = props.role;
	if (props.onKeyDown !== void 0) target.onKeyDown = props.onKeyDown;
	return target;
}
function commonButtonProps(props) {
	return applyOptionalButtonProps({
		type: props.type ?? "button",
		disabled: props.disabled,
		onClick: props.onClick,
		title: props.title,
		"aria-label": props["aria-label"],
		"aria-expanded": props["aria-expanded"],
		"aria-haspopup": props["aria-haspopup"]
	}, props);
}
function DshButton(props) {
	const variant = props.variant ?? "ghost";
	const hostButton = PRIMITIVES?.Button;
	if (isHostPrimitive(hostButton)) {
		const HostButton = hostButton;
		const nextProps = commonButtonProps(props);
		nextProps.variant = variant;
		nextProps.size = props.size ?? "sm";
		nextProps.className = props.className;
		if (props.icon !== void 0) nextProps.icon = props.icon;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HostButton, {
			...nextProps,
			children: props.children
		});
	}
	const fallbackClass = mergeClass("bsim-button", variant === "primary" ? "bsim-button--primary" : "", props.className);
	const ariaLabel = props["aria-label"];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		ref: props.buttonRef,
		type: props.type ?? "button",
		role: props.role,
		disabled: props.disabled,
		title: props.title,
		"aria-label": ariaLabel,
		"aria-expanded": props["aria-expanded"],
		"aria-haspopup": props["aria-haspopup"],
		className: fallbackClass,
		onClick: props.onClick,
		onKeyDown: props.onKeyDown,
		children: [props.icon ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "bsim-btn-icon",
			children: props.icon
		}) : null, props.children]
	});
}
const TAG_TONES = {
	neutral: "neutral",
	success: "success",
	warn: "warning",
	warning: "warning",
	danger: "danger",
	info: "info",
	outline: "outline",
	solid: "solid",
	quiet: "quiet"
};
function DshTag(props) {
	const rawTone = props.tone ?? "neutral";
	const hostTag = PRIMITIVES?.Tag;
	if (isHostPrimitive(hostTag)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostTag, {
		tone: TAG_TONES[rawTone] ?? "neutral",
		className: props.className,
		children: props.children
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: mergeClass("bsim-tag", `bsim-tag--${rawTone}`, props.className),
		children: props.children
	});
}
const DOT_STATES = {
	done: "done",
	completed: "done",
	active: "ongoing",
	current: "ongoing",
	ongoing: "ongoing",
	rework: "warning",
	warn: "warning",
	warning: "warning",
	blocked: "error",
	error: "error"
};
function DshStateDot(props) {
	const raw = (props.state ?? "idle").replace(/[^a-z_]/gi, "");
	const hostDot = PRIMITIVES?.StateDot;
	if (isHostPrimitive(hostDot)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostDot, {
		state: DOT_STATES[raw] ?? "idle",
		size: props.size,
		appearance: props.appearance,
		className: props.className
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: mergeClass("bsim-dot", `bsim-dot--${raw.replace(/[^a-z]/g, "")}`, props.className),
		style: props.style
	});
}
const MD_LABELS = {
	code: {
		copyLabel: "Copy code",
		copiedLabel: "Copied"
	},
	footnotes: "Footnotes"
};
function escapeCurrencyDollars(raw) {
	return (raw ?? "").replace(/(^|\n)(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?)?\n\2[^\n]*(?=\n|$)|(`+)[\s\S]*?\3|\$\$[\s\S]*?\$\$|\\[\s\S]|\$(?=\d)/g, (match) => match === "$" ? "\\$" : match);
}
function DshMarkdown(props) {
	const content = props.text ?? "";
	const hostMd = PRIMITIVES?.MarkdownText;
	if (isHostPrimitive(hostMd)) {
		const HostMd = hostMd;
		const labels = props.labels ?? (typeof props.t === "function" ? {
			code: {
				copyLabel: props.t("md.code.copy"),
				copiedLabel: props.t("md.code.copied")
			},
			footnotes: props.t("md.footnotes")
		} : MD_LABELS);
		const md = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HostMd, {
			text: escapeCurrencyDollars(content),
			streaming: false,
			labels,
			variant: props.variant ?? "body"
		});
		return props.className ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: props.className,
			children: md
		}) : md;
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: props.className || "bsim-hero-reason",
		children: content
	});
}
function DshPathLabel(props) {
	const value = props.path ?? "";
	const hostPath = PRIMITIVES?.PathLabel;
	if (isHostPrimitive(hostPath)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostPath, {
		path: value,
		className: props.className
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
		className: props.className || "bsim-path",
		children: value
	});
}
function DshSegmentedTabs(props) {
	const hostTabs = PRIMITIVES?.SegmentedTabs;
	if (isHostPrimitive(hostTabs)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostTabs, {
		items: props.items,
		value: props.value,
		onChange: props.onChange,
		label: props.label ?? "",
		className: props.className
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		role: "tablist",
		"aria-label": props.label ?? "",
		className: mergeClass("bsim-seg-tabs", props.className),
		children: (props.items ?? []).map((item) => {
			const active = item.value === props.value;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				id: item.id,
				type: "button",
				role: "tab",
				"aria-selected": active,
				"aria-controls": item.panelId,
				className: mergeClass("bsim-seg-tab", active ? "bsim-seg-tab--active" : ""),
				onClick: () => {
					props.onChange(item.value);
				},
				children: item.label
			}, item.value);
		})
	});
}
function DshInput(props) {
	const hostInput = PRIMITIVES?.Input;
	if (isHostPrimitive(hostInput)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostInput, { ...props });
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
		type: props.type,
		value: props.value,
		placeholder: props.placeholder,
		"aria-label": props["aria-label"],
		"aria-invalid": props["aria-invalid"],
		onChange: props.onChange,
		onKeyDown: props.onKeyDown,
		onBlur: props.onBlur,
		className: mergeClass("bsim-input", props.className)
	});
}
function DshMenuSurface(props) {
	const hostSurface = PRIMITIVES?.MenuSurface;
	if (isHostPrimitive(hostSurface)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostSurface, {
		...props,
		children: props.children
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: mergeClass("bsim-menu-surface", props.className),
		style: props.style,
		children: props.children
	});
}
function DshDisclosureRow(props) {
	const hostDisclosure = PRIMITIVES?.DisclosureRow;
	const [localOpen, setLocalOpen] = (0, react.useState)(Boolean(props.defaultOpen));
	const open = props.open !== void 0 ? props.open : localOpen;
	const onToggle = typeof props.onToggle === "function" ? props.onToggle : () => {
		setLocalOpen((prev) => !prev);
	};
	if (isHostPrimitive(hostDisclosure)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostDisclosure, {
		icon: props.icon ?? null,
		title: props.title ?? "",
		open,
		expandable: true,
		expandOnRowClick: true,
		onToggle,
		className: mergeClass("bsim-disclosure", props.className),
		children: props.children
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
		className: mergeClass("bsim-tech", props.className),
		open: open ? true : void 0,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: props.title ?? "" }), props.children]
	});
}
function DshHoverCardGroup(props) {
	const hostGroup = PRIMITIVES?.HoverCardGroup;
	if (isHostPrimitive(hostGroup)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostGroup, {
		className: props.className,
		children: props.children
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: props.className,
		children: props.children
	});
}
function DshHoverCard(props) {
	const hostHover = PRIMITIVES?.HoverCard;
	if (isHostPrimitive(hostHover)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostHover, {
		anchor: props.anchor,
		content: props.content,
		inline: true,
		grouped: true,
		openDelayMs: typeof props.openDelayMs === "number" ? props.openDelayMs : 180
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: mergeClass("bsim-hover-fallback", props.className),
		title: props.fallbackTitle || void 0,
		children: props.anchor
	});
}
function shouldFlipPopover(containerEl, selector, fallbackWidth, edgeMode) {
	if (!containerEl || typeof containerEl.getBoundingClientRect !== "function") return false;
	const rect = containerEl.getBoundingClientRect();
	const vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0;
	if (vw <= 0) return false;
	const popEl = "querySelector" in containerEl ? containerEl.querySelector(selector) : null;
	const popWidth = (popEl && typeof popEl.getBoundingClientRect === "function" ? popEl.getBoundingClientRect().width : 0) || fallbackWidth;
	return edgeMode === "start" ? rect.right - popWidth < 8 && rect.left + popWidth <= vw - 8 : rect.left + popWidth > vw - 8 && rect.right - popWidth >= 8;
}
function usePopoverDismiss(open, onClose, containerRef, triggerRef) {
	const closeRef = (0, react.useRef)(onClose);
	closeRef.current = onClose;
	(0, react.useEffect)(() => {
		if (!open || typeof document === "undefined" || typeof document.addEventListener !== "function") return void 0;
		const onKeyDown = (event) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if ("querySelector" in document && document.querySelector("[data-shortcut-modal], [role=\"dialog\"]")) return;
			closeRef.current();
			const trigger = triggerRef.current;
			if (trigger && typeof trigger.focus === "function") trigger.focus();
		};
		const onPointerDown = (event) => {
			const container = containerRef.current;
			if (!container || typeof container.contains !== "function") return;
			if (event.target instanceof Node && container.contains(event.target)) return;
			closeRef.current();
		};
		document.addEventListener("keydown", onKeyDown);
		document.addEventListener("pointerdown", onPointerDown, true);
		return () => {
			document.removeEventListener("keydown", onKeyDown);
			document.removeEventListener("pointerdown", onPointerDown, true);
		};
	}, [
		open,
		containerRef,
		triggerRef
	]);
}
function encodeAddressSegment(segment) {
	return encodeURIComponent(segment).replace(/%3A/gi, ":");
}
function sessionFileAddress(sessionId, filePath) {
	const pathPart = (filePath || "").replace(/\\/g, "/").replace(/^(?:\.\/)+/, "").split("/").map(encodeAddressSegment).join("/");
	return `dsh-resource://file/session/${encodeAddressSegment(sessionId || "")}/${pathPart}`;
}
function openCaseDocument(sidebarRight, sessionId, runPath, relPath, options) {
	if (!sidebarRight || typeof sidebarRight.openResource !== "function" || !sessionId || !runPath) return false;
	const base = runPath.replace(/\/+$/, "");
	const rel = (relPath ?? "").replace(/^\/+/, "");
	if (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === "function" && !sidebarRight.mounted.getSnapshot()) return false;
	const target = rel ? `${base}/${rel}` : base;
	try {
		sidebarRight.openResource(sessionFileAddress(sessionId, target), { preferNewPane: true });
		return true;
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		if (!Boolean(options?.quietUnmounted && message.includes("no session surface is mounted")) && typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: openResource fallback", err);
		return false;
	}
}
function DshTextShimmer(props) {
	const active = Boolean(props.active);
	const hostShimmer = PRIMITIVES?.TextShimmer;
	if (isHostPrimitive(hostShimmer)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(hostShimmer, {
		active,
		className: props.className,
		children: props.children
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: mergeClass("bsim-shimmer", active ? "bsim-shimmer--active" : "", props.className),
		children: props.children
	});
}
function execCopyFallback(raw) {
	if (typeof document === "undefined") return false;
	const doc = document;
	if (typeof doc.execCommand !== "function" || !doc.body) return false;
	const ta = doc.createElement("textarea");
	ta.value = raw;
	ta.setAttribute("readonly", "");
	ta.style.position = "fixed";
	ta.style.left = "-9999px";
	doc.body.appendChild(ta);
	ta.select();
	try {
		return doc.execCommand("copy");
	} catch (err) {
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: clipboard fallback", err);
		return false;
	} finally {
		ta.remove();
	}
}
function dshWriteClipboard(value) {
	const raw = value ?? "";
	const hostWrite = PRIMITIVES?.writeClipboard;
	if (typeof hostWrite === "function") return Promise.resolve(hostWrite(raw)).then((ok) => ok ? true : execCopyFallback(raw)).catch(() => execCopyFallback(raw));
	const clip = typeof navigator !== "undefined" ? navigator.clipboard : void 0;
	if (clip && typeof clip.writeText === "function") return clip.writeText(raw).then(() => true).catch(() => execCopyFallback(raw));
	return Promise.resolve(execCopyFallback(raw));
}

//#endregion
//#region packages/bizsim-pack/src/shared/contracts.ts
/** Finite closed option set for each human checkpoint type. */
const DECISION_OPTIONS = {
	frame_run: [
		"confirm",
		"revise",
		"stop"
	],
	basis_authorize: [
		"approve",
		"revise",
		"stop"
	],
	review_route: [
		"finalize",
		"candidates",
		"stop"
	],
	research_approve: [
		"approve",
		"revise",
		"reject"
	],
	block_disposition: [
		"block",
		"resume",
		"supersede"
	],
	candidate_selection: [
		"select",
		"build_alternatives",
		"revise"
	],
	candidate_disposition: [
		"adopt",
		"revise",
		"alternative",
		"reject"
	]
};

//#endregion
//#region packages/bizsim-pack/src/client/contract/format.ts
const ASK_LIMIT = 3;
function hasResumablePendingHitl(p) {
	return Boolean(p && p.run && p.run.phase !== "closed" && p.ask && p.ask.hitl && p.ask.hitl.type && p.ask.hitl.type !== "blocked" && !p.ask.recorded);
}
function openCockpitTab(sidebarRight, section, explicitSessionId) {
	if (!sidebarRight || typeof sidebarRight.openTab !== "function") return false;
	let existingTabId = null;
	const mountedId = explicitSessionId || (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === "function" ? sidebarRight.mounted.getSnapshot() : null);
	if (mountedId && typeof sidebarRight.tabsIn === "function") {
		const hit = (sidebarRight.tabsIn(mountedId) ?? []).find((tab) => tab.kind === KIND);
		if (hit?.id) existingTabId = hit.id;
	} else if (sidebarRight.openTabs && typeof sidebarRight.openTabs.getSnapshot === "function") {
		const row = (sidebarRight.openTabs.getSnapshot() ?? []).find((tab) => tab.kind === "bizsim-cockpit" && (!mountedId || tab.sessionId === mountedId));
		if (row?.tabId) existingTabId = row.tabId;
	}
	if (existingTabId && typeof sidebarRight.focus === "function") sidebarRight.focus(existingTabId);
	sidebarRight.openTab(KIND, { params: { section: section || "brief" } });
	return true;
}
function localeOf(props) {
	const value = props?.locale;
	return typeof value === "function" ? value() : value || "zh";
}
function relativeTime(iso, locale, now) {
	if (!iso) return null;
	const time = Date.parse(iso);
	if (!Number.isFinite(time)) return null;
	if (typeof Intl === "undefined" || typeof Intl.RelativeTimeFormat !== "function") return null;
	const diff = time - (typeof now === "number" ? now : Date.now());
	const abs = Math.abs(diff);
	const formatter = new Intl.RelativeTimeFormat(locale || "zh", { numeric: "auto" });
	if (abs < 45e3) return formatter.format(0, "second");
	const minutes = Math.round(diff / 6e4);
	if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
	const days = Math.round(hours / 24);
	if (Math.abs(days) < 30) return formatter.format(days, "day");
	const months = Math.round(days / 30);
	if (Math.abs(months) < 12) return formatter.format(months, "month");
	return formatter.format(Math.round(months / 12), "year");
}
const DEFAULT_HITL_OPTIONS = DECISION_OPTIONS;
function allowedHitlOptions(hitl) {
	if (!hitl?.type || hitl.type === "blocked") return [];
	if (typeof hitl.options === "string" && hitl.options.trim() !== "") {
		const parsed = hitl.options.match(/[^|\s]+/g) ?? [];
		if (parsed.length > 0) return parsed;
	}
	return (DEFAULT_HITL_OPTIONS[hitl.type] ?? []).slice();
}
function optionEntryForProtocol(opt, matched) {
	if (matched && typeof matched === "object") return {
		label: text(matched.label, opt),
		protocol_option: opt,
		consequence: text(matched.consequence, "")
	};
	return {
		label: opt,
		labelKey: `hitl.option.${opt}`,
		protocol_option: opt,
		consequenceKey: `hitl.consequence.${opt}`
	};
}
function nextStepLabel(t, p) {
	const hitl = p?.ask?.hitl;
	if (!hitl?.type) return tr(t, "brief.noHuman");
	if (hitl.type === "blocked") return tr(t, "hitl.blocked") + (hitl.reason ? ` — ${hitl.reason}` : "");
	return trParams(t, "brief.hitl", { type: tr(t, `hitl.${hitl.type}`, hitl.type) });
}
function askOptions(ask, expanded, limit) {
	const options = asList(ask?.options);
	const recommended = ask?.recommended || null;
	const recorded = ask?.recorded?.option || null;
	const max = typeof limit === "number" ? limit : 3;
	const visible = expanded ? options : options.slice(0, max);
	const anyMatched = Boolean(recorded) && options.some((item) => {
		const lbl = text(item.label, "");
		const proto = text(item.protocol_option, "");
		return recorded === lbl || recorded === proto;
	});
	return {
		total: options.length,
		expanded,
		hidden: Math.max(0, options.length - visible.length),
		recommended,
		recorded,
		recordedEntry: recorded && ask?.recorded ? ask.recorded : null,
		unmatchedRecorded: Boolean(recorded && !anyMatched),
		items: visible.map((item, index) => {
			const label = text(item.label, "");
			const protocol = text(item.protocol_option, "");
			return {
				index: index + 1,
				label,
				labelKey: item.labelKey ?? "",
				consequence: text(item.consequence, ""),
				consequenceKey: item.consequenceKey ?? "",
				protocol,
				recommended: Boolean(recommended) && (recommended === label || recommended === protocol),
				recorded: Boolean(recorded) && (recorded === label || recorded === protocol)
			};
		})
	};
}
function askWithRecorded(b, p) {
	const ask = { ...b?.ask ?? {} };
	const pAsk = p?.ask ?? null;
	if (!ask.recorded && pAsk?.recorded) ask.recorded = pAsk.recorded;
	if (!ask.hitl && pAsk?.hitl) ask.hitl = pAsk.hitl;
	if (!ask.question && pAsk?.question) ask.question = pAsk.question;
	const hitl = ask.hitl;
	if (hitl?.type && hitl.type !== "blocked" && !ask.recorded) {
		const allowed = allowedHitlOptions(hitl);
		if (allowed.length > 0) {
			const authored = asList(ask.options);
			if (hitl.type === "candidate_disposition") {
				ask.options = allowed.map((opt) => {
					return optionEntryForProtocol(opt, authored.find((item) => item.protocol_option === opt));
				});
				ask.recommended = null;
			} else {
				const allowedSet = {};
				allowed.forEach((opt) => {
					allowedSet[opt] = true;
				});
				const kept = authored.filter((item) => Boolean(item.protocol_option && allowedSet[item.protocol_option]));
				allowed.forEach((opt) => {
					if (!kept.some((item) => item.protocol_option === opt)) kept.push(optionEntryForProtocol(opt, null));
				});
				ask.options = kept;
				if (ask.recommended) {
					const rec = ask.recommended;
					if (!kept.some((item) => item.label === rec || item.protocol_option === rec)) ask.recommended = null;
				}
			}
		}
	}
	return ask;
}
function confidenceDisplay(raw) {
	if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
	if (raw > 0 && raw < 1) {
		const pct = `${Math.round(raw * 100)}%`;
		return {
			text: pct,
			spaced: pct,
			level: raw >= .75 ? "high" : raw >= .4 ? "medium" : "low"
		};
	}
	return {
		text: `${raw}/5`,
		spaced: `${raw} / 5`,
		level: raw >= 4 ? "high" : raw >= 2 ? "medium" : "low"
	};
}
function makeCodeError(message, code) {
	const err = new Error(message);
	err.code = code;
	return err;
}
function pickDirectoryFromHost(ctx) {
	const desktopPicker = globalThis.__DSH_DIRECTORY_PICKER__;
	if (desktopPicker && typeof desktopPicker.pick === "function") try {
		return Promise.resolve(desktopPicker.pick());
	} catch (e) {
		return Promise.reject(e instanceof Error ? e : new Error(String(e)));
	}
	const uiWorkspace = ctx && (typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace);
	if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== "function") return Promise.reject(makeCodeError("directory picker is unavailable", "no-picker"));
	let pickedPromise;
	try {
		pickedPromise = Promise.resolve(uiWorkspace.pickDirectory());
	} catch (syncErr) {
		pickedPromise = Promise.reject(syncErr instanceof Error ? syncErr : new Error(String(syncErr)));
	}
	return pickedPromise.catch((err) => {
		const code = err && typeof err === "object" && "code" in err ? err.code : void 0;
		const msg = err instanceof Error ? err.message : typeof err === "string" || typeof err === "number" || typeof err === "boolean" ? String(err) : "";
		if (code === "directory-picker/unavailable" || /directory-picker\/unavailable|needs the native capability|serves\s+"browse"/i.test(msg)) throw makeCodeError(msg || "directory picker is unavailable", "no-picker");
		throw err instanceof Error ? err : new Error(msg);
	});
}
function projectionState(view) {
	if (!view) return { kind: "empty" };
	const failure = view.failure ?? null;
	const code = failure?.code ?? null;
	if (code === "no-run") return { kind: "no-case" };
	if (code === "run-set-as-workspace") return {
		kind: "run-set",
		workspace: failure?.workspace ?? null
	};
	if (view.data && view.data.code === "no-run") return { kind: "no-case" };
	if (view.data) return {
		kind: "ready",
		data: view.data
	};
	if (view.loading) return { kind: "loading" };
	return { kind: "error" };
}
function toneForRecommendation(value) {
	if (value === "go") return "success";
	if (value === "conditional_go") return "warn";
	if (value === "no_go") return "danger";
	return "neutral";
}
function toneForReadiness(value) {
	if (value === "ready") return "success";
	if (value === "ready_with_gaps") return "warn";
	return "neutral";
}
const DEFAULT_WORKSPACE_FALLBACK = "default-bsim-workspace";
let cachedDefaultWorkspaceName = null;
let defaultWorkspaceNameRequest = null;
let defaultWorkspaceNameGen = 0;
function resetDefaultWorkspaceName() {
	defaultWorkspaceNameGen += 1;
	cachedDefaultWorkspaceName = null;
	defaultWorkspaceNameRequest = null;
}
function useDefaultWorkspaceName(enabled) {
	const [name, setName] = (0, react.useState)(cachedDefaultWorkspaceName || DEFAULT_WORKSPACE_FALLBACK);
	(0, react.useEffect)(() => {
		if (!enabled || cachedDefaultWorkspaceName || typeof fetch !== "function") return void 0;
		let alive = true;
		const gen = defaultWorkspaceNameGen;
		if (!defaultWorkspaceNameRequest) defaultWorkspaceNameRequest = fetch("bizsim/workspace", { cache: "no-store" }).then(async (response) => response.ok ? await response.json() : null).then((data) => {
			const resolved = data && typeof data.defaultWorkspaceName === "string" && data.defaultWorkspaceName.trim() !== "" ? data.defaultWorkspaceName.trim() : null;
			if (gen !== defaultWorkspaceNameGen) return null;
			if (resolved) {
				cachedDefaultWorkspaceName = resolved;
				return resolved;
			}
			defaultWorkspaceNameRequest = null;
			return null;
		}).catch(() => {
			if (gen === defaultWorkspaceNameGen) defaultWorkspaceNameRequest = null;
			return null;
		});
		defaultWorkspaceNameRequest.then((resolved) => {
			if (alive && gen === defaultWorkspaceNameGen && resolved) setName(resolved);
		});
		return () => {
			alive = false;
		};
	}, [enabled]);
	return cachedDefaultWorkspaceName || name;
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/studio.css?inline
var studio_default = ".bsim-view--wide { max-width: 1120px; padding-bottom: 132px; }\n.bsim-studio { container-type: inline-size; max-width: 1120px; margin: 0 auto; display: grid; gap: 16px; }\n.bsim-studio > *, .bsim-studio-grid-2 > *, .bsim-sens-list { min-width: 0; }\n.bsim-studio-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }\n.bsim-studio-titlewrap { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; min-width: 0; }\n.bsim-studio-actions { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n.bsim-studio-hero { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(260px, 1fr); gap: 16px; border-radius: var(--dsw-radius-xl); padding: 16px 18px; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-module-platform); }\n.bsim-studio-hero--go { border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }\n.bsim-studio-hero--conditional_go { border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }\n.bsim-studio-hero--no_go, .bsim-studio-hero--stop { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }\n.bsim-studio-headline { margin: 8px 0 6px; font-size: 15px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }\n.bsim-studio-meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; align-content: start; }\n.bsim-meta-tile { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 8px 10px; background: var(--dsw-alias-bg-base); min-width: 0; }\n.bsim-meta-tile--full { grid-column: 1 / -1; }\n.bsim-meta-k { font-size: 11px; color: var(--dsw-alias-label-tertiary); }\n.bsim-meta-v { font-size: 12px; font-weight: 600; margin-top: 2px; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }\n.bsim-studio-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }\n.bsim-card { border-radius: var(--dsw-radius-lg); padding: 14px 16px; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-module-platform); min-width: 0; }\n.bsim-card--plain { background: var(--dsw-alias-bg-base); }\n.bsim-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }\n.bsim-card-title { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }\n.bsim-cov-bar { display: flex; height: 7px; border-radius: 999px; corner-shape: round; overflow: hidden; background: var(--dsw-alias-border-l1); gap: 2px; margin-top: 6px; }\n.bsim-cov-seg { height: 100%; min-width: 3px; }\n.bsim-cov-seg--usable { background: var(--dsw-alias-state-success-primary); }\n.bsim-cov-seg--conditional { background: var(--dsw-alias-state-warn-primary); }\n.bsim-cov-seg--missing { background: var(--dsw-alias-state-error-primary); }\n.bsim-cov-seg--conflicting { background: var(--dsw-alias-border-l4); }\n.bsim-cov-legend { display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); }\n.bsim-cov-key { display: inline-flex; align-items: center; gap: 4px; }\n.bsim-ref-chip { appearance: none; display: inline-flex; align-items: center; gap: 3px; padding: 0 6px; height: 19px; border-radius: var(--dsw-radius-xs); corner-shape: round; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 500; background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); border: 0; cursor: pointer; vertical-align: middle; margin: 0 2px; }\n.bsim-ref-chip:hover { filter: brightness(0.95); }\n.bsim-ref-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }\n.bsim-hc { display: grid; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-primary); }\n.bsim-hc-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\n.bsim-hc-val { font-size: 14px; font-weight: 600; }\n.bsim-hc-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); display: grid; gap: 2px; }\n.bsim-sens-row { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(72px, 0.85fr) minmax(0, 0.95fr); align-items: center; gap: 8px; padding: 7px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); font-size: 12px; }\n.bsim-sens-row > * { min-width: 0; }\n.bsim-sens-row:first-child { border-top: 0; }\n.bsim-sens-name { font-weight: 500; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }\n.bsim-sens-sub { font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }\n.bsim-sens-val { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; overflow-wrap: anywhere; word-break: break-word; }\n.bsim-sens-val--pos { color: var(--dsw-alias-state-success-primary); }\n.bsim-sens-val--neg { color: var(--dsw-alias-state-error-primary); }\n.bsim-sens-uncomputed { border: 0.5px dashed var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-xs); padding: 2px 6px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }\n.bsim-whatif-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-bottom: 12px; }\n.bsim-kpi-box { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 8px 10px; background: var(--dsw-alias-bg-base); }\n.bsim-kpi-label { font-size: 11px; color: var(--dsw-alias-label-tertiary); }\n.bsim-kpi-num { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 2px; color: var(--dsw-alias-label-primary); }\n.bsim-kpi-delta { font-size: 11px; margin-top: 2px; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); }\n.bsim-slider-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }\n.bsim-slider-item { display: grid; gap: 4px; font-size: 12px; }\n.bsim-slider-head { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }\n.bsim-slider-item input[type=\"range\"] { width: 100%; accent-color: var(--dsw-alias-state-business-primary); cursor: pointer; }\n.bsim-panel-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; margin-top: 10px; }\n.bsim-seat-card { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 11px 12px; background: var(--dsw-alias-bg-base); display: flex; flex-direction: column; gap: 6px; }\n.bsim-seat-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; }\n.bsim-seat-list { margin: 0; padding-left: 16px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); display: grid; gap: 2px; }\n.bsim-seat-kill { font-size: 11px; padding: 6px 8px; border-radius: var(--dsw-radius-sm); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); color: var(--dsw-alias-state-error-primary); }\n.bsim-brief-meta-strip { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 4px 0 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }\n.bsim-ask-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }\n.bsim-section--highlight { border-left: 2.5px solid var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); border-radius: var(--dsw-radius-md); padding: 10px 12px; }\n.bsim-hitl-cue { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }\n.bsim-expert-card { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 10px 12px; background: var(--dsw-alias-bg-module-platform); display: grid; gap: 6px; margin: 4px 0; }\n.bsim-expert-card--error { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }\n.bsim-expert-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }\n.bsim-expert-role { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }\n.bsim-expert-status { font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.bsim-expert-desc { font-size: 12.5px; color: var(--dsw-alias-label-primary); line-height: 1.45; }\n.bsim-expert-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }\n.bsim-quickstart { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 10px 12px; background: var(--dsw-alias-bg-module-platform); display: grid; gap: 8px; margin-bottom: 6px; }\n.bsim-quickstart-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }\n.bsim-quickstart-title { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; }\n.bsim-quickstart-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }\n.bsim-doc-actions-bar { position: relative; display: inline-flex; align-items: center; gap: 2px; flex-wrap: nowrap; flex-shrink: 0; }\n.bsim-doc-actions-bar button { white-space: nowrap; flex-shrink: 0; padding: 2px 6px; }\n.bsim-doc-actions-menu { position: absolute; top: 100%; right: 0; left: auto; margin-top: 4px; z-index: 20; min-width: 148px; max-width: calc(100vw - 16px); display: grid; gap: 3px; padding: 6px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }\n.bsim-doc-actions-menu--start { left: 0; right: auto; }\n.bsim-doc-actions-menu button { width: 100%; justify-content: flex-start; text-align: left; }\n.bsim-doc-actions-bar--compact .bsim-doc-actions-status { position: absolute; top: calc(100% + 4px); right: 0; left: auto; z-index: 21; margin: 0; padding: 3px 8px; white-space: nowrap; max-width: calc(100vw - 16px); overflow: hidden; text-overflow: ellipsis; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-panel); pointer-events: none; }\n@container (max-width: 780px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }\n@container (max-width: 560px) { .bsim-sens-row { grid-template-columns: minmax(0, 1fr); } .bsim-sens-val { text-align: left; } }\n@media (max-width: 960px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }\n";

//#endregion
//#region packages/bizsim-pack/src/client/contract/surface.css?inline
var surface_default = ".bsim-header { border-bottom: 0.5px solid var(--dsw-alias-border-l2); }\n.bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }\n.bsim-header-id > svg { flex-shrink: 0; }\n.bsim-header-title { flex-shrink: 0; white-space: nowrap; color: var(--dsw-alias-label-primary); }\n.bsim-header-level { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }\n.bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: 6px; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }\n.bsim-header-id .bsim-tag { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }\n.bsim-time { font-variant-numeric: tabular-nums; }\n.bsim-doc { padding-bottom: 4px; }\n.bsim-hero { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 14px 16px; background: var(--dsw-alias-bg-module-platform); }\n.bsim-hero--go { border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }\n.bsim-hero--conditional_go { border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }\n.bsim-hero--no_go { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }\n.bsim-hero-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n.bsim-hero-confidence { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; }\n.bsim-hero-reason { margin: 8px 0 10px; font-size: 13px; line-height: 1.55; color: var(--dsw-alias-label-primary); }\n.bsim-tag { display: inline-flex; align-items: center; gap: 4px; border-radius: var(--dsw-radius-xs); corner-shape: round; padding: 0 7px; font-size: 11px; line-height: 19px; font-weight: 500; border: 0.5px solid transparent; white-space: nowrap; }\n.bsim-tag--neutral { color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-module-platform); }\n.bsim-tag--success { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }\n.bsim-tag--warn, .bsim-tag--warning { color: var(--dsw-alias-state-warn-label); border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }\n.bsim-tag--danger { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }\n.bsim-tag--info { color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }\n.bsim-meter { display: inline-flex; gap: 3px; vertical-align: middle; }\n.bsim-meter-dot { width: 5px; height: 5px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-border-l3); }\n.bsim-meter-dot--on { background: var(--dsw-alias-state-business-primary); }\n.bsim-section { border-top: 0.5px solid var(--dsw-alias-border-l2); margin-top: 14px; padding-top: 10px; }\n.bsim-section-title { margin-bottom: 6px; font-size: 11px; font-weight: 600; letter-spacing: 0.02em; color: var(--dsw-alias-label-tertiary); }\n.bsim-row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; font-size: 12px; }\n.bsim-row-label { color: var(--dsw-alias-label-tertiary); white-space: nowrap; }\n.bsim-row-value { text-align: right; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }\n.bsim-crux { padding: 4px 0; }\n.bsim-crux-claim { font-size: 12px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-primary); }\n.bsim-crux-why { margin: 2px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-tertiary); }\n.bsim-against-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; }\n.bsim-against-card { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 8px 10px; background: var(--dsw-alias-bg-module-platform); }\n.bsim-ask { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); }\n.bsim-ask-question { margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }\n.bsim-options { list-style: none; margin: 0; padding: 0; }\n.bsim-option { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 2px 8px; padding: 8px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }\n.bsim-option:first-child { border-top: 0; }\n.bsim-option-index { padding-top: 1px; font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }\n.bsim-option-label { font-size: 12px; font-weight: 500; line-height: 1.45; color: var(--dsw-alias-label-primary); }\n.bsim-option-consequence { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }\n.bsim-option-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }\n.bsim-note { margin: 8px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }\n.bsim-note--muted { color: var(--dsw-alias-label-tertiary); }\n.bsim-footer { margin-top: 14px; padding: 8px 0 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); }\n.bsim-footer-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }\n.bsim-doc-actions { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }\n.bsim-link { color: var(--dsw-alias-link); font-size: 12px; font-weight: 500; text-decoration: none; }\n.bsim-link:hover { text-decoration: underline; }\n.bsim-state { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 10px 12px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-module-platform); }\n.bsim-state--error { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }\n.bsim-skeleton { display: grid; gap: 8px; padding: 6px 0; }\n.bsim-skeleton-line { height: 10px; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-label-shimmer); opacity: 0.45; animation: bsim-pulse 1.4s ease-in-out infinite; }\n@keyframes bsim-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.65; } }\n.bsim-list { display: grid; gap: 10px; }\n.bsim-case { border: 0.5px solid transparent; border-radius: var(--dsw-radius-md); padding: 12px 14px; background: transparent; cursor: pointer; transition: background 120ms, border-color 120ms; }\n.bsim-case:hover { background: var(--dsw-alias-interactive-bg-hover); }\n.bsim-case-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }\n.bsim-case-row > button, .bsim-case-row > .bsim-ml-auto { flex-shrink: 0; white-space: nowrap; }\n.bsim-case-main { min-width: 0; flex: 1 1 auto; }\n.bsim-case:focus-within { border-color: var(--dsw-alias-state-business-primary); }\n.bsim-case:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; border-color: var(--dsw-alias-state-business-primary); }\n.bsim-case-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }\n.bsim-case-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }\n.bsim-case-slug { flex-shrink: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }\n.bsim-case-question { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 4px 0 8px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }\n.bsim-case-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }\n.bsim-dot { width: 6px; height: 6px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-business-primary); }\n.bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; flex-shrink: 0; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 3px 9px; display: inline-flex; align-items: center; gap: 4px; }\n.bsim-button:hover { background: var(--dsw-alias-interactive-bg-hover); }\n.bsim-button:disabled { cursor: default; opacity: 0.6; }\n.bsim-button--primary { margin-left: auto; color: var(--dsw-alias-link); border-color: var(--dsw-alias-link); }\n.bsim-button:focus-visible, .bsim-link:focus-visible, .bsim-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n.bsim-chip { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }\n.bsim-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px 16px 36px; font-size: 13px; line-height: 1.45; }\n.bsim-table-wrap { overflow-x: auto; }\n.bsim-table { width: 100%; border-collapse: collapse; font-size: 12px; }\n.bsim-table th { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); text-align: left; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-tertiary); }\n.bsim-table td { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); vertical-align: top; color: var(--dsw-alias-label-secondary); }\n.bsim-rail { display: grid; gap: 2px; }\n.bsim-phase { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; align-items: start; gap: 2px 8px; padding: 6px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }\n.bsim-phase:first-child { border-top: 0; }\n.bsim-phase--current { margin: 0 -8px; padding: 6px 8px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-state-business-tertiary); }\n.bsim-phase-id { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-primary); }\n.bsim-phase-meta { grid-column: 2 / span 2; display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }\n.bsim-phase--blocked { margin: 0 -8px; padding: 6px 8px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-radius: var(--dsw-radius-sm); }\n.bsim-exception { color: var(--dsw-alias-state-error-primary); }\n.bsim-tech { margin: 10px 0 0; padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l2); font-size: 11px; color: var(--dsw-alias-label-tertiary); }\n.bsim-tech summary { cursor: pointer; color: var(--dsw-alias-label-secondary); }\n.bsim-tech summary:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n.bsim-tech-phase { margin-top: 6px; }\n.bsim-reliability { padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l1); }\n.bsim-next { margin: 10px 0 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-primary); }\n.bsim-crux-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }\n.bsim-dot--done { background: var(--dsw-alias-state-success-primary); }\n.bsim-dot--active, .bsim-dot--current { background: var(--dsw-alias-state-business-primary); }\n.bsim-dot--rework { background: var(--dsw-alias-state-warn-primary); }\n.bsim-dot--pending, .bsim-dot--skipped, .bsim-dot--na { background: var(--dsw-alias-border-l3); }\n.bsim-dot--blocked { background: var(--dsw-alias-state-error-primary); }\n.bsim-verdict { padding: 6px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }\n.bsim-verdict:first-child { border-top: 0; }\n.bsim-ml-auto { margin-left: auto; }\n.bsim-menu-surface { background: var(--dsw-alias-bg-module-platform); }\n.bsim-case-question-title { margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }\n.bsim-case-ws-pill { display: inline-flex; align-items: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 999px; corner-shape: round; padding: 1px 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l2); }\n.bsim-notready-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }\n.bsim-notready-lead { margin: 0 0 6px; font-size: 12px; color: var(--dsw-alias-label-primary); font-weight: 500; }\n.bsim-notready-list { margin: 0 0 10px; padding-left: 16px; display: grid; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.bsim-notready-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 8px 0 6px; }\n.bsim-disclosure { margin-top: 8px; }\n.bsim-form { display: grid; gap: 10px; }\n.bsim-field { display: grid; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); }\n.bsim-field-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }\n.bsim-choice-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }\n.bsim-choice--wide { grid-column: 1 / -1; }\n@media (max-width: 320px) { .bsim-choice-grid { grid-template-columns: 1fr; } }\n.bsim-choice { appearance: none; width: 100%; text-align: left; font: inherit; display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); cursor: pointer; box-sizing: border-box; }\n.bsim-choice:hover { background: var(--dsw-alias-interactive-bg-hover); }\n.bsim-choice:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }\n.bsim-choice--active { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }\n.bsim-choice-body { display: grid; gap: 2px; min-width: 0; }\n.bsim-choice-label { font-size: 12px; font-weight: 500; line-height: 1.4; color: var(--dsw-alias-label-primary); }\n.bsim-choice-hint { font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-tertiary); }\n.bsim-choice-check { flex-shrink: 0; font-size: 12px; font-weight: 600; color: var(--dsw-alias-state-business-primary); }\n.bsim-field input.bsim-input, .bsim-field textarea, .bsim-field select { font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 8px; }\n.bsim-field input:focus-visible, .bsim-field textarea:focus-visible, .bsim-field select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }\n.bsim-field textarea { min-height: 140px; resize: vertical; }\n.bsim-form-actions { display: flex; justify-content: flex-end; }\n.bsim-segmented { margin-bottom: 10px; min-width: 0; }\n.bsim-segmented [role=\"tab\"] { padding-left: 6px; padding-right: 6px; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }\n.bsim-seg-tabs { display: inline-flex; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); box-sizing: border-box; }\n.bsim-seg-tab { appearance: none; border: 0; white-space: nowrap; flex-shrink: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 4px 10px; cursor: pointer; }\n.bsim-seg-tab--active { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-weight: 500; border: 0.5px solid var(--dsw-alias-border-l2); }\n.bsim-embedded { display: grid; gap: 10px; }\n.bsim-cases-page { display: flex; height: 100%; min-height: 0; overflow: hidden; padding: 0; box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }\n.bsim-cases-master { flex: 1 1 auto; min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; padding: 24px clamp(20px, 4vw, 48px) 36px; box-sizing: border-box; }\n.bsim-cases-inner { max-width: 960px; margin: 0 auto; width: 100%; box-sizing: border-box; }\n.bsim-cases-page--detail { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, 42%); gap: 16px; padding: 20px clamp(20px, 3vw, 36px); }\n.bsim-cases-page--detail .bsim-cases-master { padding: 0 4px 0 0; }\n.bsim-cases-page--detail .bsim-cases-inner { max-width: none; margin: 0; }\n.bsim-cases-detail { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-bg-module-platform); padding: 14px 16px; }\n.bsim-cases-detail-head { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }\n.bsim-cases-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }\n.bsim-cases-head h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }\n.bsim-filter-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }\n.bsim-filter-pill { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; corner-shape: round; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 3px 10px; cursor: pointer; }\n.bsim-filter-pill--active { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); }\n.bsim-search-row { margin-bottom: 12px; width: 100%; }\n.bsim-search-row > * { width: 100%; box-sizing: border-box; }\n.bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }\n.bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }\n@media (max-width: 820px) { .bsim-cases-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { flex: 0 0 auto; min-height: max-content; overflow: visible; padding: 0; } .bsim-cases-page--detail .bsim-cases-master { display: none; } }\n@media (min-width: 821px) { .bsim-cases-detail-error { display: none; } }\n.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }\n.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }\n.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; max-width: calc(100vw - 16px); display: grid; gap: 4px; padding: 8px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }\n.bsim-header-popover--start { left: 0; right: auto; }\n.bsim-popover-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }\n.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin: 0 var(--dsh-composer-side-clearance, 0px) 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }\n:where(:has(> .bsim-view), main:has(.bsim-view)) .bsim-dock { display: none; }\n.bsim-dock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }\n.bsim-dock-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }\n.bsim-dock-actions { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }\n.bsim-dock-steps { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 11px; color: var(--dsw-alias-label-secondary); }\n.bsim-dock-step { display: inline-flex; align-items: center; gap: 4px; }\n.bsim-row-mark { display: inline-flex; align-items: center; color: var(--dsw-alias-state-business-primary); }\n.bsim-row-hover { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 4px; border-top: 0.5px solid var(--dsw-alias-border-l1); }\n.bsim-row-hover-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.bsim-turn-card { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }\n.bsim-turn-meta { display: inline-flex; align-items: center; gap: 6px; }\n[data-composer-card] div:has(> [data-slot=\"conversation.input.left\"]) { flex-wrap: wrap; row-gap: 6px; max-width: 100%; }\n[data-composer-card] [data-slot=\"conversation.input.left\"] { max-width: 100%; min-width: 0; }\n.bsim-entry-split { position: relative; display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; flex-shrink: 0; max-width: 100%; min-width: 0; }\n.bsim-toolbar-entry { white-space: nowrap; flex-shrink: 0; max-width: 100%; }\n.bsim-pace-menu { position: absolute; left: 0; bottom: 100%; margin-bottom: 4px; z-index: 20; min-width: 140px; max-width: calc(100vw - 16px); display: grid; gap: 3px; padding: 6px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }\n.bsim-pace-menu--end { left: auto; right: 0; }\n@media (max-width: 480px) { [data-composer-card] .bsim-entry-split > button:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; } }\n.bsim-pace-item--active { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }\nspan:has(> [data-slot=\"conversation.hero.brand.mark\"] [data-bizsim-hero-mark]) { display: contents; }\nspan:has(> [data-slot=\"conversation.hero.brand.mark\"] [data-bizsim-hero-mark]) + span { display: none; }\n.bsim-hero-brand-stack { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }\n.bsim-hero-brand-row { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; min-width: 0; }\n.bsim-hero-brand-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; color: var(--dsw-alias-label-primary); }\n.bsim-hero-brand-title-group { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 7px; row-gap: 4px; min-width: 0; }\n.bsim-hero-brand-badge { align-self: flex-start; margin-top: 2px; padding: 1px 7px 0; border: 0.5px solid var(--dsw-alias-interactive-bg-hover); border-radius: 999px; corner-shape: round; background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-label-primary-bluish); font-family: var(--ds-font-family-code); font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; }\n.bsim-hero-brand-subtitle { text-align: center; text-wrap: balance; font-size: 13px; line-height: 1.5; font-weight: 400; color: var(--dsw-alias-label-secondary); max-width: 560px; }\n[data-phase=\"hero\"]:has(.bsim-dock--readonly) .bsim-hero-brand-subtitle { display: none; }\n.bsim-dock-title--nowrap { flex-wrap: wrap; white-space: nowrap; }\n.bsim-intake-strip { display: grid; gap: 8px; box-sizing: border-box; padding: 0 var(--dsh-composer-side-clearance, 0px); margin-bottom: 10px; border: 0; background: transparent; font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.bsim-intake-strip--cue-only { border: 0; background: transparent; }\n.bsim-v7-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 22px; }\n.bsim-v7-title { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.bsim-v7-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }\n.bsim-v7-card { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; text-align: left; width: 100%; min-width: 0; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); cursor: pointer; font: inherit; transition: border-color 140ms ease, background 140ms ease; }\n.bsim-v7-card:hover:not(:disabled) { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }\n.bsim-v7-card:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n.bsim-v7-card--primary { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }\n.bsim-v7-card-title { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; line-height: 1.35; color: var(--dsw-alias-label-primary); }\n.bsim-v7-card-desc { font-size: 11.5px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }\n.bsim-hero-options { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: 100%; }\ndiv:has(> div > [data-slot=\"conversation.hero.options\"] .bsim-hero-options) { flex-wrap: wrap; row-gap: 4px; }\ndiv:has(> [data-slot=\"conversation.hero.options\"] .bsim-hero-options) { flex: 0 1 auto; max-width: 100%; }\n.bsim-cases-advanced { margin-top: 10px; padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l2); font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.bsim-cases-advanced summary { cursor: pointer; user-select: none; color: var(--dsw-alias-label-secondary); font-size: 12px; }\n.bsim-cases-advanced summary:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }\n@media (max-width: 520px) { .bsim-v7-cards { grid-template-columns: 1fr; } .bsim-v7-card { min-height: 44px; padding: 10px 12px; } }\n.bsim-intake-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: nowrap; }\n.bsim-intake-formats { flex: 1 1 auto; display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }\n.bsim-intake-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }\n.bsim-intake-cue { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 10px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.45; }\n.bsim-intake-cue--warn { border: 0.5px solid var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }\n.bsim-intake-cue--ready { border: 0.5px solid var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }\n.bsim-dock--readonly { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-module-platform); }\n.bsim-dock-question { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 320px; }\n.bsim-hub-subbar { display: flex; align-items: center; gap: 8px; padding-bottom: 8px; margin-bottom: 8px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }\n.bsim-hub-subbar-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }\n.bsim-live-question { margin: 2px 0 8px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }\n.bsim-live-steps { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 6px 8px; margin-bottom: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-base); font-size: 11px; color: var(--dsw-alias-label-secondary); }\n[data-slot=\"conversation.input.dock\"]:has(.bsim-dock) [data-testid=\"todo-panel\"] { display: none; }\n[data-slot=\"conversation.chat.turnTail\"]:has([data-presented-files-row]) .bsim-turn-card-final { display: none; }\n[data-slot=\"settings.action\"] > * { display: none; }\n[data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"\\663e \\793a \\4ee3 \\7801 \\5de5 \\4f5c \\89c6 \\56fe\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Show coding view\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"\\30b3 \\30fc \\30c7 \\30a3 \\30f3 \\30b0 \\30d3 \\30e5 \\30fc \\3092 \\8868 \\793a\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Mostrar vista de codificaci\\f3 n\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Afficher la vue de codage\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Codieransicht anzeigen\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"\\41f \\43e \\43a \\430 \\437 \\430 \\442 \\44c  \\43f \\440 \\435 \\434 \\441 \\442 \\430 \\432 \\43b \\435 \\43d \\438 \\435  \\43a \\43e \\434 \\438 \\440 \\43e \\432 \\430 \\43d \\438 \\44f\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Mostrar visualiza\\e7 \\e3 o de codifica\\e7 \\e3 o\"]) { display: none; }\n[data-composer-dock] > span:has(button[aria-haspopup=\"dialog\"] svg[viewBox=\"0 0 14 14\"]) { display: none; }\n[data-composer-dock] [data-composer-stat] { display: none; }\n[data-slot=\"conversation.input.model\"] button[aria-haspopup=\"menu\"] > span:has([data-model-id]) + span:not([data-state]) { display: none; }\n@media (prefers-reduced-motion: reduce) { .bsim-skeleton-line { animation: none; } .bsim-case, .bsim-button, .bsim-link { transition: none; } }\n";

//#endregion
//#region packages/bizsim-pack/src/client/contract/shell.tsx
const STUDIO_CSS = studio_default.trimEnd();
const SURFACE_CSS = `${surface_default}${STUDIO_CSS}`;
const SHELL = {
	root: {
		height: "100%",
		minHeight: 0,
		display: "flex",
		flexDirection: "column",
		fontSize: 13,
		lineHeight: 1.45
	},
	header: {
		flex: "0 0 38px",
		height: "38px",
		minHeight: "38px",
		display: "flex",
		alignItems: "center",
		boxSizing: "border-box",
		padding: "0 16px"
	},
	headerRow: {
		display: "flex",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: 8,
		width: "100%",
		minWidth: 0
	},
	headerTitle: {
		minWidth: 0,
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap"
	},
	headerMeta: {
		flexShrink: 0,
		opacity: .65,
		fontSize: 11,
		whiteSpace: "nowrap"
	},
	body: {
		flex: "1 1 auto",
		minHeight: 0,
		overflowY: "auto",
		overscrollBehavior: "contain",
		scrollbarGutter: "stable"
	},
	content: {
		boxSizing: "border-box",
		width: "100%",
		maxWidth: 720,
		margin: "0 auto",
		padding: "8px 16px 16px",
		overflowWrap: "anywhere"
	}
};
function CockpitShell(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: SHELL.root,
		"data-bizsim-shell": props.kind ?? "cockpit",
		children: [props.header ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: SHELL.header,
			children: props.header
		}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: SHELL.body,
			"data-bizsim-body": "",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: SHELL.content,
				children: props.children
			})
		})]
	});
}
function removeSurfaceStyles() {
	if (typeof document === "undefined") return;
	const doc = document;
	if (typeof doc.querySelectorAll === "function") {
		for (const el of doc.querySelectorAll(`style[data-plugin="${ID}"], #bizsim-surface`)) el.remove();
		return;
	}
	const byId = typeof doc.getElementById === "function" ? doc.getElementById("bizsim-surface") : null;
	if (byId?.parentNode) byId.parentNode.removeChild(byId);
}
function injectSurfaceStyles() {
	if (typeof document === "undefined") return void 0;
	const doc = document;
	if (!doc.head) return void 0;
	if (typeof doc.getElementById === "function" && doc.getElementById("bizsim-surface")) return () => {
		removeSurfaceStyles();
	};
	const style = doc.createElement("style");
	style.id = "bizsim-surface";
	style.setAttribute("data-plugin", ID);
	style.setAttribute("data-plugin-css", `${ID}/surface.css`);
	style.textContent = SURFACE_CSS;
	doc.head.appendChild(style);
	return () => {
		removeSurfaceStyles();
	};
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/primitives.tsx
const EVIDENCE_DOCS = [
	{
		step: "basis",
		key: "doc.basis",
		rel: "basis/BASIS.md"
	},
	{
		step: "scenario",
		key: "doc.scenarios",
		rel: "scenarios/SCENARIOS.md"
	},
	{
		step: "assessment",
		key: "doc.assessment",
		rel: "assessment/ASSESSMENT.md"
	},
	{
		step: "panel",
		key: "doc.panel",
		rel: "panel/PANEL.md"
	}
];
function Tag(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
		tone: props.tone,
		className: props.className,
		children: props.children
	});
}
function Meter(props) {
	const level = props.level === "high" ? 3 : props.level === "medium" ? 2 : props.level === "low" ? 1 : 0;
	const dots = [];
	for (let index = 1; index <= 3; index += 1) dots.push(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: `bsim-meter-dot${index <= level ? " bsim-meter-dot--on" : ""}` }, index));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: "bsim-meter",
		title: props.label ?? "",
		"aria-label": props.label ?? "",
		children: dots
	});
}
function Section(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: `bsim-section${props.className ? ` ${props.className}` : ""}`,
		children: [props.title ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-section-title",
			children: props.title
		}) : null, props.children]
	});
}
function Row(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-row",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "bsim-row-label",
			children: props.label
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
			className: "bsim-row-value",
			children: text(props.value, "—")
		})]
	});
}
function Paragraph(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: `bsim-note${props.muted ? " bsim-note--muted" : ""}`,
		children: props.children
	});
}
function FinalLink(props) {
	if (props.finalExists !== true) return null;
	const sessionId = props.sessionId;
	const runPath = props.runPath;
	const openDoc = props.openDocument;
	const handleClick = openDoc && sessionId && runPath ? (event) => {
		if (openDoc(sessionId, runPath, props.docPath ?? "deliverables/FINAL.md")) {
			if (typeof event.preventDefault === "function") event.preventDefault();
		}
	} : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
		className: "bsim-link",
		title: props.docPath ?? "deliverables/FINAL.md",
		href: sessionId && !props.preferRunHref ? `bizsim/final?session=${encodeURIComponent(sessionId)}` : `bizsim/final?run=${encodeURIComponent(props.cwd ?? "")}`,
		target: "_blank",
		rel: "noreferrer",
		onClick: handleClick,
		children: props.label
	});
}
function EvidenceFooter(props) {
	const steps = asList(props.steps);
	const sessionId = props.sessionId;
	const runPath = props.runPath;
	const openDoc = props.openDocument;
	const docs = openDoc && sessionId && runPath ? EVIDENCE_DOCS.filter((doc) => steps.some((s) => s.id === doc.step && s.state === "ran")) : [];
	const finalExists = props.finalExists === true;
	if (!finalExists && !docs.length) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-footer",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-footer-row",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FinalLink, {
				cwd: props.cwd,
				sessionId,
				preferRunHref: props.preferRunHref,
				runPath,
				finalExists,
				openDocument: openDoc,
				label: props.finalLabel
			}), docs.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-doc-actions",
				children: docs.map((doc) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					type: "button",
					variant: "ghost",
					size: "sm",
					title: doc.rel,
					onClick: () => {
						if (openDoc && sessionId && runPath) openDoc(sessionId, runPath, doc.rel);
					},
					children: props.t ? tr(props.t, doc.key) : doc.key
				}, doc.step))
			}) : null]
		})
	});
}
function StateBox(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: `bsim-state${props.error ? " bsim-state--error" : ""}`,
		children: props.children
	});
}
function Skeleton() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-skeleton",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-skeleton-line",
				style: { width: "72%" }
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-skeleton-line",
				style: { width: "94%" }
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-skeleton-line",
				style: { width: "58%" }
			})
		]
	});
}
function SurfaceHeader(props) {
	const asOf = props.asOf ? relativeTime(props.asOf, localeOf(props)) : null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: SHELL.headerRow,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-header-id",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: 16 }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
					className: "bsim-header-title",
					style: SHELL.headerTitle,
					children: props.title
				}),
				props.level ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "bsim-header-level",
					title: props.levelTitle || void 0,
					children: props.level
				}) : null,
				props.readiness ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
					tone: props.readiness.tone,
					children: props.readiness.label
				}) : null
			]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-header-meta",
			children: [asOf ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
				className: "bsim-time",
				dateTime: props.asOf ?? void 0,
				title: props.asOf ?? void 0,
				children: asOf
			}) : null, props.actions ?? null]
		})]
	});
}
function chipNode(label) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: "bsim-chip",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: 16 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "bsim-chip-label",
			children: label
		})]
	});
}
function AskOptions(props) {
	const t = props.t;
	const [expanded, setExpanded] = (0, react.useState)(Boolean(props.expanded));
	const toggleRef = (0, react.useRef)(null);
	const view = askOptions(props.ask, expanded);
	const focusToggle = () => {
		if (toggleRef.current && typeof toggleRef.current.focus === "function") toggleRef.current.focus();
	};
	const recommendedShown = view.items.some((item) => item.recommended);
	const canFold = view.total > 3;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		onKeyDown: expanded && canFold ? (event) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			setExpanded(false);
			focusToggle();
		} : void 0,
		children: [view.total === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-note",
			children: tr(t, "view.none")
		}, "none") : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ol", {
				className: "bsim-options",
				children: view.items.map((item) => {
					const labelText = item.labelKey ? tr(t, item.labelKey, item.label) : item.label;
					const rawConsequence = item.consequenceKey ? tr(t, item.consequenceKey, item.consequence) : item.consequence;
					const consequenceText = rawConsequence === item.consequenceKey ? "" : rawConsequence;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
						className: "bsim-option",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-option-index",
							children: item.index
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-option-label",
								children: labelText
							}),
							consequenceText ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-option-consequence",
								children: consequenceText
							}) : null,
							item.recommended || item.recorded ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "bsim-option-tags",
								children: [item.recommended ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
									tone: "success",
									children: tr(t, "view.recommended")
								}, "rec") : null, item.recorded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
									tone: "neutral",
									children: `✓ ${tr(t, "view.recorded")}`
								}, "done") : null]
							}) : null
						] })]
					}, item.index);
				})
			}, "list"),
			view.unmatchedRecorded && view.recordedEntry ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-option-tags",
				style: { marginBottom: 6 },
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
					tone: "success",
					children: `✓ ${tr(t, "view.recorded")}`
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "bsim-note",
					style: { margin: 0 },
					children: [tr(t, `hitl.option.${view.recordedEntry.option ?? ""}`, view.recordedEntry.option ?? ""), view.recordedEntry.owner ? tr(t, `hitl.owner.${view.recordedEntry.owner}`, view.recordedEntry.owner) : ""].filter(Boolean).join(" · ") + (view.recordedEntry.note ? ` — ${view.recordedEntry.note}` : "")
				})]
			}, "recorded-summary") : null,
			!recommendedShown ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "bsim-note",
				children: view.recommended ? `${tr(t, "view.recommended")}: ${view.recommended}` : tr(t, "ask.noRecommendation")
			}, "rec") : null,
			canFold ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				buttonRef: toggleRef,
				variant: "ghost",
				size: "sm",
				"aria-expanded": expanded,
				onClick: () => {
					setExpanded((prev) => !prev);
					focusToggle();
				},
				children: expanded ? tr(t, "ask.showLess") : `${tr(t, "ask.showAll")} (${view.total})`
			}, "ask-fold") : null
		] }), props.footnote ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-note bsim-note--muted",
			children: props.footnote
		}, "note") : null]
	});
}
function missingCategoryKey(field) {
	const raw = (field ?? "").toLowerCase();
	if (raw === "brief") return "brief.missingBrief";
	if (raw.startsWith("call")) return "brief.missingCall";
	if (raw.startsWith("criteria")) return "brief.missingCriteria";
	if (raw.startsWith("crux")) return "brief.missingCrux";
	if (raw.startsWith("change")) return "brief.missingChange";
	if (raw.startsWith("gaps")) return "brief.missingGaps";
	if (raw.startsWith("ask")) return "brief.missingAsk";
	if (raw.startsWith("provenance")) return "brief.missingProvenance";
	return "brief.missingOther";
}
function NotReadyTechDetails(props) {
	const missing = props.missing ?? [];
	if (missing.length === 0) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshDisclosureRow, {
		title: tr(props.t, "brief.techMissing"),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "bsim-notready-list",
			children: missing.map((item, idx) => {
				const detail = (item.field ?? "") + (item.why ? ` — ${item.why}` : "");
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: detail }, idx);
			})
		})
	});
}
function LiveStepStrip(props) {
	if (props.steps.length === 0) return null;
	const stepName = (stepId) => {
		const key = `step.${stepId}`;
		const mapped = props.t(key);
		return mapped && mapped !== key ? mapped : tr(props.t, `phase.${stepId}`, stepId);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: props.className,
		children: props.steps.map((step) => {
			const dotState = step.state === "ran" ? "done" : step.state === "running" || step.state === "active" ? "active" : step.state === "blocked" || step.state === "unreadable" ? "blocked" : "pending";
			const label = stepName(step.id);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "bsim-dock-step",
				title: label,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshStateDot, {
					state: dotState,
					size: 6
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: label })]
			}, step.id);
		})
	});
}
function ValidationConditions(props) {
	const list = asList(props.conditions).filter(Boolean);
	if (list.length === 0) return null;
	const t = props.t;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-conditions",
		style: {
			marginTop: props.hideTitle ? 0 : 8,
			display: "grid",
			gap: 4
		},
		children: [props.hideTitle ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-note",
			style: {
				margin: 0,
				fontWeight: 600
			},
			children: tr(t, "process.conditions")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "bsim-notready-list",
			style: { margin: 0 },
			children: list.map((item, index) => {
				const id = item.id ?? "";
				const sev = item.severity ? item.severity.toLowerCase() : "";
				const status = item.status ? item.status.toLowerCase() : "";
				const condText = item.text ?? "";
				const tone = sev === "critical" ? "danger" : sev === "major" || status === "open" || status === "unsatisfied" || status === "pending" ? "warn" : "neutral";
				const tags = [sev ? tr(t, `process.${sev}`, sev) : null, status ? tr(t, `process.conditionStatus.${status}`, status) : null].filter(Boolean).join(" · ");
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
					style: {
						display: "flex",
						alignItems: "baseline",
						gap: 6,
						flexWrap: "wrap"
					},
					children: [tags ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
						tone,
						children: tags
					}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: (id ? `${id} — ` : "") + condText })]
				}, id || index);
			})
		})]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/view-model.ts
const SESSION_CAPABILITY_MATRIX = {
	blank_intake: Object.freeze({
		mode: "blank_intake",
		readonly: false,
		lockComposer: false,
		canDraft: true,
		canResumePendingHitl: false,
		showIntakeStrip: true
	}),
	live_case: Object.freeze({
		mode: "live_case",
		readonly: false,
		lockComposer: false,
		canDraft: true,
		canResumePendingHitl: false,
		showIntakeStrip: false
	}),
	readonly_viewer: Object.freeze({
		mode: "readonly_viewer",
		readonly: true,
		lockComposer: true,
		canDraft: false,
		canResumePendingHitl: false,
		showIntakeStrip: false
	}),
	readonly_resumable_hitl: Object.freeze({
		mode: "readonly_resumable_hitl",
		readonly: true,
		lockComposer: true,
		canDraft: false,
		canResumePendingHitl: true,
		showIntakeStrip: false
	})
};
function isRunBoundWorkingDir(workingDirectory, cwd) {
	return typeof workingDirectory === "string" && workingDirectory !== "" && Boolean(cwd) && workingDirectory !== cwd;
}
function deriveSessionMode(options) {
	const opts = options ?? {};
	const session = opts.session ?? null;
	const wd = opts.workingDirectory !== void 0 ? opts.workingDirectory : session?.projectionValues?.workingDirectory ?? "";
	const cwd = opts.cwd !== void 0 ? opts.cwd : session?.cwd ?? "";
	const isBlank = session?.blank === true;
	const projection = opts.projection ?? null;
	const hasProjectionRun = Boolean(projection?.run);
	if (opts.readonly || isBlank && (opts.isViewed || isRunBoundWorkingDir(wd, cwd) || hasProjectionRun)) return hasResumablePendingHitl(projection) ? "readonly_resumable_hitl" : "readonly_viewer";
	return isBlank ? "blank_intake" : "live_case";
}
function sessionCapabilities(mode) {
	if (mode && Object.prototype.hasOwnProperty.call(SESSION_CAPABILITY_MATRIX, mode)) return SESSION_CAPABILITY_MATRIX[mode];
	return SESSION_CAPABILITY_MATRIX.readonly_viewer;
}
function normalizeErrors(list) {
	return asList(list).filter(Boolean);
}
function resolveStatus(opts, viewState, proj, readinessState) {
	if (opts.missingWorkspace) return "no-workspace";
	if (opts.view?.loading && !proj) return "loading";
	if (viewState.kind === "run-set") return "run-set";
	if (viewState.kind === "no-case") return "no-case";
	if (!proj) return "error";
	if (proj.legacy) return "legacy";
	if (!proj.readiness || readinessState === "not_ready") return "not_ready";
	return "ready";
}
function deriveCaseViewModel(options) {
	const opts = options ?? {};
	const view = opts.view ?? null;
	const proj = opts.p ?? opts.projection ?? view?.data ?? null;
	const processDetail = opts.processDetail ?? opts.d ?? null;
	const studioDetail = opts.studioDetail ?? opts.studio ?? null;
	const viewState = view ? projectionState(view) : {
		kind: "ready",
		data: proj ?? {}
	};
	const readinessState = proj?.readiness?.state ?? "not_ready";
	const status = resolveStatus(opts, viewState, proj, readinessState);
	const mode = deriveSessionMode({
		session: opts.session,
		isViewed: opts.isViewed,
		workingDirectory: opts.workingDirectory,
		cwd: opts.cwd,
		projection: proj,
		readonly: opts.readonly
	});
	const capabilities = sessionCapabilities(mode);
	const legacy = Boolean(proj?.legacy);
	const hasReadiness = Boolean(proj?.readiness?.state);
	const canShowRecommendation = Boolean(proj && !proj.legacy && (hasReadiness ? readinessState === "ready" || readinessState === "ready_with_gaps" : Boolean(opts.allowImplicitReadiness)));
	const call = proj?.brief?.call ?? null;
	const recommendation = canShowRecommendation && call?.recommendation ? call.recommendation : null;
	const confidence = canShowRecommendation && call?.confidence ? call.confidence : null;
	const pendingHitl = proj?.ask?.hitl?.type ? proj.ask.hitl : null;
	const hasResumableHitl = hasResumablePendingHitl(proj);
	const ask = askWithRecorded(proj?.brief ?? null, proj);
	const pendingAsk = pendingHitl && pendingHitl.type !== "blocked" ? askWithRecorded(null, proj) : null;
	const conditions = (processDetail && isArrayOf(processDetail.conditions) && processDetail.conditions.length ? processDetail.conditions : proj?.process && isArrayOf(proj.process.conditions) ? proj.process.conditions : []).filter(Boolean);
	const projErrors = normalizeErrors(proj?.errors);
	const procErrors = normalizeErrors(processDetail?.errors);
	const studioErrors = normalizeErrors(studioDetail?.errors);
	const ws = viewState.kind === "run-set" ? viewState.workspace : null;
	return {
		mode,
		capabilities,
		status,
		viewKind: viewState.kind,
		workspace: ws,
		readinessState,
		legacy,
		canShowRecommendation,
		recommendation,
		confidence,
		pendingHitl,
		hasResumableHitl,
		ask,
		pendingAsk,
		conditions,
		errors: {
			projection: projErrors,
			process: procErrors,
			studio: studioErrors,
			studioLoad: Boolean(opts.studioError)
		},
		degraded: projErrors.length > 0,
		runPath: proj?.run?.path ?? null,
		finalExists: proj?.final?.exists === true,
		canDraftInComposer: capabilities.canDraft && typeof opts.inputActions?.setDraft === "function",
		canResumeInChat: capabilities.canResumePendingHitl && typeof opts.onResumePendingCase === "function",
		shouldAutoOpen: Boolean(proj && !view?.failure && (readinessState === "ready" || readinessState === "ready_with_gaps" || pendingHitl))
	};
}

//#endregion
//#region packages/bizsim-pack/src/client/ambient/ambient.tsx
let latestTurnBySession = {};
let turnListenersBySession = {};
function resetAmbientState() {
	latestTurnBySession = {};
	turnListenersBySession = {};
}
function subscribeTurnUpdate(sid, fn) {
	if (!sid) return () => {};
	(turnListenersBySession[sid] ??= []).push(fn);
	return () => {
		if (!turnListenersBySession[sid]) return;
		turnListenersBySession[sid] = turnListenersBySession[sid].filter((item) => item !== fn);
	};
}
function caseHeadline(t, p, fallback) {
	if (p?.run) return caseQuestion(t, p.run.question);
	return fallback;
}
onStoreReset(resetAmbientState);
function isBizSimView(view, props) {
	if (!props.sessionId && !props.cwd) return false;
	if (view.failure && (view.failure.code === "no-run" || view.failure.code === "no-case" || view.failure.code === "run-set-as-workspace")) return false;
	const p = view.data;
	return Boolean(p?.run && !p.error);
}
function useSessionAmbientView(props) {
	const cwd = props.useSessions ? props.useSessions((state) => {
		return (state.byId && props.sessionId ? state.byId[props.sessionId] : void 0)?.cwd;
	}) : void 0;
	return useProjection(cwdKey(props, cwd));
}
function callSummaryTag(t, p) {
	const vm = deriveCaseViewModel({ projection: p });
	if (vm.recommendation) return {
		label: tr(t, `recommendation.${vm.recommendation}`, vm.recommendation),
		tone: toneForRecommendation(vm.recommendation)
	};
	return {
		label: tr(t, `readiness.${vm.readinessState}`, vm.readinessState),
		tone: toneForReadiness(vm.readinessState)
	};
}
function activeDotState(p) {
	if (p.ask?.hitl?.type === "blocked") return "blocked";
	if (p.ask?.hitl?.type) return "rework";
	const state = p.readiness?.state;
	return state === "ready" || state === "ready_with_gaps" ? "done" : "active";
}
function useOneShotAutoOpen(sessionId, view, sidebarRight) {
	const [tick, setTick] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		const mounted = sidebarRight?.mounted;
		if (!mounted || typeof mounted.subscribe !== "function") return void 0;
		return mounted.subscribe(() => {
			setTick((v) => v + 1);
		});
	}, [sidebarRight]);
	(0, react.useEffect)(() => {
		if (!sessionId || hasAutoOpenedSession(sessionId)) return void 0;
		const mounted = sidebarRight?.mounted;
		if (!mounted || typeof mounted.getSnapshot !== "function") return void 0;
		if (mounted.getSnapshot() !== sessionId) return void 0;
		if (!deriveCaseViewModel({
			view,
			projection: view.data
		}).shouldAutoOpen) return void 0;
		if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return void 0;
		if (typeof setTimeout !== "function") return void 0;
		const delays = [
			20,
			60,
			150,
			350,
			700
		];
		let idx = 0;
		let timer = null;
		let cancelled = false;
		const retry = () => {
			if (cancelled || hasAutoOpenedSession(sessionId) || mounted.getSnapshot?.() !== sessionId) return;
			if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return;
			const nextDelay = delays[idx];
			if (nextDelay !== void 0) {
				idx += 1;
				timer = setTimeout(retry, nextDelay);
			}
		};
		const firstDelay = delays[idx];
		if (firstDelay !== void 0) {
			idx += 1;
			timer = setTimeout(retry, firstDelay);
		}
		return () => {
			cancelled = true;
			if (timer !== null) clearTimeout(timer);
		};
	}, [
		sessionId,
		view,
		sidebarRight,
		tick
	]);
}
function SessionHeaderChip(props) {
	const t = props.t ?? ((key) => key);
	const view = useSessionAmbientView(props);
	useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
	const [menuOpen, setMenuOpen] = (0, react.useState)(false);
	const [alignStart, setAlignStart] = (0, react.useState)(false);
	const containerRef = (0, react.useRef)(null);
	const triggerRef = (0, react.useRef)(null);
	usePopoverDismiss(menuOpen, () => {
		setMenuOpen(false);
	}, containerRef, triggerRef);
	const shouldFlipPopoverStart = () => shouldFlipPopover(containerRef.current, ".bsim-header-popover", 188, "start");
	(0, react.useEffect)(() => {
		if (!menuOpen) return;
		setAlignStart(shouldFlipPopoverStart());
	}, [menuOpen]);
	if (!isBizSimView(view, props) || !view.data) return null;
	const p = view.data;
	const summary = callSummaryTag(t, p);
	const openSection = (section) => {
		setMenuOpen(false);
		openCockpitTab(props.sidebarRight, section, props.sessionId);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-header-chip",
		ref: containerRef,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshButton, {
			variant: "ghost",
			size: "sm",
			className: "bsim-header-trigger",
			buttonRef: triggerRef,
			"aria-expanded": menuOpen,
			onClick: () => {
				if (!menuOpen) setAlignStart(shouldFlipPopoverStart());
				setMenuOpen((prev) => !prev);
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshStateDot, {
					state: activeDotState(p),
					size: 7
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "tab.title") }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
					tone: summary.tone,
					children: summary.label
				})
			]
		}), menuOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshMenuSurface, {
			className: `bsim-header-popover${alignStart ? " bsim-header-popover--start" : ""}`,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-popover-meta",
					title: text(p.run?.id, ""),
					children: caseHeadline(t, p, "")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					onClick: () => {
						openSection("brief");
					},
					children: tr(t, "ambient.openBrief")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					onClick: () => {
						openSection("process");
					},
					children: tr(t, "ambient.openProcess")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					onClick: () => {
						openSection("settings");
					},
					children: tr(t, "ambient.openSettings")
				})
			]
		}) : null]
	});
}
function CaseProgressDock(props) {
	const t = props.t ?? ((key) => key);
	const hookSession = typeof props.useSessions === "function" ? props.useSessions((state) => state.byId && props.sessionId ? state.byId[props.sessionId] : void 0) : void 0;
	const cwd = hookSession ? hookSession.cwd : props.session?.cwd ?? props.cwd;
	const view = useProjection(cwdKey(props, cwd));
	useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
	const decisionActive = useDecisionViewActive(props.sessionId);
	const [collapsed, setCollapsed] = (0, react.useState)(false);
	if (decisionActive || !isBizSimView(view, props) || !view.data) return null;
	const p = view.data;
	const vm = deriveCaseViewModel({
		view,
		projection: p,
		session: props.session ?? hookSession,
		cwd,
		onResumePendingCase: props.onResumePendingCase
	});
	if (vm.capabilities.readonly) {
		const resumableHitl = vm.capabilities.canResumePendingHitl;
		const pendingHitlLabel = resumableHitl && vm.pendingHitl?.type ? tr(t, `hitl.${vm.pendingHitl.type}`, vm.pendingHitl.type) : null;
		const resumeHitl = vm.pendingHitl?.type ? {
			type: vm.pendingHitl.type,
			question: vm.pendingHitl.question || vm.pendingAsk?.question || vm.ask.question || ""
		} : null;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-dock bsim-dock--readonly",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-dock-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "bsim-dock-title bsim-dock-title--nowrap",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: 14 }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
							tone: "neutral",
							children: tr(t, "ambient.readonlyTag")
						}),
						pendingHitlLabel ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
							tone: "warn",
							children: pendingHitlLabel
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
							className: "bsim-dock-question",
							title: text(p.run?.id, ""),
							children: caseHeadline(t, p, tr(t, "tab.title"))
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-dock-actions",
					children: [vm.canResumeInChat && resumeHitl ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						variant: "primary",
						size: "sm",
						onClick: () => {
							props.onResumePendingCase?.(vm.runPath, resumeHitl);
						},
						children: tr(t, "viewer.resumePendingInChat")
					}) : props.sidebarRight && typeof props.sidebarRight.openTab === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						variant: "ghost",
						size: "sm",
						onClick: () => {
							openCockpitTab(props.sidebarRight, "brief", props.sessionId);
						},
						children: tr(t, "ambient.openBrief")
					}) : null, typeof props.onNewSimulation === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						variant: vm.canResumeInChat ? "ghost" : "primary",
						size: "sm",
						onClick: () => {
							props.onNewSimulation?.();
						},
						children: tr(t, "ambient.startNewSim")
					}) : null]
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-note",
				style: { margin: 0 },
				children: tr(t, resumableHitl ? "ambient.readonlyPendingHint" : "ambient.readonlyHint")
			})]
		});
	}
	const steps = asList(p.process?.steps).filter((step) => step.state !== "n/a");
	const summary = callSummaryTag(t, p);
	const hitl = p.ask?.hitl?.type ? tr(t, `hitl.${p.ask.hitl.type}`, p.ask.hitl.type) : null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-dock",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-dock-head",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "bsim-dock-title",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: 14 }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
						className: "bsim-dock-question",
						title: text(p.run?.id, ""),
						children: caseHeadline(t, p, tr(t, "tab.title"))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
						tone: summary.tone,
						children: summary.label
					}),
					hitl ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
						tone: "warn",
						children: hitl
					}) : null
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-dock-actions",
				children: [props.sidebarRight && typeof props.sidebarRight.openTab === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					onClick: () => {
						openCockpitTab(props.sidebarRight, "brief", props.sessionId);
					},
					children: tr(t, "ambient.openBrief")
				}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					"aria-expanded": !collapsed,
					onClick: () => {
						setCollapsed((prev) => !prev);
					},
					children: tr(t, collapsed ? "ambient.expand" : "ambient.collapse")
				})]
			})]
		}), !collapsed ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LiveStepStrip, {
			t,
			steps,
			className: "bsim-dock-steps"
		}) : null]
	});
}
function SessionRowMark(props) {
	const t = props.t ?? ((key) => key);
	const cached = usePassiveProjection(props.sessionId);
	if (!cached || cached.noCase || !cached.data?.run) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: "bsim-row-mark",
		title: text(cached.data.run.id, tr(t, "tab.title")),
		"aria-label": tr(t, "tab.title"),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: 13 })
	});
}
function SessionRowHover(props) {
	const t = props.t ?? ((key) => key);
	const cached = usePassiveProjection(props.sessionId);
	if (!cached || cached.noCase || !cached.data?.run) return null;
	const summary = callSummaryTag(t, cached.data);
	const runId = text(cached.data.run.id, "");
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-row-hover",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "bsim-note bsim-row-hover-title",
			title: runId || void 0,
			style: { margin: 0 },
			children: caseHeadline(t, cached.data, tr(t, "tab.title"))
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
			tone: summary.tone,
			children: summary.label
		})]
	});
}
function DeliverableTurnCard(props) {
	const t = props.t ?? ((key) => key);
	const view = useSessionAmbientView(props);
	const sid = props.sessionId || "";
	const seq = typeof props.seq === "number" ? props.seq : typeof props.turn === "number" ? props.turn : 0;
	const [, setTick] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		if (sid && seq > (latestTurnBySession[sid] ?? 0)) {
			latestTurnBySession[sid] = seq;
			(turnListenersBySession[sid] ?? []).slice().forEach((fn) => {
				fn();
			});
		}
		return subscribeTurnUpdate(sid, () => {
			setTick((v) => v + 1);
		});
	}, [sid, seq]);
	if (!isBizSimView(view, props) || !view.data) return null;
	if (sid && seq < (latestTurnBySession[sid] ?? 0)) return null;
	const p = view.data;
	if (!(p.readiness && (p.readiness.state === "ready" || p.readiness.state === "ready_with_gaps")) && !p.final?.exists) return null;
	const summary = callSummaryTag(t, p);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-turn-card",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-turn-meta",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: 14 }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
					title: text(p.run?.id, ""),
					children: `${tr(t, "ambient.deliverable")} · ${caseHeadline(t, p, "")}`
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
					tone: summary.tone,
					children: summary.label
				})
			]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-dock-actions",
			children: [props.sidebarRight && typeof props.sidebarRight.openTab === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				variant: "ghost",
				size: "sm",
				onClick: () => {
					openCockpitTab(props.sidebarRight, "brief", props.sessionId);
				},
				children: tr(t, "ambient.openBrief")
			}) : null, p.final?.exists ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				variant: "primary",
				size: "sm",
				className: "bsim-turn-card-final",
				onClick: () => {
					if (typeof props.openDocument === "function" && p.run?.path && props.sessionId) {
						if (props.openDocument(props.sessionId, p.run.path, "deliverables/FINAL.md")) return;
					}
					if (typeof props.openFile === "function" && p.run?.path) props.openFile(`${p.run.path}/deliverables/FINAL.md`);
				},
				children: tr(t, "doc.previewFinal")
			}) : null]
		})]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/viewer-lock.ts
const viewSessions = /* @__PURE__ */ new Map();
const composerBlockSyncers = [];
function markViewSession(sessionId, active) {
	if (!sessionId) return;
	if (active) viewSessions.set(sessionId, true);
	else viewSessions.delete(sessionId);
	notifyComposerBlockSyncers();
}
function isViewSession(sessionId) {
	return Boolean(sessionId && viewSessions.get(sessionId));
}
function subscribeViewSessions(fn) {
	composerBlockSyncers.push(fn);
	return () => {
		const idx = composerBlockSyncers.indexOf(fn);
		if (idx >= 0) composerBlockSyncers.splice(idx, 1);
	};
}
function getViewSessionsMap() {
	return Object.fromEntries(viewSessions);
}
function notifyComposerBlockSyncers() {
	composerBlockSyncers.slice().forEach((fn) => {
		try {
			fn();
		} catch {}
	});
}
onStoreReset(() => {
	viewSessions.clear();
	setTabActiveViewer("");
	notifyComposerBlockSyncers();
});
function postSessionEnter(body) {
	return fetch("bizsim/session/enter", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
		cache: "no-store"
	});
}
function syncRetiredSessions(workspaces, retired) {
	const list = asList(retired);
	if (list.length === 0) return Promise.resolve();
	for (const id of list) viewSessions.delete(id);
	notifyComposerBlockSyncers();
	if (!workspaces || typeof workspaces.archiveSession !== "function") return Promise.resolve();
	const archiveSession = workspaces.archiveSession.bind(workspaces);
	return Promise.all(list.map((id) => {
		try {
			return Promise.resolve(archiveSession(id)).catch((error) => {
				console.warn("bizsim: retired viewer archive sync failed", error);
			});
		} catch (error) {
			console.warn("bizsim: retired viewer archive sync failed", error);
			return Promise.resolve();
		}
	})).then(() => void 0);
}
function resolveTargetWorkspace(ctx, workspaceId) {
	const workspaces = ctx && (ctx.workspaces ?? (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0));
	const listed = workspaces?.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
	const items = asList(listed?.items);
	if (!items.length) return {
		listed,
		workspace: null
	};
	const match = workspaceId ? items.find((item) => item.workspaceId === workspaceId || item.id === workspaceId) ?? null : null;
	if (match) return {
		listed,
		workspace: match
	};
	const sessions = ctx && (ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0));
	const byId = (sessions?.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null)?.byId ?? {};
	const selfViewer = currentTabViewer();
	let activeSession = selfViewer && byId[selfViewer] || null;
	if (!activeSession) {
		for (const candidate of Object.values(byId)) if (candidate?.retainedBy && (candidate.retainedBy.mainView ?? 0) > 0) {
			activeSession = candidate;
			break;
		}
	}
	if (activeSession?.cwd) {
		const cwd = activeSession.cwd;
		const byCwd = items.find((item) => item.path && (cwd === item.path || cwd.startsWith(`${item.path}/`)));
		if (byCwd) return {
			listed,
			workspace: byCwd
		};
	}
	return {
		listed,
		workspace: items[0] ?? null
	};
}
function resetLandedSessionIfNeeded(ctx, sessionId, workspacePath) {
	if (!sessionId || !workspacePath || typeof fetch !== "function") return Promise.resolve();
	const sessions = ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
	const summary = (sessions?.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null)?.byId?.[sessionId] ?? null;
	if (summary && summary.blank === false) return Promise.resolve();
	const wd = summary?.projectionValues?.workingDirectory ?? "";
	if (!(wd !== "" && wd !== workspacePath) && !viewSessions.get(sessionId)) return Promise.resolve();
	viewSessions.delete(sessionId);
	notifyComposerBlockSyncers();
	return postSessionEnter({
		sessionId,
		mode: "reset",
		workspace: workspacePath
	}).then((response) => {
		if (response.ok && sessions && typeof sessions.refreshProjections === "function") return Promise.resolve(sessions.refreshProjections(sessionId)).catch(() => void 0);
	}, () => void 0);
}
function retireWorkspaceViewers(ctx, workspaceId, capturedViewer) {
	const selfViewer = typeof capturedViewer === "string" && capturedViewer !== "" ? capturedViewer : currentTabViewer();
	setTabActiveViewer("");
	const workspaces = ctx.workspaces ?? (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	const sessions = ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
	const resolved = resolveTargetWorkspace(ctx, workspaceId);
	const listed = resolved.listed;
	const workspace = resolved.workspace;
	if (!workspace?.path || !sessions) return Promise.resolve();
	const selection = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true, getViewSessionsMap(), selfViewer);
	if (selection.candidates.length === 0 || typeof fetch !== "function") return Promise.resolve();
	const payload = {
		mode: "retire",
		workspace: workspace.path,
		candidates: selection.candidates
	};
	if (selection.activeSessions.length > 0) payload.activeSessions = selection.activeSessions;
	return postSessionEnter(payload).then((response) => {
		if (!response.ok) return void 0;
		return response.json().then((body) => {
			const retired = body && typeof body === "object" && "retired" in body ? body.retired : void 0;
			return syncRetiredSessions(workspaces, retired);
		}, () => void 0);
	}, () => void 0);
}
function wrapUiWorkspace(ctx, uiWorkspace) {
	if (typeof uiWorkspace.openWorkspace !== "function") return () => {};
	const existing = uiWorkspace.__bizsimViewerGuard;
	if (existing?.active) return () => {};
	const untrack = trackTabMainView(ctx);
	if (existing) {
		existing.active = true;
		existing.ctx = ctx;
		return () => {
			untrack();
			if (uiWorkspace.__bizsimViewerGuard !== existing) return;
			existing.active = false;
			existing.ctx = null;
		};
	}
	const hadOwn = Object.prototype.hasOwnProperty.call(uiWorkspace, "openWorkspace");
	const originalOpenWorkspace = uiWorkspace.openWorkspace;
	const guardState = {
		active: true,
		ctx
	};
	const wrappedOpenWorkspace = (workspaceId, beforeOpen, options) => {
		if (!guardState.active || !guardState.ctx) return Promise.resolve(originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options));
		const activeCtx = guardState.ctx;
		const selfViewer = currentTabViewer();
		const target = resolveTargetWorkspace(activeCtx, workspaceId);
		const wsId = workspaceId || target.workspace?.workspaceId || target.workspace?.id;
		const wsPath = target.workspace?.path ?? "";
		let resetTask = Promise.resolve();
		const wrappedBeforeOpen = (landedId) => {
			if (typeof beforeOpen === "function") beforeOpen(landedId);
			if (landedId && wsPath) resetTask = resetLandedSessionIfNeeded(activeCtx, landedId, wsPath);
		};
		return retireWorkspaceViewers(activeCtx, wsId, selfViewer).catch((error) => {
			console.warn("bizsim: viewer retire before new session failed", error);
		}).then(() => originalOpenWorkspace.call(uiWorkspace, wsId, wrappedBeforeOpen, options)).then((res) => resetTask.then(() => res));
	};
	uiWorkspace.openWorkspace = wrappedOpenWorkspace;
	uiWorkspace.__bizsimViewerGuard = guardState;
	return () => {
		untrack();
		if (uiWorkspace.__bizsimViewerGuard !== guardState) return;
		guardState.active = false;
		guardState.ctx = null;
		if (!hadOwn) {
			delete uiWorkspace.openWorkspace;
			delete uiWorkspace.__bizsimViewerGuard;
		} else if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
			uiWorkspace.openWorkspace = originalOpenWorkspace;
			delete uiWorkspace.__bizsimViewerGuard;
		}
	};
}
function installViewerReuseGuard(ctx) {
	const direct = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
	if (direct && typeof direct.openWorkspace === "function") return wrapUiWorkspace(ctx, direct);
	if (typeof ctx.inject !== "function") return () => {};
	let restore = null;
	ctx.inject(["uiWorkspace"], (scope) => {
		const target = typeof scope.get === "function" ? scope.get("uiWorkspace") : scope.uiWorkspace;
		if (!target || typeof target.openWorkspace !== "function") return;
		if (typeof scope.effect === "function") scope.effect(() => wrapUiWorkspace(ctx, target), "bizsim: viewer reuse guard");
		else restore = wrapUiWorkspace(ctx, target);
	});
	return () => {
		if (typeof restore === "function") restore();
		restore = null;
	};
}
function installReadOnlyViewerComposerLock(ctx, t) {
	const bindBlocks = (scope) => {
		const blocks = (scope && (typeof scope.get === "function" ? scope.get("conversation") : scope.conversation))?.blocks;
		if (!blocks || typeof blocks.set !== "function") return () => {};
		const list = (ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0))?.list;
		const blockedByUs = /* @__PURE__ */ new Set();
		const sync = () => {
			const snap = list && typeof list.getSnapshot === "function" ? list.getSnapshot() : null;
			const byId = snap?.byId ?? {};
			const ids = isArrayOf(snap?.ids) ? snap.ids : Object.keys(byId);
			const shouldBlock = {};
			for (const id of ids) {
				const summary = byId[id];
				if (!summary || summary.blank !== true || summary.archived) continue;
				const mode = deriveSessionMode({
					session: summary,
					isViewed: Boolean(viewSessions.get(id))
				});
				if (sessionCapabilities(mode).lockComposer) shouldBlock[id] = true;
			}
			for (const id of blockedByUs) if (!shouldBlock[id]) {
				blockedByUs.delete(id);
				blocks.set(id, void 0);
			}
			for (const id of Object.keys(shouldBlock)) {
				blockedByUs.add(id);
				blocks.set(id, { reason: tr(t, "viewer.composerBlocked") });
			}
		};
		sync();
		const locale = ctx.locale;
		const unsub = list && typeof list.subscribe === "function" ? list.subscribe(sync) : null;
		const unsubLocale = locale && typeof locale.subscribe === "function" ? locale.subscribe(sync) : null;
		composerBlockSyncers.push(sync);
		return () => {
			const idx = composerBlockSyncers.indexOf(sync);
			if (idx >= 0) composerBlockSyncers.splice(idx, 1);
			if (typeof unsub === "function") unsub();
			if (typeof unsubLocale === "function") unsubLocale();
			for (const id of blockedByUs) blocks.set(id, void 0);
			blockedByUs.clear();
		};
	};
	const direct = typeof ctx.get === "function" ? ctx.get("conversation") : ctx.conversation;
	if (direct?.blocks && typeof direct.blocks.set === "function") return bindBlocks(ctx);
	if (typeof ctx.inject !== "function") return () => {};
	let disposeInner = null;
	ctx.inject(["conversation"], (scope) => {
		if (typeof scope.effect === "function") scope.effect(() => bindBlocks(scope), "bizsim: viewer composer lock");
		else disposeInner = bindBlocks(scope);
	});
	return () => {
		if (typeof disposeInner === "function") disposeInner();
		disposeInner = null;
	};
}
function resumePendingCaseInChat(ctx, runPath, hitl, t) {
	const translate = typeof t === "function" ? t : (k) => k;
	const workspaces = ctx && (ctx.workspaces ?? (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0));
	const listed = workspaces?.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
	const wsMatch = asList(listed?.items).find((item) => item.path && typeof runPath === "string" && runPath.startsWith(`${item.path}/`)) ?? resolveTargetWorkspace(ctx).workspace;
	const wsId = wsMatch?.workspaceId ?? wsMatch?.id;
	if (!wsId) return Promise.reject(new Error(tr(translate, "cases.noService")));
	const slug = typeof runPath === "string" ? runPath.split("/").filter(Boolean).pop() ?? runPath : "case";
	const hitlType = hitl?.type || "human_review";
	const hitlLabel = tr(translate, `hitl.${hitlType}`, hitlType);
	const question = hitl?.question ? hitl.question.trim() : "";
	let draft = fill(tr(translate, "viewer.resumePendingDraft"), {
		caseName: slug,
		runPath: runPath || slug,
		hitlType: hitlLabel,
		question
	});
	if (!question) draft = draft.replace(/[:\uFF1A]\s*$/, "");
	const uiWorkspace = ctx && (typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace);
	if (uiWorkspace && typeof uiWorkspace.startSession === "function") return Promise.resolve(uiWorkspace.startSession(wsId, {
		agentPreset: "lead",
		prompt: draft,
		whenDraftExists: "replace"
	}));
	if (uiWorkspace && typeof uiWorkspace.openWorkspace === "function") {
		const inputActions = typeof ctx.get === "function" ? ctx.get("inputActions") : void 0;
		return Promise.resolve(uiWorkspace.openWorkspace(wsId, (sid) => {
			if (inputActions && typeof inputActions.insertText === "function") inputActions.insertText(sid, draft);
		}, { agentPreset: "lead" }));
	}
	return Promise.reject(new Error(tr(translate, "cases.noService")));
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/intake-actions.tsx
const intakeBySession = /* @__PURE__ */ new Map();
let intakeListeners = [];
let heroLeadOwner = "";
let heroLeadState = null;
let heroLeadListeners = [];
let resolvedHostDefaultPreset;
let hostDefaultPending = null;
let hostDefaultListeners = [];
let optionalRemote = null;
const hostDefaultGeneration = createGeneration();
const pickActionsBySession = /* @__PURE__ */ new Map();
const quickstartGuideBySession = /* @__PURE__ */ new Map();
function notify(list) {
	list.slice().forEach((fn) => {
		fn();
	});
}
function resetIntakeState() {
	bump(hostDefaultGeneration);
	intakeBySession.clear();
	intakeListeners = [];
	heroLeadOwner = "";
	heroLeadState = null;
	heroLeadListeners = [];
	resolvedHostDefaultPreset = void 0;
	hostDefaultPending = null;
	hostDefaultListeners = [];
	optionalRemote = null;
	for (const act of pickActionsBySession.values()) act.cancel();
	pickActionsBySession.clear();
	quickstartGuideBySession.clear();
}
function setQuickstartGuideActive(sessionId, active) {
	const key = sessionId || "__hero__";
	const next = active;
	if (Boolean(quickstartGuideBySession.get(key)) === next) return;
	if (next) quickstartGuideBySession.set(key, true);
	else quickstartGuideBySession.delete(key);
	notify(intakeListeners);
}
function isQuickstartGuideActive(sessionId) {
	return Boolean(quickstartGuideBySession.get(sessionId || "__hero__"));
}
function setHeroLeadActive(sessionId, active) {
	const next = active;
	heroLeadOwner = sessionId || "__hero__";
	if (heroLeadState === next) return;
	heroLeadState = next;
	notify(heroLeadListeners);
}
function clearHeroLeadActive(sessionId) {
	if (heroLeadOwner !== (sessionId || "__hero__") || heroLeadState === null) return;
	heroLeadOwner = "";
	heroLeadState = null;
	notify(heroLeadListeners);
}
function useListenerTick(getList, setList) {
	const [, setTick] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		const fn = () => {
			setTick((v) => v + 1);
		};
		getList().push(fn);
		return () => {
			setList(getList().filter((item) => item !== fn));
		};
	}, [getList, setList]);
}
function useHeroLeadActive() {
	useListenerTick(() => heroLeadListeners, (next) => {
		heroLeadListeners = next;
	});
	return heroLeadState;
}
function setOptionalRemote(remote) {
	optionalRemote = remote ?? null;
	if (optionalRemote && resolvedHostDefaultPreset === void 0) readHostDefaultPreset(optionalRemote);
}
function subscribeHostDefaultPreset(fn) {
	hostDefaultListeners.push(fn);
	return () => {
		hostDefaultListeners = hostDefaultListeners.filter((item) => item !== fn);
	};
}
function readHostDefaultPreset(remote) {
	if (resolvedHostDefaultPreset !== void 0) return resolvedHostDefaultPreset;
	const target = remote ?? optionalRemote;
	if (!target?.agentPresets || typeof target.agentPresets.list !== "function") return void 0;
	if (!hostDefaultPending) {
		const generation = hostDefaultGeneration.value;
		hostDefaultPending = Promise.resolve(target.agentPresets.list()).then((res) => {
			if (generation !== hostDefaultGeneration.value) return;
			hostDefaultPending = null;
			resolvedHostDefaultPreset = asList(res.ok ? res.value?.presets : void 0).find((item) => Boolean(item.isDefault))?.id ?? "";
			notify(hostDefaultListeners);
		}).catch((err) => {
			if (generation !== hostDefaultGeneration.value) return;
			hostDefaultPending = null;
			if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: agentPresets default fallback", err);
			resolvedHostDefaultPreset = "";
			notify(hostDefaultListeners);
		});
	}
}
function setIntakeError(sessionId, code, message) {
	if (!sessionId) return;
	intakeBySession.set(sessionId, {
		status: "error",
		errorCode: code || "generic",
		errorMessage: message ?? ""
	});
	notify(intakeListeners);
}
onStoreReset(resetIntakeState);
function getIntakeState(sessionId) {
	return sessionId ? intakeBySession.get(sessionId) ?? null : null;
}
function clearIntakeState(sessionId) {
	if (!sessionId || !intakeBySession.has(sessionId)) return;
	intakeBySession.delete(sessionId);
	notify(intakeListeners);
}
function useIntakeState(sessionId) {
	useListenerTick(() => intakeListeners, (next) => {
		intakeListeners = next;
	});
	return getIntakeState(sessionId);
}
function isDshDefaultWorkspacePath(cwd) {
	if (typeof cwd !== "string" || cwd.trim() === "") return false;
	const parts = cwd.replace(/\\/g, "/").replace(/\/+$/, "").split("/");
	const leaf = parts[parts.length - 1] ?? "";
	const parent = parts[parts.length - 2] ?? "";
	return leaf === "default-workspace" && (parent === "deepseek-harness" || parent === "workspaces");
}
const INTAKE_ERROR_KEYS = {
	"no-workspace": "settings.noWorkspace",
	"no-picker": "intake.err.noPicker",
	"picker-timeout": "intake.err.pickerTimeout",
	"dsh-default-workspace": "intake.err.defaultWorkspace",
	unsupported_standalone_excel: "intake.err.excel",
	unsupported_legacy_office: "intake.err.legacyOffice",
	scanned_pdf: "intake.err.scannedPdf",
	all_scanned_pdf: "intake.err.scannedPdf",
	no_readable_documents: "intake.err.noDocs",
	file_limit_exceeded: "intake.err.limit",
	total_size_exceeded: "intake.err.limit",
	file_too_large: "intake.err.limit",
	directory_too_deep: "intake.err.limit",
	sensitive_source_path: "intake.err.sensitive",
	source_contains_workspace: "intake.err.sensitive",
	source_inside_run_set: "intake.err.sensitive"
};
function intakeErrorKey(code) {
	return (code ? INTAKE_ERROR_KEYS[code] : void 0) ?? "intake.err.generic";
}
function setSessionState(sessionId, next) {
	if (!sessionId) return;
	if (next === null) intakeBySession.delete(sessionId);
	else intakeBySession.set(sessionId, next);
	notify(intakeListeners);
}
function failIntake(sessionId, code, error) {
	setSessionState(sessionId, {
		status: "error",
		errorCode: code,
		errorMessage: error
	});
	return {
		ok: false,
		code,
		error
	};
}
function insertReferenceIntoComposer(inputActions, refLine) {
	if (!inputActions || !refLine) return false;
	if (typeof inputActions.insertText === "function") {
		if (typeof inputActions.captureInsertion === "function") {
			const span = inputActions.captureInsertion();
			if (span && inputActions.insertText(refLine, span) !== false) return true;
			return false;
		}
		if (inputActions.insertText.length <= 1) return inputActions.insertText(refLine) !== false;
		return false;
	}
	if (typeof inputActions.setDraft === "function") {
		inputActions.setDraft(refLine);
		return true;
	}
	return false;
}
function importFolderForSession(opts) {
	const ctx = opts?.ctx;
	const sessionId = opts?.sessionId ?? "";
	const workspace = opts?.workspace ?? "";
	const inputActions = opts?.inputActions;
	const t = opts?.t ?? ((k) => k);
	const uiWorkspace = ctx && (typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace);
	const desktopPicker = globalThis.__DSH_DIRECTORY_PICKER__;
	if (!Boolean(desktopPicker && typeof desktopPicker.pick === "function" || uiWorkspace && typeof uiWorkspace.pickDirectory === "function")) return Promise.resolve(failIntake(sessionId, "no-picker", tr(t, "intake.err.noPicker")));
	if (!workspace || workspace.trim() === "") return Promise.resolve(failIntake(sessionId, "no-workspace", tr(t, "settings.noWorkspace")));
	if (isDshDefaultWorkspacePath(workspace)) return Promise.resolve(failIntake(sessionId, "dsh-default-workspace", tr(t, "intake.err.defaultWorkspace")));
	const curState = sessionId ? intakeBySession.get(sessionId) : void 0;
	if (curState && (curState.status === "picking" || curState.status === "importing")) return Promise.resolve({
		ok: false,
		busy: true
	});
	const pickKey = sessionId || "__global__";
	let action = pickActionsBySession.get(pickKey);
	if (!action) {
		action = createLatestAction();
		pickActionsBySession.set(pickKey, action);
	}
	const runGen = hostDefaultGeneration.value;
	const timeoutMs = resolvePickerTimeoutMs(opts?.pickTimeoutMs);
	setSessionState(sessionId, { status: "picking" });
	return action.run(() => pickDirectoryFromHost(ctx), { timeoutMs }).then((pickRes) => {
		if (pickRes.stale || runGen !== hostDefaultGeneration.value) return {
			ok: false,
			cancelled: true
		};
		const picked = pickRes.value;
		if (!picked || typeof picked !== "string" || picked.trim() === "") {
			setSessionState(sessionId, null);
			return {
				ok: false,
				cancelled: true
			};
		}
		setSessionState(sessionId, { status: "importing" });
		if (typeof fetch !== "function") return failIntake(sessionId, "no-fetch", "fetch is unavailable");
		return action.run((ctrl) => fetch("bizsim/intake/import", {
			method: "POST",
			cache: "no-store",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				workspace,
				sourcePath: picked.trim()
			})
		}).then(async (response) => {
			try {
				const data = await response.json();
				return {
					ok: response.ok,
					status: response.status,
					data
				};
			} catch {
				return {
					ok: false,
					status: response.status,
					data: {
						error: `HTTP ${response.status}`,
						code: "http-error"
					}
				};
			}
		}).then((res) => {
			if (!ctrl.isCurrent() || runGen !== hostDefaultGeneration.value) return {
				ok: false,
				cancelled: true
			};
			if (!res.ok) return failIntake(sessionId, res.data.code || "ingest-failed", res.data.error || `HTTP ${res.status}`);
			const data = res.data;
			setSessionState(sessionId, {
				status: "ready",
				result: data
			});
			const manifestRel = typeof data.manifestRel === "string" ? data.manifestRel : "";
			if (manifestRel && inputActions && ctrl.isCurrent()) {
				const refLine = `${tr(t, "intake.importRefPrefix")} ${manifestRel}\n`;
				insertReferenceIntoComposer(inputActions, refLine);
			}
			return {
				ok: true,
				result: data
			};
		}), { timeoutMs: 0 }).then((importRes) => importRes.stale ? {
			ok: false,
			cancelled: true
		} : importRes.value ?? {
			ok: false,
			cancelled: true
		});
	}).catch((err) => {
		if (runGen !== hostDefaultGeneration.value) return {
			ok: false,
			cancelled: true
		};
		const kind = classifyPickerError(err);
		const code = kind === "no-picker" ? "no-picker" : kind === "timeout" ? "picker-timeout" : "network";
		const msg = kind === "no-picker" ? tr(t, "intake.err.noPicker") : kind === "timeout" ? tr(t, "intake.err.pickerTimeout") : err instanceof Error ? err.message : String(err);
		return failIntake(sessionId, code, msg);
	});
}
function canShowBlankIntake(opts) {
	const propSession = opts.propSession;
	const hookSession = opts.hookSession;
	if (!(propSession?.blank === true || hookSession?.blank === true)) return false;
	const wd = hookSession?.projectionValues?.workingDirectory ?? propSession?.projectionValues?.workingDirectory ?? (typeof opts.hookWorkingDir === "string" ? opts.hookWorkingDir : "");
	const readonlyLocked = Boolean(opts.composerBlock && opts.t && opts.composerBlock.reason === tr(opts.t, "viewer.composerBlocked"));
	return sessionCapabilities(deriveSessionMode({
		session: { blank: true },
		isViewed: isViewSession(opts.sid),
		workingDirectory: wd,
		cwd: opts.cwd,
		projection: opts.view?.data ?? null,
		readonly: readonlyLocked
	})).showIntakeStrip;
}
function usePresetViewSubscriptions() {
	const [, setTick] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		const bumpTick = () => {
			setTick((v) => v + 1);
		};
		const unsubPreset = subscribeHostDefaultPreset(bumpTick);
		const unsubView = subscribeViewSessions(bumpTick);
		return () => {
			unsubPreset();
			unsubView();
		};
	}, []);
}
function resolveLeadAgentPreset(opts) {
	const preset = opts.hookSession?.projectionValues?.agentPreset ?? opts.propSession?.projectionValues?.agentPreset ?? (typeof opts.hookPreset === "string" && opts.hookPreset ? opts.hookPreset : void 0);
	if (typeof preset === "string" && preset) return preset === "lead";
	if (opts.hostDefaultPreset !== void 0) return opts.hostDefaultPreset === "lead";
	return readHostDefaultPreset(opts.remote ?? (typeof opts.resolveRemote === "function" ? opts.resolveRemote() : null)) === "lead";
}
function useSessionBlankMeta(props) {
	const sid = props.sessionId || props.session?.sessionId || props.session?.id || "";
	const hookSession = typeof props.useSessions === "function" ? props.useSessions((state) => sid && state.byId ? state.byId[sid] ?? null : null) : null;
	const hookPreset = typeof props.useProjection === "function" ? props.useProjection("agentPreset") : void 0;
	const hookWorkingDir = typeof props.useProjection === "function" ? props.useProjection("workingDirectory") : void 0;
	const cwd = hookSession?.cwd || props.session?.cwd || props.cwd || "";
	return {
		sid,
		hookSession,
		hookPreset,
		hookWorkingDir,
		cwd,
		view: useProjection(cwdKey({
			sessionId: sid,
			cwd
		}, cwd))
	};
}
function ImportFolderEntry(props) {
	const t = props.t ?? ((k) => k);
	usePresetViewSubscriptions();
	const { sid, hookSession, hookPreset, hookWorkingDir, cwd, view } = useSessionBlankMeta(props);
	const intake = useIntakeState(sid);
	if (!canShowBlankIntake({
		sid,
		propSession: props.session,
		hookSession,
		hookWorkingDir,
		cwd,
		view,
		t
	}) || isQuickstartGuideActive(sid)) return null;
	const hasExplicitHost = props.hostDefaultPreset !== void 0 || Boolean(props.remote) || typeof props.resolveRemote === "function";
	const preset = hookSession?.projectionValues?.agentPreset ?? props.session?.projectionValues?.agentPreset ?? (typeof hookPreset === "string" && hookPreset ? hookPreset : void 0);
	if (typeof preset === "string" && preset || hasExplicitHost) {
		if (!resolveLeadAgentPreset({
			hookSession,
			propSession: props.session,
			hookPreset,
			...props
		})) return null;
	}
	if (typeof props.onImportFolder !== "function") return null;
	const isPicking = intake?.status === "picking";
	const busy = isPicking || intake?.status === "importing";
	const onImportFolder = props.onImportFolder;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshButton, {
		variant: "ghost",
		size: "sm",
		className: "bsim-toolbar-entry",
		disabled: busy,
		title: tr(t, "intake.importFolder"),
		"aria-label": tr(t, "intake.importFolder"),
		onClick: () => {
			if (busy) return;
			onImportFolder({
				sessionId: sid,
				workspace: cwd,
				inputActions: props.inputActions
			});
		},
		children: [dshIcon("IconFolderOpenOutlineRegular", { size: 14 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, isPicking ? "cases.picking" : busy ? "intake.importing" : "intake.importFolderShort") })]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/helpers.tsx
function RunSetState(props) {
	const renderPath = (value) => hasDshPrimitives() ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshPathLabel, {
		path: value,
		className: "bsim-path"
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
		className: "bsim-path",
		children: value
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(props.t, "brief.runSet") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
		tr(props.t, "brief.runSetHint"),
		props.runSet ? renderPath(props.runSet) : null,
		props.workspace ? renderPath(props.workspace) : null
	] })] });
}
function renderCaseGuardState(opts) {
	const { t, status } = opts;
	if (status === "no-workspace") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, { children: tr(t, "brief.noWorkspace") });
	if (status === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Skeleton, {});
	if (status === "run-set") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunSetState, {
		t,
		workspace: opts.workspace,
		runSet: opts.cwd
	});
	if (status === "no-case") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.noCase") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.noCaseHint") })] });
	if (status === "error") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, {
		error: true,
		children: tr(t, "brief.error")
	});
	if (status === "legacy") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.legacy") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FinalLink, {
		cwd: opts.cwd,
		sessionId: opts.sessionId,
		runPath: opts.runPath,
		finalExists: opts.finalExists,
		openDocument: opts.openDocument,
		label: tr(t, "brief.final")
	})] });
	return null;
}
/**
* Blank-session Hero occupant rendering the BizSim mark and bilingual headline/badge.
*/
function BizSimHeroMark(props) {
	const t = props.t;
	const size = props.size ?? 34;
	const trackedLead = useHeroLeadActive();
	useViewHeroSync({
		useState: react.useState,
		useEffect: react.useEffect
	}, props.sessions, subscribeViewSessions);
	let showSubtitle = true;
	if (props.showSubtitle !== void 0) showSubtitle = props.showSubtitle;
	else if (isActiveReadonlyHeroViewer({
		sessionId: props.sessionId,
		sessions: props.sessions
	}, isViewSession)) showSubtitle = false;
	else if (typeof props.preset === "string" && props.preset) showSubtitle = props.preset === "lead";
	else if (props.trackPreset) showSubtitle = trackedLead === true;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		"data-bizsim-hero-mark": "",
		style: { display: "contents" },
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "bsim-hero-brand-stack",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "bsim-hero-brand-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "bsim-hero-brand-icon",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size })
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "bsim-hero-brand-title-group",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "hero.headline") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "bsim-hero-brand-badge",
						children: tr(t, "hero.badge")
					})]
				})]
			}), showSubtitle ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "bsim-hero-brand-subtitle",
				children: tr(t, "hero.subtitle")
			}) : null]
		})
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/cases/case-card.tsx
function CasesNavIcon(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: props?.size ?? 16 });
}
function CaseCard(props) {
	const { t, row, workspace, busy } = props;
	const phase = row.phase ? tr(t, `phase.${row.phase}`, row.phase) : "—";
	const updated = relativeTime(row.updatedAt, localeOf(props)) ?? text(row.updatedAt, "—");
	const cls = `bsim-case${props.selected ? " bsim-case--selected" : ""}`;
	const onSelect = props.onSelect;
	const select = typeof onSelect === "function" ? () => {
		onSelect(row.path);
	} : void 0;
	const handleKeyDown = select ? (event) => {
		if (event.target !== event.currentTarget) return;
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			select();
		}
	} : void 0;
	if (row.error) {
		const errorHint = unreadableRowHint(t, row);
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: cls,
			role: select ? "button" : void 0,
			tabIndex: select ? 0 : void 0,
			"aria-pressed": select ? Boolean(props.selected) : void 0,
			onClick: select,
			onKeyDown: handleKeyDown,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "bsim-case-question-title",
					title: row.error,
					children: errorHint
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-case-head",
					children: [props.showWorkspace ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "bsim-case-ws-pill",
						children: text(workspace.title, text(workspace.workspaceId, ""))
					}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "bsim-case-slug",
						children: text(row.slug, "—")
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-case-meta",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
						tone: "warn",
						children: tr(t, "cases.unreadable")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						type: "button",
						disabled: true,
						variant: "ghost",
						size: "sm",
						className: "bsim-ml-auto",
						children: tr(t, "cases.open")
					})]
				})
			]
		});
	}
	const recLabel = row.recommendation ? tr(t, `recommendation.${row.recommendation}`, row.recommendation) : null;
	const liveness = props.sessionLiveness ?? (row.session === "linked" ? "live" : "unlinked");
	const abnormalKey = liveness === "stale" ? "cases.sessionStale" : liveness === "unlinked" ? "cases.unlinked" : null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: cls,
		role: select ? "button" : void 0,
		tabIndex: select ? 0 : void 0,
		"aria-pressed": select ? Boolean(props.selected) : void 0,
		onClick: select,
		onKeyDown: handleKeyDown,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-case-row",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-case-main",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "bsim-case-question-title",
					title: text(row.slug, "") || void 0,
					children: caseQuestion(t, row.question)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-case-meta",
					children: [
						recLabel ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: toneForRecommendation(row.recommendation),
							children: recLabel
						}) : null,
						row.pending === "blocked" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "warn",
							children: tr(t, "cases.blocked")
						}) : row.pending === "human_review" || !row.pending && rowNeedsHuman(row) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "warn",
							children: tr(t, "cases.humanReview")
						}) : row.pending ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "warn",
							children: tr(t, "cases.pending")
						}) : null,
						props.current ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "success",
							children: tr(t, "cases.current")
						}) : null,
						abnormalKey ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "warn",
							children: tr(t, abnormalKey)
						}) : null,
						props.showWorkspace ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-case-ws-pill",
							children: text(workspace.title, text(workspace.workspaceId, ""))
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: phase }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
							className: "bsim-time",
							dateTime: text(row.updatedAt, ""),
							title: text(row.updatedAt, ""),
							children: updated
						})
					]
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				type: "button",
				disabled: Boolean(busy || props.disableOpen),
				variant: "primary",
				size: "sm",
				className: "bsim-ml-auto",
				onClick: (event) => {
					event?.stopPropagation?.();
					props.open();
				},
				children: busy ? tr(t, "cases.opening") : tr(t, "cases.open")
			})]
		})
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/cases/cases.tsx
function unreadableDetailBody(t, row) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, {
		error: true,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: unreadableRowHint(t, row) }), row?.error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-note bsim-note--muted",
			style: { marginTop: 6 },
			children: row.error
		}) : null]
	});
}
function CaseDetailPane(props) {
	const { t, selected } = props;
	const rowError = selected.row.error ?? "";
	const key = !rowError ? selected.row.path : null;
	const view = useProjection(key);
	const docSessionId = selected.row.sessionId || props.sessionId || null;
	const openWithDoc = props.openWithDoc;
	const propOpenDoc = props.openDocument;
	const openDetailDocument = typeof openWithDoc === "function" ? (_sid, _rpath, rel) => {
		openWithDoc(rel);
		return true;
	} : typeof propOpenDoc === "function" ? (sid, rpath, rel) => propOpenDoc(sid, rpath, rel) : void 0;
	const p = view.data;
	const state = projectionState(view);
	let body;
	if (rowError) body = unreadableDetailBody(t, selected.row);
	else if (view.loading && !p) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Skeleton, {});
	else if (state.kind === "run-set") body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunSetState, {
		t,
		workspace: state.workspace,
		runSet: selected.row.path
	});
	else if (state.kind === "no-case") body = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.noCase") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.noCaseHint") })] });
	else if (!p) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, {
		error: true,
		children: tr(t, "brief.error")
	});
	else if (p.legacy) body = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.legacy") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FinalLink, {
		cwd: selected.row.path,
		sessionId: docSessionId,
		preferRunHref: true,
		runPath: p.run?.path ?? selected.row.path,
		finalExists: p.final?.exists === true,
		openDocument: openDetailDocument,
		label: tr(t, "brief.final")
	})] });
	else {
		const previewProps = {
			t,
			p,
			cwd: selected.row.path,
			sessionId: docSessionId,
			preferRunHref: true,
			readonly: true,
			openDocument: openDetailDocument
		};
		if (p.readiness?.state === "not_ready") body = props.renderBriefNotReady ? props.renderBriefNotReady(previewProps) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, { children: tr(t, "brief.notReady") });
		else body = props.renderBriefDocument ? props.renderBriefDocument(previewProps) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, { children: caseQuestion(t, selected.row.question) });
	}
	const detailTitle = rowError ? text(selected.row.slug, tr(t, "cases.unreadable")) : caseQuestion(t, selected.row.question);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
		className: "bsim-cases-detail",
		"aria-label": selected.row.slug || tr(t, "brief.title"),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-cases-detail-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						minWidth: 0,
						flex: "1 1 200px",
						overflowWrap: "anywhere"
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-case-question-title",
						style: { marginBottom: 4 },
						title: text(selected.row.slug, "") || void 0,
						children: detailTitle
					}), props.showWorkspace ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 6,
							flexWrap: "wrap"
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-case-ws-pill",
							children: text(selected.workspace.title, text(selected.workspace.workspaceId, ""))
						})
					}) : null]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						gap: 6,
						flexShrink: 0
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						type: "button",
						variant: "primary",
						size: "sm",
						disabled: Boolean(selected.row.error) || props.busy || props.disableOpen,
						onClick: props.open,
						children: props.busy ? tr(t, "cases.opening") : tr(t, "cases.open")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						type: "button",
						variant: "ghost",
						size: "sm",
						onClick: props.close,
						children: tr(t, "cases.closePreview")
					})]
				})]
			}),
			props.openError ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-state bsim-state--error bsim-cases-detail-error",
				role: "alert",
				style: { marginBottom: 10 },
				children: `${tr(t, "cases.openFailed")}: ${props.openError}`
			}) : null,
			body
		]
	});
}
function filterItems(items, filter, query) {
	const q = query.trim().toLowerCase();
	return items.filter((item) => {
		const hasRowError = Boolean(item.row.error);
		if (filter === "needsYou" && (hasRowError || !rowNeedsHuman(item.row))) return false;
		if (filter === "active" && (hasRowError || isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false;
		if (filter === "closed" && (hasRowError || !isClosedCaseRow(item.row))) return false;
		if (!q) return true;
		return [
			item.workspace.title,
			item.workspace.workspaceId,
			item.row.slug,
			item.row.question
		].join(" ").toLowerCase().includes(q);
	});
}
function resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, busy, props) {
	return {
		action: hasCustomWorkspace ? props.onNewSimulation ?? props.onUseDefaultWorkspace ?? null : props.onUseDefaultWorkspace ?? props.onNewSimulation ?? null,
		label: busy ? tr(t, "settings.switchingWorkspace") : !hasCustomWorkspace && defaultWsName && defaultWsName !== "default-bsim-workspace" ? fill(tr(t, "settings.useDefaultBsimWorkspace"), { name: defaultWsName }) : tr(t, "cases.startFirst")
	};
}
function Cases(props) {
	const t = props.t ?? ((key) => key);
	const resolvedSessionId = props.useSessions ? props.useSessions((state) => {
		const byId = state.byId ?? {};
		if (props.sessionId && byId[props.sessionId]) return props.sessionId;
		for (const [k, candidate] of Object.entries(byId)) if (candidate?.retainedBy && (candidate.retainedBy.mainView ?? 0) > 0) return candidate.id || k;
		return props.sessionId;
	}) : props.sessionId;
	const currentCwd = props.useSessions ? props.useSessions((state) => {
		return (state.byId && resolvedSessionId ? state.byId[resolvedSessionId] : void 0)?.cwd;
	}) : void 0;
	const fallbackSessionId = props.useSessions ? props.useSessions((state) => {
		const byId = state.byId ?? {};
		const keys = Object.keys(byId);
		return keys[0] ? byId[keys[0]]?.id || keys[0] : void 0;
	}) : void 0;
	const hookSessionSnapshot = props.useSessions ? props.useSessions((state) => state) : null;
	const sessionsList = props.sessions?.list ?? null;
	const [, setSessionTick] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		if (!sessionsList || typeof sessionsList.subscribe !== "function") return void 0;
		return sessionsList.subscribe(() => {
			setSessionTick((v) => v + 1);
		});
	}, [sessionsList]);
	const sessionSnapshot = (sessionsList && typeof sessionsList.getSnapshot === "function" ? sessionsList.getSnapshot() : null) ?? hookSessionSnapshot;
	const [refresh, setRefresh] = (0, react.useState)(0);
	const [filter, setFilter] = (0, react.useState)("all");
	const [search, setSearch] = (0, react.useState)("");
	const [selectedPath, setSelectedPath] = (0, react.useState)(null);
	const hasHostOverlay = () => typeof document !== "undefined" && "querySelector" in document && Boolean(document.querySelector("[data-shortcut-modal], [role=\"dialog\"], [role=\"menu\"], [role=\"listbox\"]"));
	(0, react.useEffect)(() => {
		if (!selectedPath || typeof document === "undefined" || typeof document.addEventListener !== "function") return void 0;
		const onKey = (event) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (hasHostOverlay()) return;
			setSelectedPath(null);
		};
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("keydown", onKey);
		};
	}, [selectedPath]);
	const loaded = useCases(props.workspaces, refresh, resolvedSessionId);
	const view = loaded.view;
	const joined = joinCases(loaded.items, view.rows, loaded.paths);
	const filtered = filterItems(joined.cases, filter, search);
	const selectedItem = selectedPath ? filtered.find((item) => normalizePath(item.row.path) === normalizePath(selectedPath)) ?? null : null;
	const snapshot = loaded.snapshot;
	const workspaceError = snapshot?.error ? typeof snapshot.error === "string" ? snapshot.error : text(snapshot.error.message, "") : null;
	const workspacePending = !snapshot || snapshot.phase !== "ready";
	(0, react.useEffect)(() => {
		if (selectedPath && !workspacePending && !view.loading && !selectedItem) setSelectedPath(null);
	}, [
		selectedPath,
		workspacePending,
		view.loading,
		selectedItem
	]);
	const [opening, setOpening] = (0, react.useState)({
		id: null,
		error: null
	});
	const [picking, setPicking] = (0, react.useState)({
		busy: false,
		error: null,
		canceled: false,
		workspace: null
	});
	const [switchingDefault, setSwitchingDefault] = (0, react.useState)({
		busy: false,
		error: null
	});
	const hasCustomWorkspace = loaded.items.some((w) => Boolean(w.path && !isDshDefaultWorkspacePath(w.path)));
	const hasAbnormalEmptyRow = asList(view.rows).some((r) => Boolean(r.error || r.legacyRun));
	const defaultWsName = useDefaultWorkspaceName(!workspacePending && !view.loading && !view.error && joined.cases.length === 0 && !hasCustomWorkspace && typeof props.onUseDefaultWorkspace === "function");
	const pickActionRef = (0, react.useRef)(null);
	pickActionRef.current ??= createLatestAction();
	const mountedRef = (0, react.useRef)(true);
	(0, react.useEffect)(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			pickActionRef.current?.cancel();
		};
	}, []);
	const retry = () => {
		setRefresh((prev) => prev + 1);
	};
	const retryButton = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		style: { marginTop: 6 },
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
			type: "button",
			variant: "ghost",
			size: "sm",
			onClick: retry,
			children: tr(t, "cases.refresh")
		})
	});
	const openSeqRef = (0, react.useRef)(0);
	const openSelected = (workspaceId, runPath, options) => {
		if (typeof props.openCase !== "function") {
			setOpening({
				id: null,
				error: tr(t, "cases.noService")
			});
			return;
		}
		const seq = ++openSeqRef.current;
		setOpening({
			id: runPath || workspaceId,
			error: null
		});
		props.openCase(workspaceId, runPath, options).then(() => {
			if (!mountedRef.current || openSeqRef.current !== seq) return;
			setOpening({
				id: null,
				error: null
			});
		}).catch((err) => {
			if (!mountedRef.current || openSeqRef.current !== seq) return;
			setOpening({
				id: null,
				error: err instanceof Error ? err.message : String(err)
			});
		});
	};
	const count = joined.cases.length;
	const newAction = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
		variant: "primary",
		size: "sm",
		onClick: () => {
			const start = typeof props.onNewSimulation === "function" ? props.onNewSimulation : null;
			if (!start) return;
			Promise.resolve(start()).catch((err) => {
				setOpening({
					id: null,
					error: err instanceof Error ? err.message : String(err)
				});
			});
		},
		children: tr(t, "cases.newSession")
	});
	const renderHeadBar = (showNewAction) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-cases-head",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: {
				display: "flex",
				alignItems: "baseline",
				gap: 10
			},
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", { children: tr(t, "cases.title") }), count ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "bsim-note",
				style: { margin: 0 },
				children: tr(t, "cases.found").replace("{n}", String(count))
			}) : null]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: {
				display: "flex",
				gap: 8,
				alignItems: "center"
			},
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				type: "button",
				variant: "ghost",
				size: "sm",
				onClick: retry,
				children: tr(t, "cases.refresh")
			}), showNewAction ? newAction : null]
		})]
	});
	const headBar = renderHeadBar(count > 0);
	const wrapMaster = (content, showNewAction = true) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
		className: "bsim-cases-page",
		"aria-label": tr(t, "cases.title"),
		onKeyDown: (event) => {
			if (event.key === "Escape" && !event.defaultPrevented && !hasHostOverlay() && selectedPath) setSelectedPath(null);
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-cases-master",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-cases-inner",
				children: [renderHeadBar(showNewAction), content]
			})
		})
	});
	if (!props.workspaces) return wrapMaster(/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, {
		error: true,
		children: tr(t, "cases.noService")
	}));
	if (workspaceError) return wrapMaster(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, {
		error: true,
		children: [tr(t, "cases.error"), retryButton]
	}) }));
	if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Skeleton, {}), false);
	if (view.error && joined.cases.length === 0) return wrapMaster(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, {
		error: true,
		children: [tr(t, "cases.error"), retryButton]
	}) }), false);
	if (joined.cases.length === 0) {
		const emptyPrimary = resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, switchingDefault.busy, props);
		const primaryStart = emptyPrimary.action;
		const pickFn = props.pickProject;
		return wrapMaster(/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, { children: tr(t, "cases.empty") }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "bsim-note",
				children: tr(t, "cases.entryHint")
			}),
			primaryStart ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					marginTop: 10,
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					type: "button",
					variant: "primary",
					size: "sm",
					disabled: switchingDefault.busy,
					onClick: () => {
						if (switchingDefault.busy) return;
						setSwitchingDefault({
							busy: true,
							error: null
						});
						Promise.resolve().then(() => primaryStart()).then(() => {
							setSwitchingDefault({
								busy: false,
								error: null
							});
							retry();
						}).catch((err) => {
							setSwitchingDefault({
								busy: false,
								error: err instanceof Error ? err.message : String(err)
							});
						});
					},
					children: emptyPrimary.label
				})
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
				className: "bsim-cases-advanced",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: tr(t, "cases.advancedToggle") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "bsim-note",
						style: { marginTop: 6 },
						children: tr(t, "cases.pickHint")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							marginTop: 6,
							display: "flex",
							gap: 8,
							flexWrap: "wrap"
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
							type: "button",
							variant: primaryStart ? "outline" : "primary",
							size: "sm",
							disabled: picking.busy || typeof pickFn !== "function",
							onClick: () => {
								if (picking.busy || typeof pickFn !== "function") return;
								const timeoutMs = resolvePickerTimeoutMs(props.pickTimeoutMs);
								setPicking((prev) => ({
									busy: true,
									error: null,
									canceled: false,
									workspace: prev.workspace
								}));
								pickActionRef.current?.run(() => pickFn(), { timeoutMs }).then((res) => {
									if (!mountedRef.current || res.stale) return;
									const picked = res.value ?? null;
									setPicking((prev) => ({
										busy: false,
										error: null,
										canceled: picked === null,
										workspace: picked || prev.workspace
									}));
									if (picked) retry();
								}).catch((err) => {
									if (!mountedRef.current) return;
									const kind = classifyPickerError(err);
									const msg = kind === "no-picker" ? tr(t, "cases.pickUnavailable") : kind === "timeout" ? tr(t, "cases.pickTimeout") : err instanceof Error ? err.message : String(err);
									setPicking((prev) => ({
										busy: false,
										error: msg,
										canceled: false,
										workspace: prev.workspace
									}));
								});
							},
							children: picking.busy ? tr(t, "cases.picking") : tr(t, "cases.pickProject")
						})
					})
				]
			}),
			switchingDefault.error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "bsim-state bsim-state--error",
				children: `${tr(t, "settings.switchFailed")}: ${switchingDefault.error}`
			}) : null,
			picking.canceled ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "bsim-note",
				children: tr(t, "cases.pickCanceled")
			}) : null,
			picking.error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "bsim-state bsim-state--error",
				children: `${tr(t, "cases.pickFailed")}: ${picking.error}`
			}) : null,
			joined.notRun && hasAbnormalEmptyRow ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "bsim-note",
				children: `${tr(t, "cases.notRun")}: ${joined.notRun}`
			}) : null
		] }), false);
	}
	const hostBound = view.currentRun !== void 0;
	let boundRun = hostBound ? view.currentRun : currentCwd;
	if (!hostBound) {
		for (const c of joined.cases) if (resolvedSessionId && c.row.sessionId === resolvedSessionId) {
			boundRun = c.row.path;
			break;
		}
	}
	const groups = groupCases(filtered, boundRun);
	const openItem = (item, openDoc) => {
		if (item.row.error) return;
		openSelected(item.workspace.workspaceId ?? item.workspace.id ?? "", item.row.path, {
			view: true,
			workspacePath: item.workspace.path,
			sessionId: item.row.sessionId || void 0,
			openDoc
		});
	};
	const anyOpening = opening.id !== null;
	const showWorkspace = joined.workspaceCount > 1;
	const renderGroup = (key, label, groupItems) => {
		if (!groupItems.length) return null;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
			title: label,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-list",
				children: groupItems.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CaseCard, {
					t,
					locale: props.locale,
					workspace: item.workspace,
					row: item.row,
					showWorkspace,
					sessionLiveness: sessionLivenessOf(item.row, sessionSnapshot, snapshot),
					selected: Boolean(selectedItem && normalizePath(item.row.path) === normalizePath(selectedItem.row.path)),
					current: Boolean(boundRun) && normalizePath(item.row.path) === normalizePath(boundRun),
					busy: opening.id === item.row.path,
					disableOpen: anyOpening && opening.id !== item.row.path,
					onSelect: (nextPath) => {
						setSelectedPath(nextPath);
					},
					open: () => {
						openItem(item);
					}
				}, item.row.path))
			})
		}, key);
	};
	const filters = [
		["all", "cases.filterAll"],
		["needsYou", "cases.filterAttention"],
		["active", "cases.filterActive"],
		["closed", "cases.filterClosed"]
	];
	const useNativeInput = hasDshPrimitives() || Boolean(PRIMITIVES && isHostPrimitive(PRIMITIVES.Input));
	const handleSearchChange = (event) => {
		setSearch(event.target.value);
	};
	const masterContent = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-cases-master",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-cases-inner",
			children: [
				headBar,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-filter-row",
					role: "group",
					"aria-label": tr(t, "cases.title"),
					children: filters.map(([fKey, fLabel]) => {
						const active = filter === fKey;
						return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							"aria-pressed": active,
							className: `bsim-filter-pill${active ? " bsim-filter-pill--active" : ""}`,
							onClick: () => {
								setFilter(fKey);
							},
							children: tr(t, fLabel)
						}, fKey);
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-search-row",
					children: useNativeInput ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshInput, {
						type: "search",
						"aria-label": tr(t, "cases.searchPlaceholder"),
						placeholder: tr(t, "cases.searchPlaceholder"),
						value: search,
						onChange: handleSearchChange
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						className: "bsim-input",
						type: "search",
						"aria-label": tr(t, "cases.searchPlaceholder"),
						placeholder: tr(t, "cases.searchPlaceholder"),
						value: search,
						onChange: handleSearchChange
					})
				}),
				view.error ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-state bsim-state--error",
					style: { marginBottom: 10 },
					children: [tr(t, "cases.error"), retryButton]
				}) : null,
				opening.error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-state bsim-state--error",
					style: { marginBottom: 10 },
					children: `${tr(t, "cases.openFailed")}: ${opening.error}`
				}) : null,
				joined.notRun ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "bsim-note",
					children: `${tr(t, "cases.notRun")}: ${joined.notRun}`
				}) : null,
				filtered.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, { children: tr(t, "cases.noMatches") }) : null,
				renderGroup("needsYou", tr(t, "cases.needsYou"), groups.needsYou),
				renderGroup("active", tr(t, "cases.active"), groups.active),
				renderGroup("closed", tr(t, "cases.closed"), groups.closed),
				renderGroup("unreadable", tr(t, "cases.unreadableGroup"), groups.unreadable)
			]
		})
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: `bsim-cases-page${selectedItem ? " bsim-cases-page--detail" : ""}`,
		"aria-label": tr(t, "cases.title"),
		onKeyDown: (event) => {
			if (event.key === "Escape" && !event.defaultPrevented && !hasHostOverlay() && selectedItem) setSelectedPath(null);
		},
		children: [masterContent, selectedItem ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CaseDetailPane, {
			t,
			selected: selectedItem,
			showWorkspace,
			sessionId: selectedItem.row.sessionId || resolvedSessionId || fallbackSessionId || null,
			openDocument: props.openDocument,
			openWithDoc: typeof props.openCase === "function" ? (rel) => {
				openItem(selectedItem, rel);
			} : void 0,
			openError: opening.error,
			busy: opening.id === selectedItem.row.path,
			disableOpen: anyOpening && opening.id !== selectedItem.row.path,
			open: () => {
				openItem(selectedItem);
			},
			close: () => {
				setSelectedPath(null);
			},
			renderBriefDocument: props.renderBriefDocument,
			renderBriefNotReady: props.renderBriefNotReady
		}) : null]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/actions.ts
let openGeneration = 0;
const activeAutoOpenCleanups = [];
const pendingAutoOpenBySidebar = /* @__PURE__ */ new WeakMap();
onStoreReset(() => {
	openGeneration += 1;
	activeAutoOpenCleanups.splice(0).forEach((fn) => {
		fn();
	});
});
function readHttpError(response) {
	return response.json().catch(() => null).then((body) => {
		const errMsg = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : `HTTP ${response.status}`;
		throw new Error(errMsg);
	});
}
function liveLinkedSessionId(sessions, listed, options) {
	const linkedId = options?.view && typeof options.sessionId === "string" ? options.sessionId : "";
	if (!linkedId || !sessions?.list || typeof sessions.list.getSnapshot !== "function") return "";
	return isLinkedSessionLive(sessions.list.getSnapshot(), listed, linkedId) ? linkedId : "";
}
const AUTO_OPEN_DELAYS_MS = [
	20,
	50,
	100,
	200,
	400,
	800
];
function triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, openDoc) {
	if (!sidebarRight || typeof sidebarRight.openTab !== "function") return;
	const previous = pendingAutoOpenBySidebar.get(sidebarRight);
	if (typeof previous === "function") previous();
	if (hasAutoOpenedSession(sessionId) && !openDoc) return;
	const mounted = sidebarRight.mounted;
	const st = {
		dispose: null,
		timer: null,
		attemptIndex: 0,
		cleaned: false
	};
	const cleanup = () => {
		if (st.cleaned) return;
		st.cleaned = true;
		const idx = activeAutoOpenCleanups.indexOf(cleanup);
		if (idx >= 0) activeAutoOpenCleanups.splice(idx, 1);
		if (pendingAutoOpenBySidebar.get(sidebarRight) === cleanup) pendingAutoOpenBySidebar.delete(sidebarRight);
		if (typeof st.dispose === "function") {
			st.dispose();
			st.dispose = null;
		}
		if (st.timer !== null) {
			clearTimeout(st.timer);
			st.timer = null;
		}
	};
	activeAutoOpenCleanups.push(cleanup);
	pendingAutoOpenBySidebar.set(sidebarRight, cleanup);
	const isMountedForSession = () => !mounted || typeof mounted.getSnapshot !== "function" || mounted.getSnapshot() === sessionId;
	const attempt = () => {
		if (st.cleaned) return;
		if (!isMountedForSession()) {
			if (st.timer !== null) {
				clearTimeout(st.timer);
				st.timer = null;
			}
			return;
		}
		const tabOk = hasAutoOpenedSession(sessionId) || tryAutoOpenCockpitTab(sidebarRight, sessionId);
		const docOk = !openDoc || tabOk && openCaseDocument(sidebarRight, sessionId, runPath, openDoc, { quietUnmounted: st.attemptIndex < AUTO_OPEN_DELAYS_MS.length });
		if (tabOk && docOk) {
			cleanup();
			return;
		}
		if (st.timer === null && st.attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === "function") {
			const delay = AUTO_OPEN_DELAYS_MS[st.attemptIndex];
			st.attemptIndex += 1;
			st.timer = setTimeout(() => {
				st.timer = null;
				attempt();
			}, delay);
		} else if (st.timer === null && st.attemptIndex >= AUTO_OPEN_DELAYS_MS.length) cleanup();
	};
	if (mounted && typeof mounted.subscribe === "function") {
		st.dispose = mounted.subscribe(() => {
			if (!st.cleaned && isMountedForSession()) attempt();
		});
		if (st.cleaned && typeof st.dispose === "function") {
			st.dispose();
			st.dispose = null;
		}
	}
	attempt();
}
function activateCaseSession(ctx, sessionId, runPath, options) {
	const uiWorkspace = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
	if (!uiWorkspace || typeof uiWorkspace.openSession !== "function") throw new Error("uiWorkspace.openSession is unavailable");
	setTabActiveViewer(sessionId);
	uiWorkspace.openSession(sessionId);
	const sidebarRight = ctx.sidebarRight ?? (typeof ctx.get === "function" ? ctx.get("sidebarRight") : void 0);
	if (runPath) triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, options?.openDoc);
	return sessionId;
}
function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
	if (typeof workspaceId === "string" && workspaceId.trim() !== "") return workspaceId;
	if (match && (match.workspaceId || match.id)) return match.workspaceId || match.id || "";
	const items = asList(listed?.items);
	if (workspacePath && items.length > 0) {
		const byPath = items.find((item) => item.path === workspacePath);
		if (byPath && (byPath.workspaceId || byPath.id)) return byPath.workspaceId || byPath.id || "";
	}
	return "";
}
function openCase(ctx, workspaceId, runPath, options) {
	const myGen = ++openGeneration;
	const sessions = ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
	const mode = options?.view ? "view" : "bind";
	const workspaces = ctx.workspaces ?? (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	const listed = workspaces?.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
	const linkedId = liveLinkedSessionId(sessions, listed, options);
	if (linkedId) return Promise.resolve().then(() => {
		if (myGen !== openGeneration) return { superseded: true };
		return activateCaseSession(ctx, linkedId, runPath, options);
	});
	if (!sessions || typeof sessions.create !== "function") return Promise.reject(/* @__PURE__ */ new Error("sessions.create is unavailable"));
	const match = asList(listed?.items).find((item) => item.workspaceId === workspaceId) ?? null;
	const workspacePath = options?.workspacePath || match?.path || void 0;
	const resolvedWorkspaceId = resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath);
	const request = resolvedWorkspaceId ? {
		workspaceId: resolvedWorkspaceId,
		agentPreset: "lead"
	} : workspacePath ? {
		cwd: workspacePath,
		agentPreset: "lead"
	} : { agentPreset: "lead" };
	const createSession = sessions.create.bind(sessions);
	let createdSessionId = null;
	const archiveAbandonedSession = (sid) => {
		if (!sid) return Promise.resolve();
		return syncRetiredSessions(workspaces, [sid]);
	};
	return Promise.resolve().then(() => createSession(request)).then((sessionId) => {
		createdSessionId = sessionId;
		if (myGen !== openGeneration) return archiveAbandonedSession(sessionId).then(() => null);
		if (!runPath) return sessionId;
		const body = {
			sessionId,
			run: runPath,
			mode
		};
		if (mode === "view") {
			const selection = blankWorkspaceMembers(sessions, listed, match, workspacePath, sessionId, runPath, false, getViewSessionsMap(), currentTabViewer());
			body.candidates = selection.candidates;
			if (selection.activeSessions.length > 0) body.activeSessions = selection.activeSessions;
		}
		return postSessionEnter(body).then((response) => {
			if (!response.ok) return archiveAbandonedSession(sessionId).then(() => readHttpError(response));
			if (mode === "view") {
				markViewSession(sessionId, true);
				notifyComposerBlockSyncers();
			}
			return response.json().then((parsed) => {
				const retired = parsed && typeof parsed === "object" && "retired" in parsed ? parsed.retired : void 0;
				return syncRetiredSessions(workspaces, retired).then(() => sessionId);
			}, () => sessionId);
		}, (error) => archiveAbandonedSession(sessionId).then(() => {
			throw error;
		}));
	}).then((sessionId) => {
		if (!sessionId || myGen !== openGeneration) {
			if (createdSessionId && sessionId === createdSessionId && myGen !== openGeneration) {
				markViewSession(createdSessionId, false);
				return archiveAbandonedSession(createdSessionId).then(() => ({ superseded: true }));
			}
			return { superseded: true };
		}
		return activateCaseSession(ctx, sessionId, runPath, options);
	});
}
function chooseProject(ctx) {
	const workspaces = ctx.workspaces ?? (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	return pickDirectoryFromHost(ctx).then((picked) => {
		if (!picked) return null;
		if (!workspaces || typeof workspaces.create !== "function") throw new Error("workspaces.create is unavailable");
		return Promise.resolve(workspaces.create({ path: picked })).then((workspace) => {
			if (!(workspace.workspaceId || workspace.id)) throw new Error("workspace id is unavailable");
			return picked;
		});
	});
}
function activateDefaultBsimWorkspace(ctx) {
	if (typeof fetch !== "function") return Promise.reject(/* @__PURE__ */ new Error("fetch is unavailable"));
	return fetch("bizsim/workspace/default", {
		method: "POST",
		cache: "no-store"
	}).then(async (response) => response.ok ? await response.json() : readHttpError(response)).then((result) => {
		const workspaceId = result.workspaceId || result.id;
		if (!workspaceId) throw new Error("workspace id is unavailable");
		const uiWorkspace = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
		if (uiWorkspace && typeof uiWorkspace.openWorkspace === "function") return Promise.resolve(uiWorkspace.openWorkspace(workspaceId, void 0, { agentPreset: "lead" })).then(() => result);
		const sessions = ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
		if (sessions && typeof sessions.create === "function") return Promise.resolve(sessions.create({
			workspaceId,
			agentPreset: "lead"
		})).then((sessionId) => {
			if (uiWorkspace && typeof uiWorkspace.openSession === "function") uiWorkspace.openSession(sessionId);
			return result;
		});
		return result;
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/cockpit-hub.tsx
const HUB_SECTIONS = [
	"brief",
	"process",
	"settings"
];
function normalizeHubSection(value) {
	const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
	return HUB_SECTIONS.includes(raw) ? raw : "brief";
}
function readNavigation(props, tabInfo) {
	const tabNav = tabInfo?.tab?.navigation ?? null;
	const directNav = props.navigation ?? null;
	const rawSection = (tabNav?.params ?? directNav?.params ?? props.params ?? null)?.section ?? props.section ?? null;
	const revision = tabNav?.revision !== void 0 ? tabNav.revision : directNav?.revision;
	return {
		explicit: Boolean(rawSection),
		section: normalizeHubSection(rawSection),
		revision
	};
}
function CockpitHub(props) {
	const t = props.t;
	const nav = readNavigation(props, typeof props.useTabInfo === "function" ? props.useTabInfo() : null);
	const [section, setSection] = (0, react.useState)(nav.section);
	const cwd = (props.useSessions ? props.useSessions((s) => s.byId && props.sessionId ? s.byId[props.sessionId] : void 0) : void 0)?.cwd;
	const p = useProjection(cwdKey(props, cwd)).data;
	const level = p?.process?.level ? tr(t, `level.${p.process.level}`, p.process.level) : null;
	const caseLabel = p?.run ? caseQuestion(t, p.run.question) : null;
	const readiness = p?.readiness?.state ? {
		label: tr(t, `readiness.${p.readiness.state}`, p.readiness.state),
		tone: toneForReadiness(p.readiness.state)
	} : null;
	(0, react.useEffect)(() => {
		if (nav.explicit || nav.revision !== void 0) setSection(nav.section);
	}, [
		nav.explicit,
		nav.section,
		nav.revision
	]);
	const uid = (0, react.useId)();
	const items = [{
		value: "brief",
		label: tr(t, "hub.brief"),
		id: `${uid}-tab-brief`,
		panelId: `${uid}-panel-brief`
	}, {
		value: "process",
		label: tr(t, "process.title"),
		id: `${uid}-tab-process`,
		panelId: `${uid}-panel-process`
	}];
	const effectiveSection = section === "process" || section === "settings" ? section : "brief";
	const isSecondary = effectiveSection === "settings";
	const secondaryTitle = tr(t, "settings.title");
	const childProps = {
		...props,
		embedded: true
	};
	const { BriefComponent, ProcessComponent, SettingsComponent } = props;
	let activePanel = null;
	if (effectiveSection === "process") activePanel = ProcessComponent ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProcessComponent, { ...childProps }) : null;
	else if (effectiveSection === "settings") activePanel = SettingsComponent ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingsComponent, { ...childProps }) : null;
	else activePanel = BriefComponent ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BriefComponent, { ...childProps }) : null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CockpitShell, {
		kind: "cockpit",
		header: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SurfaceHeader, {
			t,
			title: tr(t, "tab.title"),
			level: [level, caseLabel].filter(Boolean).join(" · ") || null,
			levelTitle: p?.run?.id || void 0,
			readiness,
			asOf: p?.run?.as_of ?? null,
			locale: props.locale
		}),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-hub",
			children: [isSecondary ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-hub-subbar",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					onClick: () => {
						setSection("brief");
					},
					children: tr(t, "hub.backToBrief")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "bsim-hub-subbar-title",
					children: secondaryTitle
				})]
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-segmented",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshSegmentedTabs, {
					items,
					value: effectiveSection,
					onChange: (val) => {
						setSection(normalizeHubSection(val));
					},
					label: tr(t, "tab.title")
				})
			}), isSecondary ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				role: "region",
				"aria-label": secondaryTitle,
				children: activePanel
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				role: "tabpanel",
				id: `${uid}-panel-${effectiveSection}`,
				"aria-labelledby": `${uid}-tab-${effectiveSection}`,
				children: activePanel
			})]
		})
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts
const EN_INTAKE = {
	"hero.subtitle": "Drop a business plan or project folder — I will model the numbers, stress-test assumptions, and draft a decision brief",
	"intake.title": "Executive Intake Desk",
	"intake.singleHint": "Single plan (Word / PDF / PPT / MD / TXT): drop into the box or use + to attach a file",
	"intake.folderHint": "Multiple files together:",
	"intake.importFolder": "Import folder",
	"intake.importFolderShort": "Folder",
	"intake.importing": "Copying and converting files safely…",
	"intake.importReady": "Imported \"{name}\": {converted} readable file(s) converted",
	"intake.importScanned": "{count} scanned image-only PDF(s) need selectable text",
	"intake.importSkipped": "{count} non-narrative file(s) skipped",
	"intake.importClear": "Clear",
	"intake.importRefPrefix": "Imported project folder (safe workspace copy):",
	"intake.cue.docReady": "Material ready — hit send and I will propose 2–3 key decision angles for you",
	"intake.cue.ideaOnly": "No document needed — send your idea and I will ask up to 3 quick questions to structure it",
	"intake.cue.excelWarn": "A standalone Excel sheet lacks business narrative — group it with a plan document via \"Import folder\", or attach Word / PDF / PPT / MD / TXT",
	"intake.cue.defaultWorkspace": "You are in a general space — switch to your dedicated BizSim space to import materials and save cases",
	"intake.switchWorkspace": "Enter BizSim space",
	"intake.switchWorkspaceNamed": "Enter {name} space",
	"intake.action.noDoc": "No doc yet?",
	"intake.action.sample": "Try a sample plan",
	"intake.action.sampleBrief": "View sample brief",
	"intake.v7.uploadTitle": "Import plan folder",
	"intake.v7.uploadDesc": "Pick a multi-file folder; for one PDF / PPT / Word file, drop below or use +",
	"intake.v7.ideaTitle": "Just a business idea",
	"intake.v7.ideaDesc": "3 quick questions to structure your idea",
	"intake.v7.demoTitle": "1-min live demo",
	"intake.v7.demoDesc": "One-click launch of a coffee-chain simulation",
	"intake.hero.casesLink": "Cases ({count}) ↗",
	"intake.hero.pace": "Pace: {pace}",
	"intake.draft.noDoc": "I have an early business idea without a written plan yet. Here is what I want to evaluate: ",
	"intake.draft.sample": "Please simulate this business plan: we plan to open 10 neighborhood specialty coffee stores in East China Tier-2 cities, with 850k CNY CapEx per store, 240 cups/day at 26 CNY ASP, 64% gross margin, and 75k CNY monthly fixed cost per store, targeting payback within 14 months. Decision question: should we roll out all 10 stores now or pilot 3 stores first to validate repeat rate?",
	"intake.err.defaultWorkspace": "Switch to a dedicated BizSim workspace before importing a materials folder.",
	"intake.err.excel": "A standalone Excel spreadsheet cannot serve as a business plan; import a folder containing a plan document instead.",
	"intake.err.legacyOffice": "Legacy .doc / .ppt binary formats are not supported; save as .docx / .pptx or PDF first.",
	"intake.err.scannedPdf": "This PDF is a scanned image without a text layer; export a selectable-text PDF or Word document.",
	"intake.err.noDocs": "No readable business plan documents (.docx, .pdf, .pptx, .md, .txt) were found in that folder.",
	"intake.err.limit": "Folder exceeds the import cap (30 files / 50 MB total); narrow it to core business materials.",
	"intake.err.sensitive": "For workspace containment safety, sensitive system or run directories cannot be imported; choose a project materials folder.",
	"intake.err.generic": "Folder import failed: {detail}",
	"intake.err.noPicker": "Directory picker is unavailable here; drag a single plan file directly into the input box.",
	"intake.err.pickerTimeout": "Directory selection timed out. Please try again; if a system dialog is still open in the background, close or switch to it first.",
	"ambient.readonlyTag": "Historical Case · Read-Only",
	"ambient.readonlyHint": "Open Brief to review the decision brief and process, or start a new simulation.",
	"ambient.startNewSim": "Start new simulation",
	"ambient.openStudio": "Decision Desk",
	"studio.loadError": "Detailed studio data could not be loaded right now; the brief below remains readable.",
	"studio.partialError": "Some studio artifacts failed validation: ",
	"md.code.copy": "Copy code",
	"md.code.copied": "Copied",
	"md.footnotes": "Footnotes",
	"settings.retry": "Retry",
	"studio.status.usable": "Usable",
	"studio.status.conditional": "Conditional",
	"studio.status.missing": "Missing",
	"studio.status.conflicting": "Conflicting",
	"studio.status.stale": "Stale",
	"studio.status.excluded": "Excluded",
	"studio.materiality": "Materiality",
	"studio.materiality.decision_critical": "Decision-critical",
	"studio.materiality.scenario_material": "Scenario-material",
	"studio.materiality.supporting": "Supporting",
	"studio.notComputed": "Not computed",
	"studio.panelTitle": "Independent expert panel",
	"studio.panelSupport": "Support",
	"studio.panelConditional": "Conditional",
	"studio.panelOppose": "Oppose",
	"studio.whatIfTitle": "Sensitivity Sandbox",
	"studio.whatIfReadOnly": "Local read-only · state untouched",
	"studio.whatIfReset": "Reset baseline",
	"studio.whatIfAsk": "Ask in chat",
	"studio.whatIfDraft": "Evaluate how these sensitivity adjustments affect the conclusion (simulation only; does not modify case records): {inputs}. Simulated outputs: {metrics}.",
	"studio.vsBase": "vs base",
	"studio.scenariosTitle": "Scenario matrix",
	"studio.scenarioCol": "Scenario",
	"studio.outputCol": "Outputs",
	"studio.criteriaTitle": "Decision Criteria",
	"studio.backToChat": "Back to chat to decide →",
	"panel.support": "Support",
	"panel.strong_support": "Strong support",
	"panel.conditional": "Conditional",
	"panel.oppose": "Oppose",
	"panel.strong_oppose": "Strong oppose",
	"brief.hitlFocus": "Review countercase and decide",
	"tool.role.analyst": "Analyst",
	"tool.role.critic": "Red-team Critic",
	"tool.role.panelist": "Panelist",
	"tool.role.validator": "Validator",
	"tool.status.running": "Running analysis…",
	"tool.status.done": "Recorded",
	"tool.status.error": "Execution failed",
	"tool.elapsed": "Elapsed",
	"tool.preparing": "Preparing delegation…",
	"tool.openSubagent": "View reasoning",
	"tool.openArtifact": "View output",
	"tool.artifact.verdict": "Read verdict",
	"tool.artifact.basis": "Read basis",
	"tool.artifact.scenarios": "Read scenarios",
	"tool.artifact.assessment": "Read assessment",
	"tool.artifact.panel": "Read panel",
	"tool.artifact.deliverables": "Read brief",
	"tool.artifact.candidates": "Read candidates",
	"tool.artifact.decisions": "Read decisions",
	"tool.artifact.research": "Read research",
	"tool.artifact.frame": "Read framing",
	"view.settledJudgments": "Settled judgments",
	"view.recordedDecisions": "Human decisions",
	"brief.answerInChat": "Return to chat on the left to decide →",
	"studio.metric.calc.revenue.v1": "Revenue",
	"studio.metric.calc.cac.v1": "Customer acquisition cost",
	"studio.metric.calc.ltv.v1": "Customer lifetime value",
	"studio.metric.calc.runway.v1": "Cash runway",
	"studio.metric.calc.human_efficiency.v1": "Revenue per employee",
	"quickstart.title": "BizSim Quickstart",
	"quickstart.bpHint": "Paste or drop your BP anytime",
	"quickstart.dismiss": "Dismiss",
	"quickstart.pill.expansion": "New market expansion",
	"quickstart.pill.pricing": "Pricing & unit economics",
	"quickstart.pill.channel": "Channel shift stress test",
	"quickstart.prompt.expansion": "Please evaluate new market expansion feasibility and cash-burn guardrails for our business plan (paste or attach BP context below).",
	"quickstart.prompt.pricing": "Please test our pricing tiers, CAC payback, LTV/margin sensitivity, and the key assumptions most likely to flip the decision.",
	"quickstart.prompt.channel": "Please stress-test cash runway, channel ramp timing, and kill criteria if we shift acquisition toward partner channels.",
	"docActions.menu": "Actions ▾",
	"docActions.menuTitle": "Document actions menu",
	"docActions.backToBrief": "Brief",
	"docActions.backToBriefTitle": "Back to decision brief",
	"docActions.copyFinal": "Copy",
	"docActions.copyFinalTitle": "Copy one-pager decision brief",
	"docActions.copied": "Copied",
	"docActions.copyFailed": "Failed",
	"docActions.emptyFinal": "No one-pager summary available",
	"hero.headline": "Business Simulation",
	"hero.badge": "BizSim"
};

//#endregion
//#region packages/bizsim-pack/src/client/contract/dictionaries-en.ts
const EN = {
	"tab.title": "BizSim",
	"tab.guide": "Decision Brief",
	"hub.brief": "Brief",
	"hub.settings": "Settings",
	"hub.backToBrief": "← Back to brief",
	"brief.title": "Decision brief",
	"brief.noWorkspace": "No workspace",
	"brief.loading": "Reading the case…",
	"brief.error": "The case is not available right now; try again",
	"brief.noCase": "This session has no case open yet",
	"brief.noCaseHint": "Open one from Cases, or start a new session and paste the BP; its brief appears here",
	"brief.runSet": "This workspace is the runs folder itself, not the project",
	"brief.runSetHint": "Open the parent project directory; the cases live there",
	"brief.degraded": "Some files failed to read; this is a degraded view",
	"brief.legacy": "Legacy case; open the full decision brief directly.",
	"brief.notReady": "The brief is not ready",
	"brief.inProgress": "Simulation in progress",
	"brief.missing": "Missing",
	"brief.unreadable": "The brief file cannot be read",
	"brief.unreadableHint": "The file exists but cannot be parsed; repair assessment/DECISION.json and refresh.",
	"brief.call": "The call",
	"brief.crux": "The crux",
	"brief.ask": "Your decision",
	"brief.final": "Full Decision Brief",
	"brief.updated": "As of",
	"brief.recommended": "Recommended",
	"brief.answer": "Answer in the composer; this surface is read-only",
	"level.quick": "Quick review",
	"level.stress": "Stress test",
	"level.decision": "Decision review",
	"readiness.ready": "Complete",
	"readiness.ready_with_gaps": "Owned gaps",
	"readiness.not_ready": "Not ready",
	"readiness.legacy": "Legacy",
	"recommendation.go": "Go",
	"recommendation.conditional_go": "Conditional go",
	"recommendation.no_go": "No-go",
	"recommendation.insufficient_evidence": "Insufficient evidence",
	"confidence.low": "Low",
	"confidence.medium": "Medium",
	"confidence.high": "High",
	"view.decision": "Decision Desk",
	"view.call": "The call",
	"view.crux": "The crux",
	"view.change": "What would change the answer",
	"view.against": "The case against",
	"view.gaps": "What we don't know",
	"view.instrument": "Scope & uncovered items",
	"view.ask": "Your call",
	"view.evidence": "Evidence",
	"view.answerInComposer": "Answer in the composer; this surface does not answer",
	"view.recorded": "Recorded",
	"view.none": "none",
	"view.recommended": "Recommended",
	"view.owner": "Owner",
	"view.clock": "Clock",
	"view.reversibility": "Reversibility",
	"view.review": "Review",
	"view.trigger": "Reopen trigger",
	"view.condition": "Condition",
	"view.source": "Source",
	"view.variable": "Variable",
	"view.currentValue": "Current",
	"view.threshold": "Threshold",
	"view.effect": "Effect",
	"view.resolve": "Resolve",
	"view.kill": "Kill",
	"view.notProvided": "Not provided",
	"view.route": "Route",
	"reversibility.two_way": "Two-way",
	"reversibility.one_way": "One-way",
	"reversibility.irreversible": "Irreversible",
	"cases.title": "Cases",
	"cases.found": "{n} cases",
	"cases.newSession": "Start simulation",
	"cases.filterAll": "All",
	"cases.filterAttention": "Needs you",
	"cases.filterActive": "Active",
	"cases.filterClosed": "Closed",
	"cases.searchPlaceholder": "Filter cases, questions, or workspaces…",
	"cases.noMatches": "No matching cases",
	"cases.selectHint": "Pick a case on the left for a read-only Brief preview",
	"cases.closePreview": "Close",
	"process.title": "Process",
	"process.guide": "Run process",
	"process.guideDesc": "How this conclusion was produced",
	"process.error": "The process is not available yet",
	"process.phases": "Phases",
	"process.verdicts": "Panel verdicts",
	"process.pev": "PEV",
	"process.hitl": "HITL records",
	"process.checks": "Check history",
	"process.findings": "findings",
	"process.dissent": "Dissent",
	"process.gaps": "Gaps",
	"process.noChecks": "No check records",
	"process.truncated": "Truncated",
	"process.na": "N/A",
	"process.done": "Done",
	"process.current": "Current",
	"process.pending": "Pending",
	"process.skipped": "Skipped",
	"process.blocked": "Blocked",
	"process.scopeSimulated": "Simulated operator",
	"process.scopeHuman": "Human decisions",
	"process.scopeMixed": "Mixed: {o} operator / {u} human",
	"process.scopeUnknown": "Scope not recorded",
	"process.notBoard": "Not a real board decision",
	"brief.retry": "Retry",
	"ask.noRecommendation": "No recommendation given",
	"ask.showAll": "Show all options",
	"ask.showLess": "Show fewer options",
	"cases.guide": "Choose a case",
	"cases.loading": "Reading cases…",
	"cases.error": "The cases are not available yet",
	"cases.empty": "No business simulations yet",
	"cases.entryHint": "Start a new run: new session → paste the BP",
	"cases.startFirst": "Start your first simulation",
	"cases.advancedToggle": "Advanced: choose a local project folder",
	"cases.pickProject": "Choose a local project folder",
	"cases.picking": "Selecting folder…",
	"cases.pickHint": "Pick an existing project folder; the product only creates its own run folder inside it and touches nothing else.",
	"cases.pickFailed": "Could not choose or register the project folder",
	"cases.pickUnavailable": "The native folder picker is unavailable in this browser. Click \"+\" next to Workspaces in the left sidebar to add a project folder.",
	"cases.pickTimeout": "Directory selection timed out. Try again; if the system folder dialog is still open in the background, close or switch to it first.",
	"cases.pickCanceled": "Canceled; nothing was written",
	"cases.notRun": "Other workspaces are not cases",
	"cases.refresh": "Refresh",
	"cases.open": "Open",
	"cases.linked": "Session linked",
	"cases.unreadable": "Case unreadable",
	"cases.unreadableHint": "This case state.json cannot be read; repair it and refresh",
	"cases.unreadableDecisionsHint": "This case decisions/DECISIONS.md cannot be read; repair it and refresh",
	"cases.unlinked": "Session not linked",
	"cases.sessionStale": "Session stale",
	"viewer.composerBlocked": "Read-only historical case review; use the review bar above to resume pending decisions or start a new simulation.",
	"viewer.resumePendingInChat": "Continue in new session",
	"viewer.resumePendingDraft": "Continue the pending HITL decision ({hitlType}) for case {caseName} ({runPath}): {question}",
	"ambient.readonlyPendingHint": "This case has a pending decision from an ended session; click Continue in new session to resume.",
	"cases.opening": "Opening…",
	"cases.openFailed": "Could not open the case",
	"cases.question": "Decision question",
	"cases.phase": "Phase",
	"cases.updated": "Updated",
	"cases.readiness": "Readiness",
	"cases.pendingQuestion": "Framing pending",
	"cases.noService": "The workspaces service is unavailable",
	"phase.intake": "Intake",
	"phase.framed": "Framed",
	"phase.basis": "Basis",
	"phase.simulated": "Simulated",
	"phase.reviewed": "Reviewed",
	"phase.candidates": "Candidates",
	"phase.validated": "Validated",
	"phase.closed": "Closed",
	"step.basis": "Basis",
	"step.scenario": "Scenarios",
	"step.assessment": "Assessment",
	"step.panel": "Panel",
	"step.pev-a": "PEV",
	"process.stage.done": "Done",
	"process.stage.active": "In progress",
	"process.stage.rework": "Reworked",
	"process.stage.blocked": "Blocked",
	"process.stage.superseded": "Superseded",
	"process.stage.pending": "Not started",
	"process.stage.skipped": "Skipped",
	"process.stage.na": "Not applicable",
	"process.summary.intakeConfirmed": "Question, boundary, and success measures confirmed",
	"process.summary.intakePending": "Framing not confirmed",
	"process.summary.framedFrozen": "Frame frozen",
	"process.summary.framedPending": "Frame not frozen",
	"process.summary.basisStats": "{total} data rows: {usable} usable / {conditional} conditional / {missing} missing / {conflicting} conflicting",
	"process.summary.basisUnknown": "Data and assumptions not counted",
	"process.summary.simulatedDone": "Scenarios and assessment produced",
	"process.summary.simulatedPending": "Scenarios and assessment pending",
	"process.summary.reviewedStats": "{seats} independent reviews: {support} support / {conditional} conditional / {oppose} oppose",
	"process.summary.reviewedNone": "Review not run",
	"process.summary.candidatesSkipped": "Candidate path skipped",
	"process.summary.candidatesPending": "Candidate path pending",
	"process.summary.candidatesBlocked": "Candidate route blocked",
	"process.summary.candidatesDone": "Candidates produced",
	"process.summary.validatedSkipped": "Validation skipped",
	"process.summary.validatedDirectOnly": "Candidate lane skipped (assessment independently verified)",
	"process.summary.validatedPending": "Validation pending",
	"process.summary.validatedDone": "Validation complete",
	"process.summary.closedDelivered": "Closed and delivered",
	"process.summary.closedPending": "Close and delivery pending",
	"process.summary.unknown": "State not recorded",
	"process.summary.reviewedNa": "Not applicable",
	"process.summary.reviewedQuick": "Quick review: no separate panel",
	"process.summary.candidatesNa": "Not applicable",
	"process.summary.validatedNa": "Not applicable",
	"process.exception.validation": "Validation failed ({iteration}): human review or rerun needed",
	"process.exception.blocked": "Run paused: a human decision is needed",
	"process.exception.gate": "The last check did not pass: fix and rerun",
	"process.exceptionTitle": "Needs attention",
	"process.techDetail": "Technical detail",
	"process.techSummary": "{attempts} checks, {fails} failed",
	"process.reliability": "Reliability",
	"process.reliabilityEvidence": "Evidence {usable}/{total}",
	"process.reliabilityPanel": "{seats} independent reviews",
	"process.reliabilityValidation": "Validation {verdict}",
	"process.reliabilityUnknown": "Evidence not counted",
	"process.reliabilityMissing": "Not run",
	"process.reliabilityNa": "Not applicable",
	"process.verdict.pass": "passed",
	"process.verdict.fail": "failed",
	"process.verdict.human_review_required": "needs a human",
	"process.minor": "minor",
	"process.major": "major",
	"process.critical": "critical",
	"process.degraded": "Some run artifacts could not be read; process view may be incomplete:",
	"process.conditions": "Validation conditions",
	"process.conditionStatus.open": "open",
	"process.conditionStatus.pending": "pending",
	"process.conditionStatus.unsatisfied": "unsatisfied",
	"process.conditionStatus.satisfied": "satisfied",
	"process.conditionStatus.closed": "closed",
	"process.conditionStatus.resolved": "resolved",
	"process.verdict.missing": "not run",
	"verdict.support": "Support",
	"verdict.conditional": "Conditional",
	"verdict.oppose": "Oppose",
	"verdict.other": "Other",
	"crux.verified": "Verified",
	"crux.not_verified": "Not verified",
	"crux.rejected": "Rejected",
	"brief.falsifier": "What would falsify it",
	"brief.against": "The case against",
	"brief.noAgainst": "No recorded countercase",
	"brief.againstDissent": "Dissent",
	"brief.againstRedTeam": "Red team",
	"brief.gaps": "What we do not know",
	"brief.noGaps": "No recorded gaps",
	"brief.impact": "Impact",
	"brief.gapOwner": "Owner",
	"brief.gapDue": "Due",
	"brief.next": "Next step",
	"brief.hitl": "Waiting on you: {type}",
	"brief.noHuman": "No action needed from you",
	"hitl.frame_run": "framing",
	"hitl.review_route": "route choice",
	"hitl.research_approve": "research approval",
	"hitl.block_disposition": "block disposition",
	"hitl.candidate_selection": "candidate selection",
	"hitl.candidate_disposition": "adoption",
	"hitl.human_review": "human review",
	"hitl.blocked": "Blocked, needs human review",
	"hitl.option.confirm": "Confirm",
	"hitl.option.approve": "Approve",
	"hitl.option.finalize": "Finalize",
	"hitl.option.candidates": "Candidates",
	"hitl.option.stop": "Stop",
	"hitl.option.select": "Select",
	"hitl.option.build_alternatives": "Build alternatives",
	"hitl.option.block": "Block",
	"hitl.option.resume": "Resume",
	"hitl.option.supersede": "Supersede",
	"hitl.option.adopt": "Adopt",
	"hitl.option.revise": "Revise",
	"hitl.option.alternative": "Alternative",
	"hitl.option.reject": "Reject",
	"hitl.consequence.adopt": "Adopt under stated conditions and finalize delivery",
	"hitl.consequence.revise": "Revise conditions before adopting",
	"hitl.consequence.alternative": "Switch to another candidate route",
	"hitl.consequence.reject": "Reject and record lessons in retro",
	"hitl.consequence.finalize": "Proceed directly to independent validation and adoption",
	"hitl.consequence.candidates": "Compare 1–3 concrete candidate variants first",
	"hitl.consequence.stop": "Keep the review record and stop further work",
	"hitl.consequence.confirm": "Start the simulation with this framing",
	"hitl.consequence.approve": "Authorize these sources and basis for modeling",
	"hitl.consequence.select": "Confirm the candidate set for comparison and independent verification",
	"hitl.consequence.build_alternatives": "Generate fresh alternative candidates first",
	"hitl.consequence.block": "Keep the run blocked without advancing",
	"hitl.consequence.resume": "Clear the block and resume from current evidence",
	"hitl.consequence.supersede": "Mark this run superseded and move on",
	"hitl.question.frame_run": "Confirm this run framing and scope?",
	"hitl.question.basis_authorize": "Authorize these sources and basis for modeling?",
	"hitl.question.review_route": "Which review route should this case take?",
	"hitl.question.research_approve": "Approve this frozen source list for external research?",
	"hitl.question.block_disposition": "This run is blocked; how should it be disposed?",
	"hitl.question.candidate_selection": "Select the candidate set to evaluate?",
	"hitl.question.candidate_disposition": "Which final disposition applies to this case?",
	"hitl.owner.user": "Human",
	"hitl.owner.operator": "Simulated",
	"hitl.status.confirmed": "Confirmed",
	"hitl.basis_authorize": "basis authorization",
	"cases.needsYou": "Needs you",
	"cases.active": "In progress",
	"cases.closed": "Closed",
	"cases.unreadableGroup": "Unreadable",
	"cases.pending": "Needs you",
	"cases.humanReview": "Needs human review",
	"cases.blocked": "Blocked",
	"cases.current": "Current",
	"common.loading": "Loading…",
	"settings.title": "Run settings",
	"settings.subtitle": "Applies to new runs only; BP and question live in the chat",
	"settings.pace": "Pace",
	"settings.pace.auto": "Auto",
	"settings.pace.fast": "Fast",
	"settings.pace.medium": "Standard",
	"settings.pace.slow": "Slow (diligence)",
	"settings.pace.custom": "Custom",
	"settings.pace.customHint": "Custom: write your requirement",
	"settings.pace.autoHint": "I decide from the BP",
	"settings.pace.fastHint": "Half a day; a direct call",
	"settings.pace.mediumHint": "2–3 days; panel + red team",
	"settings.pace.slowHint": "A week+; candidates + independent validation",
	"settings.evidence": "Evidence",
	"settings.evidence.auto": "Auto",
	"settings.evidence.bp_only": "BP only",
	"settings.evidence.public_research": "Public research",
	"settings.evidence.internal_data": "Internal data",
	"settings.evidence.named_human": "Named human",
	"settings.evidence.custom": "Custom",
	"settings.output": "Delivery",
	"settings.output.auto": "Auto",
	"settings.output.brief": "Decision brief",
	"settings.output.one_pager": "One-pager",
	"settings.output.board_memo": "Board memo",
	"settings.output.custom": "Custom",
	"settings.customPlaceholder": "Write your requirement",
	"settings.customRequired": "Custom needs your requirement; an empty one is not saved",
	"settings.saved": "Saved",
	"settings.saving": "Saving…",
	"settings.saveFailed": "Save failed",
	"settings.error": "Settings are not available right now; try again",
	"settings.noWorkspace": "No workspace",
	"settings.dshDefaultWorkspace": "You are in a general space; switch to your dedicated BizSim space to save simulation preferences and language.",
	"settings.useDefaultBsimWorkspace": "Use {name}",
	"settings.switchingWorkspace": "Switching workspace…",
	"settings.switchFailed": "Workspace switch failed",
	"settings.entry": "Settings",
	"settings.entryWith": "{entry} · {pace}",
	"settings.entryUnread": "Settings · Unavailable",
	"settings.entryLocaleLost": "Settings · Language not recorded",
	"settings.localeUnrecorded": "Interface language was not saved; new simulations will default to Chinese unless specified in chat.",
	"settings.note": "Saves preferences for future simulations only; never modifies existing cases.",
	"new.taskDetail": "Needs: one decision question plus a readable business plan. Delivers: a full decision brief and one-page executive summary with provenance. Decides: you; the system only recommends.",
	"language.zh": "中文",
	"language.en": "English",
	"new.submitting": "Creating…",
	"doc.basis": "Evidence Basis",
	"doc.scenarios": "Scenarios",
	"doc.assessment": "Assessment",
	"doc.panel": "Expert Panel",
	"doc.previewFinal": "Read full brief",
	"ambient.openBrief": "Open brief",
	"ambient.openProcess": "View process",
	"ambient.openSettings": "Run settings",
	"ambient.openCases": "Cases hub",
	"ambient.expand": "Expand phases",
	"ambient.collapse": "Collapse phases",
	"ambient.deliverable": "Decision deliverable",
	"cmd.bizsimDesc": "Open BizSim Brief, Process, Settings, or Cases hub",
	"cmd.paceDesc": "Set default pace for upcoming runs",
	"process.subagentSection": "Subagent chats",
	"process.openSubagent": "View reasoning",
	"process.subagentUnavailable": "Transcript unavailable",
	"brief.notReadyLead": "The simulation is actively progressing; the executive brief will assemble once these items are ready:",
	"brief.askInChat": "Continue in chat",
	"brief.notReadyDraft": "Please review what inputs or steps this case is missing and guide me through the next step.",
	"brief.techMissing": "Technical detail (raw missing fields)",
	"brief.missingBrief": "Decision brief (generated after simulation and assessment)",
	"brief.missingCall": "Core recommendation and confidence call",
	"brief.missingCriteria": "Decision criteria and risk appetite",
	"brief.missingCrux": "Key crux assumptions and falsifiers",
	"brief.missingChange": "Sensitivity drivers that would flip the call",
	"brief.missingGaps": "Open gaps, impact, and owners",
	"brief.missingAsk": "Decision prompt and candidate options for you",
	"brief.missingProvenance": "Evidence sources and basis provenance",
	"brief.missingOther": "Remaining simulation records",
	"studio.covLabel": "Evidence coverage",
	"studio.covUsable": "Usable",
	"studio.covConditional": "Conditional",
	"studio.covMissing": "Missing",
	"studio.covConflicting": "Conflicting",
	...EN_INTAKE
};

//#endregion
//#region packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
const ZH_INTAKE = {
	"hero.subtitle": "把商业计划或资料文件夹交给我，自动算清账、找漏洞、出决策简报",
	"intake.title": "商业推演幕僚接待台",
	"intake.singleHint": "一份计划书（Word / PDF / PPT / MD / TXT）：直接拖入输入框，或点左下角 + 选文件",
	"intake.folderHint": "多份文件组成内容：",
	"intake.importFolder": "导入资料文件夹",
	"intake.importFolderShort": "资料文件夹",
	"intake.importing": "正在安全拷贝并转换资料…",
	"intake.importReady": "已安全入库「{name}」：转换 {converted} 份可读文档",
	"intake.importScanned": "含 {count} 份纯图扫描 PDF（需导出可选中文字版后补充）",
	"intake.importSkipped": "跳过 {count} 份非正文文件",
	"intake.importClear": "清除",
	"intake.importRefPrefix": "已导入项目资料文件夹（工作区安全目录）：",
	"intake.cue.docReady": "材料已就位 — 直接发送，我会先提炼 2–3 个关键决策角度供您确认",
	"intake.cue.ideaOnly": "还没写文档也没关系 — 直接发送，我会问最多 3 个问题帮您整理成方案",
	"intake.cue.excelWarn": "单张 Excel 表格缺少商业逻辑叙述，建议连同计划书放进同一文件夹点「导入资料文件夹」，或直接拖入 Word / PDF / PPT / MD / TXT",
	"intake.cue.defaultWorkspace": "当前为通用空间，切换到 BizSim 专属空间后即可安全导入资料并保存案件",
	"intake.switchWorkspace": "进入 BizSim 专属空间",
	"intake.switchWorkspaceNamed": "进入 {name} 专属空间",
	"intake.action.noDoc": "还没写文档？",
	"intake.action.sample": "用示例项目体验",
	"intake.action.sampleBrief": "看一份成品简报",
	"intake.v7.uploadTitle": "提交计划书资料包（选文件夹）",
	"intake.v7.uploadDesc": "选择含多份材料的文件夹一键导入；单份 PDF / PPT 请直接拖入或点左下角 +",
	"intake.v7.ideaTitle": "只有一个商业想法",
	"intake.v7.ideaDesc": "3 个问题帮您整理成完整商业方案",
	"intake.v7.demoTitle": "1 分钟看完整示例",
	"intake.v7.demoDesc": "一键启动社区咖啡店推演全流程",
	"intake.hero.casesLink": "历史案件 ({count}) ↗",
	"intake.hero.pace": "推演节奏：{pace}",
	"intake.draft.noDoc": "我有一个商业想法，还没有正式商业计划书。我想评估：",
	"intake.draft.sample": "请帮我推演以下商业计划：我们计划在华东二线城市新开 10 家精品社区咖啡直营店，单店初始投入 85 万元，预计日均 240 杯、客单价 26 元、毛利率 64%、单店月固定成本 7.5 万元，目标 14 个月内回本。核心决策问题：按当前资金与单店模型，是立即铺开 10 家店，还是先开 3 家试点验证复购？",
	"intake.err.defaultWorkspace": "请先切换到专属商业推演工作区，再导入资料文件夹。",
	"intake.err.excel": "单张 Excel 表格不能作为独立商业计划书，请改选包含计划书文档的资料文件夹。",
	"intake.err.legacyOffice": "暂不支持旧版 .doc / .ppt 二进制格式，请先另存为 .docx / .pptx 或 PDF。",
	"intake.err.scannedPdf": "该 PDF 为纯图扫描件，缺少可提取文字层，请导出可选中文字版 PDF 或 Word 文档。",
	"intake.err.noDocs": "该文件夹中没有可读的商业计划文档（支持 Word / PDF / PPT / MD / TXT）。",
	"intake.err.limit": "文件夹超出单次导入上限（最多 30 个文件、总计 50 MB），请精简为核心商业资料目录。",
	"intake.err.sensitive": "出于安全边界限制，无法导入系统敏感目录或推演运行目录，请选择普通项目资料文件夹。",
	"intake.err.generic": "导入资料失败：{detail}",
	"intake.err.noPicker": "当前环境暂不支持目录选择器，可将单份计划书直接拖入输入框。",
	"intake.err.pickerTimeout": "选择目录等待超时，请重试；若系统弹窗在后台，请先关闭或切换回去后再试。",
	"ambient.readonlyTag": "历史案件 · 只读复盘",
	"ambient.readonlyHint": "点「打开简报」可浏览决策简报与过程；如需开始新推演，请点「开启全新商业推演」。",
	"ambient.startNewSim": "开启全新商业推演",
	"ambient.openStudio": "决策台",
	"studio.loadError": "推演工作台详细数据暂时无法加载；下方简报仍可浏览。",
	"studio.partialError": "部分工作台数据校验失败：",
	"md.code.copy": "复制代码",
	"md.code.copied": "已复制",
	"md.footnotes": "脚注",
	"settings.retry": "重试",
	"studio.status.usable": "可用",
	"studio.status.conditional": "有条件",
	"studio.status.missing": "缺失",
	"studio.status.conflicting": "冲突",
	"studio.status.stale": "过期",
	"studio.status.excluded": "已排除",
	"studio.materiality": "重要度",
	"studio.materiality.decision_critical": "决定性",
	"studio.materiality.scenario_material": "情景关键",
	"studio.materiality.supporting": "支撑性",
	"studio.notComputed": "未重算",
	"studio.panelTitle": "独立专家评审团",
	"studio.panelSupport": "支持",
	"studio.panelConditional": "有条件",
	"studio.panelOppose": "反对",
	"studio.whatIfTitle": "敏感性交互试算",
	"studio.whatIfReadOnly": "本地只读 · 不改案件状态",
	"studio.whatIfReset": "重置基准",
	"studio.whatIfAsk": "带参数回对话追问",
	"studio.whatIfDraft": "请基于以下假设调整评估对结论的影响（仅作试算，不修改当前案件记录）：{inputs}。当前试算结果：{metrics}。",
	"studio.vsBase": "较基准",
	"studio.scenariosTitle": "情景矩阵",
	"studio.scenarioCol": "情景",
	"studio.outputCol": "关键输出",
	"studio.criteriaTitle": "决策准绳",
	"studio.backToChat": "回到对话拍板 →",
	"panel.support": "支持",
	"panel.strong_support": "强烈支持",
	"panel.conditional": "有条件",
	"panel.oppose": "反对",
	"panel.strong_oppose": "强烈反对",
	"brief.hitlFocus": "待你审查反方分歧并拍板",
	"tool.role.analyst": "证据分析师",
	"tool.role.critic": "红队质疑官",
	"tool.role.panelist": "独立评审席",
	"tool.role.validator": "独立验证官",
	"tool.status.running": "推演分析中…",
	"tool.status.done": "已提交记录",
	"tool.status.error": "执行异常",
	"tool.elapsed": "耗时",
	"tool.preparing": "正在组装任务指令…",
	"tool.openSubagent": "查看完整推理过程",
	"tool.openArtifact": "查阅产出",
	"tool.artifact.verdict": "查阅评审意见",
	"tool.artifact.basis": "查阅证据依据",
	"tool.artifact.scenarios": "查阅情景测算",
	"tool.artifact.assessment": "查阅综合评估",
	"tool.artifact.panel": "查阅专家评审录",
	"tool.artifact.deliverables": "查阅完整简报",
	"tool.artifact.candidates": "查阅候选方案",
	"tool.artifact.decisions": "查阅决策记录",
	"tool.artifact.research": "查阅研究记录",
	"tool.artifact.frame": "查阅立项边界",
	"view.settledJudgments": "已核实判断",
	"view.recordedDecisions": "人类决策记录",
	"brief.answerInChat": "请回到左侧对话区拍板 →",
	"studio.metric.calc.revenue.v1": "营收规模",
	"studio.metric.calc.cac.v1": "单客获取成本",
	"studio.metric.calc.ltv.v1": "客户生命周期价值",
	"studio.metric.calc.runway.v1": "资金跑道",
	"studio.metric.calc.human_efficiency.v1": "人均产出",
	"quickstart.title": "商业推演快速启动",
	"quickstart.bpHint": "可直接粘贴或拖入 BP 文件",
	"quickstart.dismiss": "收起",
	"quickstart.pill.expansion": "新市场扩张评估",
	"quickstart.pill.pricing": "新品定价与毛利测算",
	"quickstart.pill.channel": "渠道转型与现金流压力测试",
	"quickstart.prompt.expansion": "请基于我的商业计划（可直接在此补充或粘贴 BP），做一次新市场扩张可行性与现金流护栏推演。",
	"quickstart.prompt.pricing": "请评估当前产品的定价梯度、获客成本回收周期（CAC/LTV）与毛利敏感性，找出最可能改变决策的关键假设。",
	"quickstart.prompt.channel": "请模拟从直销转向渠道合伙后的现金流承压情况、关键违约风险与红队翻盘条件。",
	"docActions.menu": "操作 ▾",
	"docActions.menuTitle": "文档操作菜单",
	"docActions.backToBrief": "简报",
	"docActions.backToBriefTitle": "回到决策简报",
	"docActions.copyFinal": "一页纸",
	"docActions.copyFinalTitle": "复制一页纸决策摘要",
	"docActions.copied": "已复制",
	"docActions.copyFailed": "复制失败",
	"docActions.emptyFinal": "暂无可复制的一页纸摘要",
	"hero.headline": "商业推演工作台",
	"hero.badge": "BizSim"
};

//#endregion
//#region packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
const ZH = {
	"tab.title": "BizSim",
	"tab.guide": "商业决策简报",
	"hub.brief": "简报",
	"hub.settings": "设置",
	"hub.backToBrief": "← 返回简报",
	"brief.title": "决策简报",
	"brief.noWorkspace": "没有工作区",
	"brief.loading": "正在读取案件…",
	"brief.error": "暂时读不到这个案件，请稍后重试",
	"brief.noCase": "这个会话还没有打开案件",
	"brief.noCaseHint": "从 案件 打开一个，或开始一个新会话并贴 BP；这里会显示它的决策简报",
	"brief.runSet": "这个工作区是 runs 目录本身，不是项目目录",
	"brief.runSetHint": "请打开它的上一级项目目录；案件都在那里",
	"brief.degraded": "部分文件读取失败，显示的是降级视图",
	"brief.legacy": "历史早期案件，可直接阅读完整决策简报。",
	"brief.notReady": "简报还没准备好",
	"brief.inProgress": "正在推进商业推演",
	"brief.missing": "还缺",
	"brief.unreadable": "简报文件读不了",
	"brief.unreadableHint": "文件存在但无法解析；修复 assessment/DECISION.json 后再刷新。",
	"brief.call": "我的判断",
	"brief.crux": "关键点",
	"brief.ask": "你的决定",
	"brief.final": "完整决策简报",
	"brief.updated": "截至",
	"brief.recommended": "推荐",
	"brief.answer": "在对话里回答；这里只读",
	"level.quick": "快速评审",
	"level.stress": "压力测试",
	"level.decision": "决策评审",
	"readiness.ready": "完整",
	"readiness.ready_with_gaps": "有已记录的缺口",
	"readiness.not_ready": "未就绪",
	"readiness.legacy": "旧版",
	"recommendation.go": "进入",
	"recommendation.conditional_go": "有条件进入",
	"recommendation.no_go": "不进入",
	"recommendation.insufficient_evidence": "证据不足",
	"confidence.low": "低",
	"confidence.medium": "中",
	"confidence.high": "高",
	"view.decision": "决策台",
	"view.call": "判断",
	"view.crux": "关键点",
	"view.change": "最可能改变判断的",
	"view.against": "反方",
	"view.gaps": "还不知道的",
	"view.instrument": "本次推演边界与未覆盖项",
	"view.ask": "你的决定",
	"view.evidence": "证据",
	"view.answerInComposer": "在对话里回答；这里不回答问题",
	"view.recorded": "已记录",
	"view.none": "无",
	"view.recommended": "推荐",
	"view.owner": "负责人",
	"view.clock": "时点",
	"view.reversibility": "可逆性",
	"view.review": "复查",
	"view.trigger": "重开条件",
	"view.condition": "条件",
	"view.source": "来源",
	"view.variable": "变量",
	"view.currentValue": "当前",
	"view.threshold": "阈值",
	"view.effect": "影响",
	"view.resolve": "解决",
	"view.kill": "止损",
	"view.notProvided": "未提供",
	"view.route": "路径",
	"reversibility.two_way": "可逆",
	"reversibility.one_way": "不可逆",
	"reversibility.irreversible": "不可逆",
	"cases.title": "案件",
	"cases.found": "{n} 个案件",
	"cases.newSession": "开始新推演",
	"cases.filterAll": "全部",
	"cases.filterAttention": "待你决定",
	"cases.filterActive": "进行中",
	"cases.filterClosed": "已关闭",
	"cases.searchPlaceholder": "搜索案件、问题或工作区…",
	"cases.noMatches": "没有匹配的案件",
	"cases.selectHint": "在左侧选择一个案件，即可在这里只读预览决策简报",
	"cases.closePreview": "收起预览",
	"process.title": "过程",
	"process.guide": "推演过程",
	"process.guideDesc": "看这个结论怎么被生产出来",
	"process.error": "暂时读不到过程",
	"process.phases": "阶段",
	"process.verdicts": "评审意见",
	"process.pev": "验证",
	"process.hitl": "人工决策",
	"process.checks": "校验历史",
	"process.findings": "发现",
	"process.dissent": "分歧",
	"process.gaps": "缺口",
	"process.noChecks": "没有校验记录",
	"process.truncated": "已截断",
	"process.na": "不适用",
	"process.done": "完成",
	"process.current": "当前",
	"process.pending": "待走",
	"process.skipped": "未走",
	"process.blocked": "阻塞",
	"process.scopeSimulated": "模拟操作席位",
	"process.scopeHuman": "人工决策",
	"process.scopeMixed": "混合：{o} 模拟 / {u} 人工",
	"process.scopeUnknown": "口径未记录",
	"process.notBoard": "不是真实董事会决定",
	"brief.retry": "重试",
	"ask.noRecommendation": "未给出推荐",
	"ask.showAll": "查看全部选项",
	"ask.showLess": "收起选项",
	"cases.guide": "选择案件",
	"cases.loading": "正在读取案件…",
	"cases.error": "暂时读不到案件",
	"cases.empty": "还没有商业推演案件",
	"cases.entryHint": "开始一个新推演：新会话 → 贴 BP",
	"cases.startFirst": "开启第一次商业推演",
	"cases.advancedToggle": "高级：选择本地项目目录",
	"cases.pickProject": "选择本地项目目录",
	"cases.picking": "正在选择目录…",
	"cases.pickHint": "选择一个已存在的项目文件夹；产品只会在里面创建自己的运行目录，不会改动其它文件。",
	"cases.pickFailed": "选择或登记项目目录失败",
	"cases.pickUnavailable": "当前浏览器无法打开系统目录选择器，请点击左侧边栏工作区旁的「+」添加项目目录。",
	"cases.pickTimeout": "选择目录等待超时，请重试；若系统目录窗口仍在后台打开，请先关闭或切回窗口后再试。",
	"cases.pickCanceled": "已取消，没有写入任何内容",
	"cases.notRun": "另有工作区不是案件",
	"cases.refresh": "刷新",
	"cases.open": "打开",
	"cases.linked": "会话已挂接",
	"cases.unreadable": "案件读不了",
	"cases.unreadableHint": "这个案件的 state.json 无法读取；修复后刷新再打开",
	"cases.unreadableDecisionsHint": "这个案件的 decisions/DECISIONS.md 无法读取；修复后刷新再打开",
	"cases.unlinked": "会话未挂接",
	"cases.sessionStale": "会话已失效",
	"viewer.composerBlocked": "当前为历史案件只读复盘模式；如需继续决策或开始新推演，请使用上方复盘操作栏。",
	"viewer.resumePendingInChat": "在新建对话中继续回答",
	"viewer.resumePendingDraft": "请继续处理案件 {caseName}（{runPath}）的待决人类决策 {hitlType}：{question}",
	"ambient.readonlyPendingHint": "该案件有待你拍板的步骤，原对话已结束；点击「在新建对话中继续回答」即可承接上下文继续。",
	"cases.opening": "正在打开…",
	"cases.openFailed": "打开失败",
	"cases.question": "决策问题",
	"cases.phase": "阶段",
	"cases.updated": "更新",
	"cases.readiness": "就绪度",
	"cases.pendingQuestion": "立项待确认",
	"cases.noService": "工作区服务不可用",
	"phase.intake": "立项",
	"phase.framed": "已框定",
	"phase.basis": "基准",
	"phase.simulated": "已模拟",
	"phase.reviewed": "已评审",
	"phase.candidates": "候选",
	"phase.validated": "已验证",
	"phase.closed": "已关闭",
	"step.basis": "基准",
	"step.scenario": "情景",
	"step.assessment": "评估",
	"step.panel": "评审",
	"step.pev-a": "验证",
	"process.stage.done": "完成",
	"process.stage.active": "进行中",
	"process.stage.rework": "返工",
	"process.stage.blocked": "阻塞",
	"process.stage.superseded": "已替代",
	"process.stage.pending": "待走",
	"process.stage.skipped": "未走",
	"process.stage.na": "不适用",
	"process.summary.intakeConfirmed": "问题、边界与成功标准已确认",
	"process.summary.intakePending": "待确认立项",
	"process.summary.framedFrozen": "框架已冻结",
	"process.summary.framedPending": "待冻结框架",
	"process.summary.basisStats": "数据 {total} 条：可用 {usable} / 有条件 {conditional} / 缺 {missing} / 冲突 {conflicting}",
	"process.summary.basisUnknown": "数据与假设未统计",
	"process.summary.simulatedDone": "情景与评估已生成",
	"process.summary.simulatedPending": "情景与评估待生成",
	"process.summary.reviewedStats": "{seats} 席独立评审：支持 {support} / 有条件 {conditional} / 反对 {oppose}",
	"process.summary.reviewedNone": "评审未跑",
	"process.summary.candidatesSkipped": "未走候选流程",
	"process.summary.candidatesPending": "待走候选",
	"process.summary.candidatesBlocked": "候选路线已阻塞",
	"process.summary.candidatesDone": "候选已生成",
	"process.summary.validatedSkipped": "未走验证流程",
	"process.summary.validatedDirectOnly": "未走候选方案验证（主评估已完成独立复核）",
	"process.summary.validatedPending": "待验证",
	"process.summary.validatedDone": "验证已完成",
	"process.summary.closedDelivered": "已关闭并交付",
	"process.summary.closedPending": "待关闭与交付",
	"process.summary.unknown": "状态未记录",
	"process.summary.reviewedNa": "不适用",
	"process.summary.reviewedQuick": "快速评审：无需独立评审",
	"process.summary.candidatesNa": "不适用",
	"process.summary.validatedNa": "不适用",
	"process.exception.validation": "验证未通过（{iteration}）：需人工裁决或重跑",
	"process.exception.blocked": "运行已暂停：需人工处置",
	"process.exception.gate": "最后一步校验未通过：修复后重跑",
	"process.exceptionTitle": "需要处理",
	"process.techDetail": "技术明细",
	"process.techSummary": "{attempts} 次校验，{fails} 次未通过",
	"process.reliability": "可靠性",
	"process.reliabilityEvidence": "证据 {usable}/{total}",
	"process.reliabilityPanel": "独立评审 {seats} 席",
	"process.reliabilityValidation": "验证 {verdict}",
	"process.reliabilityUnknown": "证据未统计",
	"process.reliabilityMissing": "未跑",
	"process.reliabilityNa": "不适用",
	"process.verdict.pass": "通过",
	"process.verdict.fail": "未通过",
	"process.verdict.human_review_required": "需人工",
	"process.minor": "轻微",
	"process.major": "重要",
	"process.critical": "关键",
	"process.degraded": "部分运行文件未能读取，过程视图可能不完整：",
	"process.conditions": "验证前置条件",
	"process.conditionStatus.open": "待满足",
	"process.conditionStatus.pending": "待确认",
	"process.conditionStatus.unsatisfied": "未满足",
	"process.conditionStatus.satisfied": "已满足",
	"process.conditionStatus.closed": "已关闭",
	"process.conditionStatus.resolved": "已解决",
	"process.verdict.missing": "未跑",
	"verdict.support": "支持",
	"verdict.conditional": "有条件",
	"verdict.oppose": "反对",
	"verdict.other": "其他",
	"crux.verified": "已验证",
	"crux.not_verified": "未验证",
	"crux.rejected": "被推翻",
	"brief.falsifier": "什么会推翻",
	"brief.against": "反方",
	"brief.noAgainst": "无已记录的反方",
	"brief.againstDissent": "反对",
	"brief.againstRedTeam": "红队",
	"brief.gaps": "还不知道的",
	"brief.noGaps": "无已记录缺口",
	"brief.impact": "影响",
	"brief.gapOwner": "负责人",
	"brief.gapDue": "期限",
	"brief.next": "下一步",
	"brief.hitl": "待你决定：{type}",
	"brief.noHuman": "无需你操作",
	"hitl.frame_run": "立项确认",
	"hitl.review_route": "路线选择",
	"hitl.research_approve": "研究批准",
	"hitl.block_disposition": "阻塞处置",
	"hitl.candidate_selection": "候选方案选择",
	"hitl.candidate_disposition": "采纳决定",
	"hitl.human_review": "待人工复核",
	"hitl.blocked": "已阻塞，待人工复核",
	"hitl.option.confirm": "确认",
	"hitl.option.approve": "批准",
	"hitl.option.finalize": "继续采纳",
	"hitl.option.candidates": "先看候选",
	"hitl.option.stop": "停",
	"hitl.option.select": "选定",
	"hitl.option.build_alternatives": "生成备选",
	"hitl.option.block": "阻塞",
	"hitl.option.resume": "恢复",
	"hitl.option.supersede": "替代",
	"hitl.option.adopt": "采纳",
	"hitl.option.revise": "修订",
	"hitl.option.alternative": "选替代",
	"hitl.option.reject": "拒绝",
	"hitl.consequence.adopt": "按当前条件确认采纳并交付终版",
	"hitl.consequence.revise": "修订条件后再进入采纳",
	"hitl.consequence.alternative": "放弃当前主推，改看替代候选方案",
	"hitl.consequence.reject": "拒绝并记录理由转入复盘",
	"hitl.consequence.finalize": "不看更多候选，按当前评估定稿并验证",
	"hitl.consequence.candidates": "生成并对比 1–3 个具体候选方案",
	"hitl.consequence.stop": "保留现有记录并停止继续投入",
	"hitl.consequence.confirm": "按当前框定边界开始推演",
	"hitl.consequence.approve": "授权使用上述来源与依据开始推演",
	"hitl.consequence.select": "确认进入本轮对比与独立验证的候选方案",
	"hitl.consequence.build_alternatives": "先生成新的备选方案后再选择",
	"hitl.consequence.block": "保持运行阻塞，暂停继续推进",
	"hitl.consequence.resume": "解除阻塞并按现有依据恢复推进",
	"hitl.consequence.supersede": "将当前运行标为已替代，改开新案",
	"hitl.question.frame_run": "是否按当前问题与边界启动推演？",
	"hitl.question.basis_authorize": "是否授权使用上述依据开始情景建模？",
	"hitl.question.review_route": "接下来选择哪条路线？",
	"hitl.question.research_approve": "是否批准按冻结来源清单执行外部研究？",
	"hitl.question.block_disposition": "当前运行已阻塞，下一步如何处置？",
	"hitl.question.candidate_selection": "确认本轮进入对比验证的候选方案？",
	"hitl.question.candidate_disposition": "是否采纳当前方案或候选结论？",
	"hitl.owner.user": "人工",
	"hitl.owner.operator": "模拟",
	"hitl.status.confirmed": "已确认",
	"hitl.basis_authorize": "基准授权",
	"cases.needsYou": "待你决定",
	"cases.active": "进行中",
	"cases.closed": "已关闭",
	"cases.unreadableGroup": "无法读取",
	"cases.pending": "待你决定",
	"cases.humanReview": "待人工复核",
	"cases.blocked": "已阻塞",
	"cases.current": "当前",
	"common.loading": "正在读取…",
	"settings.title": "推演设置",
	"settings.subtitle": "只影响新推演；BP 和问题在对话里",
	"settings.pace": "档位",
	"settings.pace.auto": "自动",
	"settings.pace.fast": "快",
	"settings.pace.medium": "中速",
	"settings.pace.slow": "慢（尽调）",
	"settings.pace.custom": "自定义",
	"settings.pace.customHint": "自定义：写出你的要求",
	"settings.pace.autoHint": "我根据 BP 判断",
	"settings.pace.fastHint": "半天～1 天，直接判断",
	"settings.pace.mediumHint": "2～3 天，评审团 + 红队",
	"settings.pace.slowHint": "一周+，候选 + 独立验证",
	"settings.evidence": "证据",
	"settings.evidence.auto": "自动",
	"settings.evidence.bp_only": "只看 BP",
	"settings.evidence.public_research": "公开研究",
	"settings.evidence.internal_data": "内部数据",
	"settings.evidence.named_human": "指定人访谈",
	"settings.evidence.custom": "自定义",
	"settings.output": "交付",
	"settings.output.auto": "自动",
	"settings.output.brief": "决策简报",
	"settings.output.one_pager": "一页纸",
	"settings.output.board_memo": "投委会材料",
	"settings.output.custom": "自定义",
	"settings.customPlaceholder": "写出你的要求",
	"settings.customRequired": "自定义需要写出要求，空着不会保存",
	"settings.saved": "已保存",
	"settings.saving": "保存中…",
	"settings.saveFailed": "保存失败",
	"settings.error": "暂时读不到设置，请稍后重试",
	"settings.noWorkspace": "没有工作区",
	"settings.dshDefaultWorkspace": "当前位于通用空间，切换到专属空间后即可保存推演偏好与界面语言。",
	"settings.useDefaultBsimWorkspace": "使用 {name}",
	"settings.switchingWorkspace": "正在切换工作区…",
	"settings.switchFailed": "切换工作区失败",
	"settings.entry": "设置",
	"settings.entryWith": "{entry} · {pace}",
	"settings.entryUnread": "设置 · 未读取",
	"settings.entryLocaleLost": "设置 · 语言未记录",
	"settings.localeUnrecorded": "界面语言暂未写入偏好；新推演将默认使用中文，也可在开场对话中说明交付语言。",
	"settings.note": "仅保存下次推演偏好，不会修改已有案件内容。",
	"new.taskDetail": "需要：一个决策问题 + 可读的商业计划。交付：完整决策简报与一页纸摘要，带证据出处。拍板：你——系统只给建议，不代替你采纳。",
	"language.zh": "中文",
	"language.en": "English",
	"new.submitting": "正在创建…",
	"doc.basis": "证据依据",
	"doc.scenarios": "情景测算",
	"doc.assessment": "综合评估",
	"doc.panel": "专家评审录",
	"doc.previewFinal": "分屏阅读完整简报",
	"ambient.openBrief": "打开简报",
	"ambient.openProcess": "查看过程",
	"ambient.openSettings": "推演设置",
	"ambient.openCases": "案件总览",
	"ambient.expand": "展开进度",
	"ambient.collapse": "收起进度",
	"ambient.deliverable": "已生成决策简报",
	"cmd.bizsimDesc": "打开 BizSim 简报、过程、设置或案件面板",
	"cmd.paceDesc": "设置下一次新推演的默认档位",
	"process.subagentSection": "角色推演对话",
	"process.openSubagent": "查看完整推理过程",
	"process.subagentUnavailable": "记录不可用",
	"brief.notReadyLead": "当前推演仍在推进中，完成以下关键内容后将自动汇总决策简报：",
	"brief.askInChat": "带到对话去补齐",
	"brief.notReadyDraft": "请帮我检查当前案件缺少哪些关键输入或步骤，并带我推进下一步。",
	"brief.techMissing": "技术明细（原始缺失字段）",
	"brief.missingBrief": "决策简报（待完成模拟与评估阶段后自动产出）",
	"brief.missingCall": "核心结论与推荐判断（进入 / 有条件 / 不进入）",
	"brief.missingCriteria": "决策评估标准与风险偏好",
	"brief.missingCrux": "关键假设与可证伪条件",
	"brief.missingChange": "最可能改变判断的敏感变量",
	"brief.missingGaps": "待补充缺口、影响范围与负责人",
	"brief.missingAsk": "待你拍板的问题与备选方案",
	"brief.missingProvenance": "证据来源与依据摘要",
	"brief.missingOther": "其余待补全推演记录",
	"studio.covLabel": "证据覆盖率",
	"studio.covUsable": "可用",
	"studio.covConditional": "有条件",
	"studio.covMissing": "缺失",
	"studio.covConflicting": "冲突",
	...ZH_INTAKE
};

//#endregion
//#region packages/bizsim-pack/src/client/contract/settings-sync.ts
const CROSS_TAB_KEY_PREFIX = "bizsim:run-settings:";
const SETTINGS_FIELDS = [
	"pace",
	"evidence",
	"output"
];
function persistedFieldValue(persisted, field) {
	const previous = persisted?.[field] ?? null;
	const previousText = (persisted?.[`${field}_text`] ?? "").trim();
	if (previous && !(previous === "custom" && previousText === "")) return {
		value: previous,
		text: previous === "custom" ? previousText : ""
	};
	return {
		value: "auto",
		text: ""
	};
}
function settingsForSave(draft, persisted) {
	if (!draft) return null;
	const next = { ...draft };
	for (const field of SETTINGS_FIELDS) {
		if (next[field] !== "custom" || (next[`${field}_text`] ?? "").trim() !== "") continue;
		const restored = persistedFieldValue(persisted, field);
		next[field] = restored.value;
		next[`${field}_text`] = restored.text;
	}
	return next;
}
function settingsLocalePatch(settings, locale) {
	if (!settings) return null;
	const rawLocale = typeof locale === "string" ? locale.trim() : "";
	const want = !rawLocale || /^zh(?:-|$)/i.test(rawLocale) ? "zh" : "en";
	if (settings.locale === want) return null;
	return {
		...settings,
		locale: want
	};
}
function hasPendingCustomDraft(current) {
	const s = current?.settings;
	if (!s) return false;
	return SETTINGS_FIELDS.some((f) => s[f] === "custom" && (s[`${f}_text`] ?? "").trim() === "");
}
function notifyCrossTabSettings(workspace) {
	try {
		if (typeof window !== "undefined" && typeof window.localStorage.setItem === "function") window.localStorage.setItem(`${CROSS_TAB_KEY_PREFIX}${workspace}`, String(Date.now()));
	} catch {}
}
function attachCrossTabSync(current, canSync, onRefresh) {
	if (current.unsubscribeSync || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
	const win = window;
	const doc = typeof document !== "undefined" ? document : null;
	const refresh = () => {
		if (canSync()) onRefresh();
	};
	const onStorage = (event) => {
		if (event.key === `${CROSS_TAB_KEY_PREFIX}${current.workspace}`) refresh();
	};
	const onVisible = () => {
		if (!doc || !doc.hidden) refresh();
	};
	win.addEventListener("focus", refresh);
	win.addEventListener("storage", onStorage);
	if (doc && typeof doc.addEventListener === "function") doc.addEventListener("visibilitychange", onVisible);
	current.unsubscribeSync = () => {
		if (typeof win.removeEventListener === "function") {
			win.removeEventListener("focus", refresh);
			win.removeEventListener("storage", onStorage);
		}
		if (doc && typeof doc.removeEventListener === "function") doc.removeEventListener("visibilitychange", onVisible);
		current.unsubscribeSync = null;
	};
}
function useSessionWorkspace(props) {
	const sessionId = props?.sessionId;
	const currentCwd = props?.useSessions ? props.useSessions((state) => {
		return (state.byId && sessionId ? state.byId[sessionId] : void 0)?.cwd;
	}) : void 0;
	const [workspace, setWorkspace] = (0, react.useState)(currentCwd ?? "");
	(0, react.useEffect)(() => {
		setWorkspace(currentCwd ?? "");
	}, [currentCwd]);
	(0, react.useEffect)(() => {
		if (workspace || typeof fetch !== "function") return void 0;
		let alive = true;
		fetch("bizsim/workspace", { cache: "no-store" }).then(async (response) => response.ok ? await response.json() : null).then((data) => {
			if (alive && data?.workspace && data.exists) setWorkspace(data.workspace);
		}).catch(() => {});
		return () => {
			alive = false;
		};
	}, [workspace]);
	return workspace;
}
function useLocaleValue(getter, subscribe) {
	const [locale, setActiveLocale] = (0, react.useState)(() => {
		try {
			return typeof getter === "function" ? getter() : typeof getter === "string" && getter ? getter : "zh";
		} catch {
			return "zh";
		}
	});
	(0, react.useEffect)(() => {
		if (typeof subscribe !== "function") return void 0;
		let alive = true;
		const sync = () => {
			if (!alive) return;
			try {
				setActiveLocale(typeof getter === "function" ? getter() : typeof getter === "string" && getter ? getter : "zh");
			} catch {
				setActiveLocale("zh");
			}
		};
		sync();
		const unsub = subscribe(sync);
		return () => {
			alive = false;
			unsub();
		};
	}, [getter, subscribe]);
	return locale;
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/settings.ts
let settingsCache = {};
const settingsGeneration = createGeneration();
function settingsEntry(workspace) {
	const key = normalizePath(workspace);
	if (!key) return null;
	if (!settingsCache[key]) settingsCache[key] = {
		workspace: key,
		loading: true,
		settings: null,
		persisted: null,
		error: null,
		unavailable: null,
		saving: false,
		saved: false,
		saveError: null,
		failedDraft: null,
		failedPatch: null,
		listeners: [],
		started: false,
		localeSyncing: false,
		localeError: null,
		writeSeq: 0,
		writeChain: Promise.resolve(null),
		loadSeq: 0,
		retryTimer: null,
		retryCount: 0,
		localeRetryTimer: null,
		localeRetryCount: 0,
		localeWanted: null,
		unsubscribeSync: null
	};
	return settingsCache[key];
}
function settingsSnapshot(current) {
	return {
		loading: current.loading,
		settings: current.settings,
		persisted: current.persisted,
		error: current.error,
		unavailable: current.unavailable,
		saving: current.saving,
		saved: current.saved,
		saveError: current.saveError,
		failedDraft: current.failedDraft,
		failedPatch: current.failedPatch,
		localeError: current.localeError
	};
}
function notifySettings(current) {
	const next = settingsSnapshot(current);
	current.listeners.slice().forEach((fn) => {
		fn(next);
	});
}
async function settingsFailure(response) {
	const body = await response.json().catch(() => ({}));
	const failure = new Error(body.error || `settings HTTP ${response.status}`);
	failure.status = response.status;
	failure.code = body.code || "settings-error";
	failure.field = body.field ?? null;
	throw failure;
}
function clearReadRetry(current) {
	if (current?.retryTimer) {
		clearTimeout(current.retryTimer);
		current.retryTimer = null;
	}
}
function clearLocaleRetry(current) {
	if (current?.localeRetryTimer) {
		clearTimeout(current.localeRetryTimer);
		current.localeRetryTimer = null;
	}
}
function scheduleReadRetry(current) {
	if (!current || current.retryTimer || current.retryCount >= 2 || current.listeners.length === 0) return;
	current.retryCount += 1;
	const generation = settingsGeneration.value;
	current.retryTimer = setTimeout(() => {
		current.retryTimer = null;
		if (generation === settingsGeneration.value && current.listeners.length > 0) loadSettings(current.workspace);
	}, 250 * current.retryCount);
	unrefTimer(current.retryTimer);
}
function loadSettings(workspace) {
	const current = settingsEntry(workspace);
	if (!current) return Promise.resolve();
	if (typeof fetch !== "function") {
		current.loading = false;
		current.error = "fetch unavailable";
		notifySettings(current);
		return Promise.resolve();
	}
	const seq = current.loadSeq += 1;
	const writeSeq = current.writeSeq;
	const generation = settingsGeneration.value;
	clearReadRetry(current);
	current.loading = true;
	current.error = null;
	notifySettings(current);
	return fetch(`bizsim/run-settings?workspace=${encodeURIComponent(current.workspace)}`, { cache: "no-store" }).then(async (response) => {
		if (!response.ok) return settingsFailure(response);
		return await response.json();
	}).then((data) => {
		if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
		current.settings = data.settings ?? null;
		current.persisted = current.settings;
		current.loading = false;
		current.error = null;
		current.unavailable = !data.settings && data.code === "dsh-default-workspace" ? data.code : null;
		current.saved = false;
		current.saveError = null;
		current.failedDraft = null;
		current.failedPatch = null;
		current.retryCount = 0;
		clearReadRetry(current);
		notifySettings(current);
	}).catch((err) => {
		if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
		current.loading = false;
		current.error = err instanceof Error ? err.message : String(err);
		notifySettings(current);
		scheduleReadRetry(current);
	});
}
function scheduleLocaleRetry(current, locale) {
	if (!current || current.localeRetryTimer || current.localeRetryCount >= 2 || current.listeners.length === 0) return;
	current.localeRetryCount += 1;
	const generation = settingsGeneration.value;
	current.localeRetryTimer = setTimeout(() => {
		current.localeRetryTimer = null;
		if (generation === settingsGeneration.value && current.localeWanted === locale && current.listeners.length > 0) syncSettingsLocale(current.workspace, locale);
	}, 500 * current.localeRetryCount);
	unrefTimer(current.localeRetryTimer);
}
function saveSettings(workspace, next, patch) {
	const current = settingsEntry(workspace);
	if (!current) return Promise.resolve(null);
	if (typeof fetch !== "function") {
		current.saveError = "fetch unavailable";
		notifySettings(current);
		return Promise.resolve(null);
	}
	const seq = current.writeSeq += 1;
	const generation = settingsGeneration.value;
	current.settings = next;
	current.saving = true;
	current.saved = false;
	current.saveError = null;
	current.failedDraft = null;
	current.failedPatch = null;
	notifySettings(current);
	const request = () => {
		if (generation !== settingsGeneration.value) return Promise.resolve(null);
		const handleSaveError = (err) => {
			if (seq !== current.writeSeq || generation !== settingsGeneration.value) return null;
			current.saving = false;
			current.settings = current.persisted;
			current.failedDraft = next;
			current.failedPatch = patch ?? null;
			current.saveError = err instanceof Error ? err.message : String(err);
			notifySettings(current);
			if (current.localeWanted && next?.locale !== current.localeWanted) scheduleLocaleRetry(current, current.localeWanted);
			return null;
		};
		const parseSettingsPayload = async (response) => {
			if (!response.ok) return settingsFailure(response);
			return await response.json();
		};
		const postSettings = (payload) => {
			if (generation !== settingsGeneration.value) return Promise.resolve(null);
			return fetch("bizsim/run-settings", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					workspace: current.workspace,
					settings: payload
				}),
				cache: "no-store"
			}).then(parseSettingsPayload).then((data) => {
				if (generation !== settingsGeneration.value) return current.settings;
				const resolved = data.settings ?? null;
				if (resolved) current.persisted = resolved;
				if (seq !== current.writeSeq) return current.settings;
				current.settings = resolved ?? current.settings;
				current.saving = false;
				current.saved = true;
				current.saveError = null;
				current.failedDraft = null;
				current.failedPatch = null;
				notifySettings(current);
				notifyCrossTabSettings(current.workspace);
				return current.settings;
			}).catch(handleSaveError);
		};
		if (!patch) return postSettings(next);
		return fetch(`bizsim/run-settings?workspace=${encodeURIComponent(current.workspace)}`, { cache: "no-store" }).then(parseSettingsPayload).then((data) => {
			const remote = data.settings ?? null;
			const base = remote ? settingsForSave(remote, remote) : next;
			const merged = settingsForSave({
				...base ?? {},
				...patch
			}, remote ?? current.persisted);
			return postSettings(merged);
		}).catch(handleSaveError);
	};
	const pending = current.writeChain.then(request, request);
	current.writeChain = pending;
	return pending;
}
function updateSettings(workspace, next) {
	const current = settingsEntry(workspace);
	if (!current) return;
	current.settings = next;
	current.saved = false;
	current.saveError = null;
	current.failedDraft = null;
	current.failedPatch = null;
	notifySettings(current);
}
function revertSettingsField(workspace, field) {
	const current = settingsEntry(workspace);
	if (!current?.settings) return;
	const restored = persistedFieldValue(current.persisted, field);
	updateSettings(workspace, {
		...current.settings,
		[field]: restored.value,
		[`${field}_text`]: restored.text
	});
}
function revertPendingCustomDrafts(workspace) {
	const key = normalizePath(workspace);
	const current = key ? settingsCache[key] : null;
	if (!current?.settings || current.saving) return;
	let changed = false;
	const next = { ...current.settings };
	for (const field of SETTINGS_FIELDS) {
		if (next[field] !== "custom" || (next[`${field}_text`] ?? "").trim() !== "") continue;
		const restored = persistedFieldValue(current.persisted, field);
		next[field] = restored.value;
		next[`${field}_text`] = restored.text;
		changed = true;
	}
	if (changed) updateSettings(workspace, next);
}
function saveSettingsDraft(workspace, draft, patch) {
	const current = settingsEntry(workspace);
	if (!current) return Promise.resolve(null);
	return saveSettings(workspace, settingsForSave(draft, current.persisted), patch ?? null);
}
function subscribeSettings(workspace, listener) {
	const current = settingsEntry(workspace);
	if (!current) return () => {};
	let active = true;
	const generation = settingsGeneration.value;
	current.listeners.push(listener);
	attachCrossTabSync(current, () => generation === settingsGeneration.value && current.listeners.length > 0 && !current.saving && !current.loading && !hasPendingCustomDraft(current), () => {
		loadSettings(current.workspace);
	});
	if (!current.started || current.error && !current.loading) {
		current.started = true;
		loadSettings(workspace).then(() => {
			if (!active || generation !== settingsGeneration.value || !current.listeners.includes(listener)) return;
			listener(settingsSnapshot(current));
		});
	} else listener(settingsSnapshot(current));
	return () => {
		active = false;
		current.listeners = current.listeners.filter((item) => item !== listener);
		if (current.listeners.length === 0) {
			current.started = false;
			clearReadRetry(current);
			clearLocaleRetry(current);
			if (current.unsubscribeSync) current.unsubscribeSync();
			current.localeRetryCount = 0;
			current.localeWanted = null;
		}
	};
}
function makeSettingsBlankView(loading, err) {
	return {
		loading,
		settings: null,
		error: err,
		unavailable: null,
		saving: false,
		saved: false,
		saveError: null,
		failedDraft: null,
		failedPatch: null,
		localeError: null
	};
}
function useSettings(workspace) {
	const [view, setView] = (0, react.useState)(() => makeSettingsBlankView(Boolean(workspace), null));
	(0, react.useEffect)(() => {
		if (!workspace) {
			setView(makeSettingsBlankView(false, "no-workspace"));
			return;
		}
		setView(makeSettingsBlankView(true, null));
		return subscribeSettings(workspace, (next) => {
			setView(next);
		});
	}, [workspace]);
	return view;
}
function syncSettingsLocale(workspace, locale) {
	const current = settingsEntry(workspace);
	if (!current || current.listeners.length === 0) return;
	if (current.localeWanted !== locale) {
		current.localeWanted = locale;
		current.localeRetryCount = 0;
		if (current.localeError) {
			current.localeError = null;
			notifySettings(current);
		}
		clearLocaleRetry(current);
	}
	if (current.localeSyncing || current.saving || !current.persisted) return;
	const next = settingsLocalePatch(settingsForSave(current.persisted, current.persisted), locale);
	if (!next) {
		current.localeRetryCount = 0;
		if (current.localeError) {
			current.localeError = null;
			notifySettings(current);
		}
		clearLocaleRetry(current);
		return;
	}
	current.localeSyncing = true;
	const syncGeneration = settingsGeneration.value;
	saveSettings(workspace, next, current.localeRetryCount === 0 ? { locale: next.locale } : null).then((saved) => {
		if (syncGeneration !== settingsGeneration.value) return;
		current.localeSyncing = false;
		if (current.listeners.length === 0 || !current.localeWanted) return;
		if (current.localeWanted !== locale) {
			syncSettingsLocale(current.workspace, current.localeWanted);
			return;
		}
		if (saved) {
			current.localeRetryCount = 0;
			if (current.localeError) {
				current.localeError = null;
				notifySettings(current);
			}
			clearLocaleRetry(current);
		} else {
			current.localeError = locale;
			notifySettings(current);
			scheduleLocaleRetry(current, locale);
		}
	});
}
function useRunSettings(workspace, locale) {
	const view = useSettings(workspace);
	(0, react.useEffect)(() => {
		if (workspace && locale) syncSettingsLocale(workspace, locale);
	}, [
		workspace,
		locale,
		view.settings,
		view.loading
	]);
	return view;
}
/** Drop every cached settings entry and its retry timer; a fresh client starts empty. */
function resetSettings() {
	bump(settingsGeneration);
	Object.keys(settingsCache).forEach((key) => {
		const cur = settingsCache[key];
		if (cur) {
			clearReadRetry(cur);
			clearLocaleRetry(cur);
			if (cur.unsubscribeSync) cur.unsubscribeSync();
		}
	});
	settingsCache = {};
	resetDefaultWorkspaceName();
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/enhancements.tsx
function BizSimCommandIcon(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: props.size ?? 14 });
}
function warnOptional(scope, err) {
	if (typeof console !== "undefined" && typeof console.warn === "function") console.warn(`bizsim: optional ${scope} unavailable`, err);
}
function readService(scope, name) {
	if (!scope) return null;
	if (typeof scope.get === "function") return scope.get(name) ?? null;
	if (name in scope) return Reflect.get(scope, name) ?? null;
	return null;
}
function sessionCwdOf(ctx, sessionId) {
	const sessions = ctx?.sessions;
	const list = sessions?.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null;
	return (list?.byId && sessionId ? list.byId[sessionId] : null)?.cwd;
}
function registerCommands(ctx, commandUi, t) {
	const regBizSim = commandUi.register({
		name: "bizsim",
		label: () => tr(t, "tab.title"),
		description: () => tr(t, "cmd.bizsimDesc"),
		icon: BizSimCommandIcon,
		available: (session) => Boolean(session && (session.sessionId || session.cwd)),
		ui: {
			kind: "popupSelect",
			options: () => Promise.resolve([
				{
					id: "brief",
					label: tr(t, "hub.brief")
				},
				{
					id: "process",
					label: tr(t, "process.title")
				},
				{
					id: "settings",
					label: tr(t, "settings.title")
				},
				{
					id: "cases",
					label: tr(t, "cases.title")
				}
			]),
			onSelect: (option) => {
				if (option?.id === "cases") {
					const layout = readService(ctx, "layout");
					if (layout && typeof layout.selectPanel === "function") layout.selectPanel(CASES_ID);
					return;
				}
				const section = option?.id || "brief";
				openCockpitTab(ctx.sidebarRight, section);
			}
		}
	});
	const regPace = commandUi.register({
		name: "pace",
		label: () => tr(t, "settings.pace"),
		description: () => tr(t, "cmd.paceDesc"),
		icon: BizSimCommandIcon,
		available: (session) => Boolean(session && (session.cwd || sessionCwdOf(ctx, session.sessionId))),
		ui: {
			kind: "popupSelect",
			options: () => Promise.resolve([
				"auto",
				"fast",
				"medium",
				"slow"
			].map((id) => ({
				id,
				label: tr(t, `settings.pace.${id}`)
			}))),
			onSelect: (option, session) => {
				const sid = session?.sessionId;
				const cwd = session?.cwd || sessionCwdOf(ctx, sid);
				if (!cwd) throw new Error(tr(t, "settings.noWorkspace"));
				if (isDshDefaultWorkspacePath(cwd)) throw new Error(tr(t, "settings.dshDefaultWorkspace"));
				const rec = settingsEntry(cwd);
				const loaded = rec ? rec.persisted ?? rec.settings : null;
				const patch = {
					pace: option.id,
					pace_text: ""
				};
				const base = loaded ? { ...loaded } : null;
				const next = base ? {
					...base,
					...patch
				} : patch;
				if (base) updateSettings(cwd, next);
				return Promise.resolve(saveSettingsDraft(cwd, next, base ? patch : null)).then((saved) => {
					if (!saved) {
						const latest = settingsEntry(cwd);
						throw new Error(latest?.saveError || tr(t, "settings.saveFailed", "save failed"));
					}
					return saved;
				});
			}
		}
	});
	return () => {
		if (typeof regBizSim === "function") regBizSim();
		if (typeof regPace === "function") regPace();
	};
}
function desiredWatchTargets(entry, dir) {
	const runPath = entry?.data?.run?.path ? entry.data.run.path.trim() : "";
	if (!runPath) return dir ? [dir] : [];
	return [
		runPath,
		`${runPath}/assessment`,
		`${runPath}/basis`,
		`${runPath}/scenarios`,
		`${runPath}/deliverables`,
		`${runPath}/panel`
	];
}
function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
	const wf = workspaceFiles ?? remote?.workspaceFiles;
	if (!remote || typeof remote.$stream !== "function" || !wf || typeof wf.changes !== "function") return;
	const createStream = remote.$stream.bind(remote);
	const watchChanges = wf.changes.bind(wf);
	const streamsByKey = /* @__PURE__ */ new Map();
	const openWatch = (key, sid, targetPath) => {
		let map = streamsByKey.get(key);
		if (!map) {
			map = /* @__PURE__ */ new Map();
			streamsByKey.set(key, map);
		}
		if (map.has(targetPath)) return;
		try {
			const stream = createStream({
				name: `bizsim:${targetPath}`,
				open: (lifetime) => watchChanges(sid, targetPath, lifetime),
				ended: () => /* @__PURE__ */ new Error("bizsim watch ended")
			});
			map.set(targetPath, stream);
			Promise.resolve().then(async () => {
				for await (const item of stream) {
					if (streamsByKey.get(key)?.get(targetPath) !== stream) break;
					if (item.value?.kind === "ready" && typeof item.accept === "function") item.accept();
					if (item.value?.kind === "change") {
						refreshProjection(key);
						attach(key);
					}
				}
			}).catch((err) => {
				warnOptional("workspaceFiles stream", err);
			});
		} catch (err) {
			warnOptional("workspaceFiles watch", err);
		}
	};
	const attach = (key) => {
		if (!key || !/^session:/.test(key)) return;
		const sid = key.slice(8);
		const dir = sessionCwdOf(ctx, sid) ?? sessionCwdOf(scope, sid);
		const targets = desiredWatchTargets(store[key], dir);
		const map = streamsByKey.get(key);
		if (map) {
			for (const [existing, old] of map) if (!targets.includes(existing)) {
				map.delete(existing);
				if (typeof old.dispose === "function") old.dispose();
			}
		}
		targets.forEach((targetPath) => {
			openWatch(key, sid, targetPath);
		});
	};
	const detach = (key) => {
		const map = streamsByKey.get(key);
		if (!map) return;
		streamsByKey.delete(key);
		for (const s of map.values()) if (typeof s.dispose === "function") s.dispose();
	};
	for (const key of Object.keys(store)) {
		const current = store[key];
		if (current && (current.started || current.listeners.length > 0)) attach(key);
	}
	const unsubStore = onStoreSubscribe((key, active) => {
		if (active) attach(key);
		else detach(key);
	});
	const unsubData = onStoreData((key) => {
		const current = store[key];
		if (current && (current.started || current.listeners.length > 0)) attach(key);
	});
	return () => {
		unsubStore();
		unsubData();
		for (const key of [...streamsByKey.keys()]) detach(key);
	};
}
function installHeadlessLocaleSync(ctx, localeId) {
	const activeUnsubs = /* @__PURE__ */ new Map();
	const disposers = [];
	const readLocale = () => {
		try {
			return typeof localeId === "function" ? localeId() : "zh";
		} catch {
			return "zh";
		}
	};
	const syncAll = () => {
		const nextLocale = readLocale();
		const seen = /* @__PURE__ */ new Set();
		const addWs = (ws) => {
			if (typeof ws === "string" && ws && !isDshDefaultWorkspacePath(ws)) seen.add(ws);
		};
		try {
			const byId = (ctx.sessions?.list && typeof ctx.sessions.list.getSnapshot === "function" ? ctx.sessions.list.getSnapshot() : null)?.byId ?? {};
			for (const s of Object.values(byId)) addWs(s?.cwd);
		} catch (err) {
			warnOptional("headless locale sessions", err);
		}
		try {
			const wsService = readService(ctx, "workspaces");
			const wsSnap = wsService?.list && typeof wsService.list.getSnapshot === "function" ? wsService.list.getSnapshot() : null;
			for (const item of wsSnap?.items ?? []) addWs(item.path);
		} catch (err) {
			warnOptional("headless locale workspaces", err);
		}
		for (const [ws, unsub] of activeUnsubs) if (!seen.has(ws)) {
			unsub();
			activeUnsubs.delete(ws);
		}
		for (const ws of seen) {
			if (!activeUnsubs.has(ws)) activeUnsubs.set(ws, subscribeSettings(ws, (snap) => {
				if (!snap.loading) syncSettingsLocale(ws, readLocale());
			}));
			syncSettingsLocale(ws, nextLocale);
		}
	};
	try {
		if (typeof ctx.locale.subscribe === "function") disposers.push(ctx.locale.subscribe(syncAll));
	} catch (err) {
		warnOptional("headless locale subscribe", err);
	}
	return () => {
		disposers.forEach((fn) => {
			fn();
		});
		for (const unsub of activeUnsubs.values()) unsub();
		activeUnsubs.clear();
	};
}
function mountEnhancements(ctx, t, opts) {
	const o = opts ?? {};
	const HeroOptionsEntry = o.HeroOptionsEntry;
	if (HeroOptionsEntry && typeof ctx.slots.inject === "function" && typeof ctx.slots.register === "function") ctx.effect(() => ctx.slots.inject("conversation.hero.options", () => ctx.slots.register({
		name: "conversation.hero.options",
		id: "bizsim-hero-options",
		order: 10,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HeroOptionsEntry, {
		...props,
		t,
		workspaces: o.workspaces ?? readService(ctx, "workspaces") ?? void 0,
		locale: o.localeId,
		localeSubscribe: o.localeSubscribe,
		resolveRemote: o.resolveRemote,
		onOpenCases: o.openCasesHub,
		onOpenSettings: () => {
			openCockpitTab(ctx.sidebarRight, "settings");
		}
	}))), "bizsim: hero options");
	if (typeof ctx.on === "function") {
		const onFn = ctx.on.bind(ctx);
		ctx.effect(() => onFn("connection/reset", () => {
			refreshAllProjections();
		}), "bizsim: connection reset sync");
	}
	if (typeof ctx.inject !== "function") return;
	try {
		ctx.inject(["commandUi"], (scope) => {
			const commandUi = readService(scope, "commandUi");
			if (!commandUi || typeof commandUi.register !== "function") return;
			scope.effect(() => registerCommands(ctx, commandUi, t), "bizsim: commands");
		});
	} catch (err) {
		warnOptional("commandUi", err);
	}
	try {
		ctx.inject(["shortcuts"], (scope) => {
			const shortcuts = readService(scope, "shortcuts");
			if (!shortcuts || typeof shortcuts.register !== "function") return;
			scope.effect(() => shortcuts.register({
				id: "bizsim.cockpit.open",
				label: () => tr(t, "tab.title"),
				aliases: [
					"bizsim",
					"cockpit",
					"brief"
				],
				defaults: {
					"desktop:macos": {
						code: "KeyJ",
						modifiers: ["primary", "shift"]
					},
					"desktop:windows": {
						code: "KeyJ",
						modifiers: ["primary", "shift"]
					},
					"desktop:linux": {
						code: "KeyJ",
						modifiers: ["primary", "shift"]
					},
					"web:macos": {
						code: "KeyJ",
						modifiers: [
							"primary",
							"alt",
							"shift"
						]
					},
					"web:windows": {
						code: "KeyJ",
						modifiers: [
							"primary",
							"alt",
							"shift"
						]
					}
				},
				regions: [
					"page",
					"editable",
					"terminal"
				],
				modals: [],
				resolve: (input) => {
					if (typeof ctx.sidebarRight.commandTarget === "function" && typeof ctx.sidebarRight.openTabFromTarget === "function") {
						const target = ctx.sidebarRight.commandTarget(input?.target);
						if (!target) return {
							status: "blocked",
							reason: tr(t, "brief.noWorkspace")
						};
						return {
							status: "handled",
							run: () => {
								ctx.sidebarRight.openTabFromTarget?.(KIND, target);
							}
						};
					}
					if (ctx.sidebarRight.mounted && typeof ctx.sidebarRight.mounted.getSnapshot === "function" && !ctx.sidebarRight.mounted.getSnapshot()) return {
						status: "blocked",
						reason: tr(t, "brief.noWorkspace")
					};
					return {
						status: "handled",
						run: () => {
							openCockpitTab(ctx.sidebarRight, "brief");
						}
					};
				}
			}), "bizsim: shortcut");
		});
	} catch (err) {
		warnOptional("shortcuts", err);
	}
	try {
		ctx.inject(["remote"], (scope) => {
			if (typeof ctx.on !== "function" && typeof scope.on === "function") {
				const onFn = scope.on.bind(scope);
				scope.effect(() => onFn("connection/reset", () => {
					refreshAllProjections();
				}), "bizsim: remote connection reset");
			}
		});
	} catch (err) {
		warnOptional("remote", err);
	}
	try {
		ctx.inject(["remote.agentPresets"], (scope) => {
			const agentPresets = readService(scope, "remote.agentPresets");
			if (agentPresets && typeof agentPresets.list === "function") scope.effect(() => {
				setOptionalRemote({ agentPresets });
				return () => {
					setOptionalRemote(null);
				};
			}, "bizsim: quickstart remote");
		});
	} catch (err) {
		warnOptional("remote.agentPresets", err);
	}
	try {
		ctx.inject(["remote", "remote.workspaceFiles"], (scope) => {
			const remote = readService(scope, "remote");
			const workspaceFiles = readService(scope, "remote.workspaceFiles");
			if (remote) scope.effect(() => watchWorkspaceFiles(ctx, scope, remote, workspaceFiles), "bizsim: remote workspaceFiles");
		});
	} catch (err) {
		warnOptional("remote.workspaceFiles", err);
	}
}

//#endregion
//#region packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
function renderCaseStatusOrNotReady(opts) {
	const guardBody = renderCaseGuardState({
		t: opts.t,
		status: opts.vm.status,
		workspace: opts.vm.workspace,
		cwd: opts.cwd,
		sessionId: opts.sessionId,
		runPath: opts.vm.runPath,
		finalExists: opts.vm.finalExists,
		openDocument: opts.openDocument
	});
	if (guardBody) return guardBody;
	if (opts.vm.status !== "not_ready") return null;
	const isBlankViewer = opts.vm.capabilities.readonly;
	return briefNotReady({
		t: opts.t,
		p: opts.projection ?? {},
		cwd: opts.cwd ?? "",
		sessionId: opts.sessionId ?? null,
		readonly: isBlankViewer,
		openDocument: opts.openDocument,
		inputActions: isBlankViewer ? null : opts.inputActions,
		openView: opts.openView,
		onResumePendingCase: opts.onResumePendingCase
	});
}
function objectRows(value) {
	return Array.isArray(value) ? value.filter((item) => Boolean(item) && typeof item === "object") : [];
}
function briefNotReady(props) {
	const t = props.t;
	const p = props.p;
	const missing = asList(p.missing);
	const completeness = p.readiness?.completeness;
	const briefMissing = missing.find((item) => item.field === "brief");
	const unreadable = Boolean(briefMissing && (completeness === "unreadable:brief" || !completeness && /unreadable|not valid JSON|Unexpected end|parse/i.test(briefMissing.why ?? "")));
	const vm = deriveCaseViewModel({
		projection: p,
		readonly: props.readonly,
		inputActions: props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	});
	const runPath = vm.runPath;
	const finalExists = vm.finalExists;
	if (unreadable && briefMissing) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.unreadable") }),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "brief.unreadableHint") }),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-note",
			children: briefMissing.why ?? ""
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FinalLink, {
			cwd: props.cwd,
			sessionId: props.sessionId,
			preferRunHref: props.preferRunHref,
			runPath,
			finalExists,
			openDocument: props.openDocument,
			label: tr(t, "brief.final")
		})
	] });
	const seen = {};
	const humanItems = [];
	for (const item of missing) {
		const key = missingCategoryKey(item.field);
		if (!seen[key]) {
			seen[key] = true;
			humanItems.push(key);
		}
	}
	if (humanItems.length === 0) humanItems.push("brief.missingOther");
	const phase = p.run?.phase ? tr(t, `phase.${p.run.phase}`, p.run.phase) : null;
	const isLive = !props.readonly && Boolean(p.run?.phase && p.run.phase !== "closed");
	const question = typeof p.run?.question === "string" && p.run.question.trim() ? p.run.question.trim() : null;
	const liveSteps = asList(p.process?.steps).filter((step) => step.state !== "n/a");
	const canDraft = vm.canDraftInComposer;
	const canResumePending = vm.canResumeInChat;
	const pendingHitl = vm.pendingHitl;
	const pendingAsk = vm.pendingAsk;
	const pendingType = pendingHitl?.type ?? "";
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(StateBox, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-notready-head",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: tr(t, isLive ? "brief.inProgress" : "brief.notReady") }),
				phase ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
					tone: isLive ? "info" : "neutral",
					children: phase
				}) : null,
				pendingHitl ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
					tone: "warn",
					children: pendingType === "blocked" ? tr(t, "hitl.blocked") : tr(t, `hitl.${pendingType}`, pendingType)
				}) : null
			]
		}),
		question ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-live-question",
			children: question
		}) : null,
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(LiveStepStrip, {
			t,
			steps: liveSteps,
			className: "bsim-live-steps"
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-notready-lead",
			children: tr(t, "brief.notReadyLead")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "bsim-notready-list",
			children: humanItems.map((key) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: tr(t, key) }, key))
		}),
		pendingAsk ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-ask",
			style: { marginTop: 8 },
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "bsim-ask-question",
					children: text(pendingAsk.question, tr(t, `hitl.question.${pendingType}`, ""))
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AskOptions, {
					t,
					ask: pendingAsk,
					footnote: props.readonly ? null : tr(t, "brief.answer")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
					className: "bsim-next",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: `${tr(t, "brief.next")}: ` }), nextStepLabel(t, p)]
				})
			]
		}) : null,
		canResumePending ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-notready-actions",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				variant: "primary",
				size: "sm",
				onClick: () => {
					props.onResumePendingCase?.(runPath, {
						type: pendingType,
						question: pendingHitl?.question || pendingAsk?.question || ""
					});
				},
				children: tr(t, "viewer.resumePendingInChat")
			})
		}) : null,
		canDraft ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-notready-actions",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				variant: "primary",
				size: "sm",
				onClick: () => {
					props.inputActions?.setDraft?.(tr(t, "brief.notReadyDraft"));
					props.openView?.("chat", "");
				},
				children: tr(t, "brief.askInChat")
			})
		}) : null,
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(NotReadyTechDetails, {
			t,
			missing
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FinalLink, {
			cwd: props.cwd,
			sessionId: props.sessionId,
			preferRunHref: props.preferRunHref,
			runPath,
			finalExists,
			openDocument: props.openDocument,
			label: tr(t, "brief.final")
		})
	] });
}

//#endregion
//#region packages/bizsim-pack/src/client/decision/charts.tsx
function statusTone(status) {
	if (status === "usable") return "success";
	if (status === "conditional") return "warn";
	if (status === "missing" || status === "conflicting") return "danger";
	return "neutral";
}
function verdictTone$1(bucket) {
	if (bucket === "support") return "success";
	if (bucket === "oppose") return "danger";
	if (bucket === "conditional") return "warn";
	return "neutral";
}
function EvidenceCoverageBar(props) {
	const t = props.t;
	const ev = props.evidence ?? {};
	const total = Number(ev.total) || 0;
	if (total <= 0) return null;
	const usable = Number(ev.usable) || 0;
	const conditional = Number(ev.conditional) || 0;
	const missing = Number(ev.missing) || 0;
	const conflicting = ev.conflicting !== void 0 ? Math.max(0, ev.conflicting || 0) : Math.max(0, total - usable - conditional - missing);
	const segs = [
		[
			"usable",
			usable,
			tr(t, "studio.covUsable")
		],
		[
			"conditional",
			conditional,
			tr(t, "studio.covConditional")
		],
		[
			"missing",
			missing,
			tr(t, "studio.covMissing")
		],
		[
			"conflicting",
			conflicting,
			tr(t, "studio.covConflicting")
		]
	].filter((row) => row[1] > 0);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-cov-wrap",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-cov-bar",
			role: "img",
			"aria-label": tr(t, "studio.covLabel"),
			children: segs.map((row) => {
				const pct = Math.max(4, Math.round(row[1] / total * 100));
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: `bsim-cov-seg bsim-cov-seg--${row[0]}`,
					style: { width: `${pct}%` },
					title: `${row[2]} ${row[1]}`
				}, row[0]);
			})
		}), !props.compact ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-cov-legend",
			children: segs.map((row) => {
				const dotClass = row[0] === "usable" ? "done" : row[0] === "conditional" ? "rework" : row[0] === "missing" ? "blocked" : "pending";
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "bsim-cov-key",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: `bsim-dot bsim-dot--${dotClass}` }), `${row[2]} ${row[1]}`]
				}, row[0]);
			})
		}) : null]
	});
}
function BasisRefChip(props) {
	const t = props.t;
	const refId = (props.refId ?? "").trim();
	if (!refId) return null;
	const item = props.basisMap?.[refId];
	const src = item?.source_ref && props.sourceMap ? props.sourceMap[item.source_ref] : props.sourceMap?.[refId];
	const openDoc = props.openDocument;
	const runPath = props.runPath;
	const chip = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		className: "bsim-ref-chip",
		onClick: openDoc && runPath ? () => {
			openDoc(props.sessionId ?? "", runPath, "basis/BASIS.md");
		} : void 0,
		title: item ? `${refId}${item.label ? `: ${item.label}` : ""}` : refId,
		children: refId
	});
	if (!item && !src) return chip;
	const statusLabel = item?.status ? tr(t, `studio.status.${item.status}`, item.status) : null;
	const card = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-hc",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-hc-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: refId + (item?.label ? ` · ${item.label}` : "") }), statusLabel && item ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
					tone: statusTone(item.status),
					children: statusLabel
				}) : null]
			}),
			item && (item.value !== void 0 || item.unit) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-hc-val",
				children: `${text(item.value, "")}${item.unit ? ` ${item.unit}` : ""}${item.scope ? ` · ${item.scope}` : ""}`
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-hc-meta",
				children: [src ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: `${tr(t, "view.source")}: ${src.id}${src.locator ? ` (${src.locator})` : ""}` }) : null, item?.materiality ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: `${tr(t, "studio.materiality")}: ${tr(t, `studio.materiality.${item.materiality}`, item.materiality)}` }) : null]
			})
		]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshHoverCard, {
		anchor: chip,
		content: card,
		fallbackTitle: item ? `${refId} · ${text(item.label, "")} ${text(item.value, "")}` : refId
	});
}
const EFFECT_MULTIPLIERS = {
	k: 1e3,
	m: 1e6,
	b: 1e9,
	"万": 1e4,
	"亿": 1e8
};
const EFFECT_PATTERN = new RegExp([
	"^([+\\-\\u00b1]?)\\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\\s*(\\d+(?:\\.\\d+)?)\\s*",
	"(?:(k|m|b|\\u4e07|\\u4ebf)(?=$|[\\s/$€£¥%\\u5143\\u4eba])(?:\\u5143|\\u4eba\\u6c11\\u5e01)?\\s*)?",
	"(?:(?:%|pp|bp|x|×|EUR|USD|CNY|RMB|\\u4eba\\u6c11\\u5e01|\\u5143)\\s*)?",
	"(?:(?:\\/|\\u6bcf)?\\s*(?:months?|mo|days?|yrs?|years?|\\u4e2a?\\u6708|\\u5e74|\\u5929|\\u65e5))?$"
].join(""), "i");
function parseEffect(raw) {
	if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
	if (typeof raw !== "string") return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;
	const match = trimmed.replace(/(\d),(?=\d{3}(?:\b|[^\d]))/g, "$1").match(EFFECT_PATTERN);
	if (!match) return null;
	const sign = match[1] === "-" ? "-" : "";
	const mult = match[3] ? EFFECT_MULTIPLIERS[match[3].toLowerCase()] ?? 1 : 1;
	const num = Number(`${sign}${match[2] ?? ""}`) * mult;
	return Number.isFinite(num) ? num : null;
}
function sensitivityUnitGroup(raw) {
	const u = typeof raw === "string" ? raw.trim() : "";
	if (!u) return "raw";
	if (/^(?:%|pct|percent|pp|\u767e\u5206\u70b9)$/i.test(u)) return "pct";
	if (/^(?:eur|€|\u6b27\u5143)$/i.test(u)) return "eur";
	if (/^(?:cny|rmb|\u5143|\u4eba\u6c11\u5e01)$/i.test(u)) return "cny";
	if (/^(?:usd|\$|\u7f8e\u5143)$/i.test(u)) return "usd";
	return u.toLowerCase();
}
function formatSensitivityEffect(effectText, rawUnit, rawPeriod) {
	let out = text(effectText, "");
	const unit = typeof rawUnit === "string" ? rawUnit.trim() : "";
	if (unit && out) {
		const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		if (!new RegExp(`(?:^|\\s|\\d)${escaped}$`, "i").test(out)) out += ` ${unit}`;
	} else if (unit) out += unit;
	if (rawPeriod) out += ` / ${rawPeriod}`;
	return out;
}
function SensitivityTornado(props) {
	const t = props.t;
	const rows = [...asList(props.change)];
	if (rows.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
		muted: true,
		children: tr(t, "view.none")
	});
	rows.sort((a, b) => {
		const ea = parseEffect(a.effect);
		const eb = parseEffect(b.effect);
		if (ea === null && eb === null) return 0;
		if (ea === null) return 1;
		if (eb === null) return -1;
		return Math.abs(eb) - Math.abs(ea);
	});
	const maxAbsByGroup = {};
	for (const item of rows) {
		if (item.not_computed) continue;
		const val = parseEffect(item.effect);
		if (val === null) continue;
		const grp = sensitivityUnitGroup(item.unit);
		const absVal = Math.abs(val);
		const prevMax = maxAbsByGroup[grp];
		if (!prevMax || absVal > prevMax) maxAbsByGroup[grp] = absVal;
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-sens-list",
		children: rows.slice(0, 8).map((item, idx) => {
			const isUncomputed = Boolean(item.not_computed);
			const val = !isUncomputed ? parseEffect(item.effect) : null;
			const neg = val !== null ? val < 0 : /^-\s*/.test(text(item.effect, ""));
			const groupMax = maxAbsByGroup[sensitivityUnitGroup(item.unit)] ?? 1;
			const ratio = val !== null ? Math.max(.08, Math.min(1, Math.abs(val) / groupMax)) : 0;
			const barWidth = Math.round(ratio * 220);
			const fillToken = neg ? "var(--dsw-alias-state-error-primary)" : "var(--dsw-alias-state-success-primary)";
			const refMatch = item.source ? item.source.trim().match(/^B-\d+/) : null;
			const refId = refMatch ? refMatch[0] : void 0;
			const uncomputedLabel = isUncomputed ? typeof item.not_computed === "string" && item.not_computed.trim() ? item.not_computed : text(item.reason, tr(t, "studio.notComputed")) : text(item.reason, text(item.effect, tr(t, "studio.notComputed")));
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-sens-row",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-sens-name",
						children: [text(item.variable, ""), refId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BasisRefChip, {
							t,
							refId,
							basisMap: props.basisMap,
							sourceMap: props.sourceMap,
							sessionId: props.sessionId,
							runPath: props.runPath,
							openDocument: props.openDocument
						}) : null]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-sens-sub",
						children: `${tr(t, "view.currentValue", "current")} ${text(item.current, "—")} · ${tr(t, "view.threshold", "threshold")} ${text(item.threshold, tr(t, "view.none"))}`
					})] }),
					isUncomputed || val === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-sens-uncomputed",
						children: uncomputedLabel
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
						width: "100%",
						height: 22,
						viewBox: "0 0 240 22",
						preserveAspectRatio: "none",
						role: "img",
						"aria-label": text(item.variable, "sensitivity"),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
							x: 0,
							y: 7,
							width: 240,
							height: 8,
							rx: 4,
							fill: "var(--dsw-alias-border-l1)"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
							x: 0,
							y: 7,
							width: barWidth,
							height: 8,
							rx: 4,
							fill: fillToken,
							opacity: .84
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: `bsim-sens-val ${neg ? "bsim-sens-val--neg" : "bsim-sens-val--pos"}`,
						children: isUncomputed ? "—" : formatSensitivityEffect(item.effect, item.unit, item.period)
					})
				]
			}, `sens-${idx}`);
		})
	});
}
function PanelSpectrumMatrix(props) {
	const t = props.t;
	const verdicts = asList(props.verdicts);
	if (verdicts.length === 0) return null;
	const counts = {
		support: 0,
		conditional: 0,
		oppose: 0
	};
	for (const v of verdicts) {
		const bucket = v.bucket;
		if (bucket === "support" || bucket === "conditional" || bucket === "oppose") counts[bucket] += 1;
	}
	const total = Math.max(1, verdicts.length);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "bsim-card bsim-studio-panel",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-card-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-card-title",
					children: `${tr(t, "studio.panelTitle")} (${verdicts.length})`
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-studio-actions",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "success",
							children: `${tr(t, "studio.panelSupport")} ${counts.support}`
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "warn",
							children: `${tr(t, "studio.panelConditional")} ${counts.conditional}`
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "danger",
							children: `${tr(t, "studio.panelOppose")} ${counts.oppose}`
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-cov-bar",
				role: "img",
				"aria-label": tr(t, "studio.panelTitle"),
				children: [
					counts.support > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-cov-seg bsim-cov-seg--usable",
						style: { width: `${Math.round(counts.support / total * 100)}%` }
					}) : null,
					counts.conditional > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-cov-seg bsim-cov-seg--conditional",
						style: { width: `${Math.round(counts.conditional / total * 100)}%` }
					}) : null,
					counts.oppose > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-cov-seg bsim-cov-seg--missing",
						style: { width: `${Math.round(counts.oppose / total * 100)}%` }
					}) : null
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-panel-grid",
				children: verdicts.map((seat, idx) => {
					const label = seat.verdict ? tr(t, `panel.${seat.verdict}`, seat.verdict) : "—";
					const conf = confidenceDisplay(seat.confidence);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-seat-card",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "bsim-seat-head",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: text(seat.lens, "") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
									tone: verdictTone$1(seat.bucket),
									children: label + (conf ? ` · ${conf.text}` : "")
								})]
							}),
							conf ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Meter, {
								level: conf.level,
								label: String(seat.confidence ?? "")
							}) : null,
							seat.top_risks?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
								className: "bsim-seat-list",
								children: seat.top_risks.slice(0, 2).map((r, ri) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: r }, `r-${ri}`))
							}) : null,
							seat.kill_criteria?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "bsim-seat-kill",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: `${tr(t, "view.kill", "kill")}: ` }), seat.kill_criteria[0]]
							}) : null,
							seat.dissent_note ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-sens-sub",
								children: seat.dissent_note
							}) : null
						]
					}, `${seat.lens ?? "seat"}-${idx}`);
				})
			})
		]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/decision/brief.tsx
function Brief(props) {
	const t = props.t;
	const sessionInfo = props.useSessions ? props.useSessions((state) => state.byId && props.sessionId ? state.byId[props.sessionId] : void 0) : void 0;
	const cwd = sessionInfo?.cwd;
	const key = cwdKey(props, cwd);
	const view = useProjection(key);
	const bindRef = (0, react.useRef)(null);
	const bindAttemptsRef = (0, react.useRef)({
		scope: "",
		count: 0
	});
	const [bindRetry, setBindRetry] = (0, react.useState)(0);
	const reloadRef = (0, react.useRef)(view.reload);
	reloadRef.current = view.reload;
	const noCase = projectionState(view).kind === "no-case";
	(0, react.useEffect)(() => {
		const scope = `${props.sessionId ?? ""}|${cwd ?? ""}`;
		if (!noCase) {
			bindRef.current = null;
			bindAttemptsRef.current = {
				scope,
				count: 0
			};
			return;
		}
		if (bindAttemptsRef.current.scope !== scope) bindAttemptsRef.current = {
			scope,
			count: 0
		};
		if (!props.sessionId || !cwd) return void 0;
		let alive = true;
		let retryTimer = null;
		const scheduleBindRetry = () => {
			if (!alive || retryTimer !== null || typeof setTimeout !== "function") return;
			if (bindAttemptsRef.current.scope !== scope || bindAttemptsRef.current.count >= 3) return;
			bindAttemptsRef.current.count += 1;
			retryTimer = setTimeout(() => {
				retryTimer = null;
				if (alive) setBindRetry((value) => value + 1);
			}, POLL_MS);
			unrefTimer(retryTimer);
		};
		fetch("bizsim/cases", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ paths: [cwd] }),
			cache: "no-store"
		}).then(async (response) => response.ok ? await response.json() : null).then((data) => {
			if (!alive || !data) return void 0;
			const rows = data.cases ?? [];
			let matchPath = null;
			for (const ws of rows) {
				for (const run of ws.runs ?? []) if (run.isRun && run.sessionId === props.sessionId) {
					matchPath = run.path;
					break;
				}
				if (matchPath) break;
			}
			if (!matchPath) return void 0;
			const token = `${props.sessionId ?? ""}|${matchPath}`;
			if (bindRef.current === token) return void 0;
			bindRef.current = token;
			return fetch("bizsim/session/enter", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					sessionId: props.sessionId,
					run: matchPath
				}),
				cache: "no-store"
			}).then((response) => {
				if (!response.ok) {
					if (bindRef.current === token) bindRef.current = null;
					if (alive) scheduleBindRetry();
					return;
				}
				if (alive) reloadRef.current?.();
			}).catch(() => {
				if (bindRef.current === token) bindRef.current = null;
				if (alive) scheduleBindRetry();
			});
		}).catch((err) => {
			if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: case lookup for auto-bind failed", err);
		});
		return () => {
			alive = false;
			if (retryTimer !== null) {
				clearTimeout(retryTimer);
				retryTimer = null;
			}
		};
	}, [
		props.sessionId,
		cwd,
		noCase,
		bindRetry
	]);
	const p = view.data;
	const vm = deriveCaseViewModel({
		view,
		session: props.session ?? sessionInfo,
		cwd,
		missingWorkspace: !cwd && !props.sessionId,
		inputActions: props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	});
	const isBlankViewer = vm.capabilities.readonly;
	const level = p?.process?.level ? tr(t, `level.${p.process.level}`, p.process.level) : null;
	const readiness = p?.readiness?.state ? {
		label: tr(t, `readiness.${p.readiness.state}`, p.readiness.state),
		tone: toneForReadiness(p.readiness.state)
	} : null;
	const body = renderCaseStatusOrNotReady({
		t,
		vm,
		projection: p,
		cwd,
		sessionId: props.sessionId,
		openDocument: props.openDocument,
		inputActions: props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	}) ?? briefDocument({
		t,
		p: p ?? {},
		cwd: cwd ?? "",
		sessionId: props.sessionId ?? null,
		readonly: isBlankViewer,
		openDocument: props.openDocument,
		onOpenDecision: props.onOpenDecision,
		openView: props.openView,
		onResumePendingCase: props.onResumePendingCase
	});
	if (props.embedded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-embedded",
		children: body
	});
	const caseId = p?.run?.id ?? null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CockpitShell, {
		kind: "cockpit",
		header: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SurfaceHeader, {
			t,
			title: tr(t, "brief.title"),
			level: [level, caseId].filter(Boolean).join(" · ") || null,
			readiness,
			asOf: p?.run?.as_of ?? null,
			locale: props.locale
		}),
		children: body
	});
}
function briefDocument(props) {
	const t = props.t;
	const p = props.p;
	const cwd = props.cwd;
	const b = p.brief ?? {};
	const call = b.call ?? {};
	const crux = b.crux ?? [];
	const vm = deriveCaseViewModel({
		projection: p,
		allowImplicitReadiness: true,
		readonly: props.readonly,
		onResumePendingCase: props.onResumePendingCase
	});
	const ask = vm.ask;
	const against = b.against ?? {};
	const gaps = b.gaps ?? [];
	const degraded = vm.degraded;
	const recommendation = vm.recommendation ? tr(t, `recommendation.${vm.recommendation}`, vm.recommendation) : null;
	const confidence = vm.confidence ? tr(t, `confidence.${vm.confidence}`, vm.confidence) : null;
	const counter = [];
	for (const item of objectRows(against.dissent).slice(0, 2)) counter.push({
		label: `${tr(t, "brief.againstDissent")} ${text(item.lens, "")}`,
		body: text(item.claim, "") + (item.what_would_resolve || item.resolved_by ? ` — ${tr(t, "view.resolve", "resolve")}: ${text(item.what_would_resolve, text(item.resolved_by, ""))}` : "")
	});
	if (counter.length === 0) for (const item of objectRows(against.red_team).slice(0, 2)) counter.push({
		label: tr(t, "brief.againstRedTeam"),
		body: text(item.failure_mode, "") + (item.kill_criterion ? ` — ${tr(t, "view.trigger")}: ${text(item.kill_criterion, "")}` : "")
	});
	const next = nextStepLabel(t, p);
	const heroTone = call.recommendation ? ` bsim-hero--${call.recommendation.replace(/[^a-z_]/gi, "")}` : "";
	const hitlType = p.ask?.hitl?.type ?? null;
	const hitlFocus = hitlType === "H1" || hitlType === "H2" || hitlType === "review_route" || hitlType === "candidate_selection" || hitlType === "candidate_disposition";
	const focusClass = hitlFocus ? "bsim-section--highlight" : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-doc",
		children: [
			degraded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-state bsim-state--error",
				style: { marginBottom: 10 },
				children: tr(t, "brief.degraded")
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: `bsim-hero${heroTone}`,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-hero-meta",
						children: [
							recommendation ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
								tone: toneForRecommendation(call.recommendation),
								children: recommendation
							}) : null,
							confidence ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "bsim-hero-confidence",
								children: [confidence, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Meter, {
									level: call.confidence,
									label: confidence
								})]
							}) : null,
							typeof props.onOpenDecision === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
								variant: "ghost",
								size: "sm",
								className: "bsim-ml-auto",
								onClick: props.onOpenDecision,
								children: tr(t, "ambient.openStudio")
							}) : null
						]
					}),
					hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshMarkdown, {
						className: "bsim-hero-reason",
						text: text(call.confidence_reason, ""),
						t
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "bsim-hero-reason",
						children: text(call.confidence_reason, "")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-brief-meta-strip",
						children: [
							call.owner ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${tr(t, "view.owner")}: ${call.owner}` }) : null,
							call.clock ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${tr(t, "view.clock")}: ${call.clock}` }) : null,
							call.reversibility ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: reversibilityLabel(t, call.reversibility) }) : null,
							call.review_date ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${tr(t, "view.review")}: ${call.review_date}` }) : null
						]
					}),
					call.trigger ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "bsim-note",
						style: { marginTop: 2 },
						children: `${tr(t, "view.trigger")}: ${call.trigger}`
					}) : null,
					p.reliability?.evidence ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(EvidenceCoverageBar, {
						t,
						evidence: p.reliability.evidence,
						compact: true
					}) : null,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: "bsim-note bsim-reliability",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: `${tr(t, "process.reliability")}: ` }), reliabilityText(t, p.reliability)]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ValidationConditions, {
						t,
						conditions: vm.conditions
					})
				]
			}),
			crux.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "brief.crux"),
				children: crux.slice(0, 3).map((item, index) => {
					const status = item.status ? tr(t, `crux.${item.status}`, item.status) : null;
					const cruxTone = item.status === "verified" ? "success" : item.status === "rejected" ? "danger" : "neutral";
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-crux",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "bsim-crux-head",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "bsim-crux-claim",
									children: text(item.claim, "")
								}), status ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
									tone: cruxTone,
									children: status
								}) : null]
							}),
							item.why ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "bsim-crux-why",
								children: text(item.why, "")
							}) : null,
							item.falsifier ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "bsim-note",
								children: `${tr(t, "brief.falsifier")}: ${text(item.falsifier, "")}`
							}) : null
						]
					}, index);
				})
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "brief.against"),
				className: focusClass,
				children: counter.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: counter.map((item, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
					muted: true,
					children: `${item.label}: ${item.body}`
				}, index)) }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
					muted: true,
					children: tr(t, "brief.noAgainst")
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "brief.gaps"),
				children: gaps.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: gaps.slice(0, 3).map((item, index) => {
					const impact = text(item.impact, text(item.why, tr(t, "view.notProvided")));
					return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
						muted: true,
						children: `${text(item.gap, "")} — ${tr(t, "brief.impact")}: ${impact}` + (item.route ? ` · ${tr(t, "view.route")}: ${text(item.route, "")}` : "") + (item.owner ? ` · ${tr(t, "brief.gapOwner")}: ${text(item.owner, "")}` : "") + (item.due ? ` · ${tr(t, "brief.gapDue")}: ${text(item.due, "")}` : "")
					}, index);
				}) }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
					muted: true,
					children: tr(t, "brief.noGaps")
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section, {
				title: tr(t, "brief.ask"),
				className: focusClass,
				children: [hitlFocus ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-hitl-cue",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
						tone: "warn",
						children: tr(t, `hitl.${hitlType}`, hitlType)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "bsim-note",
						style: { margin: 0 },
						children: tr(t, "brief.hitlFocus")
					})]
				}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-ask",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "bsim-ask-question",
							children: text(ask.question, "")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AskOptions, {
							t,
							ask,
							footnote: props.readonly || ask.recorded ? null : tr(t, "brief.answer")
						}),
						vm.canResumeInChat && vm.pendingHitl?.type ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "bsim-notready-actions",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
								variant: "primary",
								size: "sm",
								onClick: () => {
									props.onResumePendingCase?.(vm.runPath, {
										type: vm.pendingHitl?.type ?? "",
										question: vm.pendingHitl?.question || ask.question || ""
									});
								},
								children: tr(t, "viewer.resumePendingInChat")
							})
						}) : hitlType && !props.readonly ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "bsim-notready-actions bsim-hitl-return",
							children: typeof props.openView === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
								variant: "ghost",
								size: "sm",
								onClick: () => {
									props.openView?.("chat", "");
								},
								children: tr(t, "brief.answerInChat")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "bsim-note",
								style: {
									margin: 0,
									fontWeight: 500
								},
								children: tr(t, "brief.answerInChat")
							})
						}) : null
					]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
				className: "bsim-next",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: `${tr(t, "brief.next")}: ` }), next]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(EvidenceFooter, {
				t,
				cwd,
				sessionId: props.sessionId,
				preferRunHref: props.preferRunHref,
				runPath: vm.runPath,
				finalExists: vm.finalExists,
				openDocument: props.openDocument,
				finalLabel: tr(t, "brief.final"),
				steps: p.process?.steps
			})
		]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/studio-store.ts
const studioGeneration = createGeneration();
let studioVerdictsByKey = {};
let verdictListeners = [];
onStoreReset(() => {
	bump(studioGeneration);
	studioVerdictsByKey = {};
	verdictListeners = [];
});
function onStudioVerdicts(fn) {
	if (!verdictListeners.includes(fn)) verdictListeners.push(fn);
	return () => {
		verdictListeners = verdictListeners.filter((item) => item !== fn);
	};
}
function cachedStudioVerdicts(key) {
	const rows = key ? studioVerdictsByKey[key] : void 0;
	return Array.isArray(rows) ? rows : null;
}
function useStudio(key) {
	const [view, setView] = (0, react.useState)({
		loading: Boolean(key),
		data: null,
		error: null
	});
	(0, react.useEffect)(() => {
		if (!key) {
			setView({
				loading: false,
				data: null,
				error: "no-workspace"
			});
			return;
		}
		if (typeof fetch !== "function") {
			setView({
				loading: false,
				data: null,
				error: "fetch unavailable"
			});
			return;
		}
		setView({
			loading: true,
			data: null,
			error: null
		});
		let alive = true;
		const seq = { value: 0 };
		const fetchStudio = () => {
			const token = begin(seq, studioGeneration);
			fetch(projectionUrl(key, "studio"), { cache: "no-store" }).then(async (response) => {
				if (!response.ok) throw new Error(`studio HTTP ${response.status}`);
				return await response.json();
			}).then((data) => {
				if (!alive || !isCurrent(seq, studioGeneration, token)) return;
				if (Array.isArray(data.verdicts)) {
					studioVerdictsByKey[key] = data.verdicts;
					verdictListeners.slice().forEach((fn) => {
						fn(key);
					});
				}
				setView({
					loading: false,
					data,
					error: null
				});
			}).catch((err) => {
				if (!alive || !isCurrent(seq, studioGeneration, token)) return;
				setView((current) => ({
					loading: false,
					data: current.data,
					error: err instanceof Error ? err.message : String(err)
				}));
			});
		};
		let lastFp = projectionFingerprint(key);
		fetchStudio();
		const offData = onStoreData((changedKey) => {
			if (changedKey !== key) return;
			const nextFp = projectionFingerprint(key);
			if (!nextFp) return;
			if (!lastFp) {
				lastFp = nextFp;
				return;
			}
			if (nextFp !== lastFp) {
				lastFp = nextFp;
				fetchStudio();
			}
		});
		const onFocus = () => {
			fetchStudio();
		};
		if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("focus", onFocus);
		return () => {
			alive = false;
			offData();
			if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("focus", onFocus);
		};
	}, [key]);
	return view;
}

//#endregion
//#region packages/bizsim-pack/src/shared/what-if.ts
function n(args, key) {
	return args[key] ?? NaN;
}
const SHARED_FORMULAS = {
	"calc.revenue.v1": {
		params: ["customers", "arpu"],
		unit: "EUR",
		decimals: 2,
		compute: (a) => n(a, "customers") * n(a, "arpu")
	},
	"calc.cac.v1": {
		params: ["spend", "customers"],
		unit: "EUR",
		decimals: 2,
		compute: (a) => n(a, "spend") / n(a, "customers")
	},
	"calc.ltv.v1": {
		params: [
			"arpu",
			"margin",
			"lifetime_months"
		],
		unit: "EUR",
		decimals: 2,
		compute: (a) => n(a, "arpu") * n(a, "margin") * n(a, "lifetime_months")
	},
	"calc.runway.v1": {
		params: ["cash", "monthly_burn"],
		unit: "months",
		decimals: 2,
		compute: (a) => n(a, "cash") / n(a, "monthly_burn")
	},
	"calc.human_efficiency.v1": {
		params: ["revenue", "headcount"],
		unit: "CNY/person",
		decimals: 0,
		compute: (a) => n(a, "revenue") / n(a, "headcount")
	}
};
const SHARED_DOMAIN_CHECKS = {
	"calc.revenue.v1": (args) => {
		if (n(args, "customers") < 0) return "parameter customers must be >= 0";
		if (n(args, "arpu") < 0) return "parameter arpu must be >= 0";
		return null;
	},
	"calc.cac.v1": (args) => {
		if (n(args, "spend") < 0) return "parameter spend must be >= 0";
		if (n(args, "customers") <= 0) return "parameter customers must be > 0";
		return null;
	},
	"calc.ltv.v1": (args) => {
		if (n(args, "arpu") < 0) return "parameter arpu must be >= 0";
		if (n(args, "margin") < 0 || n(args, "margin") > 1) return "parameter margin must be within 0..1";
		if (n(args, "lifetime_months") < 0) return "parameter lifetime_months must be >= 0";
		return null;
	},
	"calc.runway.v1": (args) => {
		if (n(args, "cash") < 0) return "parameter cash must be >= 0";
		if (n(args, "monthly_burn") <= 0) return "parameter monthly_burn must be > 0";
		return null;
	},
	"calc.human_efficiency.v1": (args) => {
		if (n(args, "revenue") < 0) return "parameter revenue must be >= 0";
		if (n(args, "headcount") <= 0) return "parameter headcount must be > 0";
		return null;
	}
};
const DRIVER_DOMAIN_RULES = {
	"calc.revenue.v1:customers": { min: 0 },
	"calc.revenue.v1:arpu": { min: 0 },
	"calc.cac.v1:spend": { min: 0 },
	"calc.cac.v1:customers": {
		min: 0,
		strictPositive: true
	},
	"calc.ltv.v1:arpu": { min: 0 },
	"calc.ltv.v1:margin": {
		min: 0,
		max: 1
	},
	"calc.ltv.v1:lifetime_months": { min: 0 },
	"calc.runway.v1:cash": { min: 0 },
	"calc.runway.v1:monthly_burn": {
		min: 0,
		strictPositive: true
	},
	"calc.human_efficiency.v1:revenue": { min: 0 },
	"calc.human_efficiency.v1:headcount": {
		min: 0,
		strictPositive: true
	}
};
const UNIT_CURRENCY_PATTERNS = [
	["EUR", /\bEUR\b|€|欧元/i],
	["JPY", /\bJPY\b|日元/i],
	["USD", /\bUSD\b|\$|美元/i],
	["GBP", /\bGBP\b|£|英镑/i],
	["HKD", /\bHKD\b|港币|港元/i],
	["SGD", /\bSGD\b|新元/i],
	["CHF", /\bCHF\b/i],
	["CNY", /\b(?:CNY|RMB)\b|人民币|(?<![美欧日港英加澳新韩台])元/i]
];
const MILLION_UNIT_RE = /* @__PURE__ */ new RegExp("(?:^|[\\s0-9$€£¥])(?:M|m(?=\\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\\$|€|¥)))(?=$|[\\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\\b(?:[mM][nN]|[mM]illion)\\b|百万");
const BILLION_UNIT_RE = /(?:^|[\s0-9$€£¥])B(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[bB][nN]|[bB]illion)\b|十亿/;
const THOUSAND_UNIT_RE = /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[tT]housand)\b|千/;
const UNIT_SCALE_PATTERNS = [
	["yi", /亿/],
	["wan", /万/],
	["B", BILLION_UNIT_RE],
	["M", MILLION_UNIT_RE],
	["K", THOUSAND_UNIT_RE]
];
const UNIT_MONEY_PIN = {
	"calc.human_efficiency.v1": ["revenue", "CNY"],
	"calc.revenue.v1": ["arpu", "EUR"],
	"calc.cac.v1": ["spend", "EUR"],
	"calc.ltv.v1": ["arpu", "EUR"]
};
const UNIT_COUNT_PIN = {
	"calc.human_efficiency.v1": "headcount",
	"calc.revenue.v1": "customers",
	"calc.cac.v1": "customers"
};
function parseUnitSpec(raw) {
	const text = typeof raw === "string" ? raw.trim() : "";
	if (!text) return {
		raw: "",
		currency: null,
		scale: "base",
		period: null
	};
	const currency = UNIT_CURRENCY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null;
	const scale = UNIT_SCALE_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? "base";
	let period = null;
	if (/\/\s*(?:year|yr)\b|\b(?:year|annual)\b|(?:\/|每)\s*年/i.test(text)) period = "year";
	else if (/\/\s*(?:quarter|qtr)\b|(?:\/|每)\s*季/i.test(text)) period = "quarter";
	else if (/\/\s*(?:week|wk)\b|\bweek\b|(?:\/|每)\s*周/i.test(text)) period = "week";
	else if (/\/\s*(?:day|d)\b|\b(?:day|daily)\b|(?:\/|每)\s*[日天]/i.test(text)) period = "day";
	else if (/\/\s*(?:month|mo)\b|\bmonth\b|(?:\/|每)\s*月/i.test(text)) period = "month";
	return {
		raw: text,
		currency,
		scale,
		period
	};
}
/** Return the unit mismatch reason for a formula invocation, or `null` when consistent. */
function formulaUnitError(formulaRef, inputUnits) {
	if (!inputUnits || typeof inputUnits !== "object") return null;
	if (formulaRef === "calc.runway.v1") {
		const cash = parseUnitSpec(inputUnits.cash);
		const burn = parseUnitSpec(inputUnits.monthly_burn);
		if (cash.currency && burn.currency && cash.currency !== burn.currency) return `${formulaRef} mismatched input currencies: cash (${cash.currency}) vs monthly_burn (${burn.currency})`;
		if (cash.raw && burn.raw && cash.scale !== burn.scale) return `${formulaRef} mismatched input unit scales: cash (${cash.scale}) vs monthly_burn (${burn.scale})`;
		if (burn.period && burn.period !== "month") return `${formulaRef} monthly_burn unit "${burn.raw}" is not monthly`;
		return null;
	}
	const pinned = UNIT_MONEY_PIN[formulaRef];
	if (pinned) {
		const [param, expectedCurrency] = pinned;
		const spec = parseUnitSpec(inputUnits[param]);
		if (spec.raw) {
			if (spec.currency && spec.currency !== expectedCurrency || spec.scale !== "base") return `${formulaRef} requires ${param} in base ${expectedCurrency} (got "${spec.raw}")`;
			if (formulaRef === "calc.ltv.v1" && spec.period && spec.period !== "month") return `${formulaRef} arpu unit "${spec.raw}" must be monthly to match lifetime_months`;
		}
	}
	const countParam = UNIT_COUNT_PIN[formulaRef];
	if (countParam) {
		const countSpec = parseUnitSpec(inputUnits[countParam]);
		if (countSpec.raw && countSpec.scale !== "base") return `${formulaRef} requires ${countParam} in base units without magnitude scaling (got "${countSpec.raw}")`;
	}
	return null;
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/what-if-calc.ts
const WHAT_IF_FORMULAS = SHARED_FORMULAS;
function computeWhatIfMetric(formulaRef, values) {
	const formula = WHAT_IF_FORMULAS[formulaRef];
	if (!formula || !values || typeof values !== "object" || Array.isArray(values)) return null;
	const args = {};
	for (const param of formula.params) {
		if (!(param in values)) return null;
		const rawVal = values[param];
		if (typeof rawVal !== "number" && typeof rawVal !== "string") return null;
		if (typeof rawVal === "string" && rawVal.trim() === "") return null;
		const num = Number(rawVal);
		if (!Number.isFinite(num)) return null;
		args[param] = num;
	}
	const check = SHARED_DOMAIN_CHECKS[formulaRef];
	if (check && check(args) !== null) return null;
	const raw = formula.compute(args);
	if (!Number.isFinite(raw)) return null;
	return {
		value: Number(raw.toFixed(formula.decimals)),
		raw,
		unit: formula.unit,
		decimals: formula.decimals
	};
}
function isValidWhatIfUnits(formulaRef, entry, byId) {
	const formula = WHAT_IF_FORMULAS[formulaRef];
	if (!formula || !entry.inputs) return false;
	const inputUnits = {};
	for (const p of formula.params) {
		const id = entry.inputs[p];
		inputUnits[p] = (id ? byId[id] : void 0)?.unit ?? "";
	}
	return formulaUnitError(formulaRef, inputUnits) === null;
}
function indexBasisItems(studio) {
	const items = isArrayOf(studio?.basis?.items) ? studio.basis.items : [];
	const byId = {};
	for (const item of items) if (item.id) byId[item.id] = item;
	return byId;
}
function mergeDomainConstraint(existing, rule) {
	const next = existing ? {
		min: existing.min,
		max: existing.max,
		strictPositive: existing.strictPositive
	} : {};
	if (rule.min !== void 0) next.min = next.min !== void 0 ? Math.max(next.min, rule.min) : rule.min;
	if (rule.max !== void 0) next.max = next.max !== void 0 ? Math.min(next.max, rule.max) : rule.max;
	if (rule.strictPositive) next.strictPositive = true;
	return next;
}
function niceStep(base) {
	const abs = Math.abs(base);
	if (abs === 0) return 1;
	if (abs < .05) {
		const mag = Math.pow(10, Math.floor(Math.log10(abs)) - 1);
		return abs / mag >= 20 ? Number((mag * 5).toPrecision(1)) : Number(mag.toPrecision(1));
	}
	if (abs <= .2) return .01;
	if (abs <= 2) return .1;
	if (abs <= 20) return .5;
	if (abs <= 200) return 5;
	if (abs <= 2e3) return 25;
	if (abs <= 2e4) return 250;
	if (abs <= 2e5) return 1e3;
	return 1e4;
}
function decimalPlaces(value) {
	const s = String(value);
	const expIdx = s.indexOf("e-");
	if (expIdx >= 0) {
		const frac = s.slice(0, expIdx).split(".")[1] ?? "";
		return Number(s.slice(expIdx + 2)) + frac.length;
	}
	const dot = s.indexOf(".");
	return dot >= 0 ? s.length - dot - 1 : 0;
}
function roundCoord(value, step, base) {
	const dp = Math.min(20, Math.max(2, decimalPlaces(step), decimalPlaces(base)));
	return Number(value.toFixed(dp));
}
function driverBounds(base, domain) {
	const abs = Math.abs(base);
	const unitInterval = abs === 0 && domain?.min !== void 0 && domain.max !== void 0 && domain.max - domain.min <= 1;
	const span = abs > 0 ? abs * .5 : unitInterval ? (domain.max ?? 1) - (domain.min ?? 0) : 10;
	const step = unitInterval ? .05 : niceStep(abs);
	const domainMin = domain?.min !== void 0 ? domain.min : 0;
	const lowLimit = base >= 0 ? domainMin : -Infinity;
	const highLimit = domain?.max !== void 0 ? domain.max : Infinity;
	const maxDownSteps = Number.isFinite(lowLimit) ? Math.floor((base - lowLimit) / step + 1e-9) : Infinity;
	const adjDownSteps = domain?.strictPositive && base > 0 && roundCoord(base - maxDownSteps * step, step, base) <= 0 ? Math.max(0, maxDownSteps - 1) : maxDownSteps;
	const maxUpSteps = Number.isFinite(highLimit) ? Math.floor((highLimit - base) / step + 1e-9) : Infinity;
	const kDown = Math.min(Math.floor(span / step + 1e-9), Math.max(0, adjDownSteps));
	const kUp = Math.min(Math.ceil(span / step), Math.max(0, maxUpSteps));
	let min = roundCoord(base - kDown * step, step, base);
	let max = roundCoord(base + kUp * step, step, base);
	if (base > 0 && domain?.strictPositive && min <= 0) min = base;
	if (max <= min) {
		const fallbackUp = Number.isFinite(highLimit) ? Math.floor((highLimit - min) / step + 1e-9) : 4;
		max = roundCoord(min + step * Math.max(1, Math.min(4, fallbackUp)), step, base);
	}
	return {
		min,
		max,
		step
	};
}
function extractWhatIfDrivers(studio) {
	const derived = studio?.model?.derived;
	const numeric = studio?.model?.numericBasis;
	if (!derived || !isArrayOf(derived) || !numeric) return [];
	const byId = indexBasisItems(studio);
	const domainById = {};
	for (const entry of derived) {
		const formula = WHAT_IF_FORMULAS[entry.formula_ref];
		if (!formula || !entry.inputs) continue;
		if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue;
		for (const p of formula.params) {
			const id = entry.inputs[p];
			const rule = DRIVER_DOMAIN_RULES[`${entry.formula_ref}:${p}`];
			if (id && rule) domainById[id] = mergeDomainConstraint(domainById[id], rule);
		}
	}
	const seen = {};
	const drivers = [];
	for (const entry of derived) {
		const formula = WHAT_IF_FORMULAS[entry.formula_ref];
		if (!formula || !entry.inputs) continue;
		if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue;
		const args = {};
		if (!formula.params.every((p) => {
			const id = entry.inputs?.[p];
			if (!id || !Number.isFinite(Number(numeric[id]))) return false;
			args[p] = Number(numeric[id]);
			return true;
		})) continue;
		const domainCheck = SHARED_DOMAIN_CHECKS[entry.formula_ref];
		if (domainCheck && domainCheck(args) !== null) {
			if (formula.params.some((p) => {
				const id = entry.inputs?.[p];
				const rule = id ? domainById[id] : void 0;
				if (!rule) return false;
				const val = args[p] ?? 0;
				return rule.min !== void 0 && val < rule.min || rule.max !== void 0 && val > rule.max || Boolean(rule.strictPositive) && val <= 0;
			})) continue;
		}
		for (const p of formula.params) {
			const id = entry.inputs[p];
			if (!id || seen[id]) continue;
			seen[id] = true;
			const base = Number(numeric[id]);
			const meta = byId[id];
			const bounds = driverBounds(base, domainById[id]);
			drivers.push({
				id,
				param: p,
				label: meta?.label || p,
				unit: meta?.unit ?? "",
				base,
				min: bounds.min,
				max: bounds.max,
				step: bounds.step
			});
		}
	}
	return drivers;
}
const DEFAULT_METRIC_LABELS = {
	"calc.revenue.v1": "Revenue",
	"calc.cac.v1": "Customer acquisition cost",
	"calc.ltv.v1": "Customer lifetime value",
	"calc.runway.v1": "Cash runway",
	"calc.human_efficiency.v1": "Revenue per employee"
};
function formatWhatIfMetricLabel(t, r) {
	const raw = typeof r.label === "string" ? r.label.trim() : "";
	const ref = r.formula_ref || "";
	const fallback = DEFAULT_METRIC_LABELS[ref] ?? "";
	if (raw && raw !== fallback && raw !== r.metric_id && raw !== ref) return raw;
	const key = ref ? `studio.metric.${ref}` : "";
	const localized = key ? tr(t, key, "") : "";
	if (localized && localized !== key) return localized;
	return raw || r.metric_id || ref;
}
function evaluateWhatIf(studio, overrides) {
	const derived = studio?.model?.derived;
	const baseValues = studio?.model?.numericBasis;
	if (!derived || !isArrayOf(derived) || !baseValues) return [];
	const nextValues = {
		...baseValues,
		...overrides ?? {}
	};
	const byId = indexBasisItems(studio);
	const out = [];
	for (const entry of derived) {
		const formula = WHAT_IF_FORMULAS[entry.formula_ref];
		if (!formula || !entry.inputs) continue;
		if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue;
		const baseArgs = {};
		const curArgs = {};
		let validInputs = true;
		for (const p of formula.params) {
			const id = entry.inputs[p];
			if (!id || !(id in baseValues)) {
				validInputs = false;
				break;
			}
			const bVal = baseValues[id];
			const cVal = nextValues[id];
			if (bVal === void 0 || cVal === void 0) {
				validInputs = false;
				break;
			}
			baseArgs[p] = bVal;
			curArgs[p] = cVal;
		}
		if (!validInputs) continue;
		const baseRes = computeWhatIfMetric(entry.formula_ref, baseArgs);
		const curRes = computeWhatIfMetric(entry.formula_ref, curArgs);
		if (!baseRes || !curRes) continue;
		out.push({
			metric_id: entry.metric_id || entry.formula_ref,
			label: typeof entry.label === "string" ? entry.label : "",
			formula_ref: entry.formula_ref,
			unit: entry.unit || curRes.unit,
			time_scope: entry.time_scope ?? "",
			baseValue: baseRes.value,
			currentValue: curRes.value,
			delta: Number((curRes.value - baseRes.value).toFixed(curRes.decimals))
		});
	}
	return out;
}
function buildWhatIfDraft(t, drivers, overrides, results) {
	const parts = (drivers ?? []).map((d) => {
		const val = overrides && d.id in overrides ? overrides[d.id] : d.base;
		return `${d.id} (${d.label}): ${String(val ?? d.base)}${d.unit ? ` ${d.unit}` : ""}`;
	});
	const metrics = (results ?? []).map((r) => `${formatWhatIfMetricLabel(t, r)} = ${r.currentValue}${r.unit ? ` ${r.unit}` : ""}`);
	return trParams(t, "studio.whatIfDraft", {
		inputs: parts.join(", "),
		metrics: metrics.join(", ")
	}) || tr(t, "studio.whatIfAsk");
}

//#endregion
//#region packages/bizsim-pack/src/client/decision/decision-studio.module.css
if (typeof __registerStyle === "function") __registerStyle("decision/decision-studio.module.css", ".VzbO2G_studioSurface{gap:16px;display:grid}.VzbO2G_studioSection{min-width:0}");
var decision_studio_module_default = {
	"studioSection": "VzbO2G_studioSection",
	"studioSurface": "VzbO2G_studioSurface"
};

//#endregion
//#region packages/bizsim-pack/src/client/decision/decision-studio.tsx
function indexById(items) {
	const map = {};
	for (const item of items ?? []) if (item.id) map[item.id] = item;
	return map;
}
function WhatIfLab(props) {
	const t = props.t;
	const studio = props.studio;
	const drivers = extractWhatIfDrivers(studio);
	const [overrides, setOverrides] = (0, react.useState)({});
	const runPathRef = (0, react.useRef)(props.runPath);
	(0, react.useEffect)(() => {
		if (runPathRef.current !== props.runPath) {
			runPathRef.current = props.runPath;
			setOverrides({});
		}
	}, [props.runPath]);
	if (drivers.length === 0) return null;
	const results = evaluateWhatIf(studio, overrides);
	const canDraft = typeof props.inputActions?.setDraft === "function";
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: `bsim-card bsim-whatif-lab ${decision_studio_module_default.studioSection}`,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-card-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-card-title",
					children: [tr(t, "studio.whatIfTitle"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
						tone: "info",
						children: tr(t, "studio.whatIfReadOnly")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-studio-actions",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						type: "button",
						variant: "ghost",
						size: "sm",
						onClick: () => {
							setOverrides({});
						},
						children: tr(t, "studio.whatIfReset")
					}), canDraft ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						type: "button",
						variant: "primary",
						size: "sm",
						onClick: () => {
							props.inputActions?.setDraft?.(buildWhatIfDraft(t, drivers, overrides, results));
							props.openView?.("chat", "");
						},
						children: tr(t, "studio.whatIfAsk")
					}) : null]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-whatif-kpis",
				children: results.map((r) => {
					const deltaStr = r.delta === 0 ? "±0" : r.delta > 0 ? `+${r.delta}` : String(r.delta);
					const auditTip = `${r.metric_id} (${r.formula_ref})`;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-kpi-box",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-kpi-label",
								title: auditTip,
								children: formatWhatIfMetricLabel(t, r)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-kpi-num",
								children: `${r.currentValue}${r.unit ? ` ${r.unit}` : ""}`
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-kpi-delta",
								children: `${deltaStr} ${tr(t, "studio.vsBase")}`
							})
						]
					}, r.metric_id);
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-slider-grid",
				children: drivers.map((d) => {
					const current = d.id in overrides ? overrides[d.id] ?? d.base : d.base;
					const sliderId = `bsim-whatif-${d.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-slider-item",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "bsim-slider-head",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "bsim-slider-label-wrap",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: sliderId,
										children: d.label
									}),
									" ",
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BasisRefChip, {
										t,
										refId: d.id,
										basisMap: props.basisMap,
										sourceMap: props.sourceMap,
										sessionId: props.sessionId,
										runPath: props.runPath,
										openDocument: props.openDocument
									})
								]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: `${current}${d.unit ? ` ${d.unit}` : ""}` })]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							id: sliderId,
							"aria-label": d.label,
							type: "range",
							"data-driver": d.id,
							min: String(d.min),
							max: String(d.max),
							step: String(d.step),
							value: String(current),
							onChange: (event) => {
								const nextVal = Number(event.target.value);
								if (!Number.isFinite(nextVal)) return;
								setOverrides((prev) => ({
									...prev,
									[d.id]: nextVal
								}));
							}
						})]
					}, d.id);
				})
			})
		]
	});
}
function ScenariosCard(props) {
	const t = props.t;
	const scenarios = isArrayOf(props.scenarios) ? props.scenarios : [];
	if (scenarios.length === 0) return null;
	const openDoc = props.openDocument;
	const runPath = props.runPath;
	const openScenarios = openDoc && runPath ? () => {
		openDoc(props.sessionId ?? "", runPath, "scenarios/SCENARIOS.md");
	} : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "bsim-card bsim-card--plain",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-card-head",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-card-title",
				children: tr(t, "studio.scenariosTitle")
			}), openScenarios ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				type: "button",
				variant: "ghost",
				size: "sm",
				title: "scenarios/SCENARIOS.md",
				onClick: openScenarios,
				children: tr(t, "doc.scenarios")
			}) : null]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "bsim-table-wrap",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
				className: "bsim-table",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: tr(t, "studio.scenarioCol") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: tr(t, "studio.outputCol") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: tr(t, "view.trigger") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: tr(t, "view.owner") })
				] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: scenarios.map((row, idx) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: text(row.scenario, "") }) }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: text(row.outputs, text(row.delta, "—")) }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: text(row.trigger, "—") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: text(row.human_owner, "—") })
				] }, `sc-${idx}`)) })]
			})
		})]
	});
}
function StudioChatButtons(props) {
	const resumeHitl = props.resumeHitl;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [props.canChat ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		onClick: () => {
			props.openView?.("chat", "");
		},
		children: tr(props.t, "studio.backToChat")
	}) : null, props.canResumeInChat && resumeHitl ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		onClick: () => {
			props.onResumePendingCase?.(props.runPath, resumeHitl);
		},
		children: tr(props.t, "viewer.resumePendingInChat")
	}) : null] });
}
function decisionDocument(props) {
	const t = props.t;
	const p = props.p ?? {};
	const studio = props.studio ?? {};
	const cwd = props.cwd;
	const b = p.brief ?? {};
	const call = b.call ?? {};
	const vm = deriveCaseViewModel({
		projection: p,
		allowImplicitReadiness: true,
		studioDetail: studio,
		studioError: props.studioError,
		readonly: props.readonly,
		onResumePendingCase: props.onResumePendingCase
	});
	const ask = vm.ask;
	const recommendation = vm.recommendation ? tr(t, `recommendation.${vm.recommendation}`, vm.recommendation) : null;
	const confidence = vm.confidence ? tr(t, `confidence.${vm.confidence}`, vm.confidence) : null;
	const runPath = vm.runPath;
	const asOf = p.run?.as_of ?? null;
	const asOfText = relativeTime(asOf, props.locale || "zh") ?? text(asOf, "—");
	const basisMap = indexById(studio.basis?.items);
	const sourceMap = indexById(studio.sources);
	const hasWhatIf = extractWhatIfDrivers(studio).length > 0;
	const covData = studio.basis?.counts && (studio.basis.counts.total ?? 0) > 0 ? studio.basis.counts : p.reliability?.evidence;
	const heroTone = call.recommendation ? ` bsim-studio-hero--${call.recommendation.replace(/[^a-z_]/gi, "")}` : "";
	const criteriaText = isArrayOf(studio.criteria) && studio.criteria.length ? studio.criteria.slice(0, 2).map((c) => c.label || c.id).filter(Boolean).join(" · ") : tr(t, "view.none");
	const dissentItems = objectRows(b.against?.dissent).map((item) => `${tr(t, "brief.againstDissent")} ${text(item.lens, "")}: ${text(item.claim, "")} — ${tr(t, "view.resolve", "resolve")}: ${text(item.what_would_resolve, text(item.resolved_by, tr(t, "view.none")))}`);
	const redTeamItems = objectRows(b.against?.red_team).map((item) => `${tr(t, "brief.againstRedTeam")}: ${text(item.failure_mode, "")} — ${tr(t, "view.kill", "kill")}: ${text(item.kill_criterion, "")}`);
	const againstItems = dissentItems.concat(redTeamItems);
	const canChat = !props.readonly && typeof props.openView === "function";
	const resumeHitl = vm.pendingHitl?.type ? {
		type: vm.pendingHitl.type,
		question: vm.pendingHitl.question || ask.question || ""
	} : null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshHoverCardGroup, {
		className: `bsim-studio ${decision_studio_module_default.studioSurface}`,
		children: [
			vm.degraded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-state bsim-state--error",
				children: tr(t, "brief.degraded")
			}) : null,
			vm.errors.studioLoad ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-state bsim-state--error",
				children: tr(t, "studio.loadError")
			}) : null,
			vm.errors.studio.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-state bsim-state--error",
				children: tr(t, "studio.partialError") + vm.errors.studio.join("; ")
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-studio-topbar",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-studio-titlewrap",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
						title: text(p.run?.id, "") || void 0,
						children: `${tr(t, "view.decision")} · ${p.run ? caseQuestion(t, p.run.question) : ""}`
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
						className: "bsim-note",
						dateTime: asOf ?? void 0,
						title: asOf ?? void 0,
						style: { margin: 0 },
						children: `${tr(t, "brief.updated")} ${asOfText}`
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-studio-actions",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FinalLink, {
						cwd,
						sessionId: props.sessionId,
						runPath,
						finalExists: vm.finalExists,
						openDocument: props.openDocument,
						label: tr(t, "brief.final")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StudioChatButtons, {
						t,
						canChat,
						canResumeInChat: vm.canResumeInChat,
						resumeHitl,
						runPath,
						openView: props.openView,
						onResumePendingCase: props.onResumePendingCase
					})]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: `bsim-studio-hero${heroTone}`,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-hero-meta",
						children: [recommendation ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: toneForRecommendation(call.recommendation),
							children: recommendation
						}) : null, confidence ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "bsim-hero-confidence",
							children: [confidence, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Meter, {
								level: call.confidence,
								label: confidence
							})]
						}) : null]
					}),
					hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshMarkdown, {
						className: "bsim-studio-headline",
						text: text(call.confidence_reason, ""),
						t
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "bsim-studio-headline",
						children: text(call.confidence_reason, "")
					}),
					call.trigger ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: "bsim-note",
						style: { marginTop: 6 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: `${tr(t, "view.trigger")}: ` }), call.trigger]
					}) : null
				] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-studio-meta-grid",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "bsim-meta-tile",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-k",
								children: tr(t, "view.owner")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-v",
								children: text(call.owner, "—")
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "bsim-meta-tile",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-k",
								children: tr(t, "view.clock")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-v",
								children: text(call.clock, "—")
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "bsim-meta-tile",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-k",
								children: `${tr(t, "view.reversibility")} · ${tr(t, "view.review")}`
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-v",
								children: [call.reversibility ? reversibilityLabel(t, call.reversibility) : null, call.review_date].filter(Boolean).join(" · ") || "—"
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "bsim-meta-tile",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-k",
								children: tr(t, "studio.criteriaTitle")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-v",
								children: criteriaText
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "bsim-meta-tile bsim-meta-tile--full",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "bsim-meta-k",
								children: `${tr(t, "process.reliability")}: ${reliabilityText(t, p.reliability)}`
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(EvidenceCoverageBar, {
								t,
								evidence: covData
							})]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: hasWhatIf ? "bsim-studio-grid-2" : void 0,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: "bsim-card",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-card-head",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "bsim-card-title",
							children: tr(t, "view.change")
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SensitivityTornado, {
						t,
						change: b.change,
						basisMap,
						sourceMap,
						sessionId: props.sessionId,
						runPath,
						openDocument: props.openDocument
					})]
				}), hasWhatIf ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WhatIfLab, {
					t,
					studio,
					basisMap,
					sourceMap,
					sessionId: props.sessionId,
					runPath,
					openDocument: props.openDocument,
					inputActions: props.inputActions,
					openView: props.openView
				}, runPath || "whatif") : null]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PanelSpectrumMatrix, {
				t,
				verdicts: studio.verdicts
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: studio.scenarios?.length ? "bsim-studio-grid-2" : void 0,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ScenariosCard, {
					t,
					scenarios: studio.scenarios,
					sessionId: props.sessionId,
					runPath,
					openDocument: props.openDocument
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: "bsim-card bsim-card--plain",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
						title: tr(t, "view.gaps"),
						children: (b.gaps ?? []).length ? (b.gaps ?? []).map((item, idx) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, { children: `${text(item.gap, "")}${item.critical ? ` (${tr(t, "process.critical", "critical")})` : ""} — ${text(item.owner, "")} / ${text(item.route, "")} / ${text(item.due, "")}` }, `gap-${idx}`)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
							muted: true,
							children: tr(t, "view.none")
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
						title: tr(t, "view.instrument"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
							muted: true,
							children: text(b.instrument?.not_done, tr(t, "view.none"))
						})
					})]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-studio-grid-2",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: "bsim-card bsim-card--plain",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-card-title",
						style: { marginBottom: 8 },
						children: tr(t, "view.crux")
					}), (b.crux ?? []).length ? (b.crux ?? []).map((item, idx) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-crux",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-crux-claim",
							children: `${text(item.claim, "")} — ${text(item.why, "")} `
						}), (item.refs ?? []).map((refId) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BasisRefChip, {
							t,
							refId,
							basisMap,
							sourceMap,
							sessionId: props.sessionId,
							runPath,
							openDocument: props.openDocument
						}, refId))]
					}, `crux-${idx}`)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
						muted: true,
						children: tr(t, "view.none")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: "bsim-card bsim-card--plain",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "bsim-card-title",
						style: { marginBottom: 8 },
						children: tr(t, "view.against")
					}), againstItems.length ? againstItems.map((line, idx) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, { children: line }, `ag-${idx}`)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
						muted: true,
						children: tr(t, "view.none")
					})]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "bsim-card bsim-ask",
				children: [p.ask?.hitl?.type ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-hitl-cue",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
						tone: "warn",
						children: p.ask.hitl.type === "blocked" ? tr(t, "hitl.blocked") : tr(t, `hitl.${p.ask.hitl.type}`, p.ask.hitl.type)
					}), p.ask.hitl.type !== "blocked" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "bsim-note",
						style: { margin: 0 },
						children: tr(t, "brief.hitlFocus")
					}) : null]
				}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-ask-banner",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: { flex: "1 1 320px" },
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "bsim-ask-question",
								children: text(ask.question, "")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AskOptions, {
								t,
								ask,
								expanded: true,
								footnote: props.readonly || ask.recorded ? null : tr(t, "view.answerInComposer")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
								className: "bsim-next",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: `${tr(t, "brief.next")}: ` }), nextStepLabel(t, p)]
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StudioChatButtons, {
						t,
						canChat,
						canResumeInChat: vm.canResumeInChat,
						resumeHitl,
						runPath,
						openView: props.openView,
						onResumePendingCase: props.onResumePendingCase
					})]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
				className: "bsim-card bsim-card--plain",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
					title: tr(t, "view.evidence"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-note",
							children: `${tr(t, "view.source")}: ${(p.provenance?.sources ?? []).join(", ")}`
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-note",
							style: { marginLeft: 12 },
							title: "D-ID",
							children: `${tr(t, "view.settledJudgments")}: ${String(p.audit ? p.audit.dids ?? 0 : 0)}`
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-note",
							style: { marginLeft: 12 },
							title: "DEC",
							children: `${tr(t, "view.recordedDecisions")}: ${String(p.audit ? p.audit.decisions ?? 0 : 0)}`
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(EvidenceFooter, {
							t,
							cwd,
							sessionId: props.sessionId,
							runPath,
							finalExists: false,
							openDocument: props.openDocument,
							finalLabel: tr(t, "brief.final"),
							steps: p.process?.steps
						})
					] })
				})
			})
		]
	});
}
function DecisionView(props) {
	const t = props.t ?? ((key) => key);
	const cwd = props.cwd;
	const key = cwdKey(props, cwd);
	const view = useProjection(key);
	const studioView = useStudio(key);
	const sessionObj = props.useSessions ? props.useSessions((state) => state.byId && props.sessionId ? state.byId[props.sessionId] : void 0) : void 0;
	(0, react.useEffect)(() => props.embedded ? void 0 : retainDecisionView(props.sessionId), [props.embedded, props.sessionId]);
	const p = view.data;
	const vm = deriveCaseViewModel({
		view,
		session: props.session ?? sessionObj,
		cwd,
		missingWorkspace: !cwd && !props.sessionId,
		inputActions: props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	});
	const isBlankViewer = vm.capabilities.readonly;
	const body = renderCaseStatusOrNotReady({
		t,
		vm,
		projection: p,
		cwd,
		sessionId: props.sessionId,
		openDocument: props.openDocument,
		inputActions: props.inputActions,
		openView: props.openView,
		onResumePendingCase: props.onResumePendingCase
	}) ?? decisionDocument({
		t,
		p,
		studio: studioView.data,
		studioError: studioView.error,
		cwd,
		sessionId: props.sessionId,
		locale: localeOf(props),
		openDocument: props.openDocument,
		openResource: props.openResource,
		inputActions: isBlankViewer ? null : props.inputActions,
		openView: props.openView,
		readonly: isBlankViewer,
		onResumePendingCase: props.onResumePendingCase
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-view bsim-view--wide",
		children: body
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx
const CASE_PATH_RE = /^((?:[\s\S]*[/\\])?runs[/\\](?![._])[^/\\]+)[/\\]/;
const FINAL_RE = /[/\\]deliverables[/\\]FINAL\.md$/i;
function matchCaseDocPath(absolutePath) {
	if (typeof absolutePath !== "string" || !absolutePath) return null;
	const m = absolutePath.match(CASE_PATH_RE);
	if (!m?.[1]) return null;
	return {
		runRoot: m[1],
		isFinal: FINAL_RE.test(absolutePath)
	};
}
function normalizeRunKey(value) {
	if (typeof value !== "string" || value === "") return null;
	return normalizePath(value.replace(/\\/g, "/"));
}
function cachedBriefText(runRoot) {
	const target = normalizeRunKey(runRoot);
	if (!target) return null;
	for (const [key, entry] of Object.entries(store)) {
		const p = entry.data;
		if (!p?.brief?.call) continue;
		const runPath = normalizeRunKey(p.run?.path);
		const keyPath = /^session:/.test(key) ? null : normalizeRunKey(key);
		if (runPath !== target && keyPath !== target) continue;
		const summary = [
			p.run?.id ?? "",
			p.brief.call.recommendation ?? "",
			p.brief.call.confidence_reason ?? ""
		].filter(Boolean).join("\n");
		if (summary) return summary;
	}
	return null;
}
function parseFinalJson(raw) {
	try {
		const val = JSON.parse(raw);
		if (!val || typeof val !== "object" || Array.isArray(val)) return null;
		return val;
	} catch (err) {
		if (err instanceof SyntaxError) return null;
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: final json parse", err);
		return null;
	}
}
function cachedFallbackResult(runRoot) {
	const fallback = cachedBriefText(runRoot);
	return fallback ? {
		status: "ok",
		text: fallback
	} : {
		status: "empty",
		text: null
	};
}
function readFinalOnePager(runRoot) {
	if (typeof fetch !== "function") return Promise.resolve(cachedFallbackResult(runRoot));
	return fetch(`bizsim/final?run=${encodeURIComponent(runRoot)}`, { cache: "no-store" }).then(async (response) => {
		if (response.status === 404) return cachedFallbackResult(runRoot);
		if (!response.ok) return {
			status: "failed",
			text: null
		};
		const raw = await response.text();
		const trimmed = raw.trim();
		if (!trimmed) return cachedFallbackResult(runRoot);
		const obj = trimmed.startsWith("{") ? parseFinalJson(raw) : null;
		if (obj) {
			if (obj.error || obj.code) return {
				status: "failed",
				text: null
			};
			if (typeof obj.content === "string") return obj.content.trim() ? {
				status: "ok",
				text: obj.content
			} : cachedFallbackResult(runRoot);
			if (typeof obj.markdown === "string") return obj.markdown.trim() ? {
				status: "ok",
				text: obj.markdown
			} : cachedFallbackResult(runRoot);
			if (typeof obj.text === "string") return obj.text.trim() ? {
				status: "ok",
				text: obj.text
			} : cachedFallbackResult(runRoot);
		}
		return {
			status: "ok",
			text: raw
		};
	}).catch((err) => {
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: final read failed", err);
		return {
			status: "failed",
			text: null
		};
	});
}
function resolveHeaderElement(node) {
	let cur = node?.parentElement ?? null;
	while (cur) {
		if ((typeof getComputedStyle === "function" ? getComputedStyle(cur).display || "" : cur.style.display || "") !== "contents") return cur;
		cur = cur.parentElement ?? null;
	}
	return null;
}
function isCompactHeaderViewport(headerEl) {
	if (headerEl && headerEl.clientWidth > 0 && headerEl.clientWidth < 300) return true;
	return typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth > 0 && window.innerWidth <= 480;
}
function horizontalClipBounds(barEl) {
	const vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0;
	let minLeft = vw > 0 ? 8 : -Infinity;
	let maxRight = vw > 0 ? vw - 8 : Infinity;
	for (let cur = barEl.parentElement; cur; cur = cur.parentElement) {
		const style = typeof getComputedStyle === "function" ? getComputedStyle(cur) : cur.style;
		const ox = style.overflowX || style.overflow;
		if (style.display !== "contents" && (ox === "hidden" || ox === "clip" || ox === "auto" || ox === "scroll") && typeof cur.getBoundingClientRect === "function") {
			const cr = cur.getBoundingClientRect();
			if (cr.width >= 180) {
				if (cr.left + 8 > minLeft) minLeft = cr.left + 8;
				if (cr.right - 8 < maxRight) maxRight = cr.right - 8;
			}
		}
	}
	return minLeft <= maxRight ? {
		minLeft,
		maxRight
	} : {
		minLeft: vw > 0 ? 8 : 0,
		maxRight: vw > 0 ? vw - 8 : 390
	};
}
function computeCompactRightOffset(barEl, floatingEl, fallbackWidth) {
	if (typeof barEl.getBoundingClientRect !== "function") return 0;
	const rect = barEl.getBoundingClientRect();
	const measuredWidth = floatingEl && typeof floatingEl.getBoundingClientRect === "function" ? floatingEl.getBoundingClientRect().width : 0;
	const width = measuredWidth > 0 ? measuredWidth : fallbackWidth;
	const bounds = horizontalClipBounds(barEl);
	if (!Number.isFinite(bounds.maxRight) || !Number.isFinite(bounds.minLeft)) return 0;
	let offset = 0;
	const leftEdge = rect.right - width;
	if (rect.right > bounds.maxRight) offset = rect.right - bounds.maxRight;
	else if (leftEdge < bounds.minLeft) offset = -Math.min(bounds.minLeft - leftEdge, Math.max(0, bounds.maxRight - rect.right));
	return Math.round(offset);
}
function CaseDocActions(props) {
	const t = props.t ?? ((k) => k);
	const [statusState, setStatusState] = (0, react.useState)({
		runRoot: null,
		status: "idle"
	});
	const [compact, setCompact] = (0, react.useState)(() => isCompactHeaderViewport(null));
	const [openMenu, setOpenMenu] = (0, react.useState)(false);
	const [alignMenuStart, setAlignMenuStart] = (0, react.useState)(false);
	const [menuRightOffset, setMenuRightOffset] = (0, react.useState)(0);
	const [statusRightOffset, setStatusRightOffset] = (0, react.useState)(0);
	const barRef = (0, react.useRef)(null);
	const triggerRef = (0, react.useRef)(null);
	const statusTimerRef = (0, react.useRef)(null);
	const matched = matchCaseDocPath(props.absolutePath);
	usePopoverDismiss(openMenu, () => {
		setOpenMenu(false);
	}, barRef, triggerRef);
	const shouldAlignMenuStart = () => {
		const el = barRef.current;
		if (!el || typeof el.getBoundingClientRect !== "function") return false;
		const rect = el.getBoundingClientRect();
		const vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0;
		if (vw <= 0) return false;
		const menuEl = "querySelector" in el ? el.querySelector(".bsim-doc-actions-menu") : null;
		const menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === "function" ? menuEl.getBoundingClientRect().width : 0) || 210;
		return rect.right - menuWidth < 8 && rect.left + menuWidth <= vw - 8;
	};
	const runRoot = matched ? matched.runRoot : null;
	const copyStatus = runRoot && statusState.runRoot === runRoot ? statusState.status : "idle";
	(0, react.useEffect)(() => () => {
		if (statusTimerRef.current) {
			clearTimeout(statusTimerRef.current);
			statusTimerRef.current = null;
		}
	}, []);
	(0, react.useEffect)(() => {
		const updateClamp = () => {
			const el = barRef.current;
			if (!el || !("querySelector" in el)) return;
			if (openMenu) {
				const menuEl = el.querySelector(".bsim-doc-actions-menu");
				setAlignMenuStart(shouldAlignMenuStart());
				setMenuRightOffset(computeCompactRightOffset(el, menuEl, 160));
			}
			if (copyStatus !== "idle") {
				const statusEl = el.querySelector(".bsim-doc-actions-status");
				setStatusRightOffset(computeCompactRightOffset(el, statusEl, 84));
			}
		};
		if (!openMenu && copyStatus === "idle") return void 0;
		updateClamp();
		if (typeof window === "undefined" || typeof window.addEventListener !== "function") return void 0;
		window.addEventListener("resize", updateClamp);
		return () => {
			if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", updateClamp);
		};
	}, [
		openMenu,
		copyStatus,
		compact
	]);
	(0, react.useEffect)(() => {
		const update = () => {
			const header = resolveHeaderElement(barRef.current);
			setCompact(isCompactHeaderViewport(header));
		};
		update();
		let observer = null;
		const header = resolveHeaderElement(barRef.current);
		if (header && typeof ResizeObserver === "function") {
			observer = new ResizeObserver(update);
			observer.observe(header);
		}
		if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", update);
		return () => {
			observer?.disconnect();
			if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", update);
		};
	}, []);
	if (!matched || !runRoot) return null;
	const setTimedStatus = (nextStatus) => {
		if (statusTimerRef.current) {
			clearTimeout(statusTimerRef.current);
			statusTimerRef.current = null;
		}
		setStatusState({
			runRoot,
			status: nextStatus
		});
		if (nextStatus !== "idle" && typeof setTimeout === "function") {
			statusTimerRef.current = setTimeout(() => {
				statusTimerRef.current = null;
				setStatusState((prev) => prev.runRoot === runRoot ? {
					runRoot,
					status: "idle"
				} : prev);
			}, 3500);
			unrefTimer(statusTimerRef.current);
		}
	};
	const copyOnePager = () => {
		readFinalOnePager(runRoot).then((res) => {
			if (res.status === "failed") {
				setTimedStatus("failed");
				return;
			}
			if (res.status !== "ok" || !res.text) {
				setTimedStatus("empty");
				return;
			}
			return dshWriteClipboard(res.text).then((ok) => {
				setTimedStatus(ok ? "copied" : "failed");
			});
		});
	};
	const copyLabelKey = copyStatus === "copied" ? "docActions.copied" : copyStatus === "empty" ? "docActions.emptyFinal" : copyStatus === "failed" ? "docActions.copyFailed" : "docActions.copyFinal";
	const canBackToBrief = Boolean(props.sidebarRight && typeof props.sidebarRight.openTab === "function");
	const hasCopyAction = matched.isFinal;
	if (compact && (canBackToBrief ? 1 : 0) + (hasCopyAction ? 1 : 0) > 1) {
		const focusTrigger = () => {
			if (triggerRef.current && typeof triggerRef.current.focus === "function") triggerRef.current.focus();
		};
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			ref: barRef,
			className: "bsim-doc-actions-bar bsim-doc-actions-bar--compact",
			onKeyDown: openMenu ? (event) => {
				if (event.key !== "Escape") return;
				event.preventDefault();
				event.stopPropagation();
				setOpenMenu(false);
				focusTrigger();
			} : void 0,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					buttonRef: triggerRef,
					variant: "ghost",
					size: "sm",
					className: "bsim-doc-actions-trigger",
					title: tr(t, "docActions.menuTitle"),
					"aria-label": tr(t, "docActions.menuTitle"),
					"aria-haspopup": "menu",
					"aria-expanded": openMenu,
					onClick: () => {
						if (!openMenu) setAlignMenuStart(shouldAlignMenuStart());
						setOpenMenu((prev) => !prev);
					},
					children: tr(t, "docActions.menu")
				}, "doc-actions-trigger"),
				copyStatus !== "idle" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "bsim-note bsim-doc-actions-status",
					role: "status",
					style: statusRightOffset ? {
						margin: 0,
						right: `${statusRightOffset}px`,
						left: "auto"
					} : { margin: 0 },
					children: tr(t, copyLabelKey)
				}) : null,
				openMenu ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshMenuSurface, {
					className: `bsim-doc-actions-menu${alignMenuStart ? " bsim-doc-actions-menu--start" : ""}`,
					style: !alignMenuStart && menuRightOffset ? {
						right: `${menuRightOffset}px`,
						left: "auto"
					} : void 0,
					children: [canBackToBrief ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						role: "menuitem",
						variant: "ghost",
						size: "sm",
						onClick: () => {
							setOpenMenu(false);
							openCockpitTab(props.sidebarRight, "brief");
						},
						children: tr(t, "docActions.backToBriefTitle")
					}, "menu-brief") : null, hasCopyAction ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshButton, {
						role: "menuitem",
						variant: "ghost",
						size: "sm",
						onClick: () => {
							setOpenMenu(false);
							copyOnePager();
						},
						children: [dshIcon("IconCopyOutlineRegular", { size: 13 }), copyStatus === "idle" ? tr(t, "docActions.copyFinalTitle") : tr(t, copyLabelKey)]
					}, "menu-copy") : null]
				}) : null
			]
		});
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		ref: barRef,
		className: "bsim-doc-actions-bar",
		children: [canBackToBrief ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
			variant: "ghost",
			size: "sm",
			title: tr(t, "docActions.backToBriefTitle"),
			"aria-label": tr(t, "docActions.backToBriefTitle"),
			onClick: () => {
				openCockpitTab(props.sidebarRight, "brief");
			},
			children: tr(t, "docActions.backToBrief")
		}) : null, hasCopyAction ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshButton, {
			variant: "ghost",
			size: "sm",
			title: tr(t, "docActions.copyFinalTitle"),
			"aria-label": tr(t, "docActions.copyFinalTitle"),
			onClick: copyOnePager,
			children: [dshIcon("IconCopyOutlineRegular", { size: 13 }), tr(t, copyLabelKey)]
		}) : null]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/process-labels.ts
function subagentChatAddress(parentSessionId, childSessionId, mode) {
	return `dsh-resource://subagentchat/session/${encodeURIComponent(childSessionId ?? "")}?parent=${encodeURIComponent(parentSessionId ?? "")}&mode=${encodeURIComponent(mode === "one-shot" || mode === "continuable" ? mode : "unknown")}`;
}

//#endregion
//#region packages/bizsim-pack/src/client/expert/tool-views.tsx
const EXPERT_TOOL_NAMES = [
	"analyst",
	"critic",
	"panelist",
	"validator"
];
const ROLE_ICONS = {
	analyst: "IconSearchOutlineRegular",
	critic: "IconWarningOutlineRegular",
	panelist: "IconUsersOutlineRegular",
	validator: "IconChecklistOutlineRegular"
};
function readPartialArgs(args) {
	if (!args || typeof args !== "object") return null;
	const reader = args;
	if (typeof reader.text !== "function" && typeof reader.value !== "function") return null;
	const out = {};
	const keys = typeof reader.keys === "function" ? reader.keys() : ["description", "prompt"];
	for (const k of keys) {
		const str = typeof reader.text === "function" ? reader.text(k) : void 0;
		if (str !== void 0) out[k] = str;
		else if (typeof reader.value === "function") {
			const val = reader.value(k);
			if (val !== void 0) out[k] = val;
		}
	}
	return out;
}
function parseToolCallArgs(block) {
	if (!block || typeof block !== "object") return {};
	if (block.phase === "preparing") return {};
	const call = "kind" in block ? block.call : void 0;
	const rawArgs = block.args !== void 0 ? block.args : call?.args;
	const partial = readPartialArgs(rawArgs);
	if (partial && Object.keys(partial).length > 0) return partial;
	if (rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) && !partial) return rawArgs;
	const argsRaw = typeof block.argsRaw === "string" ? block.argsRaw : call?.argsRaw;
	if (typeof argsRaw !== "string" || !argsRaw.trim()) return {};
	try {
		const parsed = JSON.parse(argsRaw);
		return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
	} catch (err) {
		if (err instanceof SyntaxError) return {};
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: tool args parse", err);
		return {};
	}
}
function extractSubagentReceipt(block) {
	if (!block || typeof block !== "object") return null;
	if (typeof block.meta?.subagentId === "string" && block.meta.subagentId.trim()) return {
		ref: block.meta.subagentId.trim(),
		kind: "id"
	};
	if (typeof block.meta?.name === "string" && block.meta.name.trim()) return {
		ref: block.meta.name.trim(),
		kind: "name"
	};
	if (!isArrayOf(block.content)) return null;
	for (const item of block.content) if (item.type === "text" && typeof item.text === "string") {
		const trimmed = item.text.trim();
		const legacyMatch = trimmed.match(/^started background subagent job (\S+)$/);
		if (legacyMatch?.[1]) return {
			ref: legacyMatch[1],
			kind: "id"
		};
		const namedMatch = trimmed.match(/^started subagent (\S+)$/);
		if (namedMatch?.[1]) return {
			ref: namedMatch[1],
			kind: "name"
		};
	}
	return null;
}
const ARTIFACT_RE = /* @__PURE__ */ new RegExp("\\b((?:frame|basis|research|scenarios|candidates|panel|assessment|decisions|deliverables)\\/[A-Za-z0-9._/-]+\\.(?:md|json|txt))\\b");
function extractArtifactPath(prompt) {
	if (typeof prompt !== "string" || !prompt) return null;
	const rel = prompt.match(ARTIFACT_RE)?.[1];
	if (!rel) return null;
	if (rel.includes("..") || rel.includes("\\") || rel.includes("://") || rel.startsWith("/")) return null;
	return rel;
}
const ARTIFACT_PREFIX_KEYS = [
	["panel/verdicts/", "tool.artifact.verdict"],
	["basis/", "tool.artifact.basis"],
	["scenarios/", "tool.artifact.scenarios"],
	["assessment/", "tool.artifact.assessment"],
	["panel/", "tool.artifact.panel"],
	["deliverables/", "tool.artifact.deliverables"],
	["candidates/", "tool.artifact.candidates"],
	["decisions/", "tool.artifact.decisions"],
	["research/", "tool.artifact.research"],
	["frame/", "tool.artifact.frame"]
];
function artifactLabelKey(rel) {
	if (typeof rel !== "string" || !rel) return "tool.openArtifact";
	for (const [prefix, key] of ARTIFACT_PREFIX_KEYS) if (rel.startsWith(prefix)) return key;
	return "tool.openArtifact";
}
function cachedRunPathOf(props) {
	if (typeof props.runPath === "string" && props.runPath) return props.runPath.replace(/\/+$/, "");
	const passive = props.sessionId ? getCachedProjection(props.sessionId) : null;
	if (typeof passive?.data?.run?.path === "string" && passive.data.run.path) return passive.data.run.path.replace(/\/+$/, "");
	const key = cwdKey(props, props.cwd);
	const entry = key ? store[key] : void 0;
	if (typeof entry?.data?.run?.path === "string" && entry.data.run.path) return entry.data.run.path.replace(/\/+$/, "");
	return "";
}
function openExpertArtifact(props, artifactRel, runPath) {
	if (props.sessionId && runPath && typeof props.openDocument === "function") {
		if (props.openDocument(props.sessionId, runPath, artifactRel)) return;
	}
	if (typeof props.openFile !== "function") return;
	props.openFile(runPath ? `${runPath}/${artifactRel}` : artifactRel);
}
function verdictTone(verdict) {
	if (verdict === "support" || verdict === "strong_support") return "success";
	if (verdict === "oppose" || verdict === "strong_oppose") return "danger";
	if (verdict === "conditional") return "warn";
	return "neutral";
}
function escapeRegex(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function matchVerdictByPath(verdicts, prompt) {
	if (typeof prompt !== "string" || !prompt) return null;
	const target = prompt.match(/\bpanel\/verdicts\/([a-z0-9._-]+)\.json\b/i)?.[1]?.toLowerCase();
	if (!target) return null;
	return verdicts.find((row) => row.lens && row.lens.toLowerCase() === target) ?? null;
}
function matchVerdictByWordBoundary(verdicts, source) {
	if (!source) return null;
	const sorted = verdicts.slice().sort((a, b) => (b.lens ?? "").length - (a.lens ?? "").length);
	for (const row of sorted) {
		if (!row.lens) continue;
		if (new RegExp(`(?:^|[^a-z0-9_])${escapeRegex(row.lens)}(?:$|[^a-z0-9_])`, "i").test(source)) return row;
	}
	return null;
}
function cachedPanelistVerdict(props, args) {
	if (props.toolName !== "panelist") return null;
	const key = cwdKey(props, props.cwd);
	const verdicts = isArrayOf(props.cachedVerdicts) ? props.cachedVerdicts : asList(cachedStudioVerdicts(key));
	if (!verdicts.length) return null;
	return matchVerdictByPath(verdicts, args.prompt) ?? matchVerdictByWordBoundary(verdicts, text(args.description, "")) ?? matchVerdictByWordBoundary(verdicts, text(args.prompt, ""));
}
function elapsedLabel(t, block, phase) {
	if (phase !== "result") return null;
	const endTs = typeof block.time === "number" ? block.time : null;
	const startTs = typeof block.callTime === "number" ? block.callTime : typeof block.call?.time === "number" ? block.call.time : null;
	if (endTs === null || startTs === null || endTs < startTs) return null;
	const sec = Math.max(0, (endTs - startTs) / 1e3);
	const formatted = sec >= 10 ? `${Math.round(sec)}s` : `${sec.toFixed(1)}s`;
	return `${tr(t, "tool.elapsed")} ${formatted}`;
}
function ExpertToolCard(props) {
	const t = props.t ?? ((k) => k);
	const toolName = props.toolName && EXPERT_TOOL_NAMES.includes(props.toolName) ? props.toolName : "analyst";
	const cacheKey = cwdKey(props, props.cwd);
	const [, setCacheTick] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		if (!cacheKey) return void 0;
		const bumpTick = (changedKey) => {
			if (changedKey === cacheKey) setCacheTick((v) => v + 1);
		};
		const offData = onStoreData(bumpTick);
		const offVerdicts = toolName === "panelist" ? onStudioVerdicts(bumpTick) : () => {};
		return () => {
			offData();
			offVerdicts();
		};
	}, [cacheKey, toolName]);
	const block = props.block ?? {};
	const phase = props.phase ?? ("kind" in block ? "result" : block.phase === "preparing" ? "preparing" : "start");
	const args = parseToolCallArgs(block);
	const receipt = phase === "result" ? extractSubagentReceipt(block) : null;
	const childRef = receipt ? receipt.ref : null;
	const hasExplicitShortName = Boolean(typeof block.meta?.name === "string" && block.meta.name.trim());
	const hasRuntimeHooks = typeof props.useSessions === "function" || typeof props.useProjection === "function";
	const liveCatalog = typeof props.useProjection === "function" ? props.useProjection("subagentCatalog") : void 0;
	const resolveFromCatalog = (catalog, byId) => {
		const entry = childRef && isArrayOf(catalog) ? catalog.find((item) => item.id === childRef || item.name === childRef) ?? null : null;
		if (entry?.mode === "external") return {
			child: null,
			resolvedId: null,
			catalogMode: entry.mode
		};
		if (typeof entry?.id === "string" && entry.id) return {
			child: byId ? byId[entry.id] ?? null : null,
			resolvedId: entry.id,
			catalogMode: entry.mode ?? null
		};
		const knownById = Boolean(childRef && byId?.[childRef]);
		const resolvedId = !hasExplicitShortName && (receipt?.kind === "id" || knownById || !hasRuntimeHooks) ? childRef : null;
		return {
			child: resolvedId && byId ? byId[resolvedId] ?? null : null,
			resolvedId,
			catalogMode: null
		};
	};
	const sessionInfo = typeof props.useSessions === "function" ? props.useSessions((state) => {
		const sessionsCatalog = props.sessionId ? state.projectionsBySession?.[props.sessionId]?.values?.subagentCatalog ?? null : null;
		const catalog = isArrayOf(liveCatalog) && liveCatalog.length > 0 ? liveCatalog : sessionsCatalog;
		return resolveFromCatalog(catalog, state.byId ?? null);
	}) : resolveFromCatalog(isArrayOf(liveCatalog) ? liveCatalog : null, null);
	const childId = sessionInfo.resolvedId;
	const childSession = sessionInfo.child;
	const childStatus = typeof props.useSessionStatus === "function" ? props.useSessionStatus((statuses) => {
		if (!childId) return null;
		return statuses instanceof Map ? statuses.get(childId) ?? null : statuses[childId] ?? null;
	}) : null;
	const isError = phase === "result" && Boolean(block.isError);
	const hasStatusRunning = typeof childStatus?.running === "boolean";
	const childRunning = !isError && Boolean(hasStatusRunning ? childStatus.running : childSession && (childSession.running === true || childSession.status === "running" || childSession.status === "streaming"));
	const isRunning = !isError && (phase === "preparing" || phase === "start" || childRunning);
	const dotState = isError ? "blocked" : isRunning ? "active" : "done";
	const statusLabel = tr(t, isError ? "tool.status.error" : isRunning ? "tool.status.running" : "tool.status.done");
	const desc = text(args.description, "");
	const artifactRel = extractArtifactPath(args.prompt);
	const runPath = cachedRunPathOf(props);
	const duration = elapsedLabel(t, block, phase);
	const panelVerdict = cachedPanelistVerdict(props, args);
	const childMode = sessionInfo.catalogMode ?? block.meta?.mode ?? childSession?.subagent?.address?.mode ?? "continuable";
	const canInspectChild = Boolean(childId && props.sessionId && typeof props.openResource === "function");
	const canOpenArtifact = Boolean(artifactRel && (typeof props.openFile === "function" || typeof props.openDocument === "function" && runPath && props.sessionId));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: `bsim-expert-card${isError ? " bsim-expert-card--error" : ""}`,
		"data-expert-role": toolName,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-expert-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "bsim-expert-role",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshStateDot, {
							state: dotState,
							size: 7
						}),
						dshIcon(ROLE_ICONS[toolName] ?? "IconSearchOutlineRegular", { size: 14 }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
							tone: isError ? "danger" : toolName === "critic" ? "warn" : "info",
							children: tr(t, `tool.role.${toolName}`)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTextShimmer, {
							active: isRunning,
							className: "bsim-expert-status",
							children: statusLabel
						}),
						duration ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-note",
							style: { margin: 0 },
							children: duration
						}) : null
					]
				}), panelVerdict?.verdict ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshTag, {
					tone: verdictTone(panelVerdict.verdict),
					children: verdictLabel(t, panelVerdict.verdict)
				}) : null]
			}),
			desc ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-expert-desc",
				children: desc
			}) : phase === "preparing" || phase === "start" && !isError ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-note",
				style: { margin: 0 },
				children: tr(t, "tool.preparing")
			}) : null,
			canInspectChild || canOpenArtifact ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-expert-actions",
				children: [canInspectChild && childId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					onClick: () => {
						props.openResource?.(subagentChatAddress(props.sessionId, childId, childMode), { preferNewPane: true });
					},
					children: tr(t, "tool.openSubagent")
				}) : null, canOpenArtifact && artifactRel ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					title: artifactRel,
					onClick: () => {
						openExpertArtifact(props, artifactRel, runPath);
					},
					children: tr(t, artifactLabelKey(artifactRel))
				}) : null]
			}) : null
		]
	});
}
function registerExpertToolViews(ctx, deps) {
	EXPERT_TOOL_NAMES.forEach((roleName) => {
		ctx.effect(() => ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
			name: "tool.call.toolview",
			key: roleName,
			locale: deps.ns
		}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ExpertToolCard, {
			...props,
			t: deps.t,
			toolName: props.toolName || roleName,
			openResource: deps.openResource,
			openDocument: deps.openDocument
		}))), `bizsim: toolview ${roleName}`);
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/contract/settings-labels.ts
const SETTINGS_PACE_VALUES = [
	"auto",
	"fast",
	"medium",
	"slow",
	"custom"
];
/** Name the pace the next H0 will read without claiming unpersisted drafts. */
function settingsEntryLabel(t, view) {
	const base = tr(t, "settings.entry");
	if (!view) return base;
	if (view.unavailable) return base;
	if (view.error && view.error !== "no-workspace") return tr(t, "settings.entryUnread", base);
	if (!view.settings) return base;
	if (view.localeError) return tr(t, "settings.entryLocaleLost", base);
	if (view.saveError) return base;
	const persisted = view.persisted !== void 0 ? view.persisted : view.settings;
	if (!persisted) return base;
	let pace = persisted.pace;
	if (!pace || !SETTINGS_PACE_VALUES.includes(pace)) return base;
	if (pace === "custom" && (persisted.pace_text ?? "").trim() === "") {
		const persistedPace = view.persisted?.pace;
		const persistedText = (view.persisted?.pace_text ?? "").trim();
		pace = persistedPace && SETTINGS_PACE_VALUES.includes(persistedPace) && !(persistedPace === "custom" && persistedText === "") ? persistedPace : "auto";
	}
	return fill(tr(t, "settings.entryWith"), {
		entry: base,
		pace: tr(t, `settings.pace.${pace}`)
	});
}
function heroPaceLabel(t, entry) {
	const base = tr(t, "settings.entry");
	if (entry && (entry.unavailable || entry.error === "no-workspace")) return base;
	if (entry?.error) return tr(t, "settings.entryUnread", base);
	if (entry?.localeError) return tr(t, "settings.entryLocaleLost", base);
	if (entry?.saveError) return base;
	const persisted = entry && entry.persisted !== void 0 ? entry.persisted : entry?.settings;
	let pace = persisted?.pace;
	if (pace === "custom" && (persisted?.pace_text ?? "").trim() === "") pace = "auto";
	if (!pace || !SETTINGS_PACE_VALUES.includes(pace)) pace = "auto";
	return fill(tr(t, "intake.hero.pace"), { pace: tr(t, `settings.pace.${pace}`) });
}

//#endregion
//#region packages/bizsim-pack/src/client/intake/quickstart.tsx
let dismissedBySession = {};
function resetQuickstartState() {
	dismissedBySession = {};
	resetIntakeState();
}
onStoreReset(resetQuickstartState);
function attachmentName(att) {
	if (typeof att.file?.name === "string") return att.file.name;
	return att.name || att.filename || att.fileName || att.path || "";
}
const EXCEL_FILE_RE = /\.(xlsx|xls|xlsm|xlsb|csv)$/i;
const NARRATIVE_PLAN_RE = /\.(pdf|pptx|docx|md|markdown|txt)$/i;
const RESUME_CASE_DRAFT_RE = /runs[/\\](?![._])[^/\\\s)\uFF09]+/i;
function hasExcelAttachment(attachments, draft, inboxReady) {
	if (inboxReady) return false;
	if (isArrayOf(attachments) && attachments.length > 0) {
		if (!attachments.some((att) => EXCEL_FILE_RE.test(attachmentName(att)))) return false;
		return !attachments.some((att) => NARRATIVE_PLAN_RE.test(attachmentName(att)));
	}
	return /\b[^\s]+\.(xlsx|xls)\b/i.test(draft) && !/\b[^\s]+\.(pdf|pptx|docx|md|markdown|txt)\b/i.test(draft);
}
function hasAnyAttachment(input, resolvedAttachments, hookAttCount) {
	if (isArrayOf(resolvedAttachments) && resolvedAttachments.length > 0) return true;
	if (input && isArrayOf(input.attachments) && input.attachments.length > 0) return true;
	if (input && isArrayOf(input.attachmentIds) && input.attachmentIds.length > 0) return true;
	return hookAttCount > 0;
}
function triggerWorkspaceSwitch(sid, onUseDefaultWorkspace) {
	if (typeof onUseDefaultWorkspace !== "function") return;
	try {
		Promise.resolve(onUseDefaultWorkspace()).then(() => {
			clearIntakeState(sid);
		}).catch((err) => {
			setIntakeError(sid, "workspace-switch", err instanceof Error ? err.message : String(err));
		});
	} catch (err) {
		setIntakeError(sid, "workspace-switch", err instanceof Error ? err.message : String(err));
	}
}
function switchWorkspaceLabel(t, defaultWsName) {
	if (!defaultWsName || defaultWsName === "default-bsim-workspace") return tr(t, "intake.switchWorkspace");
	return fill(tr(t, "intake.switchWorkspaceNamed"), { name: defaultWsName });
}
function renderCueBanner(props) {
	const { t, intake, sid, isDefaultWs, defaultWsName } = props;
	if (intake && (intake.status === "picking" || intake.status === "importing")) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-intake-cue",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, intake.status === "picking" ? "cases.picking" : "intake.importing") })
	});
	if (intake?.status === "error") {
		const errKey = intakeErrorKey(intake.errorCode);
		const msg = errKey === "intake.err.generic" ? fill(tr(t, errKey), { detail: intake.errorMessage }) : tr(t, errKey);
		const showSwitch = (intake.errorCode === "dsh-default-workspace" || isDefaultWs) && typeof props.onUseDefaultWorkspace === "function";
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-intake-cue bsim-intake-cue--warn",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: msg }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-intake-actions",
				children: [showSwitch ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "primary",
					size: "sm",
					onClick: () => {
						triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace);
					},
					children: switchWorkspaceLabel(t, defaultWsName)
				}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					onClick: () => {
						clearIntakeState(sid);
					},
					children: tr(t, "intake.importClear")
				})]
			})]
		});
	}
	if (isDefaultWs && typeof props.onUseDefaultWorkspace === "function") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-intake-cue bsim-intake-cue--warn",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "intake.cue.defaultWorkspace") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
			variant: "primary",
			size: "sm",
			onClick: () => {
				triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace);
			},
			children: switchWorkspaceLabel(t, defaultWsName)
		})]
	});
	if (intake?.status === "ready") {
		const res = intake.result;
		const sum = res.summary ?? {};
		const parts = [fill(tr(t, "intake.importReady"), {
			name: res.sourceName ?? "",
			converted: sum.converted ?? 0
		})];
		if ((sum.scannedPdf ?? 0) > 0) parts.push(fill(tr(t, "intake.importScanned"), { count: sum.scannedPdf ?? 0 }));
		if ((sum.skipped ?? 0) > 0) parts.push(fill(tr(t, "intake.importSkipped"), { count: sum.skipped ?? 0 }));
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-intake-cue bsim-intake-cue--ready",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: parts.join(" · ") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				variant: "ghost",
				size: "sm",
				onClick: () => {
					clearIntakeState(sid);
				},
				children: tr(t, "intake.importClear")
			})]
		});
	}
	if (props.dismissed) return null;
	if (props.excelWarn) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-intake-cue bsim-intake-cue--warn",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "intake.cue.excelWarn") })
	});
	if (props.hasDoc && !props.hasDraft) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-intake-cue bsim-intake-cue--ready",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "intake.cue.docReady") })
	});
	if (props.hasDraft && !props.hasDoc) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-intake-cue",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "intake.cue.ideaOnly") })
	});
	return null;
}
function QuickstartDock(props) {
	const t = props.t ?? ((k) => k);
	const [, setTick] = (0, react.useState)(0);
	usePresetViewSubscriptions();
	const { sid, hookSession, hookPreset, hookWorkingDir, cwd, view } = useSessionBlankMeta(props);
	const hookDraft = typeof props.useInput === "function" ? props.useInput((state) => state.draft) : void 0;
	const hookAttIds = typeof props.useInput === "function" ? props.useInput((state) => isArrayOf(state.attachmentIds) ? state.attachmentIds : null) : null;
	const hookAttList = typeof props.useInput === "function" ? props.useInput((state) => isArrayOf(state.attachments) ? state.attachments : null) : null;
	const intake = useIntakeState(sid);
	const isDefaultWs = isDshDefaultWorkspacePath(cwd);
	const defaultWsName = useDefaultWorkspaceName(isDefaultWs);
	const hookComposerBlock = typeof props.useComposerBlock === "function" ? props.useComposerBlock((s) => s) : void 0;
	const composerBlock = props.composerBlock !== void 0 ? props.composerBlock : hookComposerBlock;
	const allowIntake = canShowBlankIntake({
		sid,
		propSession: props.session,
		hookSession,
		hookWorkingDir,
		cwd,
		view,
		composerBlock,
		t
	});
	const isLead = resolveLeadAgentPreset({
		hookSession,
		propSession: props.session,
		hookPreset,
		hostDefaultPreset: props.hostDefaultPreset,
		remote: props.remote,
		resolveRemote: props.resolveRemote
	});
	(0, react.useEffect)(() => {
		if (!allowIntake) return void 0;
		const heroKey = sid || "__hero__";
		setHeroLeadActive(heroKey, isLead);
		return () => {
			clearHeroLeadActive(heroKey);
		};
	}, [
		allowIntake,
		sid,
		isLead
	]);
	const dismissed = Boolean(sid && dismissedBySession[sid]);
	const draft = typeof props.input?.draft === "string" ? props.input.draft : typeof hookDraft === "string" ? hookDraft : "";
	const resolvedAttachments = isArrayOf(hookAttIds) && hookAttIds.length > 0 && typeof props.resolveDraftAttachments === "function" ? props.resolveDraftAttachments(hookAttIds) : null;
	const effectiveAttachments = resolvedAttachments && resolvedAttachments.length > 0 ? resolvedAttachments : props.input && isArrayOf(props.input.attachments) ? props.input.attachments : hookAttList;
	const hookAttCount = isArrayOf(hookAttIds) ? hookAttIds.length : isArrayOf(hookAttList) ? hookAttList.length : 0;
	const hasDraft = draft.trim() !== "";
	const hasDoc = hasAnyAttachment(props.input, resolvedAttachments, hookAttCount) || intake?.status === "ready";
	const canDraft = typeof props.inputActions?.setDraft === "function";
	const showEmptyGuide = allowIntake && isLead && canDraft && !dismissed && !hasDraft && !hasDoc && !isDefaultWs;
	(0, react.useEffect)(() => {
		setQuickstartGuideActive(sid, showEmptyGuide);
		return () => {
			setQuickstartGuideActive(sid, false);
		};
	}, [sid, showEmptyGuide]);
	if (!allowIntake) return null;
	if (dismissed && !intake && !isDefaultWs) return null;
	const showNonLeadDefaultWsCue = !isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === "function";
	const showNonLeadErrCue = !isLead && intake?.status === "error";
	if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null;
	if (isLead && !canDraft) return null;
	const excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft, intake?.status === "ready") : false;
	const cueNode = renderCueBanner({
		t,
		intake,
		sid,
		dismissed: isLead ? dismissed : true,
		isDefaultWs,
		defaultWsName,
		onUseDefaultWorkspace: props.onUseDefaultWorkspace,
		excelWarn,
		hasDoc: isLead ? hasDoc : false,
		hasDraft: isLead ? hasDraft && !RESUME_CASE_DRAFT_RE.test(draft) : false
	});
	if (!cueNode && !showEmptyGuide) return null;
	const isPicking = intake?.status === "picking";
	const importBusy = isPicking || intake?.status === "importing";
	const warnSubmit = (err) => {
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: quickstart sample submit failed", err);
	};
	const runSampleDemo = () => {
		props.inputActions?.setDraft?.(tr(t, "intake.draft.sample"));
		if (!composerBlock && typeof props.inputActions?.submit === "function") try {
			Promise.resolve(props.inputActions.submit()).catch(warnSubmit);
		} catch (err) {
			warnSubmit(err);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: showEmptyGuide ? "bsim-intake-strip" : "bsim-intake-strip bsim-intake-strip--cue-only",
		"aria-label": tr(t, "intake.title"),
		children: [
			cueNode,
			showEmptyGuide ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-v7-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "bsim-v7-title",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimMark, { size: 14 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "intake.title") })]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					variant: "ghost",
					size: "sm",
					"aria-label": tr(t, "quickstart.dismiss"),
					onClick: () => {
						if (sid) dismissedBySession[sid] = true;
						setTick((v) => v + 1);
					},
					children: dshIcon("IconCloseOutlineRegular", { size: 14 }) ?? tr(t, "quickstart.dismiss")
				})]
			}) : null,
			showEmptyGuide ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-v7-cards",
				children: [
					typeof props.onImportFolder === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "bsim-v7-card bsim-v7-card--primary",
						disabled: importBusy,
						onClick: () => {
							if (importBusy) return;
							props.onImportFolder?.({
								sessionId: sid,
								workspace: cwd,
								inputActions: props.inputActions
							});
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "bsim-v7-card-title",
							children: [dshIcon("IconFolderOpenOutlineRegular", { size: 13 }), tr(t, isPicking ? "cases.picking" : importBusy ? "intake.importing" : "intake.v7.uploadTitle")]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-v7-card-desc",
							children: tr(t, "intake.v7.uploadDesc")
						})]
					}) : null,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "bsim-v7-card",
						onClick: () => {
							props.inputActions?.setDraft?.(tr(t, "intake.draft.noDoc"));
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-v7-card-title",
							children: tr(t, "intake.v7.ideaTitle")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-v7-card-desc",
							children: tr(t, "intake.v7.ideaDesc")
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "bsim-v7-card",
						onClick: runSampleDemo,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-v7-card-title",
							children: tr(t, "intake.v7.demoTitle")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-v7-card-desc",
							children: tr(t, "intake.v7.demoDesc")
						})]
					})
				]
			}) : null,
			showEmptyGuide ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-intake-formats",
				children: tr(t, "intake.singleHint")
			}) : null
		]
	});
}
function HeroOptionsEntry(props) {
	const t = props.t;
	usePresetViewSubscriptions();
	const { sid, hookSession, hookPreset, hookWorkingDir, cwd, view } = useSessionBlankMeta(props);
	const casesView = useCases(props.workspaces);
	const locale = useLocaleValue(props.locale, props.localeSubscribe);
	const runView = useRunSettings(cwd, locale);
	if (!canShowBlankIntake({
		sid,
		propSession: props.session,
		hookSession,
		hookWorkingDir,
		cwd,
		view,
		t
	})) return null;
	const remote = props.remote;
	if (!resolveLeadAgentPreset({
		hookSession,
		propSession: props.session,
		hookPreset,
		hostDefaultPreset: props.hostDefaultPreset,
		remote,
		resolveRemote: props.resolveRemote
	})) return null;
	const casesCount = asList(casesView.view.rows).reduce((sum, g) => sum + asList(g.runs).length, 0);
	const paceText = heroPaceLabel(t, runView);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-hero-options",
		children: [casesCount > 0 && typeof props.onOpenCases === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
			variant: "ghost",
			size: "sm",
			onClick: props.onOpenCases,
			children: fill(tr(t, "intake.hero.casesLink"), { count: casesCount })
		}) : null, typeof props.onOpenSettings === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
			variant: "ghost",
			size: "sm",
			onClick: props.onOpenSettings,
			children: paceText
		}) : null]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/process/process.tsx
function collectSubagents(d) {
	return asList(d.subagents).filter((item) => Boolean(item.sessionId));
}
function ProcessTab(props) {
	const t = props.t;
	const cwd = props.useSessions ? props.useSessions((state) => {
		return (state.byId && props.sessionId ? state.byId[props.sessionId] : void 0)?.cwd;
	}) : void 0;
	const key = cwdKey(props, cwd);
	const base = useProjection(key);
	const detail = useProcess(key);
	const p = base.data;
	const d = detail.data;
	const vm = deriveCaseViewModel({
		view: base,
		processDetail: d,
		missingWorkspace: !cwd && !props.sessionId
	});
	const level = p?.run?.id ?? null;
	const readiness = p?.readiness?.state ? {
		label: tr(t, `readiness.${p.readiness.state}`, p.readiness.state),
		tone: toneForReadiness(p.readiness.state)
	} : null;
	const guardBody = renderCaseGuardState({
		t,
		status: vm.status,
		workspace: vm.workspace,
		cwd,
		sessionId: props.sessionId,
		runPath: vm.runPath,
		finalExists: vm.finalExists,
		openDocument: props.openDocument
	});
	let body;
	if (guardBody) body = guardBody;
	else if (detail.loading && !d) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Skeleton, {});
	else if (!d) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StateBox, {
		error: true,
		children: tr(t, "process.error")
	});
	else body = processDocument({
		t,
		p: p ?? {},
		d,
		cwd,
		sessionId: props.sessionId,
		locale: props.locale,
		openDocument: props.openDocument,
		openResource: props.openResource
	});
	if (props.embedded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-embedded",
		children: body
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CockpitShell, {
		kind: "process",
		header: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SurfaceHeader, {
			t,
			title: tr(t, "process.title"),
			level,
			readiness,
			asOf: p?.run?.as_of ?? null,
			locale: props.locale
		}),
		children: body
	});
}
function processDocument(props) {
	const { t, p, d } = props;
	const scope = d.scope ?? {
		kind: "unknown",
		counts: {}
	};
	const scopeText = scope.kind === "simulated" ? tr(t, "process.scopeSimulated") : scope.kind === "human" ? tr(t, "process.scopeHuman") : scope.kind === "mixed" ? trParams(t, "process.scopeMixed", {
		o: scope.counts?.operator ?? 0,
		u: scope.counts?.user ?? 0
	}) : tr(t, "process.scopeUnknown");
	const scopeTone = scope.kind === "simulated" || scope.kind === "mixed" ? "warn" : "neutral";
	const exceptions = (d.phases ?? []).filter((phase) => Boolean(phase.exception));
	const attempts = (d.gates ?? []).reduce((sum, gate) => sum + (gate.attempts ?? 0), 0);
	const fails = (d.gates ?? []).reduce((sum, gate) => sum + (gate.fails ?? 0), 0);
	const techTitle = `${tr(t, "process.techDetail")} · ${trParams(t, "process.techSummary", {
		attempts,
		fails
	})}`;
	const subagents = collectSubagents(d);
	const vm = deriveCaseViewModel({
		projection: p,
		processDetail: d
	});
	const conditions = vm.conditions;
	const detailErrors = vm.errors.process;
	const checks = d.checks ?? {
		total: 0,
		shown: 0,
		rows: []
	};
	const findings = d.pev?.findings ?? {
		total: 0,
		minor: 0,
		major: 0,
		critical: 0
	};
	const sessionId = props.sessionId;
	const openRes = props.openResource;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-doc",
		children: [
			detailErrors.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "bsim-state bsim-state--error",
				style: { marginBottom: 10 },
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: tr(t, "process.degraded") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-note",
					style: {
						marginTop: 4,
						marginBottom: 0
					},
					children: detailErrors.slice(0, 5).join("; ")
				})]
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 8,
					flexWrap: "wrap",
					marginBottom: 8
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
					tone: scopeTone,
					children: scopeText
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "bsim-note",
					style: { margin: 0 },
					children: tr(t, "process.notBoard")
				})]
			}),
			exceptions.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "process.exceptionTitle"),
				children: exceptions.map((phase) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "bsim-exception",
					children: `${tr(t, `phase.${phase.id}`, phase.id)}: ${exceptionText(t, phase.exception)}`
				}, phase.id))
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "process.phases"),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-rail",
					children: (d.phases ?? []).map((phase) => {
						const stage = phase.stage ?? phase.state;
						const stageLabel = tr(t, `process.stage.${stage}`, stage);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: `bsim-phase${stage === "active" ? " bsim-phase--current" : ""}${stage === "blocked" ? " bsim-phase--blocked" : ""}`,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshStateDot, {
									state: stage,
									style: { marginTop: 5 }
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "bsim-phase-id",
									children: tr(t, `phase.${phase.id}`, phase.id)
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "bsim-note",
									style: { margin: 0 },
									children: stageLabel
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "bsim-phase-meta",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: summaryText(t, phase.summary) }), phase.exception ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "bsim-exception",
										children: exceptionText(t, phase.exception)
									}) : null]
								})
							]
						}, phase.id);
					})
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
				className: "bsim-tech",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: techTitle }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: { marginTop: 6 },
					children: [
						(d.phases ?? []).map((phase) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "bsim-tech-phase",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: tr(t, `phase.${phase.id}`, phase.id) }), (phase.gates ?? []).map((gate) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
								label: gate.gate,
								value: `${gate.last} · ${gate.attempts} / ${gate.fails}`
							}, gate.gate))]
						}, phase.id)),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-note",
							children: `${checks.total ?? 0} → ${checks.shown ?? 0}`
						}), d.truncated ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: "warn",
							children: tr(t, "process.truncated")
						}) : null] }),
						checks.rows?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: { marginTop: 4 },
							children: checks.rows.slice(-10).reverse().map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
								label: row.gate,
								value: `${row.result} · ${relativeTime(row.at, localeOf(props)) ?? row.at}`
							}, row.at + row.gate + row.result))
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
							muted: true,
							children: tr(t, "process.noChecks")
						})
					]
				})]
			}),
			d.verdicts?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "process.verdicts"),
				children: d.verdicts.map((verdict) => {
					const conf = confidenceDisplay(verdict.confidence);
					const verdictTone = verdict.verdict === "conditional" ? "warn" : verdict.verdict === "oppose" || verdict.verdict === "strong_oppose" ? "danger" : "neutral";
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "bsim-verdict",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								alignItems: "center",
								gap: 8,
								flexWrap: "wrap"
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: verdict.lens }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
									tone: verdictTone,
									children: verdictLabel(t, verdict.verdict)
								}),
								conf ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "bsim-note",
									style: { margin: 0 },
									children: conf.spaced
								}) : null
							]
						}), verdict.dissent ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "bsim-note",
							children: `${tr(t, "process.dissent")}: ${verdict.dissent}`
						}) : null]
					}, verdict.lens);
				})
			}) : null,
			d.pev?.iteration ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section, {
				title: tr(t, "process.pev"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 8,
							flexWrap: "wrap"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
							tone: d.pev.verdict === "pass" ? "success" : "danger",
							children: tr(t, `process.verdict.${d.pev.verdict ?? ""}`, d.pev.verdict || "—")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-note",
							style: { margin: 0 },
							children: `${d.pev.iteration} · ${tr(t, "process.findings")} ${findings.total ?? 0} (${findings.minor ?? 0} ${tr(t, "process.minor", "minor")} / ${findings.major ?? 0} ${tr(t, "process.major", "major")} / ${findings.critical ?? 0} ${tr(t, "process.critical", "critical")})`
						})]
					}),
					d.pev.items?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: { marginTop: 6 },
						children: d.pev.items.map((item) => {
							const sev = item.severity ?? "";
							const sevLabel = sev ? tr(t, `process.${sev.toLowerCase()}`, sev) : "";
							return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Paragraph, {
								muted: true,
								children: `${item.id} ${sevLabel} — ${item.summary}`
							}, item.id);
						})
					}) : null,
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ValidationConditions, {
						t,
						conditions
					})
				]
			}) : conditions.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "process.conditions"),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ValidationConditions, {
					t,
					conditions,
					hideTitle: true
				})
			}) : null,
			d.hitl?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "process.hitl"),
				children: d.hitl.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: `${row.id} · ${tr(t, `hitl.${row.type}`, row.type)}`,
					value: `${tr(t, `hitl.option.${row.option}`, row.option)} · ${tr(t, `hitl.owner.${row.owner}`, row.owner)} · ${tr(t, `hitl.status.${row.status}`, row.status)}`
				}, row.id))
			}) : null,
			subagents.length && sessionId && typeof openRes === "function" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
				title: tr(t, "process.subagentSection"),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "bsim-doc-actions",
					children: subagents.map((sub) => {
						const available = sub.available !== false;
						const roleText = sub.role ? tr(t, `tool.role.${sub.role}`, sub.role) : "";
						const label = tr(t, "process.openSubagent") + (roleText ? ` (${roleText})` : "");
						return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
							variant: "ghost",
							size: "sm",
							disabled: !available,
							title: available ? void 0 : tr(t, "process.subagentUnavailable"),
							onClick: available ? () => {
								openRes(subagentChatAddress(sessionId, sub.sessionId, sub.mode), { preferNewPane: true });
							} : void 0,
							children: available ? label : `${label} · ${tr(t, "process.subagentUnavailable")}`
						}, sub.sessionId);
					})
				})
			}) : null,
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(EvidenceFooter, {
				t,
				cwd: props.cwd,
				sessionId,
				runPath: p.run?.path,
				finalExists: p.final?.exists === true,
				openDocument: props.openDocument,
				finalLabel: tr(t, "brief.final"),
				steps: p.process?.steps
			})
		]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/settings/settings.tsx
function SettingsGroup(props) {
	const { t, field, values } = props;
	const current = props.settings[field] || "auto";
	const textVal = props.settings[`${field}_text`] || "";
	const invalid = current === "custom" && textVal.trim() === "";
	const readEventValue = (event) => {
		const target = event?.target ?? event?.currentTarget;
		if (target && typeof target === "object" && "value" in target && typeof target.value === "string") return target.value;
		return textVal;
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-field",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "bsim-field-title",
				children: tr(t, `settings.${field}`)
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "bsim-choice-grid",
				role: "radiogroup",
				"aria-label": tr(t, `settings.${field}`),
				children: values.map((value) => {
					const active = current === value;
					const label = tr(t, `settings.${field}.${value}`);
					const hint = field === "pace" ? tr(t, `settings.pace.${value}Hint`) : "";
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						role: "radio",
						"aria-checked": active,
						"data-field": field,
						"data-value": value,
						className: `bsim-choice${active ? " bsim-choice--active" : ""}${value === "custom" && active ? " bsim-choice--wide" : ""}`,
						onClick: () => {
							props.change(field, value);
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "bsim-choice-body",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "bsim-choice-label",
								children: label
							}), hint ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "bsim-choice-hint",
								children: hint
							}) : null]
						}), active ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "bsim-choice-check",
							"aria-hidden": "true",
							children: "✓"
						}) : null]
					}, value);
				})
			}),
			current === "custom" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshInput, {
				type: "text",
				value: textVal,
				"aria-invalid": invalid,
				placeholder: tr(t, "settings.customPlaceholder"),
				onChange: (event) => {
					props.change(`${field}_text`, event.target.value, true);
				},
				onKeyDown: (event) => {
					const rawVal = readEventValue(event);
					if (event.key === "Enter" && rawVal.trim() !== "") {
						event.preventDefault();
						props.save(rawVal);
					}
				},
				onBlur: (event) => {
					const rawVal = readEventValue(event);
					if (rawVal.trim() !== "") props.save(rawVal);
					else props.revert?.(field);
				}
			}) : null,
			invalid ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "bsim-state bsim-state--error",
				children: tr(t, "settings.customRequired")
			}) : null
		]
	}, field);
}
function SettingsTab(props) {
	const t = props.t;
	const workspace = useSessionWorkspace(props);
	const locale = useLocaleValue(props.locale, props.localeSubscribe);
	const view = useRunSettings(workspace, locale);
	const settings = view.settings;
	(0, react.useEffect)(() => () => {
		if (workspace) revertPendingCustomDrafts(workspace);
	}, [workspace]);
	const save = (next, patch) => {
		saveSettingsDraft(workspace, next, patch);
	};
	const revert = (field) => {
		revertSettingsField(workspace, field);
	};
	const change = (field, value, defer) => {
		const next = { ...settings ?? {} };
		const baseField = field.replace(/_text$/, "");
		next[field] = value;
		if (!defer && value !== "custom") next[`${baseField}_text`] = "";
		updateSettings(workspace, next);
		if (defer || value === "custom") return;
		const patch = {
			[baseField]: value,
			[`${baseField}_text`]: ""
		};
		save(next, patch);
	};
	const [switching, setSwitching] = (0, react.useState)({
		busy: false,
		error: null
	});
	const canSwitchDefault = view.unavailable === "dsh-default-workspace" && typeof props.onUseDefaultWorkspace === "function";
	const defaultWsName = useDefaultWorkspaceName(canSwitchDefault);
	const switchToDefault = () => {
		if (switching.busy || typeof props.onUseDefaultWorkspace !== "function") return;
		const onUseDefault = props.onUseDefaultWorkspace;
		setSwitching({
			busy: true,
			error: null
		});
		Promise.resolve().then(() => onUseDefault()).then(() => {
			setSwitching({
				busy: false,
				error: null
			});
		}).catch((err) => {
			setSwitching({
				busy: false,
				error: err instanceof Error ? err.message : String(err)
			});
		});
	};
	let body;
	if (!workspace || view.unavailable) body = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-note",
			children: tr(t, "settings.noWorkspace")
		}),
		view.unavailable === "dsh-default-workspace" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-note",
			children: tr(t, "settings.dshDefaultWorkspace")
		}) : null,
		canSwitchDefault ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: { marginTop: 8 },
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				type: "button",
				variant: "primary",
				size: "sm",
				disabled: switching.busy,
				onClick: switchToDefault,
				children: switching.busy ? tr(t, "settings.switchingWorkspace") : fill(tr(t, "settings.useDefaultBsimWorkspace"), { name: defaultWsName })
			})
		}) : null,
		switching.error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-state bsim-state--error",
			children: `${tr(t, "settings.switchFailed")}: ${switching.error}`
		}) : null
	] });
	else if (view.loading && !settings) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: "bsim-note",
		children: tr(t, "common.loading")
	});
	else if (view.error) body = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "bsim-state bsim-state--error",
		style: {
			display: "flex",
			alignItems: "center",
			gap: 8,
			flexWrap: "wrap"
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "settings.error") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
			type: "button",
			variant: "ghost",
			size: "sm",
			onClick: () => {
				loadSettings(workspace);
			},
			children: tr(t, "settings.retry")
		})]
	});
	else if (!settings) body = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: "bsim-state bsim-state--error",
		children: tr(t, "settings.entryUnread", tr(t, "settings.entry"))
	});
	else {
		const saveGroup = (field, customText) => {
			const next = customText !== void 0 ? {
				...settings,
				[field]: "custom",
				[`${field}_text`]: customText
			} : settings;
			const patch = {
				[field]: customText !== void 0 ? "custom" : settings[field],
				[`${field}_text`]: customText !== void 0 ? customText : settings[`${field}_text`] ?? ""
			};
			save(next, patch);
		};
		body = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "bsim-form",
			children: [
				[
					{
						field: "pace",
						values: SETTINGS_PACE_VALUES
					},
					{
						field: "evidence",
						values: [
							"auto",
							"bp_only",
							"public_research",
							"internal_data",
							"named_human",
							"custom"
						]
					},
					{
						field: "output",
						values: [
							"auto",
							"brief",
							"one_pager",
							"board_memo",
							"custom"
						]
					}
				].map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingsGroup, {
					t,
					field: group.field,
					values: group.values,
					settings,
					change,
					revert,
					save: (customText) => {
						saveGroup(group.field, customText);
					}
				}, group.field)),
				view.saveError ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "bsim-state bsim-state--error",
					style: {
						display: "flex",
						alignItems: "center",
						gap: 8,
						flexWrap: "wrap"
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: tr(t, "settings.saveFailed") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						type: "button",
						variant: "ghost",
						size: "sm",
						onClick: () => {
							save(view.failedDraft ?? settings, view.failedPatch);
						},
						children: tr(t, "settings.retry")
					})]
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "bsim-note",
					children: view.saving ? tr(t, "settings.saving") : view.saved ? tr(t, "settings.saved") : ""
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "bsim-note",
					children: tr(t, "settings.note")
				})
			]
		});
	}
	const content = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-note",
			children: tr(t, "settings.subtitle")
		}),
		view.localeError ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "bsim-state bsim-state--error",
			children: tr(t, "settings.localeUnrecorded")
		}) : null,
		body
	] });
	if (props.embedded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "bsim-embedded",
		children: content
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CockpitShell, {
		kind: "cockpit",
		header: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SurfaceHeader, {
			t,
			title: tr(t, "settings.title"),
			locale: props.locale
		}),
		children: content
	});
}
function SettingsEntry(props) {
	const workspace = useSessionWorkspace(props);
	const locale = useLocaleValue(props.locale, props.localeSubscribe);
	const view = useRunSettings(workspace, locale);
	const boundProjection = usePassiveProjection(props.sessionId);
	const hasBoundCase = Boolean(boundProjection && !boundProjection.noCase && boundProjection.data?.run && !boundProjection.data.error);
	const hookBlank = typeof props.useSessions === "function" ? props.useSessions((state) => {
		return (state.byId && props.sessionId ? state.byId[props.sessionId] : null)?.blank === true;
	}) : false;
	const [openMenu, setOpenMenu] = (0, react.useState)(false);
	const [alignMenuEnd, setAlignMenuEnd] = (0, react.useState)(false);
	const containerRef = (0, react.useRef)(null);
	const triggerRef = (0, react.useRef)(null);
	usePopoverDismiss(openMenu, () => {
		setOpenMenu(false);
	}, containerRef, triggerRef);
	const shouldFlipMenuEnd = () => shouldFlipPopover(containerRef.current, ".bsim-pace-menu", 160, "end");
	(0, react.useEffect)(() => {
		if (!openMenu) return;
		setAlignMenuEnd(shouldFlipMenuEnd());
	}, [openMenu]);
	if (props.session?.blank === true || hookBlank || hasBoundCase) return null;
	const choosePace = (pace) => {
		setOpenMenu(false);
		if (!workspace || view.unavailable) {
			props.open?.();
			return;
		}
		const loaded = view.persisted ?? view.settings;
		const patch = {
			pace,
			pace_text: ""
		};
		const next = loaded ? {
			...loaded,
			...patch
		} : patch;
		if (loaded) updateSettings(workspace, next);
		saveSettingsDraft(workspace, next, loaded ? patch : null);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: "bsim-entry-split",
		ref: containerRef,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				type: "button",
				variant: "ghost",
				size: "sm",
				title: props.title,
				onClick: props.open,
				children: settingsEntryLabel(props.t, view)
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
				type: "button",
				variant: "ghost",
				size: "sm",
				buttonRef: triggerRef,
				className: "bsim-pace-toggle",
				"aria-label": tr(props.t, "settings.pace"),
				"aria-haspopup": "menu",
				"aria-expanded": openMenu,
				onClick: () => {
					if (!openMenu) setAlignMenuEnd(shouldFlipMenuEnd());
					setOpenMenu((prev) => !prev);
				},
				children: "▾"
			}),
			openMenu ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(DshMenuSurface, {
				className: `bsim-pace-menu${alignMenuEnd ? " bsim-pace-menu--end" : ""}`,
				children: [[
					"auto",
					"fast",
					"medium",
					"slow"
				].map((pace) => {
					const active = view.settings?.pace === pace;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
						type: "button",
						variant: "ghost",
						size: "sm",
						className: active ? "bsim-pace-item--active" : void 0,
						onClick: () => {
							choosePace(pace);
						},
						children: tr(props.t, `settings.pace.${pace}`)
					}, pace);
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DshButton, {
					type: "button",
					variant: "ghost",
					size: "sm",
					onClick: () => {
						setOpenMenu(false);
						props.open?.();
					},
					children: tr(props.t, "settings.title")
				}, "full")]
			}) : null
		]
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/registration.tsx
function apply$1(ctx) {
	const t = ctx.locale.bind(NS);
	const workspaces = ctx.workspaces ?? (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	const openSelected = (workspaceId, runPath, options) => openCase(ctx, workspaceId, runPath, options);
	const openDocument = (sessionId, runPath, relPath) => openCaseDocument(ctx.sidebarRight, sessionId, runPath, relPath);
	const openResource = (address, options) => {
		if (typeof ctx.sidebarRight.openResource === "function") {
			ctx.sidebarRight.openResource(address, options ?? { preferNewPane: true });
			return true;
		}
		return false;
	};
	const openCasesHub = () => {
		const layout = typeof ctx.get === "function" ? ctx.get("layout") : ctx.layout;
		if (layout && typeof layout.selectPanel === "function") layout.selectPanel(CASES_ID);
	};
	const localeId = () => {
		try {
			const snap = typeof ctx.locale.getLocale === "function" ? ctx.locale.getLocale() : null;
			if (snap?.active) return snap.active;
			return snap?.id || "zh";
		} catch {
			return "zh";
		}
	};
	const localeSubscribe = (listener) => {
		try {
			return typeof ctx.locale.subscribe === "function" ? ctx.locale.subscribe(listener) : () => {};
		} catch {
			return () => {};
		}
	};
	ctx.effect(() => ctx.locale.register(NS, {
		zh: ZH,
		en: EN
	}), "bizsim: locale");
	ctx.effect(() => {
		const disposeStyles = injectSurfaceStyles();
		const disposeGuard = installViewerReuseGuard(ctx);
		const disposeComposerLock = installReadOnlyViewerComposerLock(ctx, t);
		const disposeLocaleSync = installHeadlessLocaleSync(ctx, localeId);
		return () => {
			if (typeof disposeLocaleSync === "function") disposeLocaleSync();
			if (typeof disposeComposerLock === "function") disposeComposerLock();
			if (typeof disposeGuard === "function") disposeGuard();
			if (typeof disposeStyles === "function") disposeStyles();
			resetStore();
			resetSettings();
			resetQuickstartState();
			resetIntakeState();
		};
	}, "bizsim: surface styles");
	ctx.effect(() => ctx.slots.inject("sidebar.brand.mark", () => ctx.slots.register({
		name: "sidebar.brand.mark",
		priority: -1
	}, BizSimMark)), "bizsim: brand mark");
	ctx.effect(() => ctx.slots.inject("sidebar.brand.name", () => ctx.slots.register({
		name: "sidebar.brand.name",
		priority: -1
	}, BizSimName)), "bizsim: brand name");
	ctx.effect(() => ctx.slots.inject("conversation.hero.brand.mark", () => ctx.slots.register({
		name: "conversation.hero.brand.mark",
		priority: -1
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BizSimHeroMark, {
		...props,
		t,
		trackPreset: true,
		sessions: ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0)
	}))), "bizsim: hero brand mark");
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: ID,
		kind: KIND,
		title: () => t("tab.title"),
		guide: [{
			id: ID,
			order: 5,
			icon: BizSimMark,
			title: () => t("tab.guide"),
			description: () => t("brief.title")
		}]
	}), "bizsim-cockpit: tab type");
	const switchToDefaultWorkspace = () => activateDefaultBsimWorkspace(ctx);
	const resumePendingInChat = (runPath, hitl) => resumePendingCaseInChat(ctx, runPath, hitl, t);
	ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: ID
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CockpitHub, {
		...props,
		t,
		locale: localeId,
		localeSubscribe,
		openDocument,
		openResource,
		onUseDefaultWorkspace: switchToDefaultWorkspace,
		onResumePendingCase: resumePendingInChat,
		BriefComponent: Brief,
		ProcessComponent: ProcessTab,
		SettingsComponent: SettingsTab
	}))), "bizsim-cockpit: tab body");
	ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
		name: "sidebar.right.pane.tab.title",
		key: ID
	}, () => chipNode(t("tab.title")))), "bizsim-cockpit: tab title");
	ctx.effect(() => ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
		name: "sidebar.panellist",
		id: CASES_ID,
		order: 20,
		label: () => t("cases.title")
	}, CasesNavIcon)), "bizsim-cases: sidebar panellist");
	const startNewLeadSimulation = () => {
		const uiWorkspace = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
		const ws = resolveTargetWorkspace(ctx).workspace;
		const wsId = ws?.workspaceId ?? ws?.id;
		if (uiWorkspace && typeof uiWorkspace.openWorkspace === "function") {
			if (wsId) return Promise.resolve(uiWorkspace.openWorkspace(wsId, void 0, { agentPreset: "lead" }));
			if (typeof uiWorkspace.startSession === "function") return Promise.resolve(uiWorkspace.startSession(void 0, { agentPreset: "lead" }));
		}
		if (uiWorkspace && typeof uiWorkspace.startSession === "function") {
			uiWorkspace.startSession(void 0, { agentPreset: "lead" });
			return Promise.resolve({ started: true });
		}
		if (wsId && ctx.sessions && typeof ctx.sessions.create === "function") {
			const createSess = ctx.sessions.create.bind(ctx.sessions);
			return retireWorkspaceViewers(ctx, wsId).then(() => Promise.resolve(createSess({
				workspaceId: wsId,
				agentPreset: "lead"
			})).then((sessionId) => {
				if (uiWorkspace && typeof uiWorkspace.openSession === "function") uiWorkspace.openSession(sessionId);
				return sessionId;
			}));
		}
		if (uiWorkspace && typeof uiWorkspace.pickDirectory === "function") return chooseProject(ctx);
		return Promise.reject(new Error(t("cases.noService")));
	};
	const resolveHostRemote = () => {
		const agentPresets = getAgentPresets(ctx);
		return agentPresets && typeof agentPresets.list === "function" ? { agentPresets } : void 0;
	};
	const resolveDraftAttachments = (ids) => {
		if (!Array.isArray(ids) || ids.length === 0) return [];
		const conv = typeof ctx.get === "function" ? ctx.get("conversation") : ctx.conversation;
		return conv && typeof conv.resolveDraftAttachments === "function" ? conv.resolveDraftAttachments(ids) : [];
	};
	const triggerImportFolder = (opts) => importFolderForSession({
		...opts,
		ctx,
		t
	});
	ctx.effect(() => ctx.slots.inject("main", () => ctx.slots.register({
		name: "main",
		key: CASES_ID
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cases, {
		...props,
		t,
		locale: localeId,
		workspaces,
		sessions: ctx.sessions ?? (typeof ctx.get === "function" ? ctx.get("sessions") : void 0),
		openCase: openSelected,
		openDocument,
		onNewSimulation: startNewLeadSimulation,
		onUseDefaultWorkspace: switchToDefaultWorkspace,
		pickProject: () => chooseProject(ctx),
		renderBriefDocument: briefDocument,
		renderBriefNotReady: briefNotReady
	}))), "bizsim-cases: main panel");
	ctx.effect(() => ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
		name: "conversation.input.left",
		id: "bizsim-settings-entry",
		order: 20,
		label: () => t("settings.entry"),
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingsEntry, {
		...props,
		t,
		label: t("settings.entry"),
		title: t("settings.title"),
		locale: localeId,
		localeSubscribe,
		open: () => {
			openCockpitTab(ctx.sidebarRight, "settings");
		}
	}))), "bizsim-settings: composer entry");
	ctx.effect(() => ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
		name: "conversation.input.left",
		id: "bizsim-import-folder",
		order: 15,
		label: () => t("intake.importFolderShort"),
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ImportFolderEntry, {
		...props,
		t,
		resolveRemote: resolveHostRemote,
		onImportFolder: (opts) => {
			triggerImportFolder(opts);
		}
	}))), "bizsim-intake: folder import entry");
	ctx.effect(() => ctx.slots.inject("conversation.view", () => ctx.slots.register({
		name: "conversation.view",
		id: VIEW_ID,
		order: 20,
		locale: NS,
		label: () => t("view.decision"),
		inject: (sessionId) => {
			return {
				cwd: ((ctx.sessions?.list && typeof ctx.sessions.list.getSnapshot === "function" ? ctx.sessions.list.getSnapshot() : null)?.byId?.[sessionId] ?? null)?.cwd,
				sessionId,
				t,
				locale: localeId,
				openDocument,
				openResource,
				onResumePendingCase: resumePendingInChat
			};
		}
	}, DecisionView)), "bizsim: decision view");
	ctx.effect(() => ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
		name: "conversation.session.header.utilities",
		id: "bizsim-status",
		order: -4,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionHeaderChip, {
		...props,
		t,
		sidebarRight: ctx.sidebarRight
	}))), "bizsim: header utilities");
	ctx.effect(() => ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
		name: "conversation.input.dock",
		id: "bizsim-progress",
		order: 20,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CaseProgressDock, {
		...props,
		t,
		sidebarRight: ctx.sidebarRight,
		onNewSimulation: () => {
			startNewLeadSimulation();
		},
		onResumePendingCase: resumePendingInChat
	}))), "bizsim: input dock");
	ctx.effect(() => ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
		name: "conversation.input.dock",
		id: "bizsim-quickstart",
		order: 15,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(QuickstartDock, {
		...props,
		t,
		resolveRemote: resolveHostRemote,
		resolveDraftAttachments,
		onImportFolder: (opts) => {
			triggerImportFolder(opts);
		},
		onOpenCases: openCasesHub,
		onUseDefaultWorkspace: switchToDefaultWorkspace
	}))), "bizsim: quickstart dock");
	registerExpertToolViews(ctx, {
		ns: NS,
		t,
		openResource,
		openDocument
	});
	ctx.effect(() => ctx.slots.inject("sidebar.right.tab.document.actions", () => ctx.slots.register({
		name: "sidebar.right.tab.document.actions",
		id: "bizsim-doc-actions",
		order: 10,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CaseDocActions, {
		...props,
		t,
		sidebarRight: ctx.sidebarRight
	}))), "bizsim: case doc actions");
	ctx.effect(() => ctx.slots.inject("sidebar.session.row.leading", () => ctx.slots.register({
		name: "sidebar.session.row.leading",
		id: "bizsim-mark",
		order: 12,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionRowMark, {
		...props,
		t
	}))), "bizsim: session row mark");
	ctx.effect(() => ctx.slots.inject("sidebar.session.row.hover", () => ctx.slots.register({
		name: "sidebar.session.row.hover",
		id: "bizsim-hover",
		order: 12,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionRowHover, {
		...props,
		t
	}))), "bizsim: session row hover");
	ctx.effect(() => ctx.slots.inject("conversation.chat.turnTail", () => ctx.slots.register({
		name: "conversation.chat.turnTail",
		id: "bizsim-deliverable",
		order: 25,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DeliverableTurnCard, {
		...props,
		t,
		sidebarRight: ctx.sidebarRight,
		openDocument
	}))), "bizsim: turn tail");
	mountEnhancements(ctx, t, {
		HeroOptionsEntry,
		openCasesHub,
		localeId,
		localeSubscribe,
		workspaces,
		resolveRemote: resolveHostRemote
	});
}
function getAgentPresets(ctx) {
	if (typeof ctx.get !== "function") return void 0;
	return ctx.get("remote.agentPresets");
}
const inject$1 = [
	"slots",
	"sessions",
	"sidebarRightTabs",
	"sidebarRight",
	"locale",
	"workspaces"
];

//#endregion
//#region packages/bizsim-pack/src/client/index.ts
const inject = inject$1;
function apply(ctx) {
	apply$1(ctx);
}

//#endregion
exports.apply = apply;
exports.inject = inject;
    const _plugin = exports;
    if (_plugin && typeof _plugin.apply === 'function' && __cssEntries.length > 0) {
      const _origApply = _plugin.apply;
      return Object.assign({}, _plugin, {
        apply(ctx) {
          for (const [key, css] of __cssEntries) __mountStyle(key, css);
          return _origApply.call(this, ctx);
        },
      });
    }
    return _plugin;
  },
});
