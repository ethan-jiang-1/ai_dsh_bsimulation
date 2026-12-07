// GENERATED FILE — do not edit. Source: src/client/**/*.mjs; run pnpm build:client.
window.__ModuleLoader__.load({
  id: 'dsh-bizsim-pack',
  factory: function (require) {
    var exports = {};
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

//#region packages/bizsim-pack/src/client/react.mjs
/** @type {any} */
let React = null;
function setReact(react) {
	React = react;
}

//#endregion
//#region packages/bizsim-pack/src/client/dsh-primitives.mjs
/** @type {any} */
let PRIMITIVES = null;
var strictPrimitivesCheck = false;
function setDshPrimitives(mod) {
	PRIMITIVES = mod && typeof mod === "object" ? mod : null;
}
function isHostPrimitive(comp) {
	return typeof comp === "function" || Boolean(comp) && typeof comp === "object" && "$$typeof" in comp;
}
function hasDshPrimitives() {
	return Boolean(PRIMITIVES && (isHostPrimitive(PRIMITIVES.Button) || isHostPrimitive(PRIMITIVES.Tag) || isHostPrimitive(PRIMITIVES.StateDot)));
}
function mergeClass() {
	var out = [];
	for (var i = 0; i < arguments.length; i += 1) if (arguments[i]) out.push(arguments[i]);
	return out.length ? out.join(" ") : void 0;
}
function dshIcon(name, props) {
	var Icon = PRIMITIVES && PRIMITIVES[name];
	if (isHostPrimitive(Icon)) return React.createElement(Icon, props || { size: 16 });
	if (strictPrimitivesCheck && PRIMITIVES) throw new Error("bizsim: unknown DSH primitive icon: " + String(name));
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
		type: props.type || "button",
		disabled: props.disabled,
		onClick: props.onClick,
		title: props.title,
		"aria-label": props["aria-label"],
		"aria-expanded": props["aria-expanded"],
		"aria-haspopup": props["aria-haspopup"]
	}, props);
}
function DshButton(props) {
	var variant = props.variant || "ghost";
	var HostButton = PRIMITIVES && PRIMITIVES.Button;
	if (isHostPrimitive(HostButton)) {
		var nextProps = commonButtonProps(props);
		nextProps.variant = variant;
		nextProps.size = props.size || "sm";
		nextProps.className = props.className;
		if (props.icon !== void 0) nextProps.icon = props.icon;
		return React.createElement(HostButton, nextProps, props.children);
	}
	var fallbackClass = mergeClass("bsim-button", variant === "primary" ? "bsim-button--primary" : "", props.className);
	var fallbackProps = commonButtonProps(props);
	fallbackProps.className = fallbackClass;
	return React.createElement("button", fallbackProps, props.icon ? React.createElement("span", { className: "bsim-btn-icon" }, props.icon) : null, props.children);
}
var TAG_TONES = {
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
	var rawTone = props.tone || "neutral";
	var HostTag = PRIMITIVES && PRIMITIVES.Tag;
	if (isHostPrimitive(HostTag)) return React.createElement(HostTag, {
		tone: TAG_TONES[rawTone] || "neutral",
		className: props.className
	}, props.children);
	return React.createElement("span", { className: mergeClass("bsim-tag", "bsim-tag--" + rawTone, props.className) }, props.children);
}
var DOT_STATES = {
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
	var raw = String(props.state || "idle").replace(/[^a-z_]/gi, "");
	var HostDot = PRIMITIVES && PRIMITIVES.StateDot;
	if (isHostPrimitive(HostDot)) return React.createElement(HostDot, {
		state: DOT_STATES[raw] || "idle",
		size: props.size,
		appearance: props.appearance,
		className: props.className
	});
	return React.createElement("span", {
		className: mergeClass("bsim-dot", "bsim-dot--" + raw.replace(/[^a-z]/g, ""), props.className),
		style: props.style
	});
}
var MD_LABELS = {
	code: {
		copyLabel: "Copy code",
		copiedLabel: "Copied"
	},
	footnotes: "Footnotes"
};
function escapeCurrencyDollars(raw) {
	return String(raw || "").replace(/(^|\n)(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?)?\n\2[^\n]*(?=\n|$)|(`+)[\s\S]*?\3|\$\$[\s\S]*?\$\$|\\[\s\S]|\$(?=\d)/g, function(match) {
		return match === "$" ? "\\$" : match;
	});
}
function DshMarkdown(props) {
	var content = props.text === null || props.text === void 0 ? "" : String(props.text);
	var HostMd = PRIMITIVES && PRIMITIVES.MarkdownText;
	if (isHostPrimitive(HostMd)) {
		var labels = props.labels || (typeof props.t === "function" ? {
			code: {
				copyLabel: props.t("md.code.copy"),
				copiedLabel: props.t("md.code.copied")
			},
			footnotes: props.t("md.footnotes")
		} : MD_LABELS);
		var md = React.createElement(HostMd, {
			text: escapeCurrencyDollars(content),
			streaming: false,
			labels,
			variant: props.variant || "body"
		});
		return props.className ? React.createElement("div", { className: props.className }, md) : md;
	}
	return React.createElement("p", { className: props.className || "bsim-hero-reason" }, content);
}
function DshPathLabel(props) {
	var value = props.path === null || props.path === void 0 ? "" : String(props.path);
	var HostPath = PRIMITIVES && PRIMITIVES.PathLabel;
	if (isHostPrimitive(HostPath)) return React.createElement(HostPath, {
		path: value,
		className: props.className
	});
	return React.createElement("code", { className: props.className || "bsim-path" }, value);
}
function DshSegmentedTabs(props) {
	var HostTabs = PRIMITIVES && PRIMITIVES.SegmentedTabs;
	if (isHostPrimitive(HostTabs)) return React.createElement(HostTabs, {
		items: props.items,
		value: props.value,
		onChange: props.onChange,
		label: props.label || "",
		className: props.className
	});
	return React.createElement("div", {
		role: "tablist",
		"aria-label": props.label || "",
		className: mergeClass("bsim-seg-tabs", props.className)
	}, (props.items || []).map(function(item) {
		var active = item.value === props.value;
		return React.createElement("button", {
			key: item.value,
			id: item.id,
			type: "button",
			role: "tab",
			"aria-selected": active,
			"aria-controls": item.panelId,
			className: mergeClass("bsim-seg-tab", active ? "bsim-seg-tab--active" : ""),
			onClick: function() {
				props.onChange(item.value);
			}
		}, item.label);
	}));
}
function DshInput(props) {
	var HostInput = PRIMITIVES && PRIMITIVES.Input;
	if (isHostPrimitive(HostInput)) return React.createElement(HostInput, props);
	var next = Object.assign({}, props, { className: mergeClass("bsim-input", props.className) });
	delete next.icon;
	return React.createElement("input", next);
}
function DshMenuSurface(props) {
	var HostSurface = PRIMITIVES && PRIMITIVES.MenuSurface;
	if (isHostPrimitive(HostSurface)) return React.createElement(HostSurface, props, props.children);
	return React.createElement("div", { className: mergeClass("bsim-menu-surface", props.className) }, props.children);
}
function DshDisclosureRow(props) {
	var HostDisclosure = PRIMITIVES && PRIMITIVES.DisclosureRow;
	var state = typeof React.useState === "function" ? React.useState(Boolean(props.defaultOpen)) : [Boolean(props.defaultOpen), function() {}];
	var open = props.open !== void 0 ? Boolean(props.open) : state[0];
	var setOpen = state[1];
	var onToggle = typeof props.onToggle === "function" ? props.onToggle : function() {
		setOpen(!open);
	};
	if (isHostPrimitive(HostDisclosure)) return React.createElement(HostDisclosure, {
		icon: props.icon || null,
		title: props.title || "",
		open,
		expandable: true,
		expandOnRowClick: true,
		onToggle,
		className: mergeClass("bsim-disclosure", props.className)
	}, props.children);
	return React.createElement("details", {
		className: mergeClass("bsim-tech", props.className),
		open: open ? true : void 0
	}, React.createElement("summary", null, props.title || ""), props.children);
}
function DshHoverCardGroup(props) {
	var HostGroup = PRIMITIVES && PRIMITIVES.HoverCardGroup;
	if (isHostPrimitive(HostGroup)) return React.createElement(HostGroup, { className: props.className }, props.children);
	return React.createElement("div", { className: props.className }, props.children);
}
function DshHoverCard(props) {
	var HostHover = PRIMITIVES && PRIMITIVES.HoverCard;
	if (isHostPrimitive(HostHover)) return React.createElement(HostHover, {
		anchor: props.anchor,
		content: props.content,
		inline: true,
		grouped: true,
		openDelayMs: typeof props.openDelayMs === "number" ? props.openDelayMs : 180
	});
	return React.createElement("span", {
		className: mergeClass("bsim-hover-fallback", props.className),
		title: props.fallbackTitle || void 0
	}, props.anchor);
}
function usePopoverDismiss(open, onClose, containerRef, triggerRef) {
	var closeRef = React.useRef(onClose);
	closeRef.current = onClose;
	React.useEffect(function() {
		if (!open || typeof document === "undefined" || typeof document.addEventListener !== "function") return void 0;
		var onKeyDown = function(event) {
			if (!event || event.key !== "Escape" || event.defaultPrevented) return;
			if (typeof document.querySelector === "function" && document.querySelector("[data-shortcut-modal], [role=\"dialog\"]")) return;
			if (typeof closeRef.current === "function") closeRef.current();
			var trigger = triggerRef && triggerRef.current;
			if (trigger && typeof trigger.focus === "function") trigger.focus();
		};
		var onPointerDown = function(event) {
			var container = containerRef && containerRef.current;
			if (!container || typeof container.contains !== "function") return;
			if (event && event.target && container.contains(event.target)) return;
			if (typeof closeRef.current === "function") closeRef.current();
		};
		document.addEventListener("keydown", onKeyDown);
		document.addEventListener("pointerdown", onPointerDown, true);
		return function() {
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
	var pathPart = String(filePath || "").replace(/\\/g, "/").replace(/^(?:\.\/)+/, "").split("/").map(encodeAddressSegment).join("/");
	return "dsh-resource://file/session/" + encodeAddressSegment(String(sessionId || "")) + "/" + pathPart;
}
function openCaseDocument(sidebarRight, sessionId, runPath, relPath, options) {
	if (!sidebarRight || typeof sidebarRight.openResource !== "function" || !sessionId || !runPath) return false;
	var base = String(runPath).replace(/\/+$/, "");
	var rel = String(relPath || "").replace(/^\/+/, "");
	if (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === "function" && !sidebarRight.mounted.getSnapshot()) return false;
	var target = rel ? base + "/" + rel : base;
	try {
		sidebarRight.openResource(sessionFileAddress(sessionId, target), { preferNewPane: true });
		return true;
	} catch (err) {
		if (!Boolean(options && options.quietUnmounted && err && typeof err.message === "string" && err.message.indexOf("no session surface is mounted") >= 0) && typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: openResource fallback", err);
		return false;
	}
}
function DshTextShimmer(props) {
	var active = Boolean(props && props.active);
	var HostShimmer = PRIMITIVES && PRIMITIVES.TextShimmer;
	if (isHostPrimitive(HostShimmer)) return React.createElement(HostShimmer, {
		active,
		className: props.className
	}, props.children);
	return React.createElement("span", { className: mergeClass("bsim-shimmer", active ? "bsim-shimmer--active" : "", props && props.className) }, props ? props.children : null);
}
function execCopyFallback(raw) {
	if (typeof document === "undefined" || typeof document.execCommand !== "function" || !document.body) return false;
	var ta = document.createElement("textarea");
	ta.value = raw;
	ta.setAttribute("readonly", "");
	ta.style.position = "fixed";
	ta.style.left = "-9999px";
	document.body.appendChild(ta);
	ta.select();
	try {
		return Boolean(document.execCommand("copy"));
	} catch (err) {
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: clipboard fallback", err);
		return false;
	} finally {
		ta.remove();
	}
}
function dshWriteClipboard(value) {
	var raw = value === null || value === void 0 ? "" : String(value);
	var hostWrite = PRIMITIVES && PRIMITIVES.writeClipboard;
	if (typeof hostWrite === "function") return Promise.resolve(hostWrite(raw)).then(function(ok) {
		return ok ? true : execCopyFallback(raw);
	}).catch(function() {
		return execCopyFallback(raw);
	});
	if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") return navigator.clipboard.writeText(raw).then(function() {
		return true;
	}).catch(function() {
		return execCopyFallback(raw);
	});
	return Promise.resolve(execCopyFallback(raw));
}

//#endregion
//#region packages/bizsim-pack/src/client/constants.mjs
var ID = "dsh-bizsim-pack";
var KIND = "bizsim-cockpit";
var CASES_ID = "dsh-bizsim-cases";
var VIEW_ID = "bizsim-decision";
var NS = "bizsim";
var POLL_MS = 2e3;

//#endregion
//#region packages/bizsim-pack/src/client/studio-styles.mjs
var STUDIO_CSS = [
	".bsim-view--wide { max-width: 1120px; padding-bottom: 132px; }",
	".bsim-studio { container-type: inline-size; max-width: 1120px; margin: 0 auto; display: grid; gap: 16px; }",
	".bsim-studio > *, .bsim-studio-grid-2 > *, .bsim-sens-list { min-width: 0; }",
	".bsim-studio-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }",
	".bsim-studio-titlewrap { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; min-width: 0; }",
	".bsim-studio-actions { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }",
	".bsim-studio-hero { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(260px, 1fr); gap: 16px; border-radius: var(--dsw-radius-xl); padding: 16px 18px; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-module-platform); }",
	".bsim-studio-hero--go { border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }",
	".bsim-studio-hero--conditional_go { border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }",
	".bsim-studio-hero--no_go, .bsim-studio-hero--stop { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }",
	".bsim-studio-headline { margin: 8px 0 6px; font-size: 15px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }",
	".bsim-studio-meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; align-content: start; }",
	".bsim-meta-tile { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 8px 10px; background: var(--dsw-alias-bg-base); min-width: 0; }",
	".bsim-meta-tile--full { grid-column: 1 / -1; }",
	".bsim-meta-k { font-size: 11px; color: var(--dsw-alias-label-tertiary); }",
	".bsim-meta-v { font-size: 12px; font-weight: 600; margin-top: 2px; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }",
	".bsim-studio-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }",
	".bsim-card { border-radius: var(--dsw-radius-lg); padding: 14px 16px; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-module-platform); min-width: 0; }",
	".bsim-card--plain { background: var(--dsw-alias-bg-base); }",
	".bsim-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }",
	".bsim-card-title { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }",
	".bsim-cov-bar { display: flex; height: 7px; border-radius: 999px; corner-shape: round; overflow: hidden; background: var(--dsw-alias-border-l1); gap: 2px; margin-top: 6px; }",
	".bsim-cov-seg { height: 100%; min-width: 3px; }",
	".bsim-cov-seg--usable { background: var(--dsw-alias-state-success-primary); }",
	".bsim-cov-seg--conditional { background: var(--dsw-alias-state-warn-primary); }",
	".bsim-cov-seg--missing { background: var(--dsw-alias-state-error-primary); }",
	".bsim-cov-seg--conflicting { background: var(--dsw-alias-border-l4); }",
	".bsim-cov-legend { display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); }",
	".bsim-cov-key { display: inline-flex; align-items: center; gap: 4px; }",
	".bsim-ref-chip { appearance: none; display: inline-flex; align-items: center; gap: 3px; padding: 0 6px; height: 19px; border-radius: var(--dsw-radius-xs); corner-shape: round; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 500; background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); border: 0; cursor: pointer; vertical-align: middle; margin: 0 2px; }",
	".bsim-ref-chip:hover { filter: brightness(0.95); }",
	".bsim-ref-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }",
	".bsim-hc { display: grid; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-primary); }",
	".bsim-hc-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }",
	".bsim-hc-val { font-size: 14px; font-weight: 600; }",
	".bsim-hc-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); display: grid; gap: 2px; }",
	".bsim-sens-row { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(72px, 0.85fr) minmax(0, 0.95fr); align-items: center; gap: 8px; padding: 7px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); font-size: 12px; }",
	".bsim-sens-row > * { min-width: 0; }",
	".bsim-sens-row:first-child { border-top: 0; }",
	".bsim-sens-name { font-weight: 500; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }",
	".bsim-sens-sub { font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }",
	".bsim-sens-val { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; overflow-wrap: anywhere; word-break: break-word; }",
	".bsim-sens-val--pos { color: var(--dsw-alias-state-success-primary); }",
	".bsim-sens-val--neg { color: var(--dsw-alias-state-error-primary); }",
	".bsim-sens-uncomputed { border: 0.5px dashed var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-xs); padding: 2px 6px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }",
	".bsim-whatif-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-bottom: 12px; }",
	".bsim-kpi-box { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 8px 10px; background: var(--dsw-alias-bg-base); }",
	".bsim-kpi-label { font-size: 11px; color: var(--dsw-alias-label-tertiary); }",
	".bsim-kpi-num { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 2px; color: var(--dsw-alias-label-primary); }",
	".bsim-kpi-delta { font-size: 11px; margin-top: 2px; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); }",
	".bsim-slider-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }",
	".bsim-slider-item { display: grid; gap: 4px; font-size: 12px; }",
	".bsim-slider-head { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }",
	".bsim-slider-item input[type=\"range\"] { width: 100%; accent-color: var(--dsw-alias-state-business-primary); cursor: pointer; }",
	".bsim-panel-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; margin-top: 10px; }",
	".bsim-seat-card { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 11px 12px; background: var(--dsw-alias-bg-base); display: flex; flex-direction: column; gap: 6px; }",
	".bsim-seat-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; }",
	".bsim-seat-list { margin: 0; padding-left: 16px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); display: grid; gap: 2px; }",
	".bsim-seat-kill { font-size: 11px; padding: 6px 8px; border-radius: var(--dsw-radius-sm); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); color: var(--dsw-alias-state-error-primary); }",
	".bsim-brief-meta-strip { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 4px 0 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }",
	".bsim-ask-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }",
	".bsim-section--highlight { border-left: 2.5px solid var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); border-radius: var(--dsw-radius-md); padding: 10px 12px; }",
	".bsim-hitl-cue { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }",
	".bsim-expert-card { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 10px 12px; background: var(--dsw-alias-bg-module-platform); display: grid; gap: 6px; margin: 4px 0; }",
	".bsim-expert-card--error { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }",
	".bsim-expert-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }",
	".bsim-expert-role { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }",
	".bsim-expert-status { font-size: 12px; color: var(--dsw-alias-label-secondary); }",
	".bsim-expert-desc { font-size: 12.5px; color: var(--dsw-alias-label-primary); line-height: 1.45; }",
	".bsim-expert-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }",
	".bsim-quickstart { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 10px 12px; background: var(--dsw-alias-bg-module-platform); display: grid; gap: 8px; margin-bottom: 6px; }",
	".bsim-quickstart-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }",
	".bsim-quickstart-title { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; }",
	".bsim-quickstart-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }",
	".bsim-doc-actions-bar { position: relative; display: inline-flex; align-items: center; gap: 2px; flex-wrap: nowrap; flex-shrink: 0; }",
	".bsim-doc-actions-bar button { white-space: nowrap; flex-shrink: 0; padding: 2px 6px; }",
	".bsim-doc-actions-menu { position: absolute; top: 100%; right: 0; left: auto; margin-top: 4px; z-index: 20; min-width: 148px; max-width: calc(100vw - 16px); display: grid; gap: 3px; padding: 6px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }",
	".bsim-doc-actions-menu--start { left: 0; right: auto; }",
	".bsim-doc-actions-menu button { width: 100%; justify-content: flex-start; text-align: left; }",
	".bsim-doc-actions-bar--compact .bsim-doc-actions-status { position: absolute; top: calc(100% + 4px); right: 0; left: auto; z-index: 21; margin: 0; padding: 3px 8px; white-space: nowrap; max-width: calc(100vw - 16px); overflow: hidden; text-overflow: ellipsis; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-panel); pointer-events: none; }",
	"@container (max-width: 780px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }",
	"@container (max-width: 560px) { .bsim-sens-row { grid-template-columns: minmax(0, 1fr); } .bsim-sens-val { text-align: left; } }",
	"@media (max-width: 960px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }"
].join("\n");

//#endregion
//#region packages/bizsim-pack/src/client/shell.mjs
var SHELL = {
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
	return React.createElement("div", {
		style: SHELL.root,
		"data-bizsim-shell": props.kind || "cockpit"
	}, props.header ? React.createElement("div", { style: SHELL.header }, props.header) : null, React.createElement("div", {
		style: SHELL.body,
		"data-bizsim-body": ""
	}, React.createElement("div", { style: SHELL.content }, props.children)));
}
var SURFACE_CSS = [
	".bsim-header { border-bottom: 0.5px solid var(--dsw-alias-border-l2); }",
	".bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }",
	".bsim-header-id > svg { flex-shrink: 0; }",
	".bsim-header-title { flex-shrink: 0; white-space: nowrap; color: var(--dsw-alias-label-primary); }",
	".bsim-header-level { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }",
	".bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: 6px; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }",
	".bsim-header-id .bsim-tag { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }",
	".bsim-time { font-variant-numeric: tabular-nums; }",
	".bsim-doc { padding-bottom: 4px; }",
	".bsim-hero { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 14px 16px; background: var(--dsw-alias-bg-module-platform); }",
	".bsim-hero--go { border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }",
	".bsim-hero--conditional_go { border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }",
	".bsim-hero--no_go { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }",
	".bsim-hero-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }",
	".bsim-hero-confidence { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; }",
	".bsim-hero-reason { margin: 8px 0 10px; font-size: 13px; line-height: 1.55; color: var(--dsw-alias-label-primary); }",
	".bsim-tag { display: inline-flex; align-items: center; gap: 4px; border-radius: var(--dsw-radius-xs); corner-shape: round; padding: 0 7px; font-size: 11px; line-height: 19px; font-weight: 500; border: 0.5px solid transparent; white-space: nowrap; }",
	".bsim-tag--neutral { color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-module-platform); }",
	".bsim-tag--success { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }",
	".bsim-tag--warn, .bsim-tag--warning { color: var(--dsw-alias-state-warn-label); border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }",
	".bsim-tag--danger { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }",
	".bsim-tag--info { color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }",
	".bsim-meter { display: inline-flex; gap: 3px; vertical-align: middle; }",
	".bsim-meter-dot { width: 5px; height: 5px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-border-l3); }",
	".bsim-meter-dot--on { background: var(--dsw-alias-state-business-primary); }",
	".bsim-section { border-top: 0.5px solid var(--dsw-alias-border-l2); margin-top: 14px; padding-top: 10px; }",
	".bsim-section-title { margin-bottom: 6px; font-size: 11px; font-weight: 600; letter-spacing: 0.02em; color: var(--dsw-alias-label-tertiary); }",
	".bsim-row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; font-size: 12px; }",
	".bsim-row-label { color: var(--dsw-alias-label-tertiary); white-space: nowrap; }",
	".bsim-row-value { text-align: right; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }",
	".bsim-crux { padding: 4px 0; }",
	".bsim-crux-claim { font-size: 12px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-primary); }",
	".bsim-crux-why { margin: 2px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-tertiary); }",
	".bsim-against-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; }",
	".bsim-against-card { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 8px 10px; background: var(--dsw-alias-bg-module-platform); }",
	".bsim-ask { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); }",
	".bsim-ask-question { margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }",
	".bsim-options { list-style: none; margin: 0; padding: 0; }",
	".bsim-option { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 2px 8px; padding: 8px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }",
	".bsim-option:first-child { border-top: 0; }",
	".bsim-option-index { padding-top: 1px; font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }",
	".bsim-option-label { font-size: 12px; font-weight: 500; line-height: 1.45; color: var(--dsw-alias-label-primary); }",
	".bsim-option-consequence { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }",
	".bsim-option-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }",
	".bsim-note { margin: 8px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }",
	".bsim-note--muted { color: var(--dsw-alias-label-tertiary); }",
	".bsim-footer { margin-top: 14px; padding: 8px 0 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); }",
	".bsim-footer-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }",
	".bsim-doc-actions { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }",
	".bsim-link { color: var(--dsw-alias-link); font-size: 12px; font-weight: 500; text-decoration: none; }",
	".bsim-link:hover { text-decoration: underline; }",
	".bsim-state { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 10px 12px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-module-platform); }",
	".bsim-state--error { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }",
	".bsim-skeleton { display: grid; gap: 8px; padding: 6px 0; }",
	".bsim-skeleton-line { height: 10px; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-label-shimmer); opacity: 0.45; animation: bsim-pulse 1.4s ease-in-out infinite; }",
	"@keyframes bsim-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.65; } }",
	".bsim-list { display: grid; gap: 10px; }",
	".bsim-case { border: 0.5px solid transparent; border-radius: var(--dsw-radius-md); padding: 12px 14px; background: transparent; cursor: pointer; transition: background 120ms, border-color 120ms; }",
	".bsim-case:hover { background: var(--dsw-alias-interactive-bg-hover); }",
	".bsim-case-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }",
	".bsim-case-row > button, .bsim-case-row > .bsim-ml-auto { flex-shrink: 0; white-space: nowrap; }",
	".bsim-case-main { min-width: 0; flex: 1 1 auto; }",
	".bsim-case:focus-within { border-color: var(--dsw-alias-state-business-primary); }",
	".bsim-case:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; border-color: var(--dsw-alias-state-business-primary); }",
	".bsim-case-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }",
	".bsim-case-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }",
	".bsim-case-slug { flex-shrink: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }",
	".bsim-case-question { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 4px 0 8px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }",
	".bsim-case-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }",
	".bsim-dot { width: 6px; height: 6px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-business-primary); }",
	".bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; flex-shrink: 0; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 3px 9px; display: inline-flex; align-items: center; gap: 4px; }",
	".bsim-button:hover { background: var(--dsw-alias-interactive-bg-hover); }",
	".bsim-button:disabled { cursor: default; opacity: 0.6; }",
	".bsim-button--primary { margin-left: auto; color: var(--dsw-alias-link); border-color: var(--dsw-alias-link); }",
	".bsim-button:focus-visible, .bsim-link:focus-visible, .bsim-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }",
	".bsim-chip { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }",
	".bsim-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
	".bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px 16px 36px; font-size: 13px; line-height: 1.45; }",
	".bsim-table-wrap { overflow-x: auto; }",
	".bsim-table { width: 100%; border-collapse: collapse; font-size: 12px; }",
	".bsim-table th { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); text-align: left; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-tertiary); }",
	".bsim-table td { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); vertical-align: top; color: var(--dsw-alias-label-secondary); }",
	".bsim-rail { display: grid; gap: 2px; }",
	".bsim-phase { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; align-items: start; gap: 2px 8px; padding: 6px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }",
	".bsim-phase:first-child { border-top: 0; }",
	".bsim-phase--current { margin: 0 -8px; padding: 6px 8px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-state-business-tertiary); }",
	".bsim-phase-id { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-primary); }",
	".bsim-phase-meta { grid-column: 2 / span 2; display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }",
	".bsim-phase--blocked { margin: 0 -8px; padding: 6px 8px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-radius: var(--dsw-radius-sm); }",
	".bsim-exception { color: var(--dsw-alias-state-error-primary); }",
	".bsim-tech { margin: 10px 0 0; padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l2); font-size: 11px; color: var(--dsw-alias-label-tertiary); }",
	".bsim-tech summary { cursor: pointer; color: var(--dsw-alias-label-secondary); }",
	".bsim-tech summary:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }",
	".bsim-tech-phase { margin-top: 6px; }",
	".bsim-reliability { padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l1); }",
	".bsim-next { margin: 10px 0 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-primary); }",
	".bsim-crux-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }",
	".bsim-dot--done { background: var(--dsw-alias-state-success-primary); }",
	".bsim-dot--active, .bsim-dot--current { background: var(--dsw-alias-state-business-primary); }",
	".bsim-dot--rework { background: var(--dsw-alias-state-warn-primary); }",
	".bsim-dot--pending, .bsim-dot--skipped, .bsim-dot--na { background: var(--dsw-alias-border-l3); }",
	".bsim-dot--blocked { background: var(--dsw-alias-state-error-primary); }",
	".bsim-verdict { padding: 6px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }",
	".bsim-verdict:first-child { border-top: 0; }",
	".bsim-ml-auto { margin-left: auto; }",
	".bsim-menu-surface { background: var(--dsw-alias-bg-module-platform); }",
	".bsim-case-question-title { margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }",
	".bsim-case-ws-pill { display: inline-flex; align-items: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 999px; corner-shape: round; padding: 1px 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l2); }",
	".bsim-notready-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }",
	".bsim-notready-lead { margin: 0 0 6px; font-size: 12px; color: var(--dsw-alias-label-primary); font-weight: 500; }",
	".bsim-notready-list { margin: 0 0 10px; padding-left: 16px; display: grid; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); }",
	".bsim-notready-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 8px 0 6px; }",
	".bsim-disclosure { margin-top: 8px; }",
	".bsim-form { display: grid; gap: 10px; }",
	".bsim-field { display: grid; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); }",
	".bsim-field-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }",
	".bsim-choice-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }",
	".bsim-choice--wide { grid-column: 1 / -1; }",
	"@media (max-width: 320px) { .bsim-choice-grid { grid-template-columns: 1fr; } }",
	".bsim-choice { appearance: none; width: 100%; text-align: left; font: inherit; display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); cursor: pointer; box-sizing: border-box; }",
	".bsim-choice:hover { background: var(--dsw-alias-interactive-bg-hover); }",
	".bsim-choice:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }",
	".bsim-choice--active { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }",
	".bsim-choice-body { display: grid; gap: 2px; min-width: 0; }",
	".bsim-choice-label { font-size: 12px; font-weight: 500; line-height: 1.4; color: var(--dsw-alias-label-primary); }",
	".bsim-choice-hint { font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-tertiary); }",
	".bsim-choice-check { flex-shrink: 0; font-size: 12px; font-weight: 600; color: var(--dsw-alias-state-business-primary); }",
	".bsim-field input.bsim-input, .bsim-field textarea, .bsim-field select { font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 8px; }",
	".bsim-field input:focus-visible, .bsim-field textarea:focus-visible, .bsim-field select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }",
	".bsim-field textarea { min-height: 140px; resize: vertical; }",
	".bsim-form-actions { display: flex; justify-content: flex-end; }",
	".bsim-segmented { margin-bottom: 10px; min-width: 0; }",
	".bsim-segmented [role=\"tab\"] { padding-left: 6px; padding-right: 6px; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }",
	".bsim-seg-tabs { display: inline-flex; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); box-sizing: border-box; }",
	".bsim-seg-tab { appearance: none; border: 0; white-space: nowrap; flex-shrink: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 4px 10px; cursor: pointer; }",
	".bsim-seg-tab--active { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-weight: 500; border: 0.5px solid var(--dsw-alias-border-l2); }",
	".bsim-embedded { display: grid; gap: 10px; }",
	".bsim-cases-page { display: flex; height: 100%; min-height: 0; overflow: hidden; padding: 0; box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }",
	".bsim-cases-master { flex: 1 1 auto; min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; padding: 24px clamp(20px, 4vw, 48px) 36px; box-sizing: border-box; }",
	".bsim-cases-inner { max-width: 960px; margin: 0 auto; width: 100%; box-sizing: border-box; }",
	".bsim-cases-page--detail { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, 42%); gap: 16px; padding: 20px clamp(20px, 3vw, 36px); }",
	".bsim-cases-page--detail .bsim-cases-master { padding: 0 4px 0 0; }",
	".bsim-cases-page--detail .bsim-cases-inner { max-width: none; margin: 0; }",
	".bsim-cases-detail { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-bg-module-platform); padding: 14px 16px; }",
	".bsim-cases-detail-head { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }",
	".bsim-cases-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }",
	".bsim-cases-head h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }",
	".bsim-filter-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }",
	".bsim-filter-pill { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; corner-shape: round; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 3px 10px; cursor: pointer; }",
	".bsim-filter-pill--active { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); }",
	".bsim-search-row { margin-bottom: 12px; width: 100%; }",
	".bsim-search-row > * { width: 100%; box-sizing: border-box; }",
	".bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }",
	".bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }",
	"@media (max-width: 820px) { .bsim-cases-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { flex: 0 0 auto; min-height: max-content; overflow: visible; padding: 0; } .bsim-cases-page--detail .bsim-cases-master { display: none; } }",
	"@media (min-width: 821px) { .bsim-cases-detail-error { display: none; } }",
	".bsim-header-chip { position: relative; display: inline-flex; align-items: center; }",
	".bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }",
	".bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; max-width: calc(100vw - 16px); display: grid; gap: 4px; padding: 8px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }",
	".bsim-header-popover--start { left: 0; right: auto; }",
	".bsim-popover-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }",
	".bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin: 0 var(--dsh-composer-side-clearance, 0px) 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }",
	":where(:has(> .bsim-view), main:has(.bsim-view)) .bsim-dock { display: none; }",
	".bsim-dock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }",
	".bsim-dock-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }",
	".bsim-dock-actions { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }",
	".bsim-dock-steps { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 11px; color: var(--dsw-alias-label-secondary); }",
	".bsim-dock-step { display: inline-flex; align-items: center; gap: 4px; }",
	".bsim-row-mark { display: inline-flex; align-items: center; color: var(--dsw-alias-state-business-primary); }",
	".bsim-row-hover { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 4px; border-top: 0.5px solid var(--dsw-alias-border-l1); }",
	".bsim-row-hover-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
	".bsim-turn-card { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }",
	".bsim-turn-meta { display: inline-flex; align-items: center; gap: 6px; }",
	"[data-composer-card] div:has(> [data-slot=\"conversation.input.left\"]) { flex-wrap: wrap; row-gap: 6px; max-width: 100%; }",
	"[data-composer-card] [data-slot=\"conversation.input.left\"] { max-width: 100%; min-width: 0; }",
	".bsim-entry-split { position: relative; display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; flex-shrink: 0; max-width: 100%; min-width: 0; }",
	".bsim-toolbar-entry { white-space: nowrap; flex-shrink: 0; max-width: 100%; }",
	".bsim-pace-menu { position: absolute; left: 0; bottom: 100%; margin-bottom: 4px; z-index: 20; min-width: 140px; max-width: calc(100vw - 16px); display: grid; gap: 3px; padding: 6px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }",
	".bsim-pace-menu--end { left: auto; right: 0; }",
	"@media (max-width: 480px) { [data-composer-card] .bsim-entry-split > button:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; } }",
	".bsim-pace-item--active { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }",
	"span:has(> [data-slot=\"conversation.hero.brand.mark\"] [data-bizsim-hero-mark]) { display: contents; }",
	"span:has(> [data-slot=\"conversation.hero.brand.mark\"] [data-bizsim-hero-mark]) + span { display: none; }",
	".bsim-hero-brand-stack { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }",
	".bsim-hero-brand-row { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; min-width: 0; }",
	".bsim-hero-brand-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; color: var(--dsw-alias-label-primary); }",
	".bsim-hero-brand-title-group { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 7px; row-gap: 4px; min-width: 0; }",
	".bsim-hero-brand-badge { align-self: flex-start; margin-top: 2px; padding: 1px 7px 0; border: 0.5px solid var(--dsw-alias-interactive-bg-hover); border-radius: 999px; corner-shape: round; background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-label-primary-bluish); font-family: var(--ds-font-family-code); font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; }",
	".bsim-hero-brand-subtitle { text-align: center; text-wrap: balance; font-size: 13px; line-height: 1.5; font-weight: 400; color: var(--dsw-alias-label-secondary); max-width: 560px; }",
	"[data-phase=\"hero\"]:has(.bsim-dock--readonly) .bsim-hero-brand-subtitle { display: none; }",
	".bsim-dock-title--nowrap { flex-wrap: wrap; white-space: nowrap; }",
	".bsim-intake-strip { display: grid; gap: 8px; box-sizing: border-box; padding: 0 var(--dsh-composer-side-clearance, 0px); margin-bottom: 10px; border: 0; background: transparent; font-size: 12px; color: var(--dsw-alias-label-secondary); }",
	".bsim-intake-strip--cue-only { border: 0; background: transparent; }",
	".bsim-v7-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 22px; }",
	".bsim-v7-title { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }",
	".bsim-v7-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }",
	".bsim-v7-card { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; text-align: left; width: 100%; min-width: 0; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); cursor: pointer; font: inherit; transition: border-color 140ms ease, background 140ms ease; }",
	".bsim-v7-card:hover:not(:disabled) { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }",
	".bsim-v7-card:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }",
	".bsim-v7-card--primary { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }",
	".bsim-v7-card-title { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; line-height: 1.35; color: var(--dsw-alias-label-primary); }",
	".bsim-v7-card-desc { font-size: 11.5px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }",
	".bsim-hero-options { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: 100%; }",
	"div:has(> div > [data-slot=\"conversation.hero.options\"] .bsim-hero-options) { flex-wrap: wrap; row-gap: 4px; }",
	"div:has(> [data-slot=\"conversation.hero.options\"] .bsim-hero-options) { flex: 0 1 auto; max-width: 100%; }",
	".bsim-cases-advanced { margin-top: 10px; padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l2); font-size: 12px; color: var(--dsw-alias-label-secondary); }",
	".bsim-cases-advanced summary { cursor: pointer; user-select: none; color: var(--dsw-alias-label-secondary); font-size: 12px; }",
	".bsim-cases-advanced summary:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }",
	"@media (max-width: 520px) { .bsim-v7-cards { grid-template-columns: 1fr; } .bsim-v7-card { min-height: 44px; padding: 10px 12px; } }",
	".bsim-intake-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: nowrap; }",
	".bsim-intake-formats { flex: 1 1 auto; display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }",
	".bsim-intake-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }",
	".bsim-intake-cue { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 10px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.45; }",
	".bsim-intake-cue--warn { border: 0.5px solid var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }",
	".bsim-intake-cue--ready { border: 0.5px solid var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }",
	".bsim-dock--readonly { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-module-platform); }",
	".bsim-dock-question { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 320px; }",
	".bsim-hub-subbar { display: flex; align-items: center; gap: 8px; padding-bottom: 8px; margin-bottom: 8px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }",
	".bsim-hub-subbar-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }",
	".bsim-live-question { margin: 2px 0 8px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }",
	".bsim-live-steps { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 6px 8px; margin-bottom: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-base); font-size: 11px; color: var(--dsw-alias-label-secondary); }",
	"[data-slot=\"conversation.input.dock\"]:has(.bsim-dock) [data-testid=\"todo-panel\"] { display: none; }",
	"[data-slot=\"conversation.chat.turnTail\"]:has([data-presented-files-row]) .bsim-turn-card-final { display: none; }",
	"[data-slot=\"settings.action\"] > * { display: none; }",
	"[data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"\\663e \\793a \\4ee3 \\7801 \\5de5 \\4f5c \\89c6 \\56fe\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Show coding view\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"\\30b3 \\30fc \\30c7 \\30a3 \\30f3 \\30b0 \\30d3 \\30e5 \\30fc \\3092 \\8868 \\793a\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Mostrar vista de codificaci\\f3 n\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Afficher la vue de codage\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Codieransicht anzeigen\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"\\41f \\43e \\43a \\430 \\437 \\430 \\442 \\44c  \\43f \\440 \\435 \\434 \\441 \\442 \\430 \\432 \\43b \\435 \\43d \\438 \\435  \\43a \\43e \\434 \\438 \\440 \\43e \\432 \\430 \\43d \\438 \\44f\"]), [data-slot=\"settings.general.item\"] > :has(button[role=\"switch\"][aria-label=\"Mostrar visualiza\\e7 \\e3 o de codifica\\e7 \\e3 o\"]) { display: none; }",
	"[data-composer-dock] > span:has(button[aria-haspopup=\"dialog\"] svg[viewBox=\"0 0 14 14\"]) { display: none; }",
	"[data-composer-dock] [data-composer-stat] { display: none; }",
	"[data-slot=\"conversation.input.model\"] button[aria-haspopup=\"menu\"] > span:has([data-model-id]) + span:not([data-state]) { display: none; }",
	"@media (prefers-reduced-motion: reduce) { .bsim-skeleton-line { animation: none; } .bsim-case, .bsim-button, .bsim-link { transition: none; } }",
	STUDIO_CSS
].join("\n");
function injectSurfaceStyles() {
	if (typeof document === "undefined" || !document.head) return void 0;
	if (document.getElementById("bizsim-surface")) return void 0;
	var style = document.createElement("style");
	style.id = "bizsim-surface";
	style.textContent = SURFACE_CSS;
	document.head.appendChild(style);
	return function() {
		if (style.parentNode) style.parentNode.removeChild(style);
	};
}

//#endregion
//#region packages/bizsim-pack/src/client/style.mjs
function text(value, fallback) {
	return value === null || value === void 0 || value === "" ? fallback : String(value);
}
function tr(t, key, fallback) {
	var value = t ? t(key) : null;
	return value && value !== key ? value : text(fallback, key);
}
function fill(template, params) {
	var out = template;
	for (var key in params || {}) if (Object.prototype.hasOwnProperty.call(params, key)) out = out.split("{" + key + "}").join(String(params[key]));
	return out;
}
function trParams(t, key, params, fallback) {
	return fill(tr(t, key, fallback), params);
}
function reliabilityText(t, reliability) {
	if (!reliability) return tr(t, "process.reliabilityUnknown");
	var parts = [];
	var evidence = reliability.evidence || {};
	if (evidence.state === "ok" || evidence.state === "gaps") parts.push(trParams(t, "process.reliabilityEvidence", {
		usable: Number(evidence.usable || 0) + Number(evidence.conditional || 0),
		total: evidence.total || 0
	}));
	else parts.push(tr(t, "process.reliabilityUnknown"));
	var panel = reliability.panel || {};
	if (panel.state === "na") parts.push(tr(t, "process.reliabilityNa"));
	else if (panel.state === "ok") parts.push(trParams(t, "process.reliabilityPanel", { seats: panel.seats || 0 }));
	else parts.push(tr(t, "process.reliabilityMissing"));
	var validation = reliability.validation || {};
	if (validation.state === "na") {
		if (panel.state !== "na") parts.push(tr(t, "process.reliabilityNa"));
	} else if (validation.state && validation.state !== "missing") parts.push(trParams(t, "process.reliabilityValidation", { verdict: tr(t, "process.verdict." + validation.state, validation.state) }));
	else parts.push(tr(t, "process.reliabilityMissing"));
	return parts.join(" · ");
}
function summaryText(t, summary) {
	if (!summary || !summary.key) return "";
	return trParams(t, "process.summary." + summary.key, summary.params || {}, summary.key);
}
function exceptionText(t, exception) {
	if (!exception || !exception.key) return "";
	return trParams(t, "process.exception." + exception.key, exception.params || {}, exception.key);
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
	return tr(t, "reversibility." + value, value);
}

//#endregion
//#region packages/bizsim-pack/src/client/primitives.mjs
var EVIDENCE_DOCS = [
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
	return React.createElement(DshTag, {
		tone: props.tone,
		className: props.className
	}, props.children);
}
function Meter(props) {
	var level = props.level === "high" ? 3 : props.level === "medium" ? 2 : props.level === "low" ? 1 : 0;
	var dots = [];
	for (var index = 1; index <= 3; index += 1) dots.push(React.createElement("span", {
		key: index,
		className: "bsim-meter-dot" + (index <= level ? " bsim-meter-dot--on" : "")
	}));
	return React.createElement("span", {
		className: "bsim-meter",
		title: props.label || "",
		"aria-label": props.label || ""
	}, dots);
}
function Section(props) {
	return React.createElement("section", { className: "bsim-section" + (props.className ? " " + props.className : "") }, props.title ? React.createElement("div", { className: "bsim-section-title" }, props.title) : null, props.children);
}
function Row(props) {
	return React.createElement("div", { className: "bsim-row" }, React.createElement("span", { className: "bsim-row-label" }, props.label), React.createElement("strong", { className: "bsim-row-value" }, text(props.value, "—")));
}
function Paragraph(props) {
	return React.createElement("p", { className: "bsim-note" + (props.muted ? " bsim-note--muted" : "") }, props.children);
}
function FinalLink(props) {
	if (!props || props.finalExists !== true) return null;
	var handleClick = props.openDocument && props.sessionId && props.runPath ? function(event) {
		if (props.openDocument(props.sessionId, props.runPath, props.docPath || "deliverables/FINAL.md")) {
			if (event && typeof event.preventDefault === "function") event.preventDefault();
		}
	} : void 0;
	return React.createElement("a", {
		className: "bsim-link",
		title: props.docPath || "deliverables/FINAL.md",
		href: props.sessionId && !props.preferRunHref ? "bizsim/final?session=" + encodeURIComponent(props.sessionId) : "bizsim/final?run=" + encodeURIComponent(props.cwd),
		target: "_blank",
		rel: "noreferrer",
		onClick: handleClick
	}, props.label);
}
function EvidenceFooter(props) {
	var steps = Array.isArray(props.steps) ? props.steps : [];
	var docs = Boolean(props.openDocument && props.sessionId && props.runPath) ? EVIDENCE_DOCS.filter(function(doc) {
		return steps.some(function(s) {
			return s && s.id === doc.step && s.state === "ran";
		});
	}) : [];
	var finalExists = props.finalExists === true;
	if (!finalExists && !docs.length) return null;
	return React.createElement("div", { className: "bsim-footer" }, React.createElement("div", { className: "bsim-footer-row" }, React.createElement(FinalLink, {
		cwd: props.cwd,
		sessionId: props.sessionId,
		preferRunHref: props.preferRunHref,
		runPath: props.runPath,
		finalExists,
		openDocument: props.openDocument,
		label: props.finalLabel
	}), docs.length ? React.createElement("div", { className: "bsim-doc-actions" }, docs.map(function(doc) {
		return React.createElement(DshButton, {
			key: doc.step,
			type: "button",
			variant: "ghost",
			size: "sm",
			title: doc.rel,
			onClick: function() {
				props.openDocument(props.sessionId, props.runPath, doc.rel);
			}
		}, props.t ? tr(props.t, doc.key) : doc.key);
	})) : null));
}
function StateBox(props) {
	return React.createElement("div", { className: "bsim-state" + (props.error ? " bsim-state--error" : "") }, props.children);
}
function Skeleton() {
	return React.createElement("div", {
		className: "bsim-skeleton",
		"aria-hidden": "true"
	}, React.createElement("div", {
		className: "bsim-skeleton-line",
		style: { width: "72%" }
	}), React.createElement("div", {
		className: "bsim-skeleton-line",
		style: { width: "94%" }
	}), React.createElement("div", {
		className: "bsim-skeleton-line",
		style: { width: "58%" }
	}));
}
function SurfaceHeader(props) {
	var asOf = props.asOf ? relativeTime(props.asOf, localeOf(props)) : null;
	return React.createElement("div", { style: SHELL.headerRow }, React.createElement("div", { className: "bsim-header-id" }, React.createElement(BizSimMark, { size: 16 }), React.createElement("strong", {
		className: "bsim-header-title",
		style: SHELL.headerTitle
	}, props.title), props.level ? React.createElement("span", {
		className: "bsim-header-level",
		title: props.levelTitle || void 0
	}, props.level) : null, props.readiness ? React.createElement(Tag, { tone: props.readiness.tone }, props.readiness.label) : null), React.createElement("div", { className: "bsim-header-meta" }, asOf ? React.createElement("time", {
		className: "bsim-time",
		dateTime: props.asOf,
		title: props.asOf
	}, asOf) : null, props.actions || null));
}
function chipNode(label) {
	return React.createElement("span", { className: "bsim-chip" }, React.createElement(BizSimMark, { size: 16 }), React.createElement("span", { className: "bsim-chip-label" }, label));
}
function AskOptions(props) {
	var t = props.t;
	var state = typeof React.useState === "function" ? React.useState(!!props.expanded) : [!!props.expanded, function() {}];
	var expanded = state[0];
	var setExpanded = state[1];
	var toggleRef = typeof React.useRef === "function" ? React.useRef(null) : { current: null };
	var view = askOptions(props.ask, expanded);
	var focusToggle = function() {
		if (toggleRef.current && typeof toggleRef.current.focus === "function") toggleRef.current.focus();
	};
	var nodes = [];
	if (view.total === 0) nodes.push(React.createElement("p", {
		key: "none",
		className: "bsim-note"
	}, tr(t, "view.none")));
	else {
		nodes.push(React.createElement("ol", {
			key: "list",
			className: "bsim-options"
		}, view.items.map(function(item) {
			var tags = [];
			if (item.recommended) tags.push(React.createElement(Tag, {
				key: "rec",
				tone: "success"
			}, tr(t, "view.recommended")));
			if (item.recorded) tags.push(React.createElement(Tag, {
				key: "done",
				tone: "neutral"
			}, "✓ " + tr(t, "view.recorded")));
			var labelText = item.labelKey ? tr(t, item.labelKey, item.label) : item.label;
			var rawConsequence = item.consequenceKey ? tr(t, item.consequenceKey, item.consequence || "") : item.consequence;
			var consequenceText = rawConsequence === item.consequenceKey ? "" : rawConsequence;
			return React.createElement("li", {
				key: item.index,
				className: "bsim-option"
			}, React.createElement("span", { className: "bsim-option-index" }, item.index), React.createElement("div", null, React.createElement("div", { className: "bsim-option-label" }, labelText), consequenceText ? React.createElement("div", { className: "bsim-option-consequence" }, consequenceText) : null, tags.length ? React.createElement("div", { className: "bsim-option-tags" }, tags) : null));
		})));
		if (view.unmatchedRecorded && view.recordedEntry) {
			var recSummary = [tr(t, "hitl.option." + view.recordedEntry.option, String(view.recordedEntry.option)), view.recordedEntry.owner ? tr(t, "hitl.owner." + view.recordedEntry.owner, String(view.recordedEntry.owner)) : ""].filter(Boolean).join(" · ") + (view.recordedEntry.note ? " — " + String(view.recordedEntry.note) : "");
			nodes.push(React.createElement("div", {
				key: "recorded-summary",
				className: "bsim-option-tags",
				style: { marginBottom: 6 }
			}, React.createElement(Tag, { tone: "success" }, "✓ " + tr(t, "view.recorded")), React.createElement("span", {
				className: "bsim-note",
				style: { margin: 0 }
			}, recSummary)));
		}
		if (!view.items.some(function(item) {
			return item.recommended;
		})) nodes.push(React.createElement("p", {
			key: "rec",
			className: "bsim-note"
		}, view.recommended ? tr(t, "view.recommended") + ": " + view.recommended : tr(t, "ask.noRecommendation")));
		if (view.total > 3) nodes.push(React.createElement(DshButton, {
			key: "ask-fold",
			buttonRef: toggleRef,
			variant: "ghost",
			size: "sm",
			"aria-expanded": Boolean(expanded),
			onClick: function() {
				setExpanded(!expanded);
				focusToggle();
			}
		}, expanded ? tr(t, "ask.showLess") : tr(t, "ask.showAll") + " (" + view.total + ")"));
	}
	if (props.footnote) nodes.push(React.createElement("p", {
		key: "note",
		className: "bsim-note bsim-note--muted"
	}, props.footnote));
	var handleKeyDown = expanded && view.total > 3 ? function(event) {
		if (!event || event.key !== "Escape") return;
		if (typeof event.preventDefault === "function") event.preventDefault();
		if (typeof event.stopPropagation === "function") event.stopPropagation();
		setExpanded(false);
		focusToggle();
	} : void 0;
	return React.createElement("div", handleKeyDown ? { onKeyDown: handleKeyDown } : null, nodes);
}
function missingCategoryKey(field) {
	var raw = String(field || "").toLowerCase();
	if (raw === "brief") return "brief.missingBrief";
	if (raw.indexOf("call") === 0) return "brief.missingCall";
	if (raw.indexOf("criteria") === 0) return "brief.missingCriteria";
	if (raw.indexOf("crux") === 0) return "brief.missingCrux";
	if (raw.indexOf("change") === 0) return "brief.missingChange";
	if (raw.indexOf("gaps") === 0) return "brief.missingGaps";
	if (raw.indexOf("ask") === 0) return "brief.missingAsk";
	if (raw.indexOf("provenance") === 0) return "brief.missingProvenance";
	return "brief.missingOther";
}
function NotReadyTechDetails(props) {
	var missing = props.missing || [];
	if (missing.length === 0) return null;
	return React.createElement(DshDisclosureRow, { title: tr(props.t, "brief.techMissing") }, React.createElement("ul", { className: "bsim-notready-list" }, missing.map(function(item, idx) {
		var detail = String(item && item.field ? item.field : "") + (item && item.why ? " — " + String(item.why) : "");
		return React.createElement("li", { key: idx }, detail);
	})));
}
function ValidationConditions(props) {
	var list = Array.isArray(props && props.conditions) ? props.conditions.filter(Boolean) : [];
	if (list.length === 0) return null;
	var t = props.t;
	return React.createElement("div", {
		className: "bsim-conditions",
		style: {
			marginTop: props.hideTitle ? 0 : 8,
			display: "grid",
			gap: 4
		}
	}, props.hideTitle ? null : React.createElement("div", {
		className: "bsim-note",
		style: {
			margin: 0,
			fontWeight: 600
		}
	}, tr(t, "process.conditions")), React.createElement("ul", {
		className: "bsim-notready-list",
		style: { margin: 0 }
	}, list.map(function(item, index) {
		var id = item && item.id ? String(item.id) : "";
		var sev = item && item.severity ? String(item.severity).toLowerCase() : "";
		var status = item && item.status ? String(item.status).toLowerCase() : "";
		var condText = item && item.text ? String(item.text) : "";
		var tone = sev === "critical" ? "danger" : sev === "major" || status === "open" || status === "unsatisfied" || status === "pending" ? "warn" : "neutral";
		var tags = [sev ? tr(t, "process." + sev, sev) : null, status ? tr(t, "process.conditionStatus." + status, status) : null].filter(Boolean).join(" · ");
		return React.createElement("li", {
			key: id || index,
			style: {
				display: "flex",
				alignItems: "baseline",
				gap: 6,
				flexWrap: "wrap"
			}
		}, tags ? React.createElement(Tag, { tone }, tags) : null, React.createElement("span", null, (id ? id + " — " : "") + condText));
	})));
}

//#endregion
//#region packages/bizsim-pack/src/client/async-guard.mjs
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
/**
* Latest-wins async action controller with optional bounded timeout recovery
* and stale-resolution/rejection suppression.
*/
function createLatestAction(options) {
	var defaultTimeoutMs = options && typeof options.timeoutMs === "number" && options.timeoutMs > 0 ? options.timeoutMs : 0;
	var generation = createGeneration();
	var seq = { value: 0 };
	var activeTimer = null;
	var activeCount = 0;
	var clearActiveTimer = function() {
		if (activeTimer !== null) {
			clearTimeout(activeTimer);
			activeTimer = null;
		}
	};
	return {
		isBusy: function() {
			return activeCount > 0;
		},
		cancel: function() {
			bump(generation);
			seq.value += 1;
			activeCount = 0;
			clearActiveTimer();
		},
		run: function(taskFn, runOptions) {
			var limitMs = runOptions && typeof runOptions.timeoutMs === "number" && runOptions.timeoutMs > 0 ? runOptions.timeoutMs : defaultTimeoutMs;
			var token = begin(seq, generation);
			var settled = false;
			clearActiveTimer();
			activeCount += 1;
			var isActive = function() {
				return !settled && isCurrent(seq, generation, token);
			};
			return new Promise(function(resolve, reject) {
				var finishTimer = function() {
					if (isCurrent(seq, generation, token)) clearActiveTimer();
				};
				if (limitMs > 0 && typeof setTimeout === "function") activeTimer = setTimeout(function() {
					if (!isActive()) return;
					settled = true;
					activeTimer = null;
					activeCount = 0;
					bump(generation);
					reject(Object.assign(/* @__PURE__ */ new Error("action timed out"), { code: "timeout" }));
				}, limitMs);
				var handleResolve = function(value) {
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
				var handleReject = function(error) {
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
					reject(error);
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
/**
* Directory pickers open a native OS modal dialog for a human decision, so the
* default timeout budget is unbounded (0); only an explicit positive finite ms
* opts into a bounded timer.
*/
function resolvePickerTimeoutMs(explicitMs) {
	return typeof explicitMs === "number" && Number.isFinite(explicitMs) && explicitMs > 0 ? explicitMs : 0;
}
/**
* Classify a directory-picker rejection into a closed 3-way discriminator so
* callers never misreport a timeout as an unsupported environment.
* @returns {'no-picker' | 'timeout' | 'error'}
*/
function classifyPickerError(error) {
	if (error && error.code === "no-picker") return "no-picker";
	if (error && error.code === "timeout") return "timeout";
	return "error";
}

//#endregion
//#region packages/bizsim-pack/src/client/viewer-tabs.mjs
var STORAGE_KEY = "bizsim.activeViewers.v1";
var VIEWER_TTL_MS = 480 * 60 * 1e3;
var TAB_ID = "tab-" + Math.random().toString(36).slice(2, 10) + "-" + Date.now().toString(36);
var currentTabSessionId = "";
function withTabStorage(fn, fallback) {
	try {
		var storage = typeof globalThis !== "undefined" ? globalThis.localStorage : null;
		if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") return fallback;
		return fn(storage);
	} catch (_error) {
		return fallback;
	}
}
function readTabMap(storage) {
	var raw = storage.getItem(STORAGE_KEY);
	if (!raw) return {};
	var parsed = JSON.parse(raw);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
	var now = Date.now();
	var out = {};
	var keys = Object.keys(parsed);
	for (var i = 0; i < keys.length; i += 1) {
		var k = keys[i];
		var entry = parsed[k];
		if (entry && typeof entry.sessionId === "string" && entry.sessionId !== "" && typeof entry.ts === "number" && now - entry.ts < VIEWER_TTL_MS) out[k] = entry;
	}
	return out;
}
function setTabActiveViewer(sessionId) {
	currentTabSessionId = typeof sessionId === "string" ? sessionId : "";
	return withTabStorage(function(storage) {
		var map = readTabMap(storage);
		if (currentTabSessionId) map[TAB_ID] = {
			sessionId: currentTabSessionId,
			ts: Date.now()
		};
		else delete map[TAB_ID];
		if (Object.keys(map).length === 0 && typeof storage.removeItem === "function") storage.removeItem(STORAGE_KEY);
		else storage.setItem(STORAGE_KEY, JSON.stringify(map));
		return true;
	}, false);
}
function currentTabViewer() {
	return currentTabSessionId;
}
function otherTabActiveSessions() {
	return withTabStorage(function(storage) {
		var map = readTabMap(storage);
		var active = {};
		var keys = Object.keys(map);
		for (var i = 0; i < keys.length; i += 1) {
			var k = keys[i];
			if (k !== TAB_ID && map[k] && map[k].sessionId) active[map[k].sessionId] = true;
		}
		return active;
	}, {});
}
function trackTabMainView(ctx) {
	var sessions = ctx && (ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0));
	var list = sessions && sessions.list;
	var sawMainViewRetain = false;
	var syncFromSnapshot = function() {
		if (!list || typeof list.getSnapshot !== "function") return;
		var snap = list.getSnapshot();
		var byId = snap && snap.byId;
		if (!byId) return;
		var ids = Array.isArray(snap.ids) ? snap.ids : Object.keys(byId);
		var activeId = "";
		for (var i = 0; i < ids.length; i += 1) {
			var s = byId[ids[i]];
			if (s && s.retainedBy && s.retainedBy.mainView > 0) {
				activeId = s.id || ids[i];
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
	var unsub = list && typeof list.subscribe === "function" ? list.subscribe(syncFromSnapshot) : null;
	var win = typeof globalThis !== "undefined" && globalThis.window ? globalThis.window : null;
	var clear = function() {
		sawMainViewRetain = false;
		setTabActiveViewer("");
	};
	if (win && typeof win.addEventListener === "function") {
		win.addEventListener("pagehide", clear);
		win.addEventListener("beforeunload", clear);
	}
	return function() {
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
		if (!workspace || !Array.isArray(workspace.sessionIds) || !workspacePath) return {
			candidates: [],
			activeSessions: []
		};
		var snapshot = sessions.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null;
		if (!snapshot || !snapshot.byId) return {
			candidates: [],
			activeSessions: []
		};
		var otherActive = otherTabActiveSessions();
		var ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(snapshot.byId);
		var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
		var matches = [];
		var rest = [];
		for (var i = 0; i < ids.length; i += 1) {
			var id = ids[i];
			if (id === keepId || archived.indexOf(id) >= 0 || workspace.sessionIds.indexOf(id) < 0 || otherActive[id]) continue;
			var summary = snapshot.byId[id];
			if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
			var isSelfViewer = Boolean(viewSessions && viewSessions[id] || selfViewerId && id === selfViewerId);
			if (summary.retainedBy && summary.retainedBy.mainView > 0 && !isSelfViewer) continue;
			var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
			var boundElsewhere = typeof workingDirectory === "string" && workingDirectory !== "" && workingDirectory !== workspacePath;
			if (onlyViewers && !isSelfViewer && !boundElsewhere) continue;
			if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
			else rest.push(id);
		}
		return {
			candidates: matches.concat(rest).slice(0, 200),
			activeSessions: Object.keys(otherActive)
		};
	} catch (_error) {
		return {
			candidates: [],
			activeSessions: []
		};
	}
}
function isSummaryReadonlyViewer(id, summary, isViewFn) {
	if (id && typeof isViewFn === "function" && isViewFn(id)) return true;
	if (!summary || summary.blank !== true) return false;
	var wd = summary.projections && summary.projections.values && summary.projections.values.workingDirectory || summary.projectionValues && summary.projectionValues.workingDirectory || "";
	return Boolean(typeof wd === "string" && wd !== "" && summary.cwd && wd !== summary.cwd);
}
/** True when the active blank Hero slot is displaying a read-only case viewer. */
function isActiveReadonlyHeroViewer(props, isViewFn) {
	if (!props) return false;
	var list = props.sessions && props.sessions.list;
	var snap = list && typeof list.getSnapshot === "function" ? list.getSnapshot() : null;
	var byId = snap && snap.byId ? snap.byId : null;
	if (props.sessionId) return isSummaryReadonlyViewer(props.sessionId, byId ? byId[props.sessionId] : null, isViewFn);
	var tabViewer = currentTabViewer();
	if (tabViewer && typeof isViewFn === "function" && isViewFn(tabViewer)) return true;
	if (!byId) return false;
	var ids = Array.isArray(snap.ids) ? snap.ids : Object.keys(byId);
	for (var i = 0; i < ids.length; i += 1) {
		var id = ids[i];
		var s = byId[id];
		if (!s || s.blank !== true) continue;
		var isMain = Boolean(s.retainedBy && s.retainedBy.mainView > 0);
		var isCurrent = Boolean(tabViewer && (s.id || id) === tabViewer);
		if (isMain || isCurrent || ids.length === 1) return isSummaryReadonlyViewer(s.id || id, s, isViewFn);
	}
	return false;
}
/** Re-render the blank Hero slot whenever viewer lock state or session projections change. */
function useViewHeroSync(React, sessions, subscribeViewSessions) {
	var setTick = React.useState(0)[1];
	React.useEffect(function() {
		var bumpView = function() {
			setTick(function(v) {
				return v + 1;
			});
		};
		var unsubView = typeof subscribeViewSessions === "function" ? subscribeViewSessions(bumpView) : null;
		var list = sessions && sessions.list;
		var unsubSessions = list && typeof list.subscribe === "function" ? list.subscribe(bumpView) : null;
		return function() {
			if (typeof unsubView === "function") unsubView();
			if (typeof unsubSessions === "function") unsubSessions();
		};
	}, [sessions, subscribeViewSessions]);
}
var decisionViewCounts = {};
var decisionViewListeners = {};
function decisionViewKey(sessionId) {
	return sessionId ? String(sessionId) : "*";
}
function isDecisionViewActive(sessionId) {
	return Boolean(decisionViewCounts[decisionViewKey(sessionId)] > 0);
}
/** Track open Decision View tabs per session so one session never hides another session's dock. */
function retainDecisionView(sessionId) {
	var key = decisionViewKey(sessionId);
	var prev = decisionViewCounts[key] || 0;
	decisionViewCounts[key] = prev + 1;
	if (prev === 0 && decisionViewListeners[key]) decisionViewListeners[key].slice().forEach(function(fn) {
		fn(true);
	});
	return function() {
		var cur = decisionViewCounts[key] || 0;
		if (cur > 1) decisionViewCounts[key] = cur - 1;
		else if (cur === 1) {
			delete decisionViewCounts[key];
			if (decisionViewListeners[key]) decisionViewListeners[key].slice().forEach(function(fn) {
				fn(false);
			});
		}
	};
}
/** Subscribe to per-session Decision View active state transitions. */
function subscribeDecisionView(sessionId, listener) {
	var key = decisionViewKey(sessionId);
	(decisionViewListeners[key] = decisionViewListeners[key] || []).push(listener);
	return function() {
		if (!decisionViewListeners[key]) return;
		decisionViewListeners[key] = decisionViewListeners[key].filter(function(fn) {
			return fn !== listener;
		});
		if (decisionViewListeners[key].length === 0) delete decisionViewListeners[key];
	};
}
/** Clear all per-session Decision View counts and listeners on client store reset. */
function resetDecisionViews() {
	decisionViewCounts = {};
	decisionViewListeners = {};
}

//#endregion
//#region packages/bizsim-pack/src/client/store.mjs
var store = {};
var storeGeneration = createGeneration();
var passiveBySession = {};
var passiveSeeded = {};
var passiveListeners = {};
var autoOpenedSessions = {};
var resetHooks = [];
var subscribeHooks = [];
var dataHooks = [];
function useDecisionViewActive(sessionId) {
	var s = React.useState(function() {
		return isDecisionViewActive(sessionId);
	});
	React.useEffect(function() {
		s[1](isDecisionViewActive(sessionId));
		return subscribeDecisionView(sessionId, s[1]);
	}, [sessionId]);
	return s[0];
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
	} catch (_error) {
		return false;
	}
}
function notifyPassive(sessionId) {
	var list = sessionId ? passiveListeners[sessionId] : null;
	if (list) list.slice().forEach(function(fn) {
		fn();
	});
}
function usePassiveProjection(sessionId) {
	var setTick = React.useState(0)[1];
	React.useEffect(function() {
		if (!sessionId) return void 0;
		var fn = function() {
			setTick(function(v) {
				return v + 1;
			});
		};
		(passiveListeners[sessionId] = passiveListeners[sessionId] || []).push(fn);
		return function() {
			if (!passiveListeners[sessionId]) return;
			passiveListeners[sessionId] = passiveListeners[sessionId].filter(function(item) {
				return item !== fn;
			});
			if (passiveListeners[sessionId].length === 0) delete passiveListeners[sessionId];
		};
	}, [sessionId]);
	return getCachedProjection(sessionId);
}
function onStoreReset(fn) {
	if (typeof fn === "function" && resetHooks.indexOf(fn) < 0) resetHooks.push(fn);
}
function onStoreSubscribe(fn) {
	if (typeof fn !== "function") return function() {};
	if (subscribeHooks.indexOf(fn) < 0) subscribeHooks.push(fn);
	return function() {
		subscribeHooks = subscribeHooks.filter(function(item) {
			return item !== fn;
		});
	};
}
function onStoreData(fn) {
	if (typeof fn !== "function") return function() {};
	if (dataHooks.indexOf(fn) < 0) dataHooks.push(fn);
	return function() {
		dataHooks = dataHooks.filter(function(item) {
			return item !== fn;
		});
	};
}
function projectionFingerprint(key) {
	var data = key && store[key] && store[key].data;
	if (!data || data.code === "no-run" || !data.run) return "";
	return [
		data.run.path || "",
		data.run.phase || "",
		data.run.iteration != null ? String(data.run.iteration) : "",
		data.run.updated_at || data.run.as_of || "",
		data.readiness && data.readiness.state || "",
		data.ask && data.ask.hitl && data.ask.hitl.type || ""
	].join("|");
}
function getCachedProjection(sessionId) {
	if (!sessionId) return null;
	if (passiveBySession[sessionId]) return passiveBySession[sessionId];
	var live = store["session:" + sessionId];
	if (live && live.data && live.data.code !== "no-run") return {
		data: live.data,
		noCase: false
	};
	return null;
}
function refreshProjection(key) {
	var current = key ? store[key] : null;
	if (current && (current.started || current.listeners.length > 0)) load(key);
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
	var next = snapshot(current);
	for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next);
}
function schedule(key) {
	var current = entry(key);
	if (current.timer) clearTimeout(current.timer);
	if (!current.started || current.listeners.length === 0) return;
	if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
	current.timer = setTimeout(function() {
		load(key);
	}, POLL_MS);
}
function pause(key) {
	var current = store[key];
	if (!current) return;
	if (current.timer) clearTimeout(current.timer);
	current.timer = null;
}
function projectionUrl(key, detail) {
	var base = /^session:/.test(key) ? "bizsim/projection?session=" + encodeURIComponent(key.slice(8)) : "bizsim/projection?run=" + encodeURIComponent(key);
	return detail ? base + "&detail=" + detail : base;
}
function load(key) {
	var current = entry(key);
	var token = begin(current.seq, storeGeneration);
	if (current.loading && !current.data) notify$1(current);
	if (typeof fetch !== "function") {
		current.loading = false;
		current.error = "fetch unavailable";
		notify$1(current);
		return;
	}
	fetch(projectionUrl(key), { cache: "no-store" }).then(function(response) {
		if (response.ok) return response.json();
		return response.json().catch(function() {
			return {};
		}).then(function(body) {
			var failure = new Error(body && body.error || "projection read failed");
			failure.code = body && body.code || "error";
			failure.status = response.status;
			if (body && typeof body.workspace === "string") failure.workspace = body.workspace;
			throw failure;
		});
	}).then(function(data) {
		if (!isCurrent(current.seq, storeGeneration, token)) return;
		current.data = data;
		current.error = null;
		current.failure = null;
		current.loading = false;
		if (/^session:/.test(key)) {
			var hitSid = key.slice(8);
			var miss = data && data.code === "no-run";
			delete passiveSeeded[hitSid];
			passiveBySession[hitSid] = miss ? {
				data: null,
				noCase: true
			} : {
				data,
				noCase: false
			};
			notifyPassive(hitSid);
		}
		notify$1(current);
		dataHooks.slice().forEach(function(fn) {
			fn(key);
		});
		schedule(key);
	}).catch(function(error) {
		if (!isCurrent(current.seq, storeGeneration, token)) return;
		current.error = error.message;
		current.failure = {
			code: error.code || "error",
			status: error.status || 0,
			...error.workspace ? { workspace: error.workspace } : {}
		};
		current.loading = false;
		if (current.failure.code === "no-run") current.data = null;
		if (/^session:/.test(key) && (current.failure.code === "no-run" || current.failure.code === "no-case")) {
			var missSid = key.slice(8);
			delete passiveSeeded[missSid];
			passiveBySession[missSid] = {
				data: null,
				noCase: true
			};
			notifyPassive(missSid);
		}
		notify$1(current);
		schedule(key);
	});
}
function subscribe(key, listener) {
	var current = entry(key);
	current.listeners.push(listener);
	if (!current.started) {
		current.started = true;
		load(key);
		subscribeHooks.slice().forEach(function(fn) {
			fn(key, true);
		});
	} else listener(snapshot(current));
	return function() {
		current.listeners = current.listeners.filter(function(item) {
			return item !== listener;
		});
		if (current.listeners.length === 0) {
			current.started = false;
			pause(key);
			subscribeHooks.slice().forEach(function(fn) {
				fn(key, false);
			});
		}
	};
}
function cwdKey(props, cwd) {
	return props && props.sessionId ? "session:" + props.sessionId : cwd;
}
function useProjection(cwd) {
	var state = React.useState({
		loading: Boolean(cwd),
		data: null,
		error: null
	});
	var view = state[0];
	var setView = state[1];
	React.useEffect(function() {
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
		var unsubscribe = subscribe(cwd, setView);
		var focus = function() {
			load(cwd);
		};
		var visibility = function() {
			if (typeof document !== "undefined" && document.visibilityState === "hidden") pause(cwd);
			else load(cwd);
		};
		if (typeof window !== "undefined") window.addEventListener("focus", focus);
		if (typeof document !== "undefined") document.addEventListener("visibilitychange", visibility);
		return function() {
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
		reload: function() {
			load(cwd);
		}
	};
}
function normalizePath(value) {
	if (typeof value !== "string" || value === "") return null;
	var trimmed = value.replace(/\/+$/, "");
	return trimmed === "" ? "/" : trimmed;
}
function workspacePaths(items) {
	var seen = {};
	var paths = [];
	for (var i = 0; i < items.length; i += 1) {
		var current = normalizePath(items[i] && items[i].path);
		if (!current || seen[current]) continue;
		seen[current] = true;
		paths.push(current);
		if (paths.length === 50) break;
	}
	return paths;
}
function workspaceSnapshot(workspaces) {
	return workspaces && workspaces.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
}
function useProcess(cwd) {
	var state = React.useState({
		loading: Boolean(cwd),
		data: null,
		error: null
	});
	var view = state[0];
	var setView = state[1];
	React.useEffect(function() {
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
		var alive = true;
		var seq = { value: 0 };
		var fetchProcess = function() {
			var token = begin(seq, storeGeneration);
			fetch(projectionUrl(cwd, "process"), { cache: "no-store" }).then(function(response) {
				if (!response.ok) throw new Error("process HTTP " + response.status);
				return response.json();
			}).then(function(data) {
				if (!alive || !isCurrent(seq, storeGeneration, token)) return;
				setView({
					loading: false,
					data,
					error: null
				});
			}).catch(function(error) {
				if (!alive || !isCurrent(seq, storeGeneration, token)) return;
				setView(function(current) {
					return {
						loading: false,
						data: current.data,
						error: error && error.message ? error.message : String(error)
					};
				});
			});
		};
		var lastFp = projectionFingerprint(cwd);
		fetchProcess();
		var offData = onStoreData(function(changedKey) {
			if (changedKey !== cwd) return;
			var nextFp = projectionFingerprint(cwd);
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
		var focus = function() {
			fetchProcess();
		};
		if (typeof window !== "undefined") window.addEventListener("focus", focus);
		return function() {
			alive = false;
			offData();
			if (typeof window !== "undefined") window.removeEventListener("focus", focus);
		};
	}, [cwd]);
	return view;
}
function useCases(workspaces, refresh, sessionId) {
	var version = React.useState(0);
	var setVersion = version[1];
	React.useEffect(function() {
		var list = workspaces && workspaces.list;
		if (!list || typeof list.subscribe !== "function") return void 0;
		return list.subscribe(function() {
			setVersion(function(value) {
				return value + 1;
			});
		});
	}, [workspaces]);
	var snapshot = workspaceSnapshot(workspaces);
	var items = snapshot && snapshot.items ? snapshot.items : [];
	var paths = workspacePaths(items);
	var key = paths.join("\n");
	var state = React.useState({
		loading: true,
		rows: [],
		error: null,
		currentRun: void 0
	});
	var view = state[0];
	var setView = state[1];
	React.useEffect(function() {
		if (paths.length === 0) {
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
		var alive = true;
		var seq = { value: 0 };
		var token = begin(seq, storeGeneration);
		setView(function(current) {
			return {
				loading: true,
				rows: current.rows,
				error: null,
				currentRun: current.currentRun
			};
		});
		fetch("bizsim/cases", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(sessionId ? {
				paths,
				session: sessionId
			} : { paths }),
			cache: "no-store"
		}).then(function(response) {
			if (!response.ok) throw new Error("cases HTTP " + response.status);
			return response.json();
		}).then(function(data) {
			if (!alive || !isCurrent(seq, storeGeneration, token)) return;
			var rows = Array.isArray(data) ? data : data && Array.isArray(data.cases) ? data.cases : [];
			var currentRun = data && typeof data === "object" && !Array.isArray(data) && "currentRun" in data ? typeof data.currentRun === "string" ? data.currentRun : null : void 0;
			rows.forEach(function(ws) {
				(ws && Array.isArray(ws.runs) ? ws.runs : []).forEach(function(run) {
					if (!run || !run.isRun || !run.sessionId) return;
					var prev = passiveBySession[run.sessionId];
					if (prev && !prev.noCase && !passiveSeeded[run.sessionId]) return;
					var canRec = run.ready === "ready" || run.ready === "ready_with_gaps";
					passiveSeeded[run.sessionId] = true;
					passiveBySession[run.sessionId] = {
						noCase: false,
						data: {
							run: {
								id: run.slug,
								path: run.path,
								question: run.question || null
							},
							readiness: { state: run.ready || "not_ready" },
							brief: canRec && run.recommendation ? { call: { recommendation: run.recommendation } } : null,
							ask: { hitl: run.pending ? { type: run.pending } : null }
						}
					};
					notifyPassive(run.sessionId);
				});
			});
			setView({
				loading: false,
				rows,
				error: null,
				currentRun
			});
		}).catch(function(error) {
			if (!alive || !isCurrent(seq, storeGeneration, token)) return;
			setView(function(current) {
				return {
					loading: false,
					rows: current.rows,
					error: error.message,
					currentRun: current.currentRun
				};
			});
		});
		return function() {
			alive = false;
		};
	}, [
		key,
		refresh,
		version[0],
		sessionId
	]);
	return {
		view,
		items,
		paths,
		snapshot
	};
}
/** Drop every cached projection and its poll timer; a fresh client starts empty. */
function resetStore() {
	bump(storeGeneration);
	Object.keys(store).forEach(function(key) {
		pause(key);
	});
	store = {};
	passiveBySession = {};
	passiveSeeded = {};
	passiveListeners = {};
	autoOpenedSessions = {};
	resetDecisionViews();
	subscribeHooks = [];
	dataHooks = [];
	resetHooks.forEach(function(fn) {
		fn();
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/view-model.mjs
var SESSION_MODES = Object.freeze([
	"blank_intake",
	"live_case",
	"readonly_viewer",
	"readonly_resumable_hitl"
]);
var SESSION_CAPABILITY_MATRIX = Object.freeze({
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
});
function isRunBoundWorkingDir(workingDirectory, cwd) {
	return typeof workingDirectory === "string" && workingDirectory !== "" && Boolean(cwd) && workingDirectory !== cwd;
}
function deriveSessionMode(options) {
	var opts = options && typeof options === "object" ? options : {};
	var session = opts.session && typeof opts.session === "object" ? opts.session : null;
	var wd = opts.workingDirectory !== void 0 ? opts.workingDirectory : session && session.projectionValues ? session.projectionValues.workingDirectory : "";
	var cwd = opts.cwd !== void 0 ? opts.cwd : session ? session.cwd : "";
	var isBlank = Boolean(session && session.blank === true);
	var projection = opts.projection && typeof opts.projection === "object" ? opts.projection : null;
	var hasProjectionRun = Boolean(projection && projection.run);
	if (Boolean(opts.readonly || isBlank && (Boolean(opts.isViewed) || isRunBoundWorkingDir(wd, cwd) || hasProjectionRun))) return hasResumablePendingHitl(projection) ? "readonly_resumable_hitl" : "readonly_viewer";
	return isBlank ? "blank_intake" : "live_case";
}
function sessionCapabilities(mode) {
	if (typeof mode === "string" && Object.prototype.hasOwnProperty.call(SESSION_CAPABILITY_MATRIX, mode)) return SESSION_CAPABILITY_MATRIX[mode];
	return SESSION_CAPABILITY_MATRIX.readonly_viewer;
}
function normalizeErrors(list) {
	return Array.isArray(list) ? list.filter(Boolean) : [];
}
function resolveStatus(opts, viewState, proj, readinessState) {
	if (opts.missingWorkspace) return "no-workspace";
	if (opts.view && opts.view.loading && !proj) return "loading";
	if (viewState.kind === "run-set") return "run-set";
	if (viewState.kind === "no-case") return "no-case";
	if (!proj) return "error";
	if (proj.legacy) return "legacy";
	if (!proj.readiness || readinessState === "not_ready") return "not_ready";
	return "ready";
}
function deriveCaseViewModel(options) {
	var opts = options && typeof options === "object" ? options : {};
	var view = opts.view || null;
	var proj = opts.p || opts.projection || view && view.data || null;
	var processDetail = opts.processDetail || opts.d || null;
	var studioDetail = opts.studioDetail || opts.studio || null;
	var viewState = view ? projectionState(view) : {
		kind: "ok",
		workspace: null
	};
	var readinessState = proj && proj.readiness && proj.readiness.state ? proj.readiness.state : "not_ready";
	var status = resolveStatus(opts, viewState, proj, readinessState);
	var mode = deriveSessionMode({
		session: opts.session,
		isViewed: opts.isViewed,
		workingDirectory: opts.workingDirectory,
		cwd: opts.cwd,
		projection: proj,
		readonly: opts.readonly
	});
	var capabilities = sessionCapabilities(mode);
	var legacy = Boolean(proj && proj.legacy);
	var hasReadiness = Boolean(proj && proj.readiness && proj.readiness.state);
	var canShowRecommendation = Boolean(proj && !proj.legacy && (hasReadiness ? readinessState === "ready" || readinessState === "ready_with_gaps" : Boolean(opts.allowImplicitReadiness)));
	var call = proj && proj.brief && proj.brief.call ? proj.brief.call : null;
	var recommendation = canShowRecommendation && call && call.recommendation ? call.recommendation : null;
	var confidence = canShowRecommendation && call && call.confidence ? call.confidence : null;
	var pendingHitl = proj && proj.ask && proj.ask.hitl && proj.ask.hitl.type ? proj.ask.hitl : null;
	var hasResumableHitl = hasResumablePendingHitl(proj);
	var ask = askWithRecorded(proj && proj.brief || {}, proj || {});
	var pendingAsk = pendingHitl && pendingHitl.type !== "blocked" ? askWithRecorded({}, proj || {}) : null;
	var conditions = (processDetail && Array.isArray(processDetail.conditions) && processDetail.conditions.length ? processDetail.conditions : proj && proj.process && Array.isArray(proj.process.conditions) ? proj.process.conditions : []).filter(Boolean);
	var projErrors = normalizeErrors(proj && proj.errors);
	var procErrors = normalizeErrors(processDetail && processDetail.errors);
	var studioErrors = normalizeErrors(studioDetail && studioDetail.errors);
	return {
		mode,
		capabilities,
		status,
		viewKind: viewState.kind,
		workspace: viewState.workspace || null,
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
		runPath: proj && proj.run ? proj.run.path : null,
		finalExists: Boolean(proj && proj.final && proj.final.exists === true),
		canDraftInComposer: Boolean(capabilities.canDraft && opts.inputActions && typeof opts.inputActions.setDraft === "function"),
		canResumeInChat: Boolean(capabilities.canResumePendingHitl && typeof opts.onResumePendingCase === "function"),
		shouldAutoOpen: Boolean(proj && !(view && view.failure) && (readinessState === "ready" || readinessState === "ready_with_gaps" || Boolean(pendingHitl)))
	};
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
var viewSessions = {};
var composerBlockSyncers = [];
function markViewSession(sessionId, active) {
	if (!sessionId) return;
	if (active) viewSessions[sessionId] = true;
	else delete viewSessions[sessionId];
	notifyComposerBlockSyncers();
}
function isViewSession(sessionId) {
	return Boolean(sessionId && viewSessions[sessionId]);
}
function subscribeViewSessions(fn) {
	if (typeof fn !== "function") return function() {};
	composerBlockSyncers.push(fn);
	return function() {
		var idx = composerBlockSyncers.indexOf(fn);
		if (idx >= 0) composerBlockSyncers.splice(idx, 1);
	};
}
function getViewSessionsMap() {
	return viewSessions;
}
function notifyComposerBlockSyncers() {
	composerBlockSyncers.slice().forEach(function(fn) {
		try {
			fn();
		} catch (_err) {}
	});
}
onStoreReset(function() {
	viewSessions = {};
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
	var list = Array.isArray(retired) ? retired : [];
	if (list.length === 0) return Promise.resolve();
	for (var idx = 0; idx < list.length; idx += 1) delete viewSessions[list[idx]];
	notifyComposerBlockSyncers();
	if (!workspaces || typeof workspaces.archiveSession !== "function") return Promise.resolve();
	return Promise.all(list.map(function(id) {
		try {
			return Promise.resolve(workspaces.archiveSession(id)).catch(function(error) {
				console.warn("bizsim: retired viewer archive sync failed", error);
			});
		} catch (error) {
			console.warn("bizsim: retired viewer archive sync failed", error);
			return Promise.resolve();
		}
	})).then(function() {});
}
function resolveTargetWorkspace(ctx, workspaceId) {
	var workspaces = ctx && (ctx.workspaces || (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0));
	var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
	var items = listed && Array.isArray(listed.items) ? listed.items : [];
	if (!items.length) return {
		listed,
		workspace: null
	};
	var match = workspaceId ? items.find(function(item) {
		return item && (item.workspaceId === workspaceId || item.id === workspaceId);
	}) : null;
	if (match) return {
		listed,
		workspace: match
	};
	var sessions = ctx && (ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0));
	var snap = sessions && sessions.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null;
	var byId = snap && snap.byId ? snap.byId : {};
	var selfViewer = currentTabViewer();
	var activeSession = selfViewer && byId[selfViewer] || null;
	if (!activeSession) {
		var keys = Object.keys(byId);
		for (var i = 0; i < keys.length; i += 1) if (byId[keys[i]] && byId[keys[i]].retainedBy && byId[keys[i]].retainedBy.mainView > 0) {
			activeSession = byId[keys[i]];
			break;
		}
	}
	if (activeSession && activeSession.cwd) {
		var byCwd = items.find(function(item) {
			return item && item.path && (activeSession.cwd === item.path || activeSession.cwd.indexOf(item.path + "/") === 0);
		});
		if (byCwd) return {
			listed,
			workspace: byCwd
		};
	}
	return {
		listed,
		workspace: items[0] || null
	};
}
function resetLandedSessionIfNeeded(ctx, sessionId, workspacePath) {
	if (!ctx || !sessionId || !workspacePath || typeof fetch !== "function") return Promise.resolve();
	var sessions = ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
	var snap = sessions && sessions.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null;
	var summary = snap && snap.byId ? snap.byId[sessionId] : null;
	if (summary && summary.blank === false) return Promise.resolve();
	var wd = summary && summary.projectionValues ? summary.projectionValues.workingDirectory : "";
	if (!(typeof wd === "string" && wd !== "" && wd !== workspacePath) && !viewSessions[sessionId]) return Promise.resolve();
	delete viewSessions[sessionId];
	notifyComposerBlockSyncers();
	return postSessionEnter({
		sessionId,
		mode: "reset",
		workspace: workspacePath
	}).then(function(response) {
		if (response.ok && sessions && typeof sessions.refreshProjections === "function") return Promise.resolve(sessions.refreshProjections(sessionId)).catch(function() {});
	}, function() {});
}
function retireWorkspaceViewers(ctx, workspaceId, capturedViewer) {
	var selfViewer = typeof capturedViewer === "string" && capturedViewer !== "" ? capturedViewer : currentTabViewer();
	setTabActiveViewer("");
	var workspaces = ctx.workspaces || (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	var sessions = ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
	var resolved = resolveTargetWorkspace(ctx, workspaceId);
	var listed = resolved.listed;
	var workspace = resolved.workspace;
	if (!workspace || !workspace.path || !sessions) return Promise.resolve();
	var selection = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true, viewSessions, selfViewer);
	if (selection.candidates.length === 0 || typeof fetch !== "function") return Promise.resolve();
	var payload = {
		mode: "retire",
		workspace: workspace.path,
		candidates: selection.candidates
	};
	if (selection.activeSessions.length > 0) payload.activeSessions = selection.activeSessions;
	return postSessionEnter(payload).then(function(response) {
		if (!response.ok) return void 0;
		return response.json().then(function(body) {
			return syncRetiredSessions(workspaces, body && body.retired);
		}, function() {});
	}, function() {});
}
function wrapUiWorkspace(ctx, uiWorkspace) {
	if (!uiWorkspace || typeof uiWorkspace.openWorkspace !== "function") return function() {};
	var state = uiWorkspace.__bizsimViewerGuard;
	if (state && typeof state === "object" && state.active) return function() {};
	var untrack = trackTabMainView(ctx);
	if (state && typeof state === "object") {
		state.active = true;
		state.ctx = ctx;
		return function() {
			untrack();
			if (uiWorkspace.__bizsimViewerGuard !== state) return;
			state.active = false;
			state.ctx = null;
		};
	}
	var hadOwn = Object.prototype.hasOwnProperty.call(uiWorkspace, "openWorkspace");
	var originalOpenWorkspace = uiWorkspace.openWorkspace;
	state = {
		active: true,
		ctx
	};
	var wrappedOpenWorkspace = function(workspaceId, beforeOpen, options) {
		if (!state.active || !state.ctx) return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
		var activeCtx = state.ctx;
		var selfViewer = currentTabViewer();
		var target = resolveTargetWorkspace(activeCtx, workspaceId);
		var wsId = workspaceId || target.workspace && (target.workspace.workspaceId || target.workspace.id);
		var wsPath = target.workspace && target.workspace.path ? target.workspace.path : "";
		var resetTask = Promise.resolve();
		var wrappedBeforeOpen = function(landedId) {
			if (typeof beforeOpen === "function") beforeOpen(landedId);
			if (landedId && wsPath) resetTask = resetLandedSessionIfNeeded(activeCtx, landedId, wsPath);
		};
		return retireWorkspaceViewers(activeCtx, wsId, selfViewer).catch(function(error) {
			console.warn("bizsim: viewer retire before new session failed", error);
		}).then(function() {
			return originalOpenWorkspace.call(uiWorkspace, wsId, wrappedBeforeOpen, options);
		}).then(function(res) {
			return Promise.resolve(resetTask).then(function() {
				return res;
			});
		});
	};
	uiWorkspace.openWorkspace = wrappedOpenWorkspace;
	uiWorkspace.__bizsimViewerGuard = state;
	return function() {
		untrack();
		if (uiWorkspace.__bizsimViewerGuard !== state) return;
		state.active = false;
		state.ctx = null;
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
	var direct = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
	if (direct && typeof direct.openWorkspace === "function") return wrapUiWorkspace(ctx, direct);
	if (typeof ctx.inject !== "function") return function() {};
	var restore = null;
	ctx.inject(["uiWorkspace"], function(scope) {
		var target = scope ? typeof scope.get === "function" ? scope.get("uiWorkspace") : scope.uiWorkspace : void 0;
		if (!target || typeof target.openWorkspace !== "function") return;
		if (scope && typeof scope.effect === "function") scope.effect(function() {
			return wrapUiWorkspace(ctx, target);
		}, "bizsim: viewer reuse guard");
		else restore = wrapUiWorkspace(ctx, target);
	});
	return function() {
		if (typeof restore === "function") restore();
		restore = null;
	};
}
/**
* Lock DSH's native composer on any readonly viewer session (`blank === true` and
* viewed/bound to a case working directory) via `conversation.blocks`, and
* release the lock once the session turns non-blank, resets, or unmounts.
*/
function installReadOnlyViewerComposerLock(ctx, t) {
	var bindBlocks = function(scope) {
		var conv = scope && (typeof scope.get === "function" ? scope.get("conversation") : scope.conversation);
		var blocks = conv && conv.blocks;
		if (!blocks || typeof blocks.set !== "function") return function() {};
		var sessions = ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
		var list = sessions && sessions.list;
		var blockedByUs = {};
		var sync = function() {
			var snap = list && typeof list.getSnapshot === "function" ? list.getSnapshot() : null;
			var byId = snap && snap.byId ? snap.byId : {};
			var ids = snap && Array.isArray(snap.ids) ? snap.ids : Object.keys(byId);
			var shouldBlock = {};
			for (var i = 0; i < ids.length; i += 1) {
				var id = ids[i];
				var summary = byId[id];
				if (!summary || summary.blank !== true || summary.archived) continue;
				if (sessionCapabilities(deriveSessionMode({
					session: summary,
					isViewed: Boolean(viewSessions[id])
				})).lockComposer) shouldBlock[id] = true;
			}
			Object.keys(blockedByUs).forEach(function(id) {
				if (!shouldBlock[id]) {
					delete blockedByUs[id];
					blocks.set(id, void 0);
				}
			});
			Object.keys(shouldBlock).forEach(function(id) {
				blockedByUs[id] = true;
				blocks.set(id, { reason: tr(t, "viewer.composerBlocked") });
			});
		};
		sync();
		var unsub = list && typeof list.subscribe === "function" ? list.subscribe(sync) : null;
		var unsubLocale = ctx && ctx.locale && typeof ctx.locale.subscribe === "function" ? ctx.locale.subscribe(sync) : null;
		composerBlockSyncers.push(sync);
		return function() {
			var idx = composerBlockSyncers.indexOf(sync);
			if (idx >= 0) composerBlockSyncers.splice(idx, 1);
			if (typeof unsub === "function") unsub();
			if (typeof unsubLocale === "function") unsubLocale();
			Object.keys(blockedByUs).forEach(function(id) {
				blocks.set(id, void 0);
			});
			blockedByUs = {};
		};
	};
	var direct = typeof ctx.get === "function" ? ctx.get("conversation") : ctx.conversation;
	if (direct && direct.blocks && typeof direct.blocks.set === "function") return bindBlocks(ctx);
	if (typeof ctx.inject !== "function") return function() {};
	var disposeInner = null;
	ctx.inject(["conversation"], function(scope) {
		if (scope && typeof scope.effect === "function") scope.effect(function() {
			return bindBlocks(scope);
		}, "bizsim: viewer composer lock");
		else disposeInner = bindBlocks(scope);
	});
	return function() {
		if (typeof disposeInner === "function") disposeInner();
		disposeInner = null;
	};
}
/**
* Open a fresh Lead session on the owning project workspace pre-filled (never
* auto-sent) with a localized prompt referencing the case path and pending HITL
* when the original linked session is dead/absent from the read-only viewer.
*/
function resumePendingCaseInChat(ctx, runPath, hitl, t) {
	var translate = typeof t === "function" ? t : function(k) {
		return k;
	};
	var workspaces = ctx && (ctx.workspaces || (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0));
	var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
	var wsMatch = (listed && Array.isArray(listed.items) ? listed.items : []).find(function(item) {
		return item && item.path && typeof runPath === "string" && runPath.indexOf(item.path + "/") === 0;
	}) || resolveTargetWorkspace(ctx).workspace;
	var wsId = wsMatch && (wsMatch.workspaceId || wsMatch.id);
	if (!wsId) return Promise.reject(new Error(tr(translate, "cases.noService")));
	var slug = typeof runPath === "string" ? runPath.split("/").filter(Boolean).pop() || runPath : "case";
	var hitlType = hitl && hitl.type ? hitl.type : "human_review";
	var hitlLabel = tr(translate, "hitl." + hitlType, hitlType);
	var question = hitl && hitl.question ? String(hitl.question).trim() : "";
	var draft = fill(tr(translate, "viewer.resumePendingDraft"), {
		caseName: slug,
		runPath: String(runPath || slug),
		hitlType: hitlLabel,
		question
	});
	if (!question) draft = draft.replace(/[:\uFF1A]\s*$/, "");
	var uiWorkspace = ctx && (typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace);
	if (uiWorkspace && typeof uiWorkspace.startSession === "function") return Promise.resolve(uiWorkspace.startSession(wsId, {
		agentPreset: "lead",
		prompt: draft,
		whenDraftExists: "replace"
	}));
	if (uiWorkspace && typeof uiWorkspace.openWorkspace === "function") {
		var inputActions = ctx && (typeof ctx.get === "function" ? ctx.get("inputActions") : ctx.inputActions);
		return Promise.resolve(uiWorkspace.openWorkspace(wsId, function(sid) {
			if (inputActions && typeof inputActions.insertText === "function") inputActions.insertText(sid, draft);
		}, { agentPreset: "lead" }));
	}
	return Promise.reject(new Error(tr(translate, "cases.noService")));
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
var intakeBySession = {};
var intakeListeners = [];
var heroLeadOwner = "";
var heroLeadState = null;
var heroLeadListeners = [];
var resolvedHostDefaultPreset;
var hostDefaultPending = null;
var hostDefaultListeners = [];
var optionalRemote = null;
var hostDefaultGeneration = createGeneration();
var pickActionsBySession = {};
var quickstartGuideBySession = {};
function notify(list) {
	list.slice().forEach(function(fn) {
		fn();
	});
}
function resetIntakeState() {
	bump(hostDefaultGeneration);
	intakeBySession = {};
	intakeListeners = [];
	heroLeadOwner = "";
	heroLeadState = null;
	heroLeadListeners = [];
	resolvedHostDefaultPreset = void 0;
	hostDefaultPending = null;
	hostDefaultListeners = [];
	optionalRemote = null;
	Object.keys(pickActionsBySession).forEach(function(k) {
		pickActionsBySession[k].cancel();
	});
	pickActionsBySession = {};
	quickstartGuideBySession = {};
}
function setQuickstartGuideActive(sessionId, active) {
	var key = sessionId || "__hero__";
	var next = Boolean(active);
	if (Boolean(quickstartGuideBySession[key]) === next) return;
	if (next) quickstartGuideBySession[key] = true;
	else delete quickstartGuideBySession[key];
	notify(intakeListeners);
}
function isQuickstartGuideActive(sessionId) {
	return Boolean(quickstartGuideBySession[sessionId || "__hero__"]);
}
function setHeroLeadActive(sessionId, active) {
	var next = Boolean(active);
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
	var setTick = React.useState(0)[1];
	React.useEffect(function() {
		var fn = function() {
			setTick(function(v) {
				return v + 1;
			});
		};
		getList().push(fn);
		return function() {
			setList(getList().filter(function(item) {
				return item !== fn;
			}));
		};
	}, []);
}
function useHeroLeadActive() {
	useListenerTick(function() {
		return heroLeadListeners;
	}, function(next) {
		heroLeadListeners = next;
	});
	return heroLeadState;
}
function setOptionalRemote$1(remote) {
	optionalRemote = remote || null;
	if (optionalRemote && resolvedHostDefaultPreset === void 0) readHostDefaultPreset(optionalRemote);
}
function subscribeHostDefaultPreset(fn) {
	if (typeof fn !== "function") return function() {};
	hostDefaultListeners.push(fn);
	return function() {
		hostDefaultListeners = hostDefaultListeners.filter(function(item) {
			return item !== fn;
		});
	};
}
function readHostDefaultPreset(remote) {
	if (resolvedHostDefaultPreset !== void 0) return resolvedHostDefaultPreset;
	var target = remote || optionalRemote;
	if (!target || !target.agentPresets || typeof target.agentPresets.list !== "function") return void 0;
	if (!hostDefaultPending) {
		var generation = hostDefaultGeneration.value;
		hostDefaultPending = Promise.resolve(target.agentPresets.list()).then(function(res) {
			if (generation !== hostDefaultGeneration.value) return;
			hostDefaultPending = null;
			var def = (res && res.ok && res.value && Array.isArray(res.value.presets) ? res.value.presets : []).find(function(item) {
				return item && item.isDefault;
			});
			resolvedHostDefaultPreset = def && def.id ? String(def.id) : "";
			notify(hostDefaultListeners);
		}).catch(function(err) {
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
	intakeBySession[sessionId] = {
		status: "error",
		errorCode: code || "generic",
		errorMessage: message || ""
	};
	notify(intakeListeners);
}
onStoreReset(resetIntakeState);
function getIntakeState(sessionId) {
	return sessionId ? intakeBySession[sessionId] || null : null;
}
function clearIntakeState(sessionId) {
	if (!sessionId || !intakeBySession[sessionId]) return;
	delete intakeBySession[sessionId];
	notify(intakeListeners);
}
function useIntakeState(sessionId) {
	useListenerTick(function() {
		return intakeListeners;
	}, function(next) {
		intakeListeners = next;
	});
	return getIntakeState(sessionId);
}
/** Detect DSH's generic default-workspace path without hardcoding OS separators. */
function isDshDefaultWorkspacePath(cwd) {
	if (typeof cwd !== "string" || cwd.trim() === "") return false;
	var parts = cwd.replace(/\\/g, "/").replace(/\/+$/, "").split("/");
	var leaf = parts[parts.length - 1] || "";
	var parent = parts[parts.length - 2] || "";
	return leaf === "default-workspace" && (parent === "deepseek-harness" || parent === "workspaces");
}
var INTAKE_ERROR_KEYS = {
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
	return code && INTAKE_ERROR_KEYS[code] || "intake.err.generic";
}
function setSessionState(sessionId, next) {
	if (!sessionId) return;
	intakeBySession[sessionId] = next;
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
			var span = inputActions.captureInsertion();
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
/**
* Pick an external directory via DSH native `uiWorkspace.pickDirectory()`,
* copy & convert it safely into the workspace via `POST /bizsim/intake/import`,
* and insert only the Host-returned workspace-relative `manifestRel` into the composer.
* @param {any} opts
* @returns {Promise<any>}
*/
function importFolderForSession(opts) {
	var ctx = opts && opts.ctx;
	var sessionId = opts && opts.sessionId || "";
	var workspace = opts && opts.workspace || "";
	var inputActions = opts && opts.inputActions;
	var t = opts && opts.t || function(k) {
		return k;
	};
	var uiWorkspace = ctx && (typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace);
	var desktopPicker = typeof globalThis !== "undefined" ? globalThis.__DSH_DIRECTORY_PICKER__ : null;
	if (!(desktopPicker && typeof desktopPicker.pick === "function" || uiWorkspace && typeof uiWorkspace.pickDirectory === "function")) return Promise.resolve(failIntake(sessionId, "no-picker", tr(t, "intake.err.noPicker")));
	if (!workspace || String(workspace).trim() === "") return Promise.resolve(failIntake(sessionId, "no-workspace", tr(t, "settings.noWorkspace")));
	if (isDshDefaultWorkspacePath(workspace)) return Promise.resolve(failIntake(sessionId, "dsh-default-workspace", tr(t, "intake.err.defaultWorkspace")));
	var curState = sessionId ? intakeBySession[sessionId] : null;
	if (curState && (curState.status === "picking" || curState.status === "importing")) return Promise.resolve({
		ok: false,
		busy: true
	});
	var pickKey = sessionId || "__global__";
	if (!pickActionsBySession[pickKey]) pickActionsBySession[pickKey] = createLatestAction();
	var action = pickActionsBySession[pickKey];
	var runGen = hostDefaultGeneration.value;
	var timeoutMs = resolvePickerTimeoutMs(opts && opts.pickTimeoutMs);
	setSessionState(sessionId, { status: "picking" });
	return action.run(function() {
		return pickDirectoryFromHost(ctx);
	}, { timeoutMs }).then(function(pickRes) {
		if (pickRes.stale || runGen !== hostDefaultGeneration.value) return {
			ok: false,
			cancelled: true
		};
		var picked = pickRes.value;
		if (!picked || typeof picked !== "string" || picked.trim() === "") {
			setSessionState(sessionId, null);
			return {
				ok: false,
				cancelled: true
			};
		}
		setSessionState(sessionId, { status: "importing" });
		if (typeof fetch !== "function") return failIntake(sessionId, "no-fetch", "fetch is unavailable");
		return action.run(function(ctrl) {
			return fetch("bizsim/intake/import", {
				method: "POST",
				cache: "no-store",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					workspace,
					sourcePath: picked.trim()
				})
			}).then(function(response) {
				return response.json().then(function(data) {
					return {
						ok: response.ok,
						status: response.status,
						data
					};
				}, function() {
					return {
						ok: false,
						status: response.status,
						data: {
							error: "HTTP " + response.status,
							code: "http-error"
						}
					};
				});
			}).then(function(res) {
				if (!ctrl.isCurrent() || runGen !== hostDefaultGeneration.value) return {
					ok: false,
					cancelled: true
				};
				if (!res.ok) return failIntake(sessionId, res.data && res.data.code || "ingest-failed", res.data && res.data.error || "HTTP " + res.status);
				var data = res.data || {};
				setSessionState(sessionId, {
					status: "ready",
					result: data
				});
				var manifestRel = typeof data.manifestRel === "string" ? data.manifestRel : "";
				if (manifestRel && inputActions && ctrl.isCurrent()) insertReferenceIntoComposer(inputActions, tr(t, "intake.importRefPrefix") + " " + manifestRel + "\n");
				return {
					ok: true,
					result: data
				};
			});
		}, { timeoutMs: 0 }).then(function(importRes) {
			return importRes.stale ? {
				ok: false,
				cancelled: true
			} : importRes.value;
		});
	}).catch(function(err) {
		if (runGen !== hostDefaultGeneration.value) return {
			ok: false,
			cancelled: true
		};
		var kind = classifyPickerError(err);
		return failIntake(sessionId, kind === "no-picker" ? "no-picker" : kind === "timeout" ? "picker-timeout" : "network", kind === "no-picker" ? tr(t, "intake.err.noPicker") : kind === "timeout" ? tr(t, "intake.err.pickerTimeout") : err && err.message ? err.message : String(err));
	});
}
/** Single-owner guard for blank-intake surfaces (`QuickstartDock`, `HeroOptionsEntry`, `ImportFolderEntry`). */
function canShowBlankIntake(opts) {
	var propSession = opts.propSession;
	var hookSession = opts.hookSession;
	if (!(propSession && propSession.blank === true || hookSession && hookSession.blank === true)) return false;
	var wd = hookSession && hookSession.projectionValues && hookSession.projectionValues.workingDirectory || propSession && propSession.projectionValues && propSession.projectionValues.workingDirectory || (typeof opts.hookWorkingDir === "string" ? opts.hookWorkingDir : "");
	var readonlyLocked = Boolean(opts.composerBlock && opts.t && opts.composerBlock.reason === tr(opts.t, "viewer.composerBlocked"));
	return sessionCapabilities(deriveSessionMode({
		session: { blank: true },
		isViewed: isViewSession(opts.sid),
		workingDirectory: wd,
		cwd: opts.cwd,
		projection: opts.view && opts.view.data ? opts.view.data : null,
		readonly: readonlyLocked
	})).showIntakeStrip;
}
/** Compact native `conversation.input.left` button for blank sessions without a bound case. */
function ImportFolderEntry(props) {
	var t = props.t || function(k) {
		return k;
	};
	var setTick = React.useState(0)[1];
	var sid = props.sessionId || props.session && (props.session.sessionId || props.session.id) || "";
	var hookSession = typeof props.useSessions === "function" ? props.useSessions(function(state) {
		return sid && state && state.byId ? state.byId[sid] : null;
	}) : null;
	var hookPreset = typeof props.useProjection === "function" ? props.useProjection("agentPreset") : void 0;
	var hookWorkingDir = typeof props.useProjection === "function" ? props.useProjection("workingDirectory") : void 0;
	var cwd = hookSession && hookSession.cwd || props.session && props.session.cwd || props.cwd || "";
	var view = useProjection(cwdKey({
		sessionId: sid,
		cwd
	}, cwd));
	var intake = useIntakeState(sid);
	React.useEffect(function() {
		var bumpTick = function() {
			setTick(function(v) {
				return v + 1;
			});
		};
		var unsubPreset = subscribeHostDefaultPreset(bumpTick);
		var unsubView = subscribeViewSessions(bumpTick);
		return function() {
			unsubPreset();
			unsubView();
		};
	}, []);
	if (!canShowBlankIntake({
		sid,
		propSession: props.session,
		hookSession,
		hookWorkingDir,
		cwd,
		view,
		t
	}) || isQuickstartGuideActive(sid)) return null;
	var preset = hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset || props.session && props.session.projectionValues && props.session.projectionValues.agentPreset || (typeof hookPreset === "string" && hookPreset ? hookPreset : void 0);
	if (typeof preset === "string" && preset) {
		if (preset !== "lead") return null;
	} else if (props.hostDefaultPreset !== void 0 || props.remote || typeof props.resolveRemote === "function") {
		var remote = props.remote || (typeof props.resolveRemote === "function" ? props.resolveRemote() : null);
		if ((props.hostDefaultPreset !== void 0 ? props.hostDefaultPreset : readHostDefaultPreset(remote)) !== "lead") return null;
	}
	if (typeof props.onImportFolder !== "function") return null;
	var isPicking = Boolean(intake && intake.status === "picking");
	var busy = Boolean(intake && (isPicking || intake.status === "importing"));
	return React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		className: "bsim-toolbar-entry",
		disabled: busy,
		title: tr(t, "intake.importFolder"),
		"aria-label": tr(t, "intake.importFolder"),
		onClick: function() {
			if (busy) return;
			props.onImportFolder({
				sessionId: sid,
				workspace: cwd,
				inputActions: props.inputActions
			});
		}
	}, dshIcon("IconFolderOpenOutlineRegular", { size: 14 }) || null, React.createElement("span", null, tr(t, isPicking ? "cases.picking" : busy ? "intake.importing" : "intake.importFolderShort")));
}

//#endregion
//#region packages/bizsim-pack/src/client/helpers.mjs
var ASK_LIMIT = 3;
function hasResumablePendingHitl(p) {
	return Boolean(p && p.run && p.run.phase !== "closed" && p.ask && p.ask.hitl && p.ask.hitl.type && p.ask.hitl.type !== "blocked" && !p.ask.recorded);
}
function openCockpitTab(sidebarRight, section, explicitSessionId) {
	if (!sidebarRight || typeof sidebarRight.openTab !== "function") return false;
	var existingTabId = null;
	var mountedId = explicitSessionId || (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === "function" ? sidebarRight.mounted.getSnapshot() : null);
	if (mountedId && typeof sidebarRight.tabsIn === "function") {
		var hit = (sidebarRight.tabsIn(mountedId) || []).find(function(tab) {
			return tab && tab.kind === "bizsim-cockpit";
		});
		if (hit && hit.id) existingTabId = hit.id;
	} else if (sidebarRight.openTabs && typeof sidebarRight.openTabs.getSnapshot === "function") {
		var row = (sidebarRight.openTabs.getSnapshot() || []).find(function(tab) {
			return tab && tab.kind === "bizsim-cockpit" && (!mountedId || tab.sessionId === mountedId);
		});
		if (row && row.tabId) existingTabId = row.tabId;
	}
	if (existingTabId && typeof sidebarRight.focus === "function") sidebarRight.focus(existingTabId);
	sidebarRight.openTab(KIND, { params: { section: section || "brief" } });
	return true;
}
function localeOf(props) {
	var value = props && props.locale;
	return typeof value === "function" ? value() : value || "zh";
}
function relativeTime(iso, locale, now) {
	var time = Date.parse(iso);
	if (!isFinite(time)) return null;
	if (typeof Intl === "undefined" || typeof Intl.RelativeTimeFormat !== "function") return null;
	var diff = time - (typeof now === "number" ? now : Date.now());
	var abs = Math.abs(diff);
	var formatter = new Intl.RelativeTimeFormat(locale || "zh", { numeric: "auto" });
	if (abs < 45e3) return formatter.format(0, "second");
	var minutes = Math.round(diff / 6e4);
	if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
	var hours = Math.round(minutes / 60);
	if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
	var days = Math.round(hours / 24);
	if (Math.abs(days) < 30) return formatter.format(days, "day");
	var months = Math.round(days / 30);
	if (Math.abs(months) < 12) return formatter.format(months, "month");
	return formatter.format(Math.round(months / 12), "year");
}
var DEFAULT_HITL_OPTIONS = {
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
function allowedHitlOptions(hitl) {
	if (!hitl || !hitl.type || hitl.type === "blocked") return [];
	if (typeof hitl.options === "string" && hitl.options.trim() !== "") {
		var parsed = hitl.options.match(/[^|\s]+/g) || [];
		if (parsed.length > 0) return parsed;
	}
	return (DEFAULT_HITL_OPTIONS[hitl.type] || []).slice();
}
function optionEntryForProtocol(opt, matched) {
	if (matched && typeof matched === "object") return {
		label: text(matched.label, opt),
		protocol_option: opt,
		consequence: text(matched.consequence, "")
	};
	return {
		label: opt,
		labelKey: "hitl.option." + opt,
		protocol_option: opt,
		consequenceKey: "hitl.consequence." + opt
	};
}
function nextStepLabel(t, p) {
	var hitl = p && p.ask && p.ask.hitl;
	if (!hitl || !hitl.type) return tr(t, "brief.noHuman");
	if (hitl.type === "blocked") return tr(t, "hitl.blocked") + (hitl.reason ? " — " + hitl.reason : "");
	return trParams(t, "brief.hitl", { type: tr(t, "hitl." + hitl.type, hitl.type) });
}
function askOptions(ask, expanded, limit) {
	var options = ask && Array.isArray(ask.options) ? ask.options : [];
	var recommended = ask && ask.recommended ? String(ask.recommended) : null;
	var recorded = ask && ask.recorded && ask.recorded.option ? String(ask.recorded.option) : null;
	var max = typeof limit === "number" ? limit : 3;
	var visible = expanded ? options : options.slice(0, max);
	var anyMatched = Boolean(recorded) && options.some(function(item) {
		var lbl = text(item && item.label, "");
		var proto = text(item && item.protocol_option, "");
		return recorded === lbl || recorded === proto;
	});
	return {
		total: options.length,
		expanded: !!expanded,
		hidden: Math.max(0, options.length - visible.length),
		recommended,
		recorded,
		recordedEntry: recorded && ask && ask.recorded ? ask.recorded : null,
		unmatchedRecorded: Boolean(recorded && !anyMatched),
		items: visible.map(function(item, index) {
			var label = text(item && item.label, "");
			var protocol = text(item && item.protocol_option, "");
			return {
				index: index + 1,
				label,
				labelKey: item && item.labelKey ? String(item.labelKey) : "",
				consequence: text(item && item.consequence, ""),
				consequenceKey: item && item.consequenceKey ? String(item.consequenceKey) : "",
				protocol,
				recommended: !!recommended && (recommended === label || recommended === protocol),
				recorded: !!recorded && (recorded === label || recorded === protocol)
			};
		})
	};
}
function askWithRecorded(b, p) {
	var base = b && b.ask || {};
	var ask = Object.assign({}, base);
	var pAsk = p && p.ask ? p.ask : null;
	if (!ask.recorded && pAsk && pAsk.recorded) ask.recorded = pAsk.recorded;
	if (!ask.hitl && pAsk && pAsk.hitl) ask.hitl = pAsk.hitl;
	if (!ask.question && pAsk && pAsk.question) ask.question = pAsk.question;
	var hitl = ask.hitl;
	if (hitl && hitl.type && hitl.type !== "blocked" && !ask.recorded) {
		var allowed = allowedHitlOptions(hitl);
		if (allowed.length > 0) {
			var authored = Array.isArray(ask.options) ? ask.options : [];
			if (hitl.type === "candidate_disposition") {
				ask.options = allowed.map(function(opt) {
					return optionEntryForProtocol(opt, authored.find(function(item) {
						return item && item.protocol_option === opt;
					}));
				});
				ask.recommended = null;
			} else {
				var allowedSet = {};
				allowed.forEach(function(opt) {
					allowedSet[opt] = true;
				});
				var kept = authored.filter(function(item) {
					return item && item.protocol_option && allowedSet[item.protocol_option];
				});
				allowed.forEach(function(opt) {
					if (!kept.some(function(item) {
						return item && item.protocol_option === opt;
					})) kept.push(optionEntryForProtocol(opt, null));
				});
				ask.options = kept;
				if (ask.recommended) {
					var rec = String(ask.recommended);
					if (!kept.some(function(item) {
						return item && (item.label === rec || item.protocol_option === rec);
					})) ask.recommended = null;
				}
			}
		}
	}
	return ask;
}
function confidenceDisplay(raw) {
	if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
	if (raw > 0 && raw < 1) {
		var pct = Math.round(raw * 100) + "%";
		return {
			text: pct,
			spaced: pct,
			level: raw >= .75 ? "high" : raw >= .4 ? "medium" : "low"
		};
	}
	return {
		text: raw + "/5",
		spaced: raw + " / 5",
		level: raw >= 4 ? "high" : raw >= 2 ? "medium" : "low"
	};
}
function pickDirectoryFromHost(ctx) {
	var desktopPicker = typeof globalThis !== "undefined" ? globalThis.__DSH_DIRECTORY_PICKER__ : null;
	if (desktopPicker && typeof desktopPicker.pick === "function") try {
		return Promise.resolve(desktopPicker.pick());
	} catch (e) {
		return Promise.reject(e);
	}
	var uiWorkspace = ctx && (typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace);
	if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== "function") return Promise.reject(Object.assign(/* @__PURE__ */ new Error("directory picker is unavailable"), { code: "no-picker" }));
	var pickedPromise;
	try {
		pickedPromise = Promise.resolve(uiWorkspace.pickDirectory());
	} catch (syncErr) {
		pickedPromise = Promise.reject(syncErr);
	}
	return pickedPromise.catch(function(err) {
		var msg = err && err.message ? String(err.message) : String(err || "");
		if (err && err.code === "directory-picker/unavailable" || /directory-picker\/unavailable|needs the native capability|serves\s+"browse"/i.test(msg)) throw Object.assign(new Error(msg || "directory picker is unavailable"), { code: "no-picker" });
		throw err;
	});
}
function projectionState(view) {
	if (!view) return { kind: "empty" };
	var failure = view.failure || null;
	var code = failure && failure.code ? failure.code : null;
	if (code === "no-run") return { kind: "no-case" };
	if (code === "run-set-as-workspace") return {
		kind: "run-set",
		workspace: failure.workspace || null
	};
	if (view.data && view.data.code === "no-run") return { kind: "no-case" };
	if (view.data) return {
		kind: "ready",
		data: view.data
	};
	if (view.loading) return { kind: "loading" };
	return { kind: "error" };
}
function RunSetState(props) {
	var renderPath = function(value) {
		return hasDshPrimitives() ? React.createElement(DshPathLabel, {
			path: value,
			className: "bsim-path"
		}) : React.createElement("code", { className: "bsim-path" }, value);
	};
	return React.createElement(StateBox, null, React.createElement("div", null, tr(props.t, "brief.runSet")), React.createElement("div", null, tr(props.t, "brief.runSetHint"), props.runSet ? renderPath(props.runSet) : null, props.workspace ? renderPath(props.workspace) : null));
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
function BizSimMark(props) {
	var size = props && props.size ? props.size : 24;
	return React.createElement("svg", {
		width: size,
		height: size,
		className: props && props.className ? props.className : void 0,
		viewBox: "0 0 24 24",
		fill: "none",
		xmlns: "http://www.w3.org/2000/svg",
		"aria-hidden": "true",
		focusable: "false"
	}, React.createElement("circle", {
		cx: 12,
		cy: 12,
		r: 8.5,
		stroke: "currentColor",
		strokeWidth: 1.6,
		opacity: .9
	}), React.createElement("path", {
		d: "M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z",
		fill: "currentColor"
	}), React.createElement("circle", {
		cx: 12,
		cy: 12,
		r: 1.1,
		fill: "currentColor"
	}));
}
function BizSimName() {
	return React.createElement("span", { style: {
		fontWeight: 600,
		letterSpacing: "0.01em"
	} }, "BizSim");
}
/**
* Blank-session Hero occupant: renders the BizSim mark and bilingual
* headline/badge while CSS anchored on `[data-slot="conversation.hero.brand.mark"]`
* hides DSH's adjacent default headline without modifying `vendor/dsh`.
*/
function BizSimHeroMark(props) {
	var t = props && props.t;
	var size = props && props.size ? props.size : 34;
	var trackedLead = useHeroLeadActive();
	useViewHeroSync(React, props && props.sessions, subscribeViewSessions);
	var showSubtitle = true;
	if (props && props.showSubtitle !== void 0) showSubtitle = Boolean(props.showSubtitle);
	else if (isActiveReadonlyHeroViewer(props, isViewSession)) showSubtitle = false;
	else if (props && typeof props.preset === "string" && props.preset) showSubtitle = props.preset === "lead";
	else if (props && props.trackPreset) showSubtitle = trackedLead === true;
	return React.createElement("span", {
		"data-bizsim-hero-mark": "",
		style: { display: "contents" }
	}, React.createElement("span", { className: "bsim-hero-brand-stack" }, React.createElement("span", { className: "bsim-hero-brand-row" }, React.createElement("span", { className: "bsim-hero-brand-icon" }, React.createElement(BizSimMark, { size })), React.createElement("span", { className: "bsim-hero-brand-title-group" }, React.createElement("span", null, tr(t, "hero.headline")), React.createElement("span", { className: "bsim-hero-brand-badge" }, tr(t, "hero.badge")))), showSubtitle ? React.createElement("span", { className: "bsim-hero-brand-subtitle" }, tr(t, "hero.subtitle")) : null));
}
var DEFAULT_WORKSPACE_FALLBACK = "default-bsim-workspace";
var cachedDefaultWorkspaceName = null;
var defaultWorkspaceNameRequest = null;
var defaultWorkspaceNameGen = 0;
function resetDefaultWorkspaceName() {
	defaultWorkspaceNameGen += 1;
	cachedDefaultWorkspaceName = null;
	defaultWorkspaceNameRequest = null;
}
function useDefaultWorkspaceName(enabled) {
	var state = React.useState(cachedDefaultWorkspaceName || DEFAULT_WORKSPACE_FALLBACK);
	var name = state[0];
	var setName = state[1];
	React.useEffect(function() {
		if (!enabled || cachedDefaultWorkspaceName || typeof fetch !== "function") return void 0;
		var alive = true;
		var gen = defaultWorkspaceNameGen;
		if (!defaultWorkspaceNameRequest) defaultWorkspaceNameRequest = fetch("bizsim/workspace", { cache: "no-store" }).then(function(response) {
			if (!response || !response.ok) return null;
			return response.json();
		}).then(function(data) {
			var resolved = data && typeof data.defaultWorkspaceName === "string" && data.defaultWorkspaceName.trim() !== "" ? data.defaultWorkspaceName.trim() : null;
			if (gen !== defaultWorkspaceNameGen) return null;
			if (resolved) {
				cachedDefaultWorkspaceName = resolved;
				return resolved;
			}
			defaultWorkspaceNameRequest = null;
			return null;
		}).catch(function() {
			if (gen === defaultWorkspaceNameGen) defaultWorkspaceNameRequest = null;
			return null;
		});
		defaultWorkspaceNameRequest.then(function(resolved) {
			if (alive && gen === defaultWorkspaceNameGen && resolved) setName(resolved);
		});
		return function() {
			alive = false;
		};
	}, [enabled]);
	return cachedDefaultWorkspaceName || name;
}

//#endregion
//#region packages/bizsim-pack/src/client/settings-sync.mjs
var CROSS_TAB_KEY_PREFIX = "bizsim:run-settings:";
var SETTINGS_FIELDS = [
	"pace",
	"evidence",
	"output"
];
function persistedFieldValue(persisted, field) {
	var previous = persisted ? persisted[field] : null;
	var previousText = persisted ? String(persisted[field + "_text"] || "").trim() : "";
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
	var next = {};
	for (var key in draft) if (Object.prototype.hasOwnProperty.call(draft, key)) next[key] = draft[key];
	for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
		var field = SETTINGS_FIELDS[i];
		if (next[field] !== "custom" || String(next[field + "_text"] || "").trim() !== "") continue;
		var restored = persistedFieldValue(persisted, field);
		next[field] = restored.value;
		next[field + "_text"] = restored.text;
	}
	return next;
}
function settingsLocalePatch(settings, locale) {
	if (!settings) return null;
	var rawLocale = typeof locale === "string" ? locale.trim() : "";
	var want = !rawLocale || /^zh(?:-|$)/i.test(rawLocale) ? "zh" : "en";
	if (settings.locale === want) return null;
	var next = {};
	for (var key in settings) if (Object.prototype.hasOwnProperty.call(settings, key)) next[key] = settings[key];
	next.locale = want;
	return next;
}
function hasPendingCustomDraft(current) {
	var s = current && current.settings;
	if (!s) return false;
	for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
		var f = SETTINGS_FIELDS[i];
		if (s[f] === "custom" && String(s[f + "_text"] || "").trim() === "") return true;
	}
	return false;
}
function notifyCrossTabSettings(workspace) {
	try {
		if (typeof window !== "undefined" && window.localStorage && typeof window.localStorage.setItem === "function") window.localStorage.setItem(CROSS_TAB_KEY_PREFIX + workspace, String(Date.now()));
	} catch (e) {}
}
function attachCrossTabSync(current, canSync, onRefresh) {
	if (current.unsubscribeSync || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
	var win = window;
	var doc = typeof document !== "undefined" ? document : null;
	var refresh = function() {
		if (canSync()) onRefresh();
	};
	var onStorage = function(event) {
		if (!event || event.key === CROSS_TAB_KEY_PREFIX + current.workspace) refresh();
	};
	var onVisible = function() {
		if (!doc || !doc.hidden) refresh();
	};
	win.addEventListener("focus", refresh);
	win.addEventListener("storage", onStorage);
	if (doc && typeof doc.addEventListener === "function") doc.addEventListener("visibilitychange", onVisible);
	current.unsubscribeSync = function() {
		if (typeof win.removeEventListener === "function") {
			win.removeEventListener("focus", refresh);
			win.removeEventListener("storage", onStorage);
		}
		if (doc && typeof doc.removeEventListener === "function") doc.removeEventListener("visibilitychange", onVisible);
		current.unsubscribeSync = null;
	};
}
function useSessionWorkspace(props) {
	var currentCwd = props && props.useSessions ? props.useSessions(function(state) {
		var session = state && state.byId && props.sessionId ? state.byId[props.sessionId] : void 0;
		return session ? session.cwd : void 0;
	}) : void 0;
	var state = React.useState(currentCwd || "");
	var workspace = state[0];
	var setWorkspace = state[1];
	React.useEffect(function() {
		setWorkspace(currentCwd || "");
	}, [currentCwd]);
	React.useEffect(function() {
		if (workspace || typeof fetch !== "function") return void 0;
		var alive = true;
		fetch("bizsim/workspace", { cache: "no-store" }).then(function(response) {
			return response.ok ? response.json() : null;
		}).then(function(data) {
			if (alive && data && data.workspace && data.exists) setWorkspace(data.workspace);
		}).catch(function() {});
		return function() {
			alive = false;
		};
	}, [workspace]);
	return workspace;
}
function useLocaleValue(getter, subscribe) {
	var state = React.useState(function() {
		try {
			return typeof getter === "function" ? getter() : "zh";
		} catch (error) {
			return "zh";
		}
	});
	var locale = state[0];
	var setActiveLocale = state[1];
	React.useEffect(function() {
		if (typeof subscribe !== "function") return void 0;
		var alive = true;
		var sync = function() {
			if (!alive) return;
			try {
				setActiveLocale(typeof getter === "function" ? getter() : "zh");
			} catch (error) {
				setActiveLocale("zh");
			}
		};
		sync();
		return subscribe(sync);
	}, [getter, subscribe]);
	return locale;
}

//#endregion
//#region packages/bizsim-pack/src/client/settings.mjs
var settingsCache = {};
var settingsGeneration = createGeneration();
function settingsEntry(workspace) {
	var key = normalizePath(workspace);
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
		writeChain: Promise.resolve(),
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
	var next = settingsSnapshot(current);
	current.listeners.slice().forEach(function(fn) {
		fn(next);
	});
}
function settingsFailure(response) {
	return response.json().catch(function() {
		return {};
	}).then(function(body) {
		var failure = new Error(body && body.error || "settings HTTP " + response.status);
		failure.status = response.status;
		failure.code = body && body.code || "settings-error";
		failure.field = body && body.field || null;
		throw failure;
	});
}
function clearReadRetry(current) {
	if (current && current.retryTimer) {
		clearTimeout(current.retryTimer);
		current.retryTimer = null;
	}
}
function scheduleReadRetry(current) {
	if (!current || current.retryTimer || current.retryCount >= 2 || current.listeners.length === 0) return;
	current.retryCount += 1;
	var generation = settingsGeneration.value;
	current.retryTimer = setTimeout(function() {
		current.retryTimer = null;
		if (generation === settingsGeneration.value && current.listeners.length > 0) loadSettings(current.workspace);
	}, 250 * current.retryCount);
	if (current.retryTimer && typeof current.retryTimer.unref === "function") current.retryTimer.unref();
}
function loadSettings(workspace) {
	var current = settingsEntry(workspace);
	if (!current) return Promise.resolve();
	if (typeof fetch !== "function") {
		current.loading = false;
		current.error = "fetch unavailable";
		notifySettings(current);
		return Promise.resolve();
	}
	var seq = current.loadSeq += 1;
	var writeSeq = current.writeSeq;
	var generation = settingsGeneration.value;
	clearReadRetry(current);
	current.loading = true;
	current.error = null;
	notifySettings(current);
	return fetch("bizsim/run-settings?workspace=" + encodeURIComponent(current.workspace), { cache: "no-store" }).then(function(response) {
		if (!response.ok) return settingsFailure(response);
		return response.json();
	}).then(function(data) {
		if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
		current.settings = data && data.settings ? data.settings : null;
		current.persisted = current.settings;
		current.loading = false;
		current.error = null;
		current.unavailable = data && !data.settings && data.code === "dsh-default-workspace" ? data.code : null;
		current.saved = false;
		current.saveError = null;
		current.failedDraft = null;
		current.failedPatch = null;
		current.retryCount = 0;
		clearReadRetry(current);
		notifySettings(current);
	}).catch(function(error) {
		if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
		current.loading = false;
		current.error = error.message;
		notifySettings(current);
		scheduleReadRetry(current);
	});
}
function saveSettings(workspace, next, patch) {
	var current = settingsEntry(workspace);
	if (!current) return Promise.resolve(null);
	if (typeof fetch !== "function") {
		current.saveError = "fetch unavailable";
		notifySettings(current);
		return Promise.resolve(null);
	}
	var seq = current.writeSeq += 1;
	var generation = settingsGeneration.value;
	current.settings = next;
	current.saving = true;
	current.saved = false;
	current.saveError = null;
	current.failedDraft = null;
	current.failedPatch = null;
	notifySettings(current);
	var request = function() {
		if (generation !== settingsGeneration.value) return null;
		var handleSaveError = function(error) {
			if (seq !== current.writeSeq || generation !== settingsGeneration.value) return null;
			current.saving = false;
			current.settings = current.persisted;
			current.failedDraft = next;
			current.failedPatch = patch || null;
			current.saveError = error.message;
			notifySettings(current);
			if (current.localeWanted && (!next || next.locale !== current.localeWanted)) scheduleLocaleRetry(current, current.localeWanted);
			return null;
		};
		var postSettings = function(payload) {
			if (generation !== settingsGeneration.value) return null;
			return fetch("bizsim/run-settings", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					workspace: current.workspace,
					settings: payload
				}),
				cache: "no-store"
			}).then(function(response) {
				if (!response.ok) return settingsFailure(response);
				return response.json();
			}).then(function(data) {
				if (generation !== settingsGeneration.value) return current.settings;
				var resolved = data && data.settings ? data.settings : null;
				if (resolved) current.persisted = resolved;
				if (seq !== current.writeSeq) return current.settings;
				current.settings = resolved || current.settings;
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
		return fetch("bizsim/run-settings?workspace=" + encodeURIComponent(current.workspace), { cache: "no-store" }).then(function(response) {
			if (!response.ok) return settingsFailure(response);
			return response.json();
		}).then(function(data) {
			var remote = data && data.settings ? data.settings : null;
			var base = remote ? settingsForSave(remote, remote) : next;
			return postSettings(settingsForSave(Object.assign({}, base || {}, patch), remote || current.persisted));
		}).catch(handleSaveError);
	};
	var pending = current.writeChain.then(request, request);
	current.writeChain = pending;
	return pending;
}
function revertSettingsField(workspace, field) {
	var current = settingsEntry(workspace);
	if (!current || !current.settings) return;
	var restored = persistedFieldValue(current.persisted, field);
	var next = Object.assign({}, current.settings, {});
	next[field] = restored.value;
	next[field + "_text"] = restored.text;
	updateSettings(workspace, next);
}
function revertPendingCustomDrafts(workspace) {
	var key = normalizePath(workspace);
	var current = key ? settingsCache[key] : null;
	if (!current || !current.settings || current.saving) return;
	var changed = false;
	var next = Object.assign({}, current.settings, {});
	for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
		var field = SETTINGS_FIELDS[i];
		if (next[field] !== "custom" || String(next[field + "_text"] || "").trim() !== "") continue;
		var restored = persistedFieldValue(current.persisted, field);
		next[field] = restored.value;
		next[field + "_text"] = restored.text;
		changed = true;
	}
	if (changed) updateSettings(workspace, next);
}
function saveSettingsDraft(workspace, draft, patch) {
	var current = settingsEntry(workspace);
	if (!current) return Promise.resolve(null);
	return saveSettings(workspace, settingsForSave(draft, current.persisted), patch || null);
}
function updateSettings(workspace, next) {
	var current = settingsEntry(workspace);
	if (!current) return;
	current.settings = next;
	current.saved = false;
	current.saveError = null;
	current.failedDraft = null;
	current.failedPatch = null;
	notifySettings(current);
}
function subscribeSettings(workspace, listener) {
	var current = settingsEntry(workspace);
	if (!current) return function() {};
	var active = true;
	var generation = settingsGeneration.value;
	current.listeners.push(listener);
	attachCrossTabSync(current, function() {
		return generation === settingsGeneration.value && current.listeners.length > 0 && !current.saving && !current.loading && !hasPendingCustomDraft(current);
	}, function() {
		loadSettings(current.workspace);
	});
	if (!current.started || current.error && !current.loading) {
		current.started = true;
		loadSettings(workspace).then(function() {
			if (!active || generation !== settingsGeneration.value || current.listeners.indexOf(listener) < 0) return;
			listener(settingsSnapshot(current));
		});
	} else listener(settingsSnapshot(current));
	return function() {
		active = false;
		current.listeners = current.listeners.filter(function(item) {
			return item !== listener;
		});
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
function useSettingsBlankView(loading, err) {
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
	var state = React.useState(useSettingsBlankView(Boolean(workspace), null));
	var view = state[0];
	var setView = state[1];
	React.useEffect(function() {
		if (!workspace) {
			setView(useSettingsBlankView(false, "no-workspace"));
			return;
		}
		setView(useSettingsBlankView(true, null));
		return subscribeSettings(workspace, function(next) {
			setView(next);
		});
	}, [workspace]);
	return view;
}
function clearLocaleRetry(current) {
	if (current && current.localeRetryTimer) {
		clearTimeout(current.localeRetryTimer);
		current.localeRetryTimer = null;
	}
}
function scheduleLocaleRetry(current, locale) {
	if (!current || current.localeRetryTimer || current.localeRetryCount >= 2 || current.listeners.length === 0) return;
	current.localeRetryCount += 1;
	var generation = settingsGeneration.value;
	current.localeRetryTimer = setTimeout(function() {
		current.localeRetryTimer = null;
		if (generation === settingsGeneration.value && current.localeWanted === locale && current.listeners.length > 0) syncSettingsLocale(current.workspace, locale);
	}, 500 * current.localeRetryCount);
	if (current.localeRetryTimer && typeof current.localeRetryTimer.unref === "function") current.localeRetryTimer.unref();
}
function syncSettingsLocale(workspace, locale) {
	var current = settingsEntry(workspace);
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
	var next = settingsLocalePatch(settingsForSave(current.persisted, current.persisted), locale);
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
	var syncGeneration = settingsGeneration.value;
	saveSettings(workspace, next, current.localeRetryCount === 0 ? { locale: next.locale } : null).then(function(saved) {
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
	var view = useSettings(workspace);
	React.useEffect(function() {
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
	Object.keys(settingsCache).forEach(function(key) {
		var cur = settingsCache[key];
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
//#region packages/bizsim-pack/src/client/surfaces/settings.mjs
var SETTINGS_PACE_VALUES = [
	"auto",
	"fast",
	"medium",
	"slow",
	"custom"
];
function settingsEntryLabel(t, view) {
	var base = tr(t, "settings.entry");
	if (!view) return base;
	if (view.unavailable) return base;
	if (view.error && view.error !== "no-workspace") return tr(t, "settings.entryUnread", base);
	if (!view.settings) return base;
	if (view.localeError) return tr(t, "settings.entryLocaleLost", base);
	if (view.saveError) return base;
	var persisted = view.persisted !== void 0 ? view.persisted : view.settings;
	if (!persisted) return base;
	var pace = persisted.pace;
	if (SETTINGS_PACE_VALUES.indexOf(pace) < 0) return base;
	if (pace === "custom" && String(persisted.pace_text || "").trim() === "") {
		var persistedPace = view.persisted && view.persisted.pace;
		var persistedText = view.persisted ? String(view.persisted.pace_text || "").trim() : "";
		pace = SETTINGS_PACE_VALUES.indexOf(persistedPace) >= 0 && !(persistedPace === "custom" && persistedText === "") ? persistedPace : "auto";
	}
	return fill(tr(t, "settings.entryWith"), {
		entry: base,
		pace: tr(t, "settings.pace." + pace)
	});
}
function heroPaceLabel(t, entry) {
	var base = tr(t, "settings.entry");
	if (entry && (entry.unavailable || entry.error === "no-workspace")) return base;
	if (entry && entry.error) return tr(t, "settings.entryUnread", base);
	if (entry && entry.localeError) return tr(t, "settings.entryLocaleLost", base);
	if (entry && entry.saveError) return base;
	var persisted = entry && entry.persisted !== void 0 ? entry.persisted : entry && entry.settings;
	var pace = persisted && persisted.pace;
	if (pace === "custom" && String(persisted.pace_text || "").trim() === "") pace = "auto";
	if (SETTINGS_PACE_VALUES.indexOf(pace) < 0) pace = "auto";
	return fill(tr(t, "intake.hero.pace"), { pace: tr(t, "settings.pace." + pace) });
}
function SettingsGroup(props) {
	var t = props.t;
	var field = props.field;
	var values = props.values;
	var current = props.settings[field] || "auto";
	var text = props.settings[field + "_text"] || "";
	var invalid = current === "custom" && String(text).trim() === "";
	var rows = values.map(function(value) {
		var active = current === value;
		var label = tr(t, "settings." + field + "." + value);
		var hint = field === "pace" ? tr(t, "settings.pace." + value + "Hint") : "";
		return React.createElement("button", {
			type: "button",
			role: "radio",
			"aria-checked": active,
			"data-field": field,
			"data-value": value,
			className: "bsim-choice" + (active ? " bsim-choice--active" : "") + (value === "custom" && active ? " bsim-choice--wide" : ""),
			key: value,
			onClick: function() {
				props.change(field, value);
			}
		}, React.createElement("span", { className: "bsim-choice-body" }, React.createElement("span", { className: "bsim-choice-label" }, label), hint ? React.createElement("span", { className: "bsim-choice-hint" }, hint) : null), active ? React.createElement("span", {
			className: "bsim-choice-check",
			"aria-hidden": "true"
		}, "✓") : null);
	});
	var customInputValue = function(event) {
		return event && event.target && typeof event.target.value === "string" ? event.target.value : text;
	};
	var custom = current === "custom" ? React.createElement(DshInput, {
		type: "text",
		value: text,
		"aria-invalid": invalid,
		placeholder: tr(t, "settings.customPlaceholder"),
		onChange: function(event) {
			props.change(field + "_text", event.target.value, true);
		},
		onKeyDown: function(event) {
			var rawVal = customInputValue(event);
			if (event && event.key === "Enter" && String(rawVal || "").trim() !== "") {
				if (typeof event.preventDefault === "function") event.preventDefault();
				props.save(rawVal);
			}
		},
		onBlur: function(event) {
			var rawVal = customInputValue(event);
			if (String(rawVal || "").trim() !== "") props.save(rawVal);
			else if (typeof props.revert === "function") props.revert(field);
		}
	}) : null;
	var problem = invalid ? React.createElement("span", { className: "bsim-state bsim-state--error" }, tr(t, "settings.customRequired")) : null;
	return React.createElement("div", {
		className: "bsim-field",
		key: field
	}, React.createElement("span", { className: "bsim-field-title" }, tr(t, "settings." + field)), React.createElement("div", {
		className: "bsim-choice-grid",
		role: "radiogroup",
		"aria-label": tr(t, "settings." + field)
	}, rows), custom, problem);
}
function SettingsTab(props) {
	var t = props.t;
	var workspace = useSessionWorkspace(props);
	var view = useRunSettings(workspace, useLocaleValue(props.locale, props.localeSubscribe));
	var settings = view.settings;
	React.useEffect(function() {
		return function() {
			if (workspace) revertPendingCustomDrafts(workspace);
		};
	}, [workspace]);
	var save = function(next, patch) {
		saveSettingsDraft(workspace, next, patch);
	};
	var revert = function(field) {
		revertSettingsField(workspace, field);
	};
	var change = function(field, value, defer) {
		var next = Object.assign({}, settings || {}, {});
		var baseField = field.replace(/_text$/, "");
		next[field] = value;
		if (!defer && value !== "custom") next[baseField + "_text"] = "";
		updateSettings(workspace, next);
		if (defer) return;
		if (value === "custom") return;
		var patch = {};
		patch[baseField] = value;
		patch[baseField + "_text"] = "";
		save(next, patch);
	};
	var switchState = React.useState({
		busy: false,
		error: null
	});
	var switching = switchState[0];
	var setSwitching = switchState[1];
	var canSwitchDefault = view.unavailable === "dsh-default-workspace" && typeof props.onUseDefaultWorkspace === "function";
	var defaultWsName = useDefaultWorkspaceName(canSwitchDefault);
	var switchToDefault = function() {
		if (switching.busy || typeof props.onUseDefaultWorkspace !== "function") return;
		setSwitching({
			busy: true,
			error: null
		});
		Promise.resolve().then(function() {
			return props.onUseDefaultWorkspace();
		}).then(function() {
			setSwitching({
				busy: false,
				error: null
			});
		}).catch(function(error) {
			setSwitching({
				busy: false,
				error: error && error.message ? error.message : String(error)
			});
		});
	};
	var body = null;
	if (!workspace || view.unavailable) body = React.createElement("div", null, React.createElement("p", { className: "bsim-note" }, tr(t, "settings.noWorkspace")), view.unavailable === "dsh-default-workspace" ? React.createElement("p", { className: "bsim-note" }, tr(t, "settings.dshDefaultWorkspace")) : null, canSwitchDefault ? React.createElement("div", { style: { marginTop: 8 } }, React.createElement(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		disabled: switching.busy,
		onClick: switchToDefault
	}, switching.busy ? tr(t, "settings.switchingWorkspace") : fill(tr(t, "settings.useDefaultBsimWorkspace"), { name: defaultWsName }))) : null, switching.error ? React.createElement("p", { className: "bsim-state bsim-state--error" }, tr(t, "settings.switchFailed") + ": " + switching.error) : null);
	else if (view.loading && !settings) body = React.createElement("p", { className: "bsim-note" }, tr(t, "common.loading"));
	else if (view.error) body = React.createElement("div", {
		className: "bsim-state bsim-state--error",
		style: {
			display: "flex",
			alignItems: "center",
			gap: 8,
			flexWrap: "wrap"
		}
	}, React.createElement("span", null, tr(t, "settings.error")), React.createElement(DshButton, {
		type: "button",
		variant: "ghost",
		size: "sm",
		onClick: function() {
			loadSettings(workspace);
		}
	}, tr(t, "settings.retry")));
	else if (!settings) body = React.createElement("p", { className: "bsim-state bsim-state--error" }, tr(t, "settings.entryUnread", tr(t, "settings.entry")));
	else {
		var saveGroup = function(field, customText) {
			var next = customText !== void 0 ? Object.assign({}, settings, (function() {
				var o = {};
				o[field] = "custom";
				o[field + "_text"] = customText;
				return o;
			})()) : settings;
			var patch = {};
			patch[field] = customText !== void 0 ? "custom" : settings[field];
			patch[field + "_text"] = customText !== void 0 ? customText : settings[field + "_text"] || "";
			save(next, patch);
		};
		var SETTING_GROUPS = [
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
		];
		body = React.createElement("div", { className: "bsim-form" }, SETTING_GROUPS.map(function(group) {
			return React.createElement(SettingsGroup, {
				key: group.field,
				t,
				field: group.field,
				values: group.values,
				settings,
				change,
				revert,
				save: function(customText) {
					saveGroup(group.field, customText);
				}
			});
		}), view.saveError ? React.createElement("div", {
			className: "bsim-state bsim-state--error",
			style: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				flexWrap: "wrap"
			}
		}, React.createElement("span", null, tr(t, "settings.saveFailed")), React.createElement(DshButton, {
			type: "button",
			variant: "ghost",
			size: "sm",
			onClick: function() {
				save(view.failedDraft || settings, view.failedPatch || null);
			}
		}, tr(t, "settings.retry"))) : React.createElement("p", { className: "bsim-note" }, view.saving ? tr(t, "settings.saving") : view.saved ? tr(t, "settings.saved") : ""), React.createElement("p", { className: "bsim-note" }, tr(t, "settings.note")));
	}
	var localeProblem = view.localeError ? React.createElement("p", { className: "bsim-state bsim-state--error" }, tr(t, "settings.localeUnrecorded")) : null;
	var content = React.createElement("div", null, React.createElement("p", { className: "bsim-note" }, tr(t, "settings.subtitle")), localeProblem, body);
	if (props.embedded) return React.createElement("div", { className: "bsim-embedded" }, content);
	return React.createElement(CockpitShell, {
		kind: "cockpit",
		header: React.createElement(SurfaceHeader, {
			t,
			title: tr(t, "settings.title"),
			locale: props.locale
		}),
		children: content
	});
}
function SettingsEntry(props) {
	var workspace = useSessionWorkspace(props);
	var view = useRunSettings(workspace, useLocaleValue(props.locale, props.localeSubscribe));
	var boundProjection = usePassiveProjection(props.sessionId);
	var hasBoundCase = Boolean(boundProjection && !boundProjection.noCase && boundProjection.data && boundProjection.data.run && !boundProjection.data.error);
	var hookBlank = typeof props.useSessions === "function" ? props.useSessions(function(state) {
		var s = state && state.byId && props.sessionId ? state.byId[props.sessionId] : null;
		return Boolean(s && s.blank === true);
	}) : false;
	var menuState = React.useState(false);
	var openMenu = menuState[0];
	var setOpenMenu = menuState[1];
	var alignState = React.useState(false);
	var alignMenuEnd = alignState[0];
	var setAlignMenuEnd = alignState[1];
	var containerRef = React.useRef(null);
	var triggerRef = React.useRef(null);
	usePopoverDismiss(openMenu, function() {
		setOpenMenu(false);
	}, containerRef, triggerRef);
	var shouldFlipMenuEnd = function() {
		if (!containerRef.current || typeof containerRef.current.getBoundingClientRect !== "function") return false;
		var rect = containerRef.current.getBoundingClientRect();
		var vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0;
		if (!rect || vw <= 0) return false;
		var menuEl = typeof containerRef.current.querySelector === "function" ? containerRef.current.querySelector(".bsim-pace-menu") : null;
		var menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === "function" ? menuEl.getBoundingClientRect().width : 0) || 160;
		return rect.left + menuWidth > vw - 8 && rect.right - menuWidth >= 8;
	};
	React.useEffect(function() {
		if (!openMenu) return;
		setAlignMenuEnd(shouldFlipMenuEnd());
	}, [openMenu]);
	if (props.session && props.session.blank === true || hookBlank || hasBoundCase) return null;
	var choosePace = function(pace) {
		setOpenMenu(false);
		if (!workspace || view && view.unavailable) {
			if (typeof props.open === "function") props.open();
			return;
		}
		var loaded = view && (view.persisted || view.settings);
		var patch = {
			pace,
			pace_text: ""
		};
		var next = loaded ? Object.assign({}, loaded, patch) : patch;
		if (loaded) updateSettings(workspace, next);
		saveSettingsDraft(workspace, next, loaded ? patch : null);
	};
	return React.createElement("span", {
		className: "bsim-entry-split",
		ref: containerRef
	}, React.createElement(DshButton, {
		type: "button",
		variant: "ghost",
		size: "sm",
		title: props.title,
		onClick: props.open
	}, settingsEntryLabel(props.t, view)), React.createElement(DshButton, {
		type: "button",
		variant: "ghost",
		size: "sm",
		buttonRef: triggerRef,
		className: "bsim-pace-toggle",
		"aria-label": tr(props.t, "settings.pace"),
		"aria-haspopup": "menu",
		"aria-expanded": openMenu,
		onClick: function() {
			if (!openMenu) setAlignMenuEnd(shouldFlipMenuEnd());
			setOpenMenu(!openMenu);
		}
	}, "▾"), openMenu ? React.createElement(DshMenuSurface, { className: "bsim-pace-menu" + (alignMenuEnd ? " bsim-pace-menu--end" : "") }, [
		"auto",
		"fast",
		"medium",
		"slow"
	].map(function(pace) {
		var active = view && view.settings && view.settings.pace === pace;
		return React.createElement(DshButton, {
			key: pace,
			type: "button",
			variant: "ghost",
			size: "sm",
			className: active ? "bsim-pace-item--active" : void 0,
			onClick: function() {
				choosePace(pace);
			}
		}, tr(props.t, "settings.pace." + pace));
	}), React.createElement(DshButton, {
		key: "full",
		type: "button",
		variant: "ghost",
		size: "sm",
		onClick: function() {
			setOpenMenu(false);
			if (typeof props.open === "function") props.open();
		}
	}, tr(props.t, "settings.title"))) : null);
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/quickstart.mjs
var dismissedBySession = {};
function resetQuickstartState() {
	dismissedBySession = {};
	resetIntakeState();
}
function setOptionalRemote(remote) {
	setOptionalRemote$1(remote);
}
onStoreReset(resetQuickstartState);
function attachmentName(att) {
	if (!att || typeof att !== "object") return "";
	if (att.file && typeof att.file.name === "string") return att.file.name;
	return att.name || att.filename || att.fileName || att.path || "";
}
var EXCEL_FILE_RE = /\.(xlsx|xls|xlsm|xlsb|csv)$/i;
var NARRATIVE_PLAN_RE = /\.(pdf|pptx|docx|md|markdown|txt)$/i;
var RESUME_CASE_DRAFT_RE = /runs[/\\](?![._])[^/\\\s)\uFF09]+/i;
function hasExcelAttachment(attachments, draft, inboxReady) {
	if (inboxReady) return false;
	if (Array.isArray(attachments) && attachments.length > 0) {
		if (!attachments.some(function(att) {
			return EXCEL_FILE_RE.test(String(attachmentName(att)));
		})) return false;
		return !attachments.some(function(att) {
			return NARRATIVE_PLAN_RE.test(String(attachmentName(att)));
		});
	}
	return /\b[^\s]+\.(xlsx|xls)\b/i.test(String(draft || "")) && !/\b[^\s]+\.(pdf|pptx|docx|md|markdown|txt)\b/i.test(String(draft || ""));
}
function hasAnyAttachment(input, resolvedAttachments, hookAttCount) {
	if (Array.isArray(resolvedAttachments) && resolvedAttachments.length > 0) return true;
	if (input && Array.isArray(input.attachments) && input.attachments.length > 0) return true;
	if (input && Array.isArray(input.attachmentIds) && input.attachmentIds.length > 0) return true;
	return typeof hookAttCount === "number" && hookAttCount > 0;
}
function triggerWorkspaceSwitch(sid, onUseDefaultWorkspace) {
	if (typeof onUseDefaultWorkspace !== "function") return;
	try {
		Promise.resolve(onUseDefaultWorkspace()).then(function() {
			clearIntakeState(sid);
		}).catch(function(err) {
			setIntakeError(sid, "workspace-switch", err && err.message ? err.message : String(err));
		});
	} catch (err) {
		setIntakeError(sid, "workspace-switch", err && err.message ? err.message : String(err));
	}
}
function switchWorkspaceLabel(t, defaultWsName) {
	if (!defaultWsName || defaultWsName === "default-bsim-workspace") return tr(t, "intake.switchWorkspace");
	return fill(tr(t, "intake.switchWorkspaceNamed"), { name: defaultWsName });
}
function renderCueBanner(props) {
	var t = props.t;
	var intake = props.intake;
	var sid = props.sid;
	var isDefaultWs = props.isDefaultWs;
	var defaultWsName = props.defaultWsName;
	if (intake && (intake.status === "picking" || intake.status === "importing")) return React.createElement("div", { className: "bsim-intake-cue" }, React.createElement("span", null, tr(t, intake.status === "picking" ? "cases.picking" : "intake.importing")));
	if (intake && intake.status === "error") {
		var errKey = intakeErrorKey(intake.errorCode);
		var msg = errKey === "intake.err.generic" ? fill(tr(t, errKey), { detail: intake.errorMessage || "" }) : tr(t, errKey);
		var showSwitch = (intake.errorCode === "dsh-default-workspace" || isDefaultWs) && typeof props.onUseDefaultWorkspace === "function";
		return React.createElement("div", { className: "bsim-intake-cue bsim-intake-cue--warn" }, React.createElement("span", null, msg), React.createElement("div", { className: "bsim-intake-actions" }, showSwitch ? React.createElement(DshButton, {
			variant: "primary",
			size: "sm",
			onClick: function() {
				triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace);
			}
		}, switchWorkspaceLabel(t, defaultWsName)) : null, React.createElement(DshButton, {
			variant: "ghost",
			size: "sm",
			onClick: function() {
				clearIntakeState(sid);
			}
		}, tr(t, "intake.importClear"))));
	}
	if (isDefaultWs && typeof props.onUseDefaultWorkspace === "function") return React.createElement("div", { className: "bsim-intake-cue bsim-intake-cue--warn" }, React.createElement("span", null, tr(t, "intake.cue.defaultWorkspace")), React.createElement(DshButton, {
		variant: "primary",
		size: "sm",
		onClick: function() {
			triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace);
		}
	}, switchWorkspaceLabel(t, defaultWsName)));
	if (intake && intake.status === "ready" && intake.result) {
		var res = intake.result;
		var sum = res.summary || {};
		var parts = [fill(tr(t, "intake.importReady"), {
			name: res.sourceName || "",
			converted: sum.converted || 0
		})];
		if (sum.scannedPdf > 0) parts.push(fill(tr(t, "intake.importScanned"), { count: sum.scannedPdf }));
		if (sum.skipped > 0) parts.push(fill(tr(t, "intake.importSkipped"), { count: sum.skipped }));
		return React.createElement("div", { className: "bsim-intake-cue bsim-intake-cue--ready" }, React.createElement("span", null, parts.join(" · ")), React.createElement(DshButton, {
			variant: "ghost",
			size: "sm",
			onClick: function() {
				clearIntakeState(sid);
			}
		}, tr(t, "intake.importClear")));
	}
	if (props.dismissed) return null;
	if (props.excelWarn) return React.createElement("div", { className: "bsim-intake-cue bsim-intake-cue--warn" }, React.createElement("span", null, tr(t, "intake.cue.excelWarn")));
	if (props.hasDoc && !props.hasDraft) return React.createElement("div", { className: "bsim-intake-cue bsim-intake-cue--ready" }, React.createElement("span", null, tr(t, "intake.cue.docReady")));
	if (props.hasDraft && !props.hasDoc) return React.createElement("div", { className: "bsim-intake-cue" }, React.createElement("span", null, tr(t, "intake.cue.ideaOnly")));
	return null;
}
function QuickstartDock(props) {
	var t = props.t || function(k) {
		return k;
	};
	var setTick = React.useState(0)[1];
	var sid = props.sessionId || props.session && (props.session.sessionId || props.session.id) || "";
	var hookSession = typeof props.useSessions === "function" ? props.useSessions(function(state) {
		return sid && state && state.byId ? state.byId[sid] : null;
	}) : null;
	var hookDraft = typeof props.useInput === "function" ? props.useInput(function(state) {
		return state ? state.draft : void 0;
	}) : void 0;
	var hookAttIds = typeof props.useInput === "function" ? props.useInput(function(state) {
		return state && Array.isArray(state.attachmentIds) ? state.attachmentIds : null;
	}) : null;
	var hookAttList = typeof props.useInput === "function" ? props.useInput(function(state) {
		return state && Array.isArray(state.attachments) ? state.attachments : null;
	}) : null;
	var hookPreset = typeof props.useProjection === "function" ? props.useProjection("agentPreset") : void 0;
	var hookWorkingDir = typeof props.useProjection === "function" ? props.useProjection("workingDirectory") : void 0;
	var cwd = hookSession && hookSession.cwd || props.session && props.session.cwd || props.cwd || "";
	var view = useProjection(cwdKey({
		sessionId: sid,
		cwd
	}, cwd));
	var intake = useIntakeState(sid);
	var isDefaultWs = isDshDefaultWorkspacePath(cwd);
	var defaultWsName = useDefaultWorkspaceName(isDefaultWs);
	React.useEffect(function() {
		var unsubPreset = subscribeHostDefaultPreset(function() {
			setTick(function(v) {
				return v + 1;
			});
		});
		var unsubView = subscribeViewSessions(function() {
			setTick(function(v) {
				return v + 1;
			});
		});
		return function() {
			unsubPreset();
			unsubView();
		};
	}, []);
	var hookComposerBlock = typeof props.useComposerBlock === "function" ? props.useComposerBlock(function(s) {
		return s;
	}) : void 0;
	var composerBlock = props.composerBlock !== void 0 ? props.composerBlock : hookComposerBlock;
	var allowIntake = canShowBlankIntake({
		sid,
		propSession: props.session,
		hookSession,
		hookWorkingDir,
		cwd,
		view,
		composerBlock,
		t
	});
	var preset = hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset || props.session && props.session.projectionValues && props.session.projectionValues.agentPreset || (typeof hookPreset === "string" && hookPreset ? hookPreset : void 0);
	var isLead = false;
	if (typeof preset === "string" && preset) isLead = preset === "lead";
	else {
		var remote = props.remote || (typeof props.resolveRemote === "function" ? props.resolveRemote() : null);
		isLead = (props.hostDefaultPreset !== void 0 ? props.hostDefaultPreset : readHostDefaultPreset(remote)) === "lead";
	}
	React.useEffect(function() {
		if (!allowIntake) return void 0;
		var heroKey = sid || "__hero__";
		setHeroLeadActive(heroKey, isLead);
		return function() {
			clearHeroLeadActive(heroKey);
		};
	}, [
		allowIntake,
		sid,
		isLead
	]);
	var dismissed = Boolean(sid && dismissedBySession[sid]);
	var draft = props.input && typeof props.input.draft === "string" ? props.input.draft : typeof hookDraft === "string" ? hookDraft : "";
	var resolvedAttachments = null;
	if (Array.isArray(hookAttIds) && hookAttIds.length > 0 && typeof props.resolveDraftAttachments === "function") resolvedAttachments = props.resolveDraftAttachments(hookAttIds);
	var effectiveAttachments = Array.isArray(resolvedAttachments) && resolvedAttachments.length > 0 ? resolvedAttachments : props.input && Array.isArray(props.input.attachments) ? props.input.attachments : hookAttList;
	var hookAttCount = Array.isArray(hookAttIds) ? hookAttIds.length : Array.isArray(hookAttList) ? hookAttList.length : 0;
	var hasDraft = String(draft).trim() !== "";
	var hasDoc = hasAnyAttachment(props.input, resolvedAttachments, hookAttCount) || Boolean(intake && intake.status === "ready");
	var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === "function");
	var showEmptyGuide = allowIntake && isLead && canDraft && !dismissed && !hasDraft && !hasDoc && !isDefaultWs;
	React.useEffect(function() {
		setQuickstartGuideActive(sid, showEmptyGuide);
		return function() {
			setQuickstartGuideActive(sid, false);
		};
	}, [sid, showEmptyGuide]);
	if (!allowIntake) return null;
	if (dismissed && !intake && !isDefaultWs) return null;
	var showNonLeadDefaultWsCue = Boolean(!isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === "function");
	var showNonLeadErrCue = Boolean(!isLead && intake && intake.status === "error");
	if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null;
	if (isLead && !canDraft) return null;
	var excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft, Boolean(intake && intake.status === "ready")) : false;
	var cueNode = renderCueBanner({
		t,
		intake,
		sid,
		dismissed: isLead ? dismissed : true,
		isDefaultWs,
		defaultWsName,
		onUseDefaultWorkspace: props.onUseDefaultWorkspace,
		excelWarn,
		hasDoc: isLead ? hasDoc : false,
		hasDraft: isLead ? hasDraft && !RESUME_CASE_DRAFT_RE.test(String(draft || "")) : false
	});
	if (!cueNode && !showEmptyGuide) return null;
	var isPicking = Boolean(intake && intake.status === "picking");
	var importBusy = Boolean(intake && (isPicking || intake.status === "importing"));
	var warnSubmit = function(err) {
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: quickstart sample submit failed", err);
	};
	var runSampleDemo = function() {
		props.inputActions.setDraft(tr(t, "intake.draft.sample"));
		if (!composerBlock && typeof props.inputActions.submit === "function") try {
			Promise.resolve(props.inputActions.submit()).catch(warnSubmit);
		} catch (err) {
			warnSubmit(err);
		}
	};
	return React.createElement("section", {
		className: showEmptyGuide ? "bsim-intake-strip" : "bsim-intake-strip bsim-intake-strip--cue-only",
		"aria-label": tr(t, "intake.title")
	}, cueNode, showEmptyGuide ? React.createElement("div", { className: "bsim-v7-head" }, React.createElement("span", { className: "bsim-v7-title" }, React.createElement(BizSimMark, { size: 14 }), React.createElement("span", null, tr(t, "intake.title"))), React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		"aria-label": tr(t, "quickstart.dismiss"),
		onClick: function() {
			if (sid) dismissedBySession[sid] = true;
			setTick(function(v) {
				return v + 1;
			});
		}
	}, dshIcon("IconCloseOutlineRegular", { size: 14 }) || tr(t, "quickstart.dismiss"))) : null, showEmptyGuide ? React.createElement("div", { className: "bsim-v7-cards" }, typeof props.onImportFolder === "function" ? React.createElement("button", {
		type: "button",
		className: "bsim-v7-card bsim-v7-card--primary",
		disabled: importBusy,
		onClick: function() {
			if (importBusy) return;
			props.onImportFolder({
				sessionId: sid,
				workspace: cwd,
				inputActions: props.inputActions
			});
		}
	}, React.createElement("span", { className: "bsim-v7-card-title" }, dshIcon("IconFolderOpenOutlineRegular", { size: 13 }) || null, tr(t, isPicking ? "cases.picking" : importBusy ? "intake.importing" : "intake.v7.uploadTitle")), React.createElement("span", { className: "bsim-v7-card-desc" }, tr(t, "intake.v7.uploadDesc"))) : null, React.createElement("button", {
		type: "button",
		className: "bsim-v7-card",
		onClick: function() {
			props.inputActions.setDraft(tr(t, "intake.draft.noDoc"));
		}
	}, React.createElement("span", { className: "bsim-v7-card-title" }, tr(t, "intake.v7.ideaTitle")), React.createElement("span", { className: "bsim-v7-card-desc" }, tr(t, "intake.v7.ideaDesc"))), React.createElement("button", {
		type: "button",
		className: "bsim-v7-card",
		onClick: runSampleDemo
	}, React.createElement("span", { className: "bsim-v7-card-title" }, tr(t, "intake.v7.demoTitle")), React.createElement("span", { className: "bsim-v7-card-desc" }, tr(t, "intake.v7.demoDesc")))) : null, showEmptyGuide ? React.createElement("div", { className: "bsim-intake-formats" }, tr(t, "intake.singleHint")) : null);
}
/** Right-aligned Hero header controls in `conversation.hero.options`. */
function HeroOptionsEntry(props) {
	var t = props && props.t || function(k) {
		return k;
	};
	var setTick = React.useState(0)[1];
	var sid = props && (props.sessionId || props.session && (props.session.sessionId || props.session.id)) || "";
	var hookSession = props && typeof props.useSessions === "function" ? props.useSessions(function(state) {
		return sid && state && state.byId ? state.byId[sid] : null;
	}) : null;
	var hookPreset = props && typeof props.useProjection === "function" ? props.useProjection("agentPreset") : void 0;
	var hookWorkingDir = props && typeof props.useProjection === "function" ? props.useProjection("workingDirectory") : void 0;
	var cwd = hookSession && hookSession.cwd || props && props.session && props.session.cwd || props && props.cwd || "";
	var view = useProjection(cwdKey({
		sessionId: sid,
		cwd
	}, cwd));
	var casesView = useCases(props && props.workspaces);
	var runView = useRunSettings(cwd, useLocaleValue(props && props.locale, props && props.localeSubscribe));
	React.useEffect(function() {
		var bumpTick = function() {
			setTick(function(v) {
				return v + 1;
			});
		};
		var unsubPreset = subscribeHostDefaultPreset(bumpTick);
		var unsubView = subscribeViewSessions(bumpTick);
		return function() {
			unsubPreset();
			unsubView();
		};
	}, []);
	if (!canShowBlankIntake({
		sid,
		propSession: props && props.session,
		hookSession,
		hookWorkingDir,
		cwd,
		view,
		t
	})) return null;
	var preset = hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset || props && props.session && props.session.projectionValues && props.session.projectionValues.agentPreset || (typeof hookPreset === "string" && hookPreset ? hookPreset : void 0);
	var remote = props && props.remote || (props && typeof props.resolveRemote === "function" ? props.resolveRemote() : null);
	if (!(typeof preset === "string" && preset ? preset === "lead" : readHostDefaultPreset(remote) === "lead")) return null;
	var casesCount = (casesView && casesView.view && Array.isArray(casesView.view.rows) ? casesView.view.rows : []).reduce(function(sum, g) {
		return sum + (Array.isArray(g && g.runs) ? g.runs.length : 0);
	}, 0);
	var paceText = heroPaceLabel(t, runView || settingsEntry(cwd) || null);
	return React.createElement("div", { className: "bsim-hero-options" }, casesCount > 0 && typeof props.onOpenCases === "function" ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: props.onOpenCases
	}, fill(tr(t, "intake.hero.casesLink"), { count: casesCount })) : null, typeof props.onOpenSettings === "function" ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: props.onOpenSettings
	}, paceText) : null);
}

//#endregion
//#region packages/bizsim-pack/src/client/enhancements.mjs
function BizSimCommandIcon(props) {
	var size = props && props.size ? props.size : 14;
	return React.createElement(BizSimMark, { size });
}
function warnOptional(scope, err) {
	if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: optional " + scope + " unavailable", err);
}
function getService(scope, name) {
	if (!scope) return null;
	return (typeof scope.get === "function" ? scope.get(name) : scope[name]) || null;
}
function sessionCwdOf(ctx, sessionId) {
	var list = ctx && ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.getSnapshot === "function" ? ctx.sessions.list.getSnapshot() : null;
	var rec = list && list.byId && sessionId ? list.byId[sessionId] : null;
	return rec ? rec.cwd : void 0;
}
function registerCommands(ctx, commandUi, t) {
	var regBizSim = commandUi.register({
		name: "bizsim",
		label: function() {
			return tr(t, "tab.title");
		},
		description: function() {
			return tr(t, "cmd.bizsimDesc");
		},
		icon: BizSimCommandIcon,
		available: function(session) {
			return Boolean(session && (session.sessionId || session.cwd));
		},
		ui: {
			kind: "popupSelect",
			options: function() {
				return Promise.resolve([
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
				]);
			},
			onSelect: function(option) {
				if (option && option.id === "cases") {
					var layout = getService(ctx, "layout");
					if (layout && typeof layout.selectPanel === "function") layout.selectPanel(CASES_ID);
					return;
				}
				var section = option && option.id ? option.id : "brief";
				openCockpitTab(ctx.sidebarRight, section);
			}
		}
	});
	var regPace = commandUi.register({
		name: "pace",
		label: function() {
			return tr(t, "settings.pace");
		},
		description: function() {
			return tr(t, "cmd.paceDesc");
		},
		icon: BizSimCommandIcon,
		available: function(session) {
			return Boolean(session && (session.cwd || sessionCwdOf(ctx, session.sessionId)));
		},
		ui: {
			kind: "popupSelect",
			options: function() {
				return Promise.resolve([
					"auto",
					"fast",
					"medium",
					"slow"
				].map(function(id) {
					return {
						id,
						label: tr(t, "settings.pace." + id)
					};
				}));
			},
			onSelect: function(option, session) {
				var sid = session && session.sessionId;
				var cwd = session && session.cwd || sessionCwdOf(ctx, sid);
				if (!cwd) throw new Error(tr(t, "settings.noWorkspace"));
				if (isDshDefaultWorkspacePath(cwd)) throw new Error(tr(t, "settings.dshDefaultWorkspace"));
				var rec = settingsEntry(cwd);
				var loaded = rec && (rec.persisted || rec.settings);
				var patch = {
					pace: option.id,
					pace_text: ""
				};
				var base = loaded ? Object.assign({}, loaded) : null;
				var next = base ? Object.assign(base, patch) : patch;
				if (base) updateSettings(cwd, next);
				return Promise.resolve(saveSettingsDraft(cwd, next, base ? patch : null)).then(function(saved) {
					if (!saved) {
						var latest = settingsEntry(cwd);
						throw new Error(latest && latest.saveError || tr(t, "settings.saveFailed", "save failed"));
					}
					return saved;
				});
			}
		}
	});
	return function() {
		if (typeof regBizSim === "function") regBizSim();
		if (typeof regPace === "function") regPace();
	};
}
function desiredWatchTargets(entry, dir) {
	var runPath = entry && entry.data && entry.data.run && typeof entry.data.run.path === "string" ? entry.data.run.path.trim() : "";
	if (!runPath) return dir ? [dir] : [];
	return [
		runPath,
		runPath + "/assessment",
		runPath + "/basis",
		runPath + "/scenarios",
		runPath + "/deliverables",
		runPath + "/panel"
	];
}
function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
	var wf = workspaceFiles || remote && remote.workspaceFiles;
	if (!remote || typeof remote.$stream !== "function" || !wf || typeof wf.changes !== "function") return;
	var streamsByKey = {};
	var openWatch = function(key, sid, targetPath) {
		var map = streamsByKey[key] || (streamsByKey[key] = {});
		if (map[targetPath]) return;
		try {
			var stream = remote.$stream({
				name: "bizsim:" + targetPath,
				open: function(lifetime) {
					return wf.changes(sid, targetPath, lifetime);
				},
				ended: function() {
					return /* @__PURE__ */ new Error("bizsim watch ended");
				}
			});
			map[targetPath] = stream;
			Promise.resolve().then(async function() {
				for await (var item of stream) {
					if (!streamsByKey[key] || streamsByKey[key][targetPath] !== stream) break;
					if (item && item.value && item.value.kind === "ready" && typeof item.accept === "function") item.accept();
					if (item && item.value && item.value.kind === "change") {
						refreshProjection(key);
						attach(key);
					}
				}
			}).catch(function(err) {
				warnOptional("workspaceFiles stream", err);
			});
		} catch (err) {
			warnOptional("workspaceFiles watch", err);
		}
	};
	var attach = function(key) {
		if (!key || !/^session:/.test(key)) return;
		var sid = key.slice(8);
		var dir = sessionCwdOf(ctx, sid) || sessionCwdOf(scope, sid);
		var targets = desiredWatchTargets(store[key], dir);
		var map = streamsByKey[key];
		if (map) Object.keys(map).forEach(function(existing) {
			if (targets.indexOf(existing) < 0) {
				var old = map[existing];
				delete map[existing];
				if (old && typeof old.dispose === "function") old.dispose();
			}
		});
		targets.forEach(function(targetPath) {
			openWatch(key, sid, targetPath);
		});
	};
	var detach = function(key) {
		var map = streamsByKey[key];
		if (!map) return;
		delete streamsByKey[key];
		Object.keys(map).forEach(function(p) {
			if (map[p] && typeof map[p].dispose === "function") map[p].dispose();
		});
	};
	Object.keys(store).forEach(function(key) {
		var current = store[key];
		if (current && (current.started || current.listeners.length > 0)) attach(key);
	});
	var unsubStore = onStoreSubscribe(function(key, active) {
		if (active) attach(key);
		else detach(key);
	});
	var unsubData = onStoreData(function(key) {
		var current = store[key];
		if (current && (current.started || current.listeners.length > 0)) attach(key);
	});
	return function() {
		unsubStore();
		unsubData();
		Object.keys(streamsByKey).forEach(detach);
	};
}
/**
* Headless locale sync so blank sessions persist interface locale to
* _run-settings.json even when SettingsEntry is hidden.
*/
function installHeadlessLocaleSync(ctx, localeId) {
	var activeUnsubs = {};
	var disposers = [];
	var readLocale = function() {
		try {
			return typeof localeId === "function" ? localeId() : "zh";
		} catch (e) {
			return "zh";
		}
	};
	var syncAll = function() {
		var nextLocale = readLocale();
		var seen = {};
		var addWs = function(ws) {
			if (typeof ws === "string" && ws && !isDshDefaultWorkspacePath(ws)) seen[ws] = true;
		};
		try {
			var sessSnap = ctx && ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.getSnapshot === "function" ? ctx.sessions.list.getSnapshot() : null;
			var byId = sessSnap && sessSnap.byId || {};
			Object.keys(byId).forEach(function(id) {
				addWs(byId[id] && byId[id].cwd);
			});
		} catch (err) {
			warnOptional("headless locale sessions", err);
		}
		try {
			var wsService = getService(ctx, "workspaces");
			var wsSnap = wsService && wsService.list && typeof wsService.list.getSnapshot === "function" ? wsService.list.getSnapshot() : null;
			(wsSnap && wsSnap.items || []).forEach(function(item) {
				addWs(item && item.path);
			});
		} catch (err) {
			warnOptional("headless locale workspaces", err);
		}
		Object.keys(activeUnsubs).forEach(function(ws) {
			if (!seen[ws]) {
				activeUnsubs[ws]();
				delete activeUnsubs[ws];
			}
		});
		Object.keys(seen).forEach(function(ws) {
			if (!activeUnsubs[ws]) activeUnsubs[ws] = subscribeSettings(ws, function(snap) {
				if (snap && !snap.loading) syncSettingsLocale(ws, readLocale());
			});
			syncSettingsLocale(ws, nextLocale);
		});
	};
	try {
		if (ctx && ctx.locale && typeof ctx.locale.subscribe === "function") disposers.push(ctx.locale.subscribe(syncAll));
	} catch (err) {
		warnOptional("headless locale subscribe", err);
	}
	return function() {
		disposers.forEach(function(fn) {
			if (typeof fn === "function") fn();
		});
		Object.keys(activeUnsubs).forEach(function(ws) {
			activeUnsubs[ws]();
		});
		activeUnsubs = {};
	};
}
/**
* Mount optional host capabilities (`commandUi`, `shortcuts`, `remote`) and UX
* v7 hero options cleanly under `ctx.inject` and `ctx.effect`.
*/
function mountEnhancements(ctx, t, opts) {
	var o = opts || {};
	if (ctx && ctx.slots && typeof ctx.slots.inject === "function" && typeof ctx.slots.register === "function" && typeof ctx.effect === "function") ctx.effect(function() {
		return ctx.slots.inject("conversation.hero.options", function() {
			return ctx.slots.register({
				name: "conversation.hero.options",
				id: "bizsim-hero-options",
				order: 10,
				locale: NS
			}, function(props) {
				return React.createElement(HeroOptionsEntry, Object.assign({}, props, {
					t,
					workspaces: o.workspaces || getService(ctx, "workspaces"),
					locale: o.localeId,
					localeSubscribe: o.localeSubscribe,
					resolveRemote: o.resolveRemote,
					onOpenCases: o.openCasesHub,
					onOpenSettings: function() {
						openCockpitTab(ctx.sidebarRight, "settings");
					}
				}));
			});
		});
	}, "bizsim: hero options");
	if (typeof ctx.on === "function") ctx.effect(function() {
		return ctx.on("connection/reset", function() {
			refreshAllProjections();
		});
	}, "bizsim: connection reset sync");
	if (typeof ctx.inject !== "function") return;
	try {
		ctx.inject(["commandUi"], function(scope) {
			var commandUi = getService(scope, "commandUi");
			if (!commandUi || typeof commandUi.register !== "function") return;
			scope.effect(function() {
				return registerCommands(ctx, commandUi, t);
			}, "bizsim: commands");
		});
	} catch (err) {
		warnOptional("commandUi", err);
	}
	try {
		ctx.inject(["shortcuts"], function(scope) {
			var shortcuts = getService(scope, "shortcuts");
			if (!shortcuts || typeof shortcuts.register !== "function") return;
			scope.effect(function() {
				return shortcuts.register({
					id: "bizsim.cockpit.open",
					label: function() {
						return tr(t, "tab.title");
					},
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
					resolve: function(input) {
						if (ctx.sidebarRight && typeof ctx.sidebarRight.commandTarget === "function" && typeof ctx.sidebarRight.openTabFromTarget === "function") {
							var target = ctx.sidebarRight.commandTarget(input && input.target);
							if (!target) return {
								status: "blocked",
								reason: tr(t, "brief.noWorkspace")
							};
							return {
								status: "handled",
								run: function() {
									ctx.sidebarRight.openTabFromTarget(KIND, target);
								}
							};
						}
						if (ctx.sidebarRight && ctx.sidebarRight.mounted && typeof ctx.sidebarRight.mounted.getSnapshot === "function" && !ctx.sidebarRight.mounted.getSnapshot()) return {
							status: "blocked",
							reason: tr(t, "brief.noWorkspace")
						};
						return {
							status: "handled",
							run: function() {
								openCockpitTab(ctx.sidebarRight, "brief");
							}
						};
					}
				});
			}, "bizsim: shortcut");
		});
	} catch (err) {
		warnOptional("shortcuts", err);
	}
	try {
		ctx.inject(["remote"], function(scope) {
			if (typeof ctx.on !== "function" && typeof scope.on === "function") scope.effect(function() {
				return scope.on("connection/reset", function() {
					refreshAllProjections();
				});
			}, "bizsim: remote connection reset");
		});
	} catch (err) {
		warnOptional("remote", err);
	}
	try {
		ctx.inject(["remote.agentPresets"], function(scope) {
			var agentPresets = getService(scope, "remote.agentPresets");
			if (agentPresets && typeof agentPresets.list === "function") scope.effect(function() {
				setOptionalRemote({ agentPresets });
				return function() {
					setOptionalRemote(null);
				};
			}, "bizsim: quickstart remote");
		});
	} catch (err) {
		warnOptional("remote.agentPresets", err);
	}
	try {
		ctx.inject(["remote", "remote.workspaceFiles"], function(scope) {
			var remote = getService(scope, "remote");
			var workspaceFiles = getService(scope, "remote.workspaceFiles");
			if (remote) scope.effect(function() {
				return watchWorkspaceFiles(ctx, scope, remote, workspaceFiles);
			}, "bizsim: remote workspaceFiles");
		});
	} catch (err) {
		warnOptional("remote.workspaceFiles", err);
	}
}

//#endregion
//#region packages/bizsim-pack/src/client/cases.mjs
function caseQuestion(t, question) {
	var q = typeof question === "string" ? question.trim() : "";
	if (!q || q === "(H0 pending)") return tr(t, "cases.pendingQuestion");
	return q;
}
function isEmptyDefaultBsimWorkspace(pathValue, row) {
	if (!row || row.error || row.legacyRun || !Array.isArray(row.runs) || row.runs.length > 0) return false;
	if (row.isDefaultWorkspace === true) return true;
	var parts = String(pathValue || "").replace(/\\/g, "/").replace(/\/+$/, "").split("/");
	return parts[parts.length - 1] === "default-bsim-workspace" && parts[parts.length - 2] === "deepseek-harness";
}
function joinCases(items, rows, paths) {
	var byPath = {};
	var posted = {};
	var i;
	for (i = 0; i < rows.length; i += 1) {
		var rowPath = normalizePath(rows[i] && rows[i].path);
		if (rowPath) byPath[rowPath] = rows[i];
	}
	for (i = 0; i < paths.length; i += 1) posted[paths[i]] = true;
	var cases = [];
	var notRun = 0;
	var caseWorkspaces = {};
	var seen = {};
	for (i = 0; i < items.length; i += 1) {
		var item = items[i];
		var path = normalizePath(item && item.path);
		if (!path || !posted[path] || seen[path]) continue;
		seen[path] = true;
		var row = byPath[path];
		if (!row) continue;
		if (!row.isWorkspace || !Array.isArray(row.runs)) {
			if (!isEmptyDefaultBsimWorkspace(path, row)) notRun += 1;
			continue;
		}
		if (row.runs.length > 0) caseWorkspaces[path] = true;
		for (var runIndex = 0; runIndex < row.runs.length; runIndex += 1) cases.push({
			workspace: item,
			row: row.runs[runIndex]
		});
	}
	cases.sort(function(left, right) {
		return String(right.row.updatedAt || "").localeCompare(String(left.row.updatedAt || ""));
	});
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
	if ((listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : []).indexOf(sessionId) >= 0) return false;
	var byId = sessionSnapshot && sessionSnapshot.byId;
	if (!byId) return false;
	var summary = byId[sessionId];
	return Boolean(summary && summary.blank === false && !summary.archived);
}
/**
* Shared liveness verdict for a case row: `'live' | 'stale' | 'unlinked'`.
* When DSH stores are loaded, dead/archived/blank linked IDs report `'stale'`
* rather than optimistically claiming the session is still attached.
*/
function sessionLivenessOf(row, sessionSnapshot, listed) {
	if (!row || row.session === "unlinked" || !row.sessionId) return "unlinked";
	if ((listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : []).indexOf(row.sessionId) >= 0) return "stale";
	if (!sessionSnapshot || !sessionSnapshot.byId) return row.session === "linked" ? "live" : "unlinked";
	var summary = sessionSnapshot.byId[row.sessionId];
	if (summary) return summary.blank !== true && !summary.archived ? "live" : "stale";
	return Array.isArray(sessionSnapshot.ids) || sessionSnapshot.phase === "ready" || Object.keys(sessionSnapshot.byId).length > 0 ? "stale" : row.session === "linked" ? "live" : "unlinked";
}
function unreadableRowHint(t, row) {
	var err = row && row.error ? String(row.error) : "";
	return /^decisions\/DECISIONS\.md:/i.test(err) ? tr(t, "cases.unreadableDecisionsHint") : tr(t, "cases.unreadableHint");
}
function rowNeedsHuman(row) {
	return Boolean(row && (row.pending || !isClosedCaseRow(row) && row.status === "human_review_needed"));
}
function groupCases(cases, currentCwd) {
	/** @type {{ needsYou: any[], active: any[], closed: any[], unreadable: any[] }} */
	var groups = {
		needsYou: [],
		active: [],
		closed: [],
		unreadable: []
	};
	var current = normalizePath(currentCwd);
	for (var index = 0; index < cases.length; index += 1) {
		var item = cases[index];
		if (item && item.row && item.row.error) groups.unreadable.push(item);
		else if (rowNeedsHuman(item.row)) groups.needsYou.push(item);
		else if (isClosedCaseRow(item.row)) groups.closed.push(item);
		else groups.active.push(item);
	}
	for (var key in groups) groups[key].sort(function(left, right) {
		var leftCurrent = normalizePath(left.row && left.row.path) === current ? 0 : 1;
		var rightCurrent = normalizePath(right.row && right.row.path) === current ? 0 : 1;
		if (leftCurrent !== rightCurrent) return leftCurrent - rightCurrent;
		return String(right.row && right.row.updatedAt || "").localeCompare(String(left.row && left.row.updatedAt || ""));
	});
	return groups;
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/actions.mjs
var openGeneration = 0;
var activeAutoOpenCleanups = [];
var pendingAutoOpenBySidebar = /* @__PURE__ */ new WeakMap();
onStoreReset(function() {
	openGeneration += 1;
	activeAutoOpenCleanups.splice(0).forEach(function(fn) {
		fn();
	});
});
function readHttpError(response) {
	return response.json().catch(function() {
		return null;
	}).then(function(body) {
		throw new Error(body && body.error ? body.error : "HTTP " + response.status);
	});
}
function liveLinkedSessionId(sessions, listed, options) {
	var linkedId = options && options.view && typeof options.sessionId === "string" ? options.sessionId : "";
	if (!linkedId || !sessions || !sessions.list || typeof sessions.list.getSnapshot !== "function") return "";
	return isLinkedSessionLive(sessions.list.getSnapshot(), listed, linkedId) ? linkedId : "";
}
var AUTO_OPEN_DELAYS_MS = [
	20,
	50,
	100,
	200,
	400,
	800
];
function triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, openDoc) {
	if (!sidebarRight || typeof sidebarRight.openTab !== "function") return;
	var previous = pendingAutoOpenBySidebar.get(sidebarRight);
	if (typeof previous === "function") previous();
	if (hasAutoOpenedSession(sessionId) && !openDoc) return;
	var mounted = sidebarRight.mounted;
	var dispose = null;
	var timer = null;
	var attemptIndex = 0;
	var cleaned = false;
	var cleanup = function() {
		if (cleaned) return;
		cleaned = true;
		var idx = activeAutoOpenCleanups.indexOf(cleanup);
		if (idx >= 0) activeAutoOpenCleanups.splice(idx, 1);
		if (pendingAutoOpenBySidebar.get(sidebarRight) === cleanup) pendingAutoOpenBySidebar.delete(sidebarRight);
		if (typeof dispose === "function") {
			dispose();
			dispose = null;
		}
		if (timer !== null) {
			clearTimeout(timer);
			timer = null;
		}
	};
	activeAutoOpenCleanups.push(cleanup);
	pendingAutoOpenBySidebar.set(sidebarRight, cleanup);
	var isMountedForSession = function() {
		return !mounted || typeof mounted.getSnapshot !== "function" || mounted.getSnapshot() === sessionId;
	};
	var attempt = function() {
		if (cleaned) return;
		if (!isMountedForSession()) {
			if (timer !== null) {
				clearTimeout(timer);
				timer = null;
			}
			return;
		}
		var tabOk = hasAutoOpenedSession(sessionId) || tryAutoOpenCockpitTab(sidebarRight, sessionId);
		var docOk = !openDoc || tabOk && openCaseDocument(sidebarRight, sessionId, runPath, openDoc, { quietUnmounted: attemptIndex < AUTO_OPEN_DELAYS_MS.length });
		if (tabOk && docOk) {
			cleanup();
			return;
		}
		if (timer === null && attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === "function") {
			var delay = AUTO_OPEN_DELAYS_MS[attemptIndex++];
			timer = setTimeout(function() {
				timer = null;
				attempt();
			}, delay);
		} else if (timer === null && attemptIndex >= AUTO_OPEN_DELAYS_MS.length) cleanup();
	};
	if (typeof mounted === "object" && mounted !== null && typeof mounted.subscribe === "function") {
		dispose = mounted.subscribe(function() {
			if (!cleaned && isMountedForSession()) attempt();
		});
		if (cleaned && typeof dispose === "function") {
			dispose();
			dispose = null;
		}
	}
	attempt();
}
function activateCaseSession(ctx, sessionId, runPath, options) {
	var uiWorkspace = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
	if (!uiWorkspace || typeof uiWorkspace.openSession !== "function") throw new Error("uiWorkspace.openSession is unavailable");
	setTabActiveViewer(sessionId);
	uiWorkspace.openSession(sessionId);
	var sidebarRight = ctx.sidebarRight || (typeof ctx.get === "function" ? ctx.get("sidebarRight") : void 0);
	if (runPath) triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, options && options.openDoc);
	return sessionId;
}
function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
	if (typeof workspaceId === "string" && workspaceId.trim() !== "") return workspaceId;
	if (match && (match.workspaceId || match.id)) return match.workspaceId || match.id;
	if (listed && Array.isArray(listed.items) && workspacePath) {
		var byPath = listed.items.find(function(item) {
			return item && item.path === workspacePath;
		});
		if (byPath && (byPath.workspaceId || byPath.id)) return byPath.workspaceId || byPath.id;
	}
	return "";
}
function openCase(ctx, workspaceId, runPath, options) {
	var myGen = ++openGeneration;
	var sessions = ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
	var mode = options && options.view ? "view" : "bind";
	var workspaces = ctx.workspaces || (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === "function" ? workspaces.list.getSnapshot() : null;
	var linkedId = liveLinkedSessionId(sessions, listed, options);
	if (linkedId) return Promise.resolve().then(function() {
		if (myGen !== openGeneration) return { superseded: true };
		return activateCaseSession(ctx, linkedId, runPath, options);
	});
	if (!sessions || typeof sessions.create !== "function") return Promise.reject(/* @__PURE__ */ new Error("sessions.create is unavailable"));
	var match = listed && Array.isArray(listed.items) ? listed.items.find(function(item) {
		return item.workspaceId === workspaceId;
	}) : null;
	var workspacePath = options && options.workspacePath || match && match.path || void 0;
	var resolvedWorkspaceId = resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath);
	var request = resolvedWorkspaceId ? {
		workspaceId: resolvedWorkspaceId,
		agentPreset: "lead"
	} : {
		cwd: workspacePath,
		agentPreset: "lead"
	};
	var createdSessionId = null;
	var archiveAbandonedSession = function(sid) {
		if (!sid) return Promise.resolve();
		return syncRetiredSessions(workspaces, [sid]);
	};
	return Promise.resolve().then(function() {
		return sessions.create(request);
	}).then(function(sessionId) {
		createdSessionId = sessionId;
		if (myGen !== openGeneration) return archiveAbandonedSession(sessionId).then(function() {
			return null;
		});
		if (!runPath) return sessionId;
		var body = {
			sessionId,
			run: runPath,
			mode
		};
		if (mode === "view") {
			var selection = blankWorkspaceMembers(sessions, listed, match, workspacePath, sessionId, runPath, false, getViewSessionsMap(), currentTabViewer());
			body.candidates = selection.candidates;
			if (selection.activeSessions.length > 0) body.activeSessions = selection.activeSessions;
		}
		return postSessionEnter(body).then(function(response) {
			if (!response.ok) return archiveAbandonedSession(sessionId).then(function() {
				return readHttpError(response);
			});
			if (mode === "view") {
				markViewSession(sessionId, true);
				notifyComposerBlockSyncers();
			}
			return response.json().then(function(body) {
				return syncRetiredSessions(workspaces, body && body.retired).then(function() {
					return sessionId;
				});
			}, function() {
				return sessionId;
			});
		}, function(error) {
			return archiveAbandonedSession(sessionId).then(function() {
				throw error;
			});
		});
	}).then(function(sessionId) {
		if (!sessionId || myGen !== openGeneration) {
			if (createdSessionId && sessionId === createdSessionId && myGen !== openGeneration) {
				markViewSession(createdSessionId, false);
				return archiveAbandonedSession(createdSessionId).then(function() {
					return { superseded: true };
				});
			}
			return { superseded: true };
		}
		return activateCaseSession(ctx, sessionId, runPath, options);
	});
}
/**
* First-run onboarding: reuse DSH's directory picker and register the
* project as a workspace (idempotent). It does not create a session or a
* run; starting a new Lead session creates the case at H0.
* A cancel is a no-op: no workspace, no session, no write.
*/
function chooseProject(ctx) {
	var workspaces = ctx.workspaces || (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	return pickDirectoryFromHost(ctx).then(function(picked) {
		if (!picked) return null;
		if (!workspaces || typeof workspaces.create !== "function") throw new Error("workspaces.create is unavailable");
		return workspaces.create({ path: picked }).then(function(workspace) {
			if (!(workspace && (workspace.workspaceId || workspace.id))) throw new Error("workspace id is unavailable");
			return picked;
		});
	});
}
/** Ensure and switch to `default-bsim-workspace` via the host route. */
function useDefaultBsimWorkspace(ctx) {
	if (typeof fetch !== "function") return Promise.reject(/* @__PURE__ */ new Error("fetch is unavailable"));
	return fetch("bizsim/workspace/default", {
		method: "POST",
		cache: "no-store"
	}).then(function(response) {
		return response.ok ? response.json() : readHttpError(response);
	}).then(function(result) {
		var workspaceId = result && (result.workspaceId || result.id);
		if (!workspaceId) throw new Error("workspace id is unavailable");
		var uiWorkspace = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
		if (uiWorkspace && typeof uiWorkspace.openWorkspace === "function") return Promise.resolve(uiWorkspace.openWorkspace(workspaceId, void 0, { agentPreset: "lead" })).then(function() {
			return result;
		});
		var sessions = ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0);
		if (sessions && typeof sessions.create === "function") return Promise.resolve(sessions.create({
			workspaceId,
			agentPreset: "lead"
		})).then(function(sessionId) {
			if (uiWorkspace && typeof uiWorkspace.openSession === "function") uiWorkspace.openSession(sessionId);
			return result;
		});
		return result;
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/ambient.mjs
var latestTurnBySession = {};
var turnListenersBySession = {};
function resetAmbientState() {
	latestTurnBySession = {};
	turnListenersBySession = {};
}
function subscribeTurnUpdate(sid, fn) {
	if (!sid || typeof fn !== "function") return function() {};
	if (!turnListenersBySession[sid]) turnListenersBySession[sid] = [];
	turnListenersBySession[sid].push(fn);
	return function() {
		if (!turnListenersBySession[sid]) return;
		turnListenersBySession[sid] = turnListenersBySession[sid].filter(function(item) {
			return item !== fn;
		});
	};
}
function stepLabel(t, stepId) {
	var key = "step." + stepId;
	var mapped = t ? t(key) : null;
	if (mapped && mapped !== key) return mapped;
	return tr(t, "phase." + stepId, stepId);
}
function caseHeadline(t, p, fallback) {
	if (p && p.run) return caseQuestion(t, p.run.question);
	return fallback || "";
}
onStoreReset(resetAmbientState);
function isBizSimView(view, props) {
	if (!props || !props.sessionId && !props.cwd) return false;
	if (view.failure && (view.failure.code === "no-run" || view.failure.code === "no-case" || view.failure.code === "run-set-as-workspace")) return false;
	var p = view.data;
	return Boolean(p && p.run && !p.error);
}
function useSessionCwd(props) {
	return props.useSessions ? props.useSessions(function(state) {
		var session = state && state.byId ? state.byId[props.sessionId] : void 0;
		return session ? session.cwd : void 0;
	}) : void 0;
}
function shouldAutoOpen(p, view) {
	return deriveCaseViewModel({
		view,
		projection: p
	}).shouldAutoOpen;
}
function useOneShotAutoOpen(sessionId, view, sidebarRight) {
	var tickState = React.useState(0);
	var tick = tickState[0];
	var setTick = tickState[1];
	React.useEffect(function() {
		var mounted = sidebarRight && sidebarRight.mounted;
		if (!mounted || typeof mounted.subscribe !== "function") return void 0;
		return mounted.subscribe(function() {
			setTick(function(v) {
				return v + 1;
			});
		});
	}, [sidebarRight]);
	React.useEffect(function() {
		if (!sessionId || hasAutoOpenedSession(sessionId)) return void 0;
		var mounted = sidebarRight && sidebarRight.mounted;
		if (!mounted || typeof mounted.getSnapshot !== "function") return void 0;
		if (mounted.getSnapshot() !== sessionId) return void 0;
		if (!shouldAutoOpen(view.data, view)) return void 0;
		if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return void 0;
		if (typeof setTimeout !== "function") return void 0;
		var delays = [
			20,
			60,
			150,
			350,
			700
		];
		var idx = 0;
		var timer = null;
		var cancelled = false;
		var retry = function() {
			if (cancelled || hasAutoOpenedSession(sessionId) || mounted.getSnapshot() !== sessionId) return;
			if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return;
			if (idx < delays.length) {
				timer = setTimeout(retry, delays[idx]);
				idx += 1;
			}
		};
		timer = setTimeout(retry, delays[idx]);
		idx += 1;
		return function() {
			cancelled = true;
			if (timer !== null) clearTimeout(timer);
		};
	}, [
		sessionId,
		view.data,
		view.failure,
		sidebarRight,
		tick
	]);
}
function callSummaryTag(t, p) {
	var vm = deriveCaseViewModel({ projection: p });
	if (vm.recommendation) return {
		label: tr(t, "recommendation." + vm.recommendation, vm.recommendation),
		tone: toneForRecommendation(vm.recommendation)
	};
	return {
		label: tr(t, "readiness." + vm.readinessState, vm.readinessState),
		tone: toneForReadiness(vm.readinessState)
	};
}
function activeDotState(p) {
	if (p && p.ask && p.ask.hitl && p.ask.hitl.type === "blocked") return "blocked";
	if (p && p.ask && p.ask.hitl && p.ask.hitl.type) return "rework";
	var state = p && p.readiness && p.readiness.state;
	return state === "ready" || state === "ready_with_gaps" ? "done" : "active";
}
function SessionHeaderChip(props) {
	var t = props.t || function(key) {
		return key;
	};
	var view = useProjection(cwdKey(props, useSessionCwd(props)));
	useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
	var openState = React.useState(false);
	var menuOpen = openState[0];
	var setMenuOpen = openState[1];
	var alignState = React.useState(false);
	var alignStart = alignState[0];
	var setAlignStart = alignState[1];
	var containerRef = React.useRef(null);
	var triggerRef = React.useRef(null);
	usePopoverDismiss(menuOpen, function() {
		setMenuOpen(false);
	}, containerRef, triggerRef);
	var shouldFlipPopoverStart = function() {
		if (!containerRef.current || typeof containerRef.current.getBoundingClientRect !== "function") return false;
		var rect = containerRef.current.getBoundingClientRect();
		var vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0;
		if (!rect || vw <= 0) return false;
		var popEl = typeof containerRef.current.querySelector === "function" ? containerRef.current.querySelector(".bsim-header-popover") : null;
		var popWidth = (popEl && typeof popEl.getBoundingClientRect === "function" ? popEl.getBoundingClientRect().width : 0) || 188;
		return rect.right - popWidth < 8 && rect.left + popWidth <= vw - 8;
	};
	React.useEffect(function() {
		if (!menuOpen) return;
		setAlignStart(shouldFlipPopoverStart());
	}, [menuOpen]);
	if (!isBizSimView(view, props)) return null;
	var p = view.data;
	var summary = callSummaryTag(t, p);
	var openSection = function(section) {
		setMenuOpen(false);
		openCockpitTab(props.sidebarRight, section, props.sessionId);
	};
	return React.createElement("div", {
		className: "bsim-header-chip",
		ref: containerRef
	}, React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		className: "bsim-header-trigger",
		buttonRef: triggerRef,
		"aria-expanded": menuOpen,
		onClick: function() {
			if (!menuOpen) setAlignStart(shouldFlipPopoverStart());
			setMenuOpen(!menuOpen);
		}
	}, React.createElement(DshStateDot, {
		state: activeDotState(p),
		size: 7
	}), React.createElement("span", null, tr(t, "tab.title")), React.createElement(DshTag, { tone: summary.tone }, summary.label)), menuOpen ? React.createElement(DshMenuSurface, { className: "bsim-header-popover" + (alignStart ? " bsim-header-popover--start" : "") }, React.createElement("div", {
		className: "bsim-popover-meta",
		title: text(p.run.id, "")
	}, caseHeadline(t, p, "")), React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: function() {
			openSection("brief");
		}
	}, tr(t, "ambient.openBrief")), React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: function() {
			openSection("process");
		}
	}, tr(t, "ambient.openProcess")), React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: function() {
			openSection("settings");
		}
	}, tr(t, "ambient.openSettings"))) : null);
}
function CaseProgressDock(props) {
	var t = props.t || function(key) {
		return key;
	};
	var hookSession = typeof props.useSessions === "function" ? props.useSessions(function(state) {
		return state && state.byId ? state.byId[props.sessionId] : void 0;
	}) : void 0;
	var cwd = hookSession ? hookSession.cwd : props.session && props.session.cwd || props.cwd;
	var view = useProjection(cwdKey(props, cwd));
	useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
	var decisionActive = useDecisionViewActive(props.sessionId);
	var collapsedState = React.useState(false);
	var collapsed = collapsedState[0];
	var setCollapsed = collapsedState[1];
	if (decisionActive || !isBizSimView(view, props)) return null;
	var p = view.data;
	var vm = deriveCaseViewModel({
		view,
		projection: p,
		session: props.session || hookSession,
		cwd,
		onResumePendingCase: props.onResumePendingCase
	});
	if (vm.capabilities.readonly) {
		var resumableHitl = vm.capabilities.canResumePendingHitl;
		var pendingHitlLabel = resumableHitl && vm.pendingHitl ? tr(t, "hitl." + vm.pendingHitl.type, vm.pendingHitl.type) : null;
		return React.createElement("div", { className: "bsim-dock bsim-dock--readonly" }, React.createElement("div", { className: "bsim-dock-head" }, React.createElement("span", { className: "bsim-dock-title bsim-dock-title--nowrap" }, React.createElement(BizSimMark, { size: 14 }), React.createElement(DshTag, { tone: "neutral" }, tr(t, "ambient.readonlyTag")), pendingHitlLabel ? React.createElement(DshTag, { tone: "warn" }, pendingHitlLabel) : null, React.createElement("strong", {
			className: "bsim-dock-question",
			title: text(p.run.id, "")
		}, caseHeadline(t, p, tr(t, "tab.title")))), React.createElement("div", { className: "bsim-dock-actions" }, vm.canResumeInChat ? React.createElement(DshButton, {
			variant: "primary",
			size: "sm",
			onClick: function() {
				props.onResumePendingCase(vm.runPath, {
					type: vm.pendingHitl.type,
					question: vm.pendingHitl.question || vm.pendingAsk && vm.pendingAsk.question || vm.ask && vm.ask.question || ""
				});
			}
		}, tr(t, "viewer.resumePendingInChat")) : props.sidebarRight && typeof props.sidebarRight.openTab === "function" ? React.createElement(DshButton, {
			variant: "ghost",
			size: "sm",
			onClick: function() {
				openCockpitTab(props.sidebarRight, "brief", props.sessionId);
			}
		}, tr(t, "ambient.openBrief")) : null, typeof props.onNewSimulation === "function" ? React.createElement(DshButton, {
			variant: vm.canResumeInChat ? "ghost" : "primary",
			size: "sm",
			onClick: function() {
				props.onNewSimulation();
			}
		}, tr(t, "ambient.startNewSim")) : null)), React.createElement("div", {
			className: "bsim-note",
			style: { margin: 0 }
		}, tr(t, resumableHitl ? "ambient.readonlyPendingHint" : "ambient.readonlyHint")));
	}
	var steps = (p.process && Array.isArray(p.process.steps) ? p.process.steps : []).filter(function(step) {
		return step && step.state !== "n/a";
	});
	var summary = callSummaryTag(t, p);
	var hitl = p.ask && p.ask.hitl && p.ask.hitl.type ? tr(t, "hitl." + p.ask.hitl.type, p.ask.hitl.type) : null;
	return React.createElement("div", { className: "bsim-dock" }, React.createElement("div", { className: "bsim-dock-head" }, React.createElement("span", { className: "bsim-dock-title" }, React.createElement(BizSimMark, { size: 14 }), React.createElement("strong", {
		className: "bsim-dock-question",
		title: text(p.run.id, "")
	}, caseHeadline(t, p, tr(t, "tab.title"))), React.createElement(DshTag, { tone: summary.tone }, summary.label), hitl ? React.createElement(DshTag, { tone: "warn" }, hitl) : null), React.createElement("div", { className: "bsim-dock-actions" }, props.sidebarRight && typeof props.sidebarRight.openTab === "function" ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: function() {
			openCockpitTab(props.sidebarRight, "brief", props.sessionId);
		}
	}, tr(t, "ambient.openBrief")) : null, React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		"aria-expanded": !collapsed,
		onClick: function() {
			setCollapsed(!collapsed);
		}
	}, tr(t, collapsed ? "ambient.expand" : "ambient.collapse")))), !collapsed && steps.length ? React.createElement("div", { className: "bsim-dock-steps" }, steps.map(function(step) {
		var dotState = step.state === "ran" ? "done" : step.state === "running" || step.state === "active" ? "active" : step.state === "blocked" || step.state === "unreadable" ? "blocked" : "pending";
		var label = stepLabel(t, step.id);
		return React.createElement("span", {
			key: step.id,
			className: "bsim-dock-step",
			title: label
		}, React.createElement(DshStateDot, {
			state: dotState,
			size: 6
		}), React.createElement("span", null, label));
	})) : null);
}
function SessionRowMark(props) {
	var t = props.t || function(key) {
		return key;
	};
	var cached = usePassiveProjection(props.sessionId);
	if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
	return React.createElement("span", {
		className: "bsim-row-mark",
		title: text(cached.data.run.id, tr(t, "tab.title")),
		"aria-label": tr(t, "tab.title")
	}, React.createElement(BizSimMark, { size: 13 }));
}
function SessionRowHover(props) {
	var t = props.t || function(key) {
		return key;
	};
	var cached = usePassiveProjection(props.sessionId);
	if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
	var summary = callSummaryTag(t, cached.data);
	var runId = text(cached.data.run.id, "");
	return React.createElement("div", { className: "bsim-row-hover" }, React.createElement("span", {
		className: "bsim-note bsim-row-hover-title",
		title: runId || void 0,
		style: { margin: 0 }
	}, caseHeadline(t, cached.data, tr(t, "tab.title"))), React.createElement(DshTag, { tone: summary.tone }, summary.label));
}
function DeliverableTurnCard(props) {
	var t = props.t || function(key) {
		return key;
	};
	var view = useProjection(cwdKey(props, useSessionCwd(props)));
	var sid = props.sessionId || "";
	var seq = typeof props.seq === "number" ? props.seq : typeof props.turn === "number" ? props.turn : 0;
	var setTick = React.useState(0)[1];
	React.useEffect(function() {
		if (sid && seq > (latestTurnBySession[sid] || 0)) {
			latestTurnBySession[sid] = seq;
			(turnListenersBySession[sid] || []).slice().forEach(function(fn) {
				fn();
			});
		}
		return subscribeTurnUpdate(sid, function() {
			setTick(function(v) {
				return v + 1;
			});
		});
	}, [sid, seq]);
	if (!isBizSimView(view, props)) return null;
	if (sid && seq < (latestTurnBySession[sid] || 0)) return null;
	var p = view.data;
	if (!(p.readiness && (p.readiness.state === "ready" || p.readiness.state === "ready_with_gaps")) && !(p.final && p.final.exists)) return null;
	var summary = callSummaryTag(t, p);
	return React.createElement("div", { className: "bsim-turn-card" }, React.createElement("div", { className: "bsim-turn-meta" }, React.createElement(BizSimMark, { size: 14 }), React.createElement("strong", { title: text(p.run.id, "") }, tr(t, "ambient.deliverable") + " · " + caseHeadline(t, p, "")), React.createElement(DshTag, { tone: summary.tone }, summary.label)), React.createElement("div", { className: "bsim-dock-actions" }, props.sidebarRight && typeof props.sidebarRight.openTab === "function" ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: function() {
			openCockpitTab(props.sidebarRight, "brief", props.sessionId);
		}
	}, tr(t, "ambient.openBrief")) : null, p.final && p.final.exists ? React.createElement(DshButton, {
		variant: "primary",
		size: "sm",
		className: "bsim-turn-card-final",
		onClick: function() {
			if (typeof props.openDocument === "function") {
				if (props.openDocument(props.sessionId, p.run.path, "deliverables/FINAL.md")) return;
			}
			if (typeof props.openFile === "function" && p.run && p.run.path) props.openFile(p.run.path + "/deliverables/FINAL.md");
		}
	}, tr(t, "doc.previewFinal")) : null));
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/charts.mjs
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
	var t = props.t;
	var ev = props.evidence || {};
	var total = Number(ev.total) || 0;
	if (total <= 0) return null;
	var usable = Number(ev.usable) || 0;
	var conditional = Number(ev.conditional) || 0;
	var missing = Number(ev.missing) || 0;
	var conflicting = ev.conflicting !== void 0 && ev.conflicting !== null ? Math.max(0, Number(ev.conflicting) || 0) : Math.max(0, total - usable - conditional - missing);
	var segs = [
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
	].filter(function(row) {
		return row[1] > 0;
	});
	return React.createElement("div", { className: "bsim-cov-wrap" }, React.createElement("div", {
		className: "bsim-cov-bar",
		role: "img",
		"aria-label": tr(t, "studio.covLabel")
	}, segs.map(function(row) {
		var pct = Math.max(4, Math.round(row[1] / total * 100));
		return React.createElement("div", {
			key: row[0],
			className: "bsim-cov-seg bsim-cov-seg--" + row[0],
			style: { width: pct + "%" },
			title: row[2] + " " + row[1]
		});
	})), !props.compact ? React.createElement("div", { className: "bsim-cov-legend" }, segs.map(function(row) {
		return React.createElement("span", {
			key: row[0],
			className: "bsim-cov-key"
		}, React.createElement("span", { className: "bsim-dot bsim-dot--" + (row[0] === "usable" ? "done" : row[0] === "conditional" ? "rework" : row[0] === "missing" ? "blocked" : "pending") }), row[2] + " " + row[1]);
	})) : null);
}
function BasisRefChip(props) {
	var t = props.t;
	var refId = String(props.refId || "").trim();
	if (!refId) return null;
	var item = props.basisMap && props.basisMap[refId];
	var src = item && item.source_ref && props.sourceMap ? props.sourceMap[item.source_ref] : props.sourceMap ? props.sourceMap[refId] : null;
	var openBasis = typeof props.openDocument === "function" && props.runPath ? function() {
		props.openDocument(props.sessionId, props.runPath, "basis/BASIS.md");
	} : void 0;
	var chip = React.createElement("button", {
		type: "button",
		className: "bsim-ref-chip",
		onClick: openBasis,
		title: item ? refId + (item.label ? ": " + item.label : "") : refId
	}, refId);
	if (!item && !src) return chip;
	var statusLabel = item && item.status ? tr(t, "studio.status." + item.status, item.status) : null;
	var card = React.createElement("div", { className: "bsim-hc" }, React.createElement("div", { className: "bsim-hc-head" }, React.createElement("strong", null, refId + (item && item.label ? " · " + item.label : "")), statusLabel ? React.createElement(Tag, { tone: statusTone(item.status) }, statusLabel) : null), item && (item.value || item.unit) ? React.createElement("div", { className: "bsim-hc-val" }, text(item.value, "") + (item.unit ? " " + item.unit : "") + (item.scope ? " · " + item.scope : "")) : null, React.createElement("div", { className: "bsim-hc-meta" }, src ? React.createElement("div", null, tr(t, "view.source") + ": " + src.id + (src.locator ? " (" + src.locator + ")" : "")) : null, item && item.materiality ? React.createElement("div", null, tr(t, "studio.materiality") + ": " + tr(t, "studio.materiality." + item.materiality, item.materiality)) : null));
	return React.createElement(DshHoverCard, {
		anchor: chip,
		content: card,
		fallbackTitle: item ? refId + " · " + text(item.label, "") + " " + text(item.value, "") : refId
	});
}
var EFFECT_MULTIPLIERS = {
	k: 1e3,
	m: 1e6,
	b: 1e9,
	"万": 1e4,
	"亿": 1e8
};
function parseEffect(raw) {
	if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
	if (typeof raw !== "string") return null;
	var trimmed = raw.trim();
	if (!trimmed) return null;
	var match = trimmed.replace(/(\d),(?=\d{3}(?:\b|[^\d]))/g, "$1").match(/^([+\-\u00b1]?)\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:(k|m|b|\u4e07|\u4ebf)(?=$|[\s/$€£¥%\u5143\u4eba])(?:\u5143|\u4eba\u6c11\u5e01)?\s*)?(?:(?:%|pp|bp|x|×|EUR|USD|CNY|RMB|\u4eba\u6c11\u5e01|\u5143)\s*)?(?:(?:\/|\u6bcf)?\s*(?:months?|mo|days?|yrs?|years?|\u4e2a?\u6708|\u5e74|\u5929|\u65e5))?$/i);
	if (!match) return null;
	var sign = match[1] === "-" ? "-" : "";
	var mult = match[3] ? EFFECT_MULTIPLIERS[match[3].toLowerCase()] || 1 : 1;
	var num = Number(sign + match[2]) * mult;
	return Number.isFinite(num) ? num : null;
}
function sensitivityUnitGroup(raw) {
	var u = typeof raw === "string" ? raw.trim() : "";
	if (!u) return "raw";
	if (/^(?:%|pct|percent|pp|\u767e\u5206\u70b9)$/i.test(u)) return "pct";
	if (/^(?:eur|€|\u6b27\u5143)$/i.test(u)) return "eur";
	if (/^(?:cny|rmb|\u5143|\u4eba\u6c11\u5e01)$/i.test(u)) return "cny";
	if (/^(?:usd|\$|\u7f8e\u5143)$/i.test(u)) return "usd";
	return u.toLowerCase();
}
function formatSensitivityEffect(effectText, rawUnit, rawPeriod) {
	var out = text(effectText, "");
	var unit = typeof rawUnit === "string" ? rawUnit.trim() : "";
	if (unit && out) {
		var escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		if (!new RegExp("(?:^|\\s|\\d)" + escaped + "$", "i").test(out)) out += " " + unit;
	} else if (unit) out += unit;
	if (rawPeriod) out += " / " + rawPeriod;
	return out;
}
function SensitivityTornado(props) {
	var t = props.t;
	var rows = Array.isArray(props.change) ? props.change.slice() : [];
	if (rows.length === 0) return React.createElement(Paragraph, { muted: true }, tr(t, "view.none"));
	rows.sort(function(a, b) {
		var ea = parseEffect(a && a.effect);
		var eb = parseEffect(b && b.effect);
		if (ea === null && eb === null) return 0;
		if (ea === null) return 1;
		if (eb === null) return -1;
		return Math.abs(eb) - Math.abs(ea);
	});
	var maxAbsByGroup = {};
	rows.forEach(function(item) {
		if (item && item.not_computed) return;
		var val = parseEffect(item && item.effect);
		if (val === null) return;
		var grp = sensitivityUnitGroup(item && item.unit);
		var absVal = Math.abs(val);
		if (!maxAbsByGroup[grp] || absVal > maxAbsByGroup[grp]) maxAbsByGroup[grp] = absVal;
	});
	return React.createElement("div", { className: "bsim-sens-list" }, rows.slice(0, 8).map(function(item, idx) {
		var isUncomputed = Boolean(item && item.not_computed);
		var val = !isUncomputed ? parseEffect(item && item.effect) : null;
		var neg = val !== null ? val < 0 : /^-\s*/.test(String(item && item.effect || ""));
		var groupMax = maxAbsByGroup[sensitivityUnitGroup(item && item.unit)] || 1;
		var ratio = val !== null ? Math.max(.08, Math.min(1, Math.abs(val) / groupMax)) : 0;
		var barWidth = Math.round(ratio * 220);
		var fillToken = neg ? "var(--dsw-alias-state-error-primary)" : "var(--dsw-alias-state-success-primary)";
		var refMatch = item && item.source ? String(item.source).trim().match(/^B-\d+/) : null;
		var refId = refMatch ? refMatch[0] : null;
		var uncomputedLabel = isUncomputed ? typeof item.not_computed === "string" && item.not_computed.trim() ? item.not_computed : text(item && item.reason, tr(t, "studio.notComputed")) : text(item && item.reason, text(item && item.effect, tr(t, "studio.notComputed")));
		return React.createElement("div", {
			key: "sens-" + idx,
			className: "bsim-sens-row"
		}, React.createElement("div", null, React.createElement("div", { className: "bsim-sens-name" }, text(item && item.variable, ""), refId ? React.createElement(BasisRefChip, {
			t,
			refId,
			basisMap: props.basisMap,
			sourceMap: props.sourceMap,
			sessionId: props.sessionId,
			runPath: props.runPath,
			openDocument: props.openDocument
		}) : null), React.createElement("div", { className: "bsim-sens-sub" }, tr(t, "view.currentValue", "current") + " " + text(item && item.current, "—") + " · " + tr(t, "view.threshold", "threshold") + " " + text(item && item.threshold, tr(t, "view.none")))), isUncomputed || val === null ? React.createElement("div", { className: "bsim-sens-uncomputed" }, uncomputedLabel) : React.createElement("svg", {
			width: "100%",
			height: 22,
			viewBox: "0 0 240 22",
			preserveAspectRatio: "none",
			role: "img",
			"aria-label": text(item && item.variable, "sensitivity")
		}, React.createElement("rect", {
			x: 0,
			y: 7,
			width: 240,
			height: 8,
			rx: 4,
			fill: "var(--dsw-alias-border-l1)"
		}), React.createElement("rect", {
			x: 0,
			y: 7,
			width: barWidth,
			height: 8,
			rx: 4,
			fill: fillToken,
			opacity: .84
		})), React.createElement("div", { className: "bsim-sens-val " + (neg ? "bsim-sens-val--neg" : "bsim-sens-val--pos") }, isUncomputed ? "—" : formatSensitivityEffect(item && item.effect, item && item.unit, item && item.period)));
	}));
}
function PanelSpectrumMatrix(props) {
	var t = props.t;
	var verdicts = Array.isArray(props.verdicts) ? props.verdicts : [];
	if (verdicts.length === 0) return null;
	var counts = {
		support: 0,
		conditional: 0,
		oppose: 0
	};
	verdicts.forEach(function(v) {
		var b = v && v.bucket;
		if (b === "support" || b === "conditional" || b === "oppose") counts[b] += 1;
	});
	var total = Math.max(1, verdicts.length);
	return React.createElement("section", { className: "bsim-card bsim-studio-panel" }, React.createElement("div", { className: "bsim-card-head" }, React.createElement("div", { className: "bsim-card-title" }, tr(t, "studio.panelTitle") + " (" + verdicts.length + ")"), React.createElement("div", { className: "bsim-studio-actions" }, React.createElement(Tag, { tone: "success" }, tr(t, "studio.panelSupport") + " " + counts.support), React.createElement(Tag, { tone: "warn" }, tr(t, "studio.panelConditional") + " " + counts.conditional), React.createElement(Tag, { tone: "danger" }, tr(t, "studio.panelOppose") + " " + counts.oppose))), React.createElement("div", {
		className: "bsim-cov-bar",
		role: "img",
		"aria-label": tr(t, "studio.panelTitle")
	}, counts.support > 0 ? React.createElement("div", {
		className: "bsim-cov-seg bsim-cov-seg--usable",
		style: { width: Math.round(counts.support / total * 100) + "%" }
	}) : null, counts.conditional > 0 ? React.createElement("div", {
		className: "bsim-cov-seg bsim-cov-seg--conditional",
		style: { width: Math.round(counts.conditional / total * 100) + "%" }
	}) : null, counts.oppose > 0 ? React.createElement("div", {
		className: "bsim-cov-seg bsim-cov-seg--missing",
		style: { width: Math.round(counts.oppose / total * 100) + "%" }
	}) : null), React.createElement("div", { className: "bsim-panel-grid" }, verdicts.map(function(seat, idx) {
		var label = seat.verdict ? tr(t, "panel." + seat.verdict, seat.verdict) : "—";
		var conf = confidenceDisplay(seat.confidence);
		return React.createElement("div", {
			key: seat.lens + "-" + idx,
			className: "bsim-seat-card"
		}, React.createElement("div", { className: "bsim-seat-head" }, React.createElement("strong", null, text(seat.lens, "")), React.createElement(Tag, { tone: verdictTone$1(seat.bucket) }, label + (conf ? " · " + conf.text : ""))), conf ? React.createElement(Meter, {
			level: conf.level,
			label: String(seat.confidence)
		}) : null, seat.top_risks && seat.top_risks.length ? React.createElement("ul", { className: "bsim-seat-list" }, seat.top_risks.slice(0, 2).map(function(r, ri) {
			return React.createElement("li", { key: "r-" + ri }, r);
		})) : null, seat.kill_criteria && seat.kill_criteria.length ? React.createElement("div", { className: "bsim-seat-kill" }, React.createElement("strong", null, tr(t, "view.kill", "kill") + ": "), seat.kill_criteria[0]) : null, seat.dissent_note ? React.createElement("div", { className: "bsim-sens-sub" }, seat.dissent_note) : null);
	})));
}

//#endregion
//#region packages/bizsim-pack/src/client/studio-store.mjs
var studioGeneration = createGeneration();
var studioVerdictsByKey = {};
var verdictListeners = [];
onStoreReset(function() {
	bump(studioGeneration);
	studioVerdictsByKey = {};
	verdictListeners = [];
});
function onStudioVerdicts(fn) {
	if (typeof fn !== "function") return function() {};
	if (verdictListeners.indexOf(fn) < 0) verdictListeners.push(fn);
	return function() {
		verdictListeners = verdictListeners.filter(function(item) {
			return item !== fn;
		});
	};
}
function cachedStudioVerdicts(key) {
	return key && Array.isArray(studioVerdictsByKey[key]) ? studioVerdictsByKey[key] : null;
}
function useStudio(key) {
	var state = React.useState({
		loading: Boolean(key),
		data: null,
		error: null
	});
	var view = state[0];
	var setView = state[1];
	React.useEffect(function() {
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
		var alive = true;
		var seq = { value: 0 };
		var fetchStudio = function() {
			var token = begin(seq, studioGeneration);
			fetch(projectionUrl(key, "studio"), { cache: "no-store" }).then(function(response) {
				if (!response.ok) throw new Error("studio HTTP " + response.status);
				return response.json();
			}).then(function(data) {
				if (!alive || !isCurrent(seq, studioGeneration, token)) return;
				if (data && Array.isArray(data.verdicts)) {
					studioVerdictsByKey[key] = data.verdicts;
					verdictListeners.slice().forEach(function(fn) {
						fn(key);
					});
				}
				setView({
					loading: false,
					data,
					error: null
				});
			}).catch(function(error) {
				if (!alive || !isCurrent(seq, studioGeneration, token)) return;
				setView(function(current) {
					return {
						loading: false,
						data: current.data,
						error: error && error.message ? error.message : String(error)
					};
				});
			});
		};
		var lastFp = projectionFingerprint(key);
		fetchStudio();
		var offData = onStoreData(function(changedKey) {
			if (changedKey !== key) return;
			var nextFp = projectionFingerprint(key);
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
		var onFocus = function() {
			fetchStudio();
		};
		if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("focus", onFocus);
		return function() {
			alive = false;
			offData();
			if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("focus", onFocus);
		};
	}, [key]);
	return view;
}

//#endregion
//#region packages/bizsim-pack/src/client/what-if-calc.mjs
var WHAT_IF_FORMULAS = {
	"calc.revenue.v1": {
		params: ["customers", "arpu"],
		unit: "EUR",
		decimals: 2,
		compute: function(a) {
			return a.customers * a.arpu;
		}
	},
	"calc.cac.v1": {
		params: ["spend", "customers"],
		unit: "EUR",
		decimals: 2,
		compute: function(a) {
			return a.spend / a.customers;
		}
	},
	"calc.ltv.v1": {
		params: [
			"arpu",
			"margin",
			"lifetime_months"
		],
		unit: "EUR",
		decimals: 2,
		compute: function(a) {
			return a.arpu * a.margin * a.lifetime_months;
		}
	},
	"calc.runway.v1": {
		params: ["cash", "monthly_burn"],
		unit: "months",
		decimals: 2,
		compute: function(a) {
			return a.cash / a.monthly_burn;
		}
	},
	"calc.human_efficiency.v1": {
		params: ["revenue", "headcount"],
		unit: "CNY/person",
		decimals: 0,
		compute: function(a) {
			return a.revenue / a.headcount;
		}
	}
};
var WHAT_IF_DOMAIN_CHECKS = {
	"calc.revenue.v1": function(a) {
		return a.customers >= 0 && a.arpu >= 0;
	},
	"calc.cac.v1": function(a) {
		return a.spend >= 0 && a.customers > 0;
	},
	"calc.ltv.v1": function(a) {
		return a.arpu >= 0 && a.margin >= 0 && a.margin <= 1 && a.lifetime_months >= 0;
	},
	"calc.runway.v1": function(a) {
		return a.cash >= 0 && a.monthly_burn > 0;
	},
	"calc.human_efficiency.v1": function(a) {
		return a.revenue >= 0 && a.headcount > 0;
	}
};
function computeWhatIfMetric(formulaRef, values) {
	var formula = WHAT_IF_FORMULAS[formulaRef];
	if (!formula || !values || typeof values !== "object" || Array.isArray(values)) return null;
	var args = {};
	for (var i = 0; i < formula.params.length; i += 1) {
		var param = formula.params[i];
		if (!(param in values)) return null;
		var rawVal = values[param];
		if (typeof rawVal !== "number" && typeof rawVal !== "string") return null;
		if (typeof rawVal === "string" && rawVal.trim() === "") return null;
		var num = Number(rawVal);
		if (!Number.isFinite(num)) return null;
		args[param] = num;
	}
	var check = WHAT_IF_DOMAIN_CHECKS[formulaRef];
	if (check && !check(args)) return null;
	var raw = formula.compute(args);
	if (!Number.isFinite(raw)) return null;
	return {
		value: Number(raw.toFixed(formula.decimals)),
		raw,
		unit: formula.unit,
		decimals: formula.decimals
	};
}
var DRIVER_DOMAIN_RULES = {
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
/** @type {Array<[string, RegExp]>} */
var UNIT_CURRENCY = [
	["EUR", /\bEUR\b|€|\u6b27\u5143/i],
	["JPY", /\bJPY\b|\u65e5\u5143/i],
	["USD", /\bUSD\b|\$|\u7f8e\u5143/i],
	["GBP", /\bGBP\b|£|\u82f1\u9551/i],
	["HKD", /\bHKD\b|\u6e2f\u5e01|\u6e2f\u5143/i],
	["SGD", /\bSGD\b|\u65b0\u5143/i],
	["CHF", /\bCHF\b/i],
	["CNY", /\b(?:CNY|RMB)\b|\u4eba\u6c11\u5e01|(?<![\u7f8e\u6b27\u65e5\u6e2f\u82f1\u52a0\u6fb3\u65b0\u97e9\u53f0])\u5143/i]
];
/** @type {Array<[string, RegExp]>} */
var UNIT_SCALE = [
	["yi", /\u4ebf/],
	["wan", /\u4e07/],
	["B", /(?:^|[\s0-9$€£¥])B(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[bB][nN]|[bB]illion)\b|\u5341\u4ebf/],
	["M", /(?:^|[\s0-9$€£¥])(?:M|m(?=\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)))(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[mM][nN]|[mM]illion)\b|\u767e\u4e07/],
	["K", /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[tT]housand)\b|\u5343/]
];
var UNIT_MONEY_PIN = {
	"calc.human_efficiency.v1": ["revenue", "CNY"],
	"calc.revenue.v1": ["arpu", "EUR"],
	"calc.cac.v1": ["spend", "EUR"],
	"calc.ltv.v1": ["arpu", "EUR"]
};
var UNIT_COUNT_PIN = {
	"calc.human_efficiency.v1": "headcount",
	"calc.revenue.v1": "customers",
	"calc.cac.v1": "customers"
};
function parseUnitSpecClient(raw) {
	var text = typeof raw === "string" ? raw.trim() : "";
	if (!text) return {
		raw: "",
		currency: null,
		scale: "base",
		period: null
	};
	var curMatch = UNIT_CURRENCY.find(function(pair) {
		return pair[1].test(text);
	});
	var scaleMatch = UNIT_SCALE.find(function(pair) {
		return pair[1].test(text);
	});
	var period = null;
	if (/\/\s*(?:year|yr)\b|\b(?:year|annual)\b|(?:\/|\u6bcf)\s*\u5e74/i.test(text)) period = "year";
	else if (/\/\s*(?:quarter|qtr)\b|(?:\/|\u6bcf)\s*\u5b63/i.test(text)) period = "quarter";
	else if (/\/\s*(?:week|wk)\b|\bweek\b|(?:\/|\u6bcf)\s*\u5468/i.test(text)) period = "week";
	else if (/\/\s*(?:day|d)\b|\b(?:day|daily)\b|(?:\/|\u6bcf)\s*[\u65e5\u5929]/i.test(text)) period = "day";
	else if (/\/\s*(?:month|mo)\b|\bmonth\b|(?:\/|\u6bcf)\s*\u6708/i.test(text)) period = "month";
	return {
		raw: text,
		currency: curMatch ? curMatch[0] : null,
		scale: scaleMatch ? scaleMatch[0] : "base",
		period
	};
}
function isValidWhatIfUnits(formulaRef, entry, byId) {
	var formula = WHAT_IF_FORMULAS[formulaRef];
	if (!formula || !entry || !entry.inputs) return false;
	var inputUnits = {};
	formula.params.forEach(function(p) {
		var item = byId[entry.inputs[p]];
		inputUnits[p] = item && item.unit ? item.unit : "";
	});
	if (formulaRef === "calc.runway.v1") {
		var cash = parseUnitSpecClient(inputUnits.cash);
		var burn = parseUnitSpecClient(inputUnits.monthly_burn);
		if (cash.currency && burn.currency && cash.currency !== burn.currency) return false;
		if (cash.raw && burn.raw && cash.scale !== burn.scale) return false;
		if (burn.period && burn.period !== "month") return false;
		return true;
	}
	var pinned = UNIT_MONEY_PIN[formulaRef];
	if (pinned) {
		var spec = parseUnitSpecClient(inputUnits[pinned[0]]);
		if (spec.raw) {
			if (spec.currency && spec.currency !== pinned[1] || spec.scale !== "base") return false;
			if (formulaRef === "calc.ltv.v1" && spec.period && spec.period !== "month") return false;
		}
	}
	var countParam = UNIT_COUNT_PIN[formulaRef];
	if (countParam) {
		var countSpec = parseUnitSpecClient(inputUnits[countParam]);
		if (countSpec.raw && countSpec.scale !== "base") return false;
	}
	return true;
}
function indexBasisItems(studio) {
	var items = studio && studio.basis && Array.isArray(studio.basis.items) ? studio.basis.items : [];
	var byId = {};
	items.forEach(function(item) {
		if (item && item.id) byId[item.id] = item;
	});
	return byId;
}
function mergeDomainConstraint(existing, rule) {
	var next = existing ? {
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
	var abs = Math.abs(base);
	if (abs === 0) return 1;
	if (abs < .05) {
		var mag = Math.pow(10, Math.floor(Math.log10(abs)) - 1);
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
	var s = String(value);
	var expIdx = s.indexOf("e-");
	if (expIdx >= 0) {
		var frac = s.slice(0, expIdx).split(".")[1] || "";
		return Number(s.slice(expIdx + 2)) + frac.length;
	}
	var dot = s.indexOf(".");
	return dot >= 0 ? s.length - dot - 1 : 0;
}
function roundCoord(value, step, base) {
	var dp = Math.min(20, Math.max(2, decimalPlaces(step), decimalPlaces(base)));
	return Number(value.toFixed(dp));
}
function driverBounds(base, domain) {
	var abs = Math.abs(base);
	var unitInterval = abs === 0 && domain && domain.min !== void 0 && domain.max !== void 0 && domain.max - domain.min <= 1;
	var span = abs > 0 ? abs * .5 : unitInterval ? domain.max - domain.min : 10;
	var step = unitInterval ? .05 : niceStep(abs);
	var domainMin = domain && domain.min !== void 0 ? domain.min : 0;
	var lowLimit = base >= 0 ? domainMin : -Infinity;
	var highLimit = domain && domain.max !== void 0 ? domain.max : Infinity;
	var maxDownSteps = Number.isFinite(lowLimit) ? Math.floor((base - lowLimit) / step + 1e-9) : Infinity;
	if (domain && domain.strictPositive && base > 0 && roundCoord(base - maxDownSteps * step, step, base) <= 0) maxDownSteps = Math.max(0, maxDownSteps - 1);
	var maxUpSteps = Number.isFinite(highLimit) ? Math.floor((highLimit - base) / step + 1e-9) : Infinity;
	var kDown = Math.min(Math.floor(span / step + 1e-9), Math.max(0, maxDownSteps));
	var kUp = Math.min(Math.ceil(span / step), Math.max(0, maxUpSteps));
	var min = roundCoord(base - kDown * step, step, base);
	var max = roundCoord(base + kUp * step, step, base);
	if (base > 0 && domain && domain.strictPositive && min <= 0) min = base;
	if (max <= min) {
		var fallbackUp = Number.isFinite(highLimit) ? Math.floor((highLimit - min) / step + 1e-9) : 4;
		max = roundCoord(min + step * Math.max(1, Math.min(4, fallbackUp)), step, base);
	}
	return {
		min,
		max,
		step
	};
}
function extractWhatIfDrivers(studio) {
	if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
	var numeric = studio.model.numericBasis;
	var byId = indexBasisItems(studio);
	var domainById = {};
	studio.model.derived.forEach(function(entry) {
		if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
		if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
		WHAT_IF_FORMULAS[entry.formula_ref].params.forEach(function(p) {
			var id = entry.inputs[p];
			var rule = DRIVER_DOMAIN_RULES[entry.formula_ref + ":" + p];
			if (id && rule) domainById[id] = mergeDomainConstraint(domainById[id], rule);
		});
	});
	var seen = {};
	var drivers = [];
	studio.model.derived.forEach(function(entry) {
		if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
		if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
		var formula = WHAT_IF_FORMULAS[entry.formula_ref];
		var args = {};
		if (!formula.params.every(function(p) {
			var id = entry.inputs[p];
			if (!id || !Number.isFinite(Number(numeric[id]))) return false;
			args[p] = Number(numeric[id]);
			return true;
		})) return;
		var domainCheck = WHAT_IF_DOMAIN_CHECKS[entry.formula_ref];
		if (domainCheck && !domainCheck(args)) {
			if (formula.params.some(function(p) {
				var rule = domainById[entry.inputs[p]];
				if (!rule) return false;
				return rule.min !== void 0 && args[p] < rule.min || rule.max !== void 0 && args[p] > rule.max || rule.strictPositive && args[p] <= 0;
			})) return;
		}
		formula.params.forEach(function(p) {
			var id = entry.inputs[p];
			if (!id || seen[id]) return;
			seen[id] = true;
			var base = Number(numeric[id]);
			var meta = byId[id] || {};
			var bounds = driverBounds(base, domainById[id]);
			drivers.push({
				id,
				param: p,
				label: meta.label || p,
				unit: meta.unit || "",
				base,
				min: bounds.min,
				max: bounds.max,
				step: bounds.step
			});
		});
	});
	return drivers;
}
var DEFAULT_METRIC_LABELS = {
	"calc.revenue.v1": "Revenue",
	"calc.cac.v1": "Customer acquisition cost",
	"calc.ltv.v1": "Customer lifetime value",
	"calc.runway.v1": "Cash runway",
	"calc.human_efficiency.v1": "Revenue per employee"
};
function formatWhatIfMetricLabel(t, r) {
	var raw = r && typeof r.label === "string" ? r.label.trim() : "";
	var ref = r && r.formula_ref ? r.formula_ref : "";
	var fallback = DEFAULT_METRIC_LABELS[ref] || "";
	if (raw && raw !== fallback && raw !== r.metric_id && raw !== ref) return raw;
	var key = ref ? "studio.metric." + ref : "";
	var localized = key ? tr(t, key, "") : "";
	if (localized && localized !== key) return localized;
	return raw || r && (r.metric_id || ref) || "";
}
function evaluateWhatIf(studio, overrides) {
	if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
	var baseValues = studio.model.numericBasis;
	var nextValues = Object.assign({}, baseValues, overrides || {});
	var byId = indexBasisItems(studio);
	var out = [];
	studio.model.derived.forEach(function(entry) {
		if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
		if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
		var formula = WHAT_IF_FORMULAS[entry.formula_ref];
		var baseArgs = {};
		var curArgs = {};
		for (var i = 0; i < formula.params.length; i += 1) {
			var p = formula.params[i];
			var id = entry.inputs[p];
			if (!id || !(id in baseValues)) return;
			baseArgs[p] = baseValues[id];
			curArgs[p] = nextValues[id];
		}
		var baseRes = computeWhatIfMetric(entry.formula_ref, baseArgs);
		var curRes = computeWhatIfMetric(entry.formula_ref, curArgs);
		if (!baseRes || !curRes) return;
		out.push({
			metric_id: entry.metric_id || entry.formula_ref,
			label: typeof entry.label === "string" ? entry.label : "",
			formula_ref: entry.formula_ref,
			unit: entry.unit || curRes.unit,
			time_scope: entry.time_scope || "",
			baseValue: baseRes.value,
			currentValue: curRes.value,
			delta: Number((curRes.value - baseRes.value).toFixed(curRes.decimals))
		});
	});
	return out;
}
function buildWhatIfDraft(t, drivers, overrides, results) {
	var parts = (drivers || []).map(function(d) {
		var val = overrides && d.id in overrides ? overrides[d.id] : d.base;
		return d.id + " (" + d.label + "): " + val + (d.unit ? " " + d.unit : "");
	});
	var metrics = (results || []).map(function(r) {
		return formatWhatIfMetricLabel(t, r) + " = " + r.currentValue + (r.unit ? " " + r.unit : "");
	});
	return trParams(t, "studio.whatIfDraft", {
		inputs: parts.join(", "),
		metrics: metrics.join(", ")
	}) || tr(t, "studio.whatIfAsk");
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
function objectRows$1(value) {
	return Array.isArray(value) ? value.filter(function(item) {
		return item && typeof item === "object";
	}) : [];
}
function indexById(items) {
	var map = {};
	(items || []).forEach(function(item) {
		if (item && item.id) map[item.id] = item;
	});
	return map;
}
function WhatIfLab(props) {
	var t = props.t;
	var studio = props.studio;
	var drivers = extractWhatIfDrivers(studio);
	var state = typeof React.useState === "function" ? React.useState({}) : [{}, function() {}];
	var overrides = state[0];
	var setOverrides = state[1];
	var runPathRef = typeof React.useRef === "function" ? React.useRef(props.runPath) : { current: props.runPath };
	if (typeof React.useEffect === "function") React.useEffect(function() {
		if (runPathRef.current !== props.runPath) {
			runPathRef.current = props.runPath;
			setOverrides({});
		}
	}, [props.runPath]);
	if (drivers.length === 0) return null;
	var results = evaluateWhatIf(studio, overrides);
	var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === "function");
	return React.createElement("section", { className: "bsim-card bsim-whatif-lab" }, React.createElement("div", { className: "bsim-card-head" }, React.createElement("div", { className: "bsim-card-title" }, tr(t, "studio.whatIfTitle"), React.createElement(Tag, { tone: "info" }, tr(t, "studio.whatIfReadOnly"))), React.createElement("div", { className: "bsim-studio-actions" }, React.createElement(DshButton, {
		type: "button",
		variant: "ghost",
		size: "sm",
		onClick: function() {
			setOverrides({});
		}
	}, tr(t, "studio.whatIfReset")), canDraft ? React.createElement(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.inputActions.setDraft(buildWhatIfDraft(t, drivers, overrides, results));
			if (typeof props.openView === "function") props.openView("chat", "");
		}
	}, tr(t, "studio.whatIfAsk")) : null)), React.createElement("div", { className: "bsim-whatif-kpis" }, results.map(function(r) {
		var deltaStr = r.delta === 0 ? "±0" : r.delta > 0 ? "+" + r.delta : String(r.delta);
		var auditTip = r.metric_id + " (" + r.formula_ref + ")";
		return React.createElement("div", {
			key: r.metric_id,
			className: "bsim-kpi-box"
		}, React.createElement("div", {
			className: "bsim-kpi-label",
			title: auditTip
		}, formatWhatIfMetricLabel(t, r)), React.createElement("div", { className: "bsim-kpi-num" }, String(r.currentValue) + (r.unit ? " " + r.unit : "")), React.createElement("div", { className: "bsim-kpi-delta" }, deltaStr + " " + tr(t, "studio.vsBase")));
	})), React.createElement("div", { className: "bsim-slider-grid" }, drivers.map(function(d) {
		var current = d.id in overrides ? overrides[d.id] : d.base;
		var sliderId = "bsim-whatif-" + String(d.id).replace(/[^a-zA-Z0-9_-]/g, "_");
		return React.createElement("div", {
			key: d.id,
			className: "bsim-slider-item"
		}, React.createElement("div", { className: "bsim-slider-head" }, React.createElement("span", { className: "bsim-slider-label-wrap" }, React.createElement("label", { htmlFor: sliderId }, d.label), " ", React.createElement(BasisRefChip, {
			t,
			refId: d.id,
			basisMap: props.basisMap,
			sourceMap: props.sourceMap,
			sessionId: props.sessionId,
			runPath: props.runPath,
			openDocument: props.openDocument
		})), React.createElement("strong", null, String(current) + (d.unit ? " " + d.unit : ""))), React.createElement("input", {
			id: sliderId,
			"aria-label": d.label,
			type: "range",
			"data-driver": d.id,
			min: String(d.min),
			max: String(d.max),
			step: String(d.step),
			value: String(current),
			onChange: function(event) {
				var nextVal = Number(event && event.target ? event.target.value : current);
				if (!Number.isFinite(nextVal)) return;
				setOverrides(function(prev) {
					var next = Object.assign({}, prev);
					next[d.id] = nextVal;
					return next;
				});
			}
		}));
	})));
}
function ScenariosCard(props) {
	var t = props.t;
	var scenarios = Array.isArray(props.scenarios) ? props.scenarios : [];
	if (scenarios.length === 0) return null;
	var openScenarios = typeof props.openDocument === "function" && props.runPath ? function() {
		props.openDocument(props.sessionId, props.runPath, "scenarios/SCENARIOS.md");
	} : void 0;
	return React.createElement("section", { className: "bsim-card bsim-card--plain" }, React.createElement("div", { className: "bsim-card-head" }, React.createElement("div", { className: "bsim-card-title" }, tr(t, "studio.scenariosTitle")), openScenarios ? React.createElement(DshButton, {
		type: "button",
		variant: "ghost",
		size: "sm",
		title: "scenarios/SCENARIOS.md",
		onClick: openScenarios
	}, tr(t, "doc.scenarios")) : null), React.createElement("div", { className: "bsim-table-wrap" }, React.createElement("table", { className: "bsim-table" }, React.createElement("thead", null, React.createElement("tr", null, React.createElement("th", null, tr(t, "studio.scenarioCol")), React.createElement("th", null, tr(t, "studio.outputCol")), React.createElement("th", null, tr(t, "view.trigger")), React.createElement("th", null, tr(t, "view.owner")))), React.createElement("tbody", null, scenarios.map(function(row, idx) {
		return React.createElement("tr", { key: "sc-" + idx }, React.createElement("td", null, React.createElement("strong", null, text(row.scenario, ""))), React.createElement("td", null, text(row.outputs, text(row.delta, "—"))), React.createElement("td", null, text(row.trigger, "—")), React.createElement("td", null, text(row.human_owner, "—")));
	})))));
}
function decisionDocument(props) {
	var t = props.t;
	var p = props.p || {};
	var studio = props.studio || {};
	var cwd = props.cwd;
	var b = p.brief || {};
	var call = b.call || {};
	var vm = deriveCaseViewModel({
		projection: p,
		allowImplicitReadiness: true,
		studioDetail: studio,
		studioError: props.studioError,
		readonly: props.readonly,
		onResumePendingCase: props.onResumePendingCase
	});
	var ask = vm.ask;
	var recommendation = vm.recommendation ? tr(t, "recommendation." + vm.recommendation, vm.recommendation) : null;
	var confidence = vm.confidence ? tr(t, "confidence." + vm.confidence, vm.confidence) : null;
	var runPath = vm.runPath;
	var asOf = p.run ? p.run.as_of : null;
	var asOfText = relativeTime(asOf, props.locale || "zh") || text(asOf, "—");
	var basisMap = indexById(studio.basis && studio.basis.items);
	var sourceMap = indexById(studio.sources);
	var hasWhatIf = extractWhatIfDrivers(studio).length > 0;
	var covData = studio.basis && studio.basis.counts && studio.basis.counts.total > 0 ? studio.basis.counts : p.reliability && p.reliability.evidence;
	var heroTone = call.recommendation ? " bsim-studio-hero--" + String(call.recommendation).replace(/[^a-z_]/gi, "") : "";
	var criteriaText = Array.isArray(studio.criteria) && studio.criteria.length ? studio.criteria.slice(0, 2).map(function(c) {
		return c.label || c.id;
	}).filter(Boolean).join(" · ") : tr(t, "view.none");
	var dissentItems = objectRows$1(b.against && b.against.dissent).map(function(item) {
		return tr(t, "brief.againstDissent") + " " + text(item.lens, "") + ": " + text(item.claim, "") + " — " + tr(t, "view.resolve", "resolve") + ": " + text(item.what_would_resolve, text(item.resolved_by, tr(t, "view.none")));
	});
	var redTeamItems = objectRows$1(b.against && b.against.red_team).map(function(item) {
		return tr(t, "brief.againstRedTeam") + ": " + text(item.failure_mode, "") + " — " + tr(t, "view.kill", "kill") + ": " + text(item.kill_criterion, "");
	});
	var againstItems = dissentItems.concat(redTeamItems);
	var canChat = !props.readonly && typeof props.openView === "function";
	var resumeHitl = vm.pendingHitl ? {
		type: vm.pendingHitl.type,
		question: vm.pendingHitl.question || ask && ask.question || ""
	} : null;
	return React.createElement(DshHoverCardGroup, { className: "bsim-studio" }, vm.degraded ? React.createElement("div", { className: "bsim-state bsim-state--error" }, tr(t, "brief.degraded")) : null, vm.errors.studioLoad ? React.createElement("div", { className: "bsim-state bsim-state--error" }, tr(t, "studio.loadError")) : null, vm.errors.studio.length ? React.createElement("div", { className: "bsim-state bsim-state--error" }, tr(t, "studio.partialError") + vm.errors.studio.join("; ")) : null, React.createElement("div", { className: "bsim-studio-topbar" }, React.createElement("div", { className: "bsim-studio-titlewrap" }, React.createElement("strong", { title: text(p.run && p.run.id, "") || void 0 }, tr(t, "view.decision") + " · " + (p.run ? caseQuestion(t, p.run.question) : "")), React.createElement("time", {
		className: "bsim-note",
		dateTime: asOf || void 0,
		title: asOf || void 0,
		style: { margin: 0 }
	}, tr(t, "brief.updated") + " " + asOfText)), React.createElement("div", { className: "bsim-studio-actions" }, React.createElement(FinalLink, {
		cwd,
		sessionId: props.sessionId,
		runPath,
		finalExists: vm.finalExists,
		openDocument: props.openDocument,
		label: tr(t, "brief.final")
	}), canChat ? React.createElement(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.openView("chat", "");
		}
	}, tr(t, "studio.backToChat")) : null, vm.canResumeInChat ? React.createElement(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.onResumePendingCase(runPath, resumeHitl);
		}
	}, tr(t, "viewer.resumePendingInChat")) : null)), React.createElement("section", { className: "bsim-studio-hero" + heroTone }, React.createElement("div", null, React.createElement("div", { className: "bsim-hero-meta" }, recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null, confidence ? React.createElement("span", { className: "bsim-hero-confidence" }, confidence, React.createElement(Meter, {
		level: call.confidence,
		label: confidence
	})) : null), hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText) ? React.createElement(DshMarkdown, {
		className: "bsim-studio-headline",
		text: text(call.confidence_reason, ""),
		t
	}) : React.createElement("p", { className: "bsim-studio-headline" }, text(call.confidence_reason, "")), call.trigger ? React.createElement("p", {
		className: "bsim-note",
		style: { marginTop: 6 }
	}, React.createElement("strong", null, tr(t, "view.trigger") + ": "), call.trigger) : null), React.createElement("div", { className: "bsim-studio-meta-grid" }, React.createElement("div", { className: "bsim-meta-tile" }, React.createElement("div", { className: "bsim-meta-k" }, tr(t, "view.owner")), React.createElement("div", { className: "bsim-meta-v" }, text(call.owner, "—"))), React.createElement("div", { className: "bsim-meta-tile" }, React.createElement("div", { className: "bsim-meta-k" }, tr(t, "view.clock")), React.createElement("div", { className: "bsim-meta-v" }, text(call.clock, "—"))), React.createElement("div", { className: "bsim-meta-tile" }, React.createElement("div", { className: "bsim-meta-k" }, tr(t, "view.reversibility") + " · " + tr(t, "view.review")), React.createElement("div", { className: "bsim-meta-v" }, [call.reversibility ? reversibilityLabel(t, call.reversibility) : null, call.review_date].filter(Boolean).join(" · ") || "—")), React.createElement("div", { className: "bsim-meta-tile" }, React.createElement("div", { className: "bsim-meta-k" }, tr(t, "studio.criteriaTitle")), React.createElement("div", { className: "bsim-meta-v" }, criteriaText)), React.createElement("div", { className: "bsim-meta-tile bsim-meta-tile--full" }, React.createElement("div", { className: "bsim-meta-k" }, tr(t, "process.reliability") + ": " + reliabilityText(t, p.reliability)), React.createElement(EvidenceCoverageBar, {
		t,
		evidence: covData
	})))), React.createElement("div", { className: hasWhatIf ? "bsim-studio-grid-2" : void 0 }, React.createElement("section", { className: "bsim-card" }, React.createElement("div", { className: "bsim-card-head" }, React.createElement("div", { className: "bsim-card-title" }, tr(t, "view.change"))), React.createElement(SensitivityTornado, {
		t,
		change: b.change,
		basisMap,
		sourceMap,
		sessionId: props.sessionId,
		runPath,
		openDocument: props.openDocument
	})), hasWhatIf ? React.createElement(WhatIfLab, {
		key: runPath || "whatif",
		t,
		studio,
		basisMap,
		sourceMap,
		sessionId: props.sessionId,
		runPath,
		openDocument: props.openDocument,
		inputActions: props.inputActions,
		openView: props.openView
	}) : null), React.createElement(PanelSpectrumMatrix, {
		t,
		verdicts: studio.verdicts
	}), React.createElement("div", { className: studio.scenarios && studio.scenarios.length ? "bsim-studio-grid-2" : void 0 }, React.createElement(ScenariosCard, {
		t,
		scenarios: studio.scenarios,
		sessionId: props.sessionId,
		runPath,
		openDocument: props.openDocument
	}), React.createElement("section", { className: "bsim-card bsim-card--plain" }, React.createElement(Section, { title: tr(t, "view.gaps") }, (b.gaps || []).length ? (b.gaps || []).map(function(item, idx) {
		return React.createElement(Paragraph, { key: "gap-" + idx }, text(item.gap, "") + (item.critical ? " (" + tr(t, "process.critical", "critical") + ")" : "") + " — " + text(item.owner, "") + " / " + text(item.route, "") + " / " + text(item.due, ""));
	}) : React.createElement(Paragraph, { muted: true }, tr(t, "view.none"))), React.createElement(Section, { title: tr(t, "view.instrument") }, React.createElement(Paragraph, { muted: true }, text(b.instrument && b.instrument.not_done, tr(t, "view.none")))))), React.createElement("div", { className: "bsim-studio-grid-2" }, React.createElement("section", { className: "bsim-card bsim-card--plain" }, React.createElement("div", {
		className: "bsim-card-title",
		style: { marginBottom: 8 }
	}, tr(t, "view.crux")), (b.crux || []).length ? (b.crux || []).map(function(item, idx) {
		return React.createElement("div", {
			key: "crux-" + idx,
			className: "bsim-crux"
		}, React.createElement("span", { className: "bsim-crux-claim" }, text(item.claim, "") + " — " + text(item.why, "") + " "), (item.refs || []).map(function(refId) {
			return React.createElement(BasisRefChip, {
				key: refId,
				t,
				refId,
				basisMap,
				sourceMap,
				sessionId: props.sessionId,
				runPath,
				openDocument: props.openDocument
			});
		}));
	}) : React.createElement(Paragraph, { muted: true }, tr(t, "view.none"))), React.createElement("section", { className: "bsim-card bsim-card--plain" }, React.createElement("div", {
		className: "bsim-card-title",
		style: { marginBottom: 8 }
	}, tr(t, "view.against")), againstItems.length ? againstItems.map(function(line, idx) {
		return React.createElement(Paragraph, { key: "ag-" + idx }, line);
	}) : React.createElement(Paragraph, { muted: true }, tr(t, "view.none")))), React.createElement("section", { className: "bsim-card bsim-ask" }, p.ask && p.ask.hitl && p.ask.hitl.type ? React.createElement("div", { className: "bsim-hitl-cue" }, React.createElement(Tag, { tone: "warn" }, p.ask.hitl.type === "blocked" ? tr(t, "hitl.blocked") : tr(t, "hitl." + p.ask.hitl.type, p.ask.hitl.type)), p.ask.hitl.type !== "blocked" ? React.createElement("span", {
		className: "bsim-note",
		style: { margin: 0 }
	}, tr(t, "brief.hitlFocus")) : null) : null, React.createElement("div", { className: "bsim-ask-banner" }, React.createElement("div", { style: { flex: "1 1 320px" } }, React.createElement("p", { className: "bsim-ask-question" }, text(ask.question, "")), React.createElement(AskOptions, {
		t,
		ask,
		expanded: true,
		footnote: props.readonly || ask.recorded ? null : tr(t, "view.answerInComposer")
	}), React.createElement("p", { className: "bsim-next" }, React.createElement("strong", null, tr(t, "brief.next") + ": "), nextStepLabel(t, p))), canChat ? React.createElement(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.openView("chat", "");
		}
	}, tr(t, "studio.backToChat")) : null, vm.canResumeInChat ? React.createElement(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.onResumePendingCase(runPath, resumeHitl);
		}
	}, tr(t, "viewer.resumePendingInChat")) : null)), React.createElement("section", { className: "bsim-card bsim-card--plain" }, React.createElement(Section, { title: tr(t, "view.evidence") }, React.createElement("div", null, React.createElement("span", { className: "bsim-note" }, tr(t, "view.source") + ": " + (p.provenance && p.provenance.sources || []).join(", ")), React.createElement("span", {
		className: "bsim-note",
		style: { marginLeft: 12 },
		title: "D-ID"
	}, tr(t, "view.settledJudgments") + ": " + String(p.audit ? p.audit.dids : 0)), React.createElement("span", {
		className: "bsim-note",
		style: { marginLeft: 12 },
		title: "DEC"
	}, tr(t, "view.recordedDecisions") + ": " + String(p.audit ? p.audit.decisions : 0)), EvidenceFooter({
		t,
		cwd,
		sessionId: props.sessionId,
		runPath,
		finalExists: false,
		openDocument: props.openDocument,
		finalLabel: tr(t, "brief.final"),
		steps: p.process && p.process.steps
	})))));
}
function DecisionView(props) {
	var t = props.t || function(key) {
		return key;
	};
	var cwd = props.cwd;
	var key = cwdKey(props, cwd);
	var view = useProjection(key);
	var studioView = useStudio(key);
	var sessionObj = props.useSessions ? props.useSessions(function(state) {
		return state && state.byId ? state.byId[props.sessionId] : void 0;
	}) : void 0;
	React.useEffect(function() {
		return props.embedded ? void 0 : retainDecisionView(props.sessionId);
	}, [props.embedded, props.sessionId]);
	var p = view.data;
	var vm = deriveCaseViewModel({
		view,
		session: props.session || sessionObj,
		cwd,
		missingWorkspace: !cwd && !props.sessionId,
		inputActions: props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	});
	var isBlankViewer = vm.capabilities.readonly;
	var body = null;
	var runPath = vm.runPath;
	if (vm.status === "no-workspace") body = React.createElement(StateBox, null, tr(t, "brief.noWorkspace"));
	else if (vm.status === "loading") body = React.createElement(Skeleton, null);
	else if (vm.status === "run-set") body = React.createElement(RunSetState, {
		t,
		workspace: vm.workspace,
		runSet: cwd
	});
	else if (vm.status === "no-case") body = React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.noCase")), React.createElement("div", null, tr(t, "brief.noCaseHint")));
	else if (vm.status === "error") body = React.createElement(StateBox, { error: true }, tr(t, "brief.error"));
	else if (vm.status === "legacy") body = React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.legacy")), React.createElement(FinalLink, {
		cwd,
		sessionId: props.sessionId,
		runPath,
		finalExists: vm.finalExists,
		openDocument: props.openDocument,
		label: tr(t, "brief.final")
	}));
	else if (vm.status === "not_ready") body = briefNotReady({
		t,
		p,
		cwd,
		sessionId: props.sessionId,
		openDocument: props.openDocument,
		readonly: isBlankViewer,
		inputActions: isBlankViewer ? null : props.inputActions,
		openView: props.openView,
		onResumePendingCase: props.onResumePendingCase
	});
	else body = decisionDocument({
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
	return React.createElement("div", { className: "bsim-view bsim-view--wide" }, body);
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/brief.mjs
/** Against rows are authored JSON; a non-object row is skipped, never dereferenced. */
function objectRows(value) {
	return Array.isArray(value) ? value.filter(function(item) {
		return item && typeof item === "object";
	}) : [];
}
function briefNotReady(props) {
	var t = props.t || function(key) {
		return key;
	};
	var p = props.p || {};
	var missing = Array.isArray(p.missing) ? p.missing : [];
	var completeness = p.readiness && p.readiness.completeness;
	var briefMissing = missing.find(function(item) {
		return item && item.field === "brief";
	});
	var unreadable = briefMissing && (completeness === "unreadable:brief" || !completeness && /unreadable|not valid JSON|Unexpected end|parse/i.test(String(briefMissing.why || "")));
	var vm = deriveCaseViewModel({
		projection: p,
		readonly: props.readonly,
		inputActions: props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	});
	var runPath = vm.runPath;
	var finalExists = vm.finalExists;
	if (unreadable) return React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.unreadable")), React.createElement("div", null, tr(t, "brief.unreadableHint")), React.createElement("div", { className: "bsim-note" }, String(briefMissing.why || "")), React.createElement(FinalLink, {
		cwd: props.cwd,
		sessionId: props.sessionId,
		preferRunHref: props.preferRunHref,
		runPath,
		finalExists,
		openDocument: props.openDocument,
		label: tr(t, "brief.final")
	}));
	var seen = {};
	var humanItems = [];
	missing.forEach(function(item) {
		var key = missingCategoryKey(item && item.field);
		if (!seen[key]) {
			seen[key] = true;
			humanItems.push(key);
		}
	});
	if (humanItems.length === 0) humanItems.push("brief.missingOther");
	var phase = p.run && p.run.phase ? tr(t, "phase." + p.run.phase, p.run.phase) : null;
	var isLive = !props.readonly && Boolean(p.run && p.run.phase && p.run.phase !== "closed");
	var question = p.run && typeof p.run.question === "string" && p.run.question.trim() ? p.run.question.trim() : null;
	var liveSteps = (p.process && Array.isArray(p.process.steps) ? p.process.steps : []).filter(function(step) {
		return step && step.state !== "n/a";
	});
	var stepName = function(stepId) {
		var key = "step." + stepId;
		var mapped = t ? t(key) : null;
		return mapped && mapped !== key ? mapped : tr(t, "phase." + stepId, stepId);
	};
	var canDraft = vm.canDraftInComposer;
	var canResumePending = vm.canResumeInChat;
	var pendingHitl = vm.pendingHitl;
	var pendingAsk = vm.pendingAsk;
	return React.createElement(StateBox, null, React.createElement("div", { className: "bsim-notready-head" }, React.createElement("strong", null, tr(t, isLive ? "brief.inProgress" : "brief.notReady")), phase ? React.createElement(Tag, { tone: isLive ? "info" : "neutral" }, phase) : null, pendingHitl ? React.createElement(Tag, { tone: "warn" }, pendingHitl.type === "blocked" ? tr(t, "hitl.blocked") : tr(t, "hitl." + pendingHitl.type, pendingHitl.type)) : null), question ? React.createElement("p", { className: "bsim-live-question" }, question) : null, liveSteps.length ? React.createElement("div", { className: "bsim-live-steps" }, liveSteps.map(function(step) {
		var dotState = step.state === "ran" ? "done" : step.state === "running" || step.state === "active" ? "active" : step.state === "blocked" || step.state === "unreadable" ? "blocked" : "pending";
		var label = stepName(step.id);
		return React.createElement("span", {
			key: step.id,
			className: "bsim-dock-step",
			title: label
		}, React.createElement(DshStateDot, {
			state: dotState,
			size: 6
		}), React.createElement("span", null, label));
	})) : null, React.createElement("p", { className: "bsim-notready-lead" }, tr(t, "brief.notReadyLead")), React.createElement("ul", { className: "bsim-notready-list" }, humanItems.map(function(key) {
		return React.createElement("li", { key }, tr(t, key));
	})), pendingAsk ? React.createElement("div", {
		className: "bsim-ask",
		style: { marginTop: 8 }
	}, React.createElement("p", { className: "bsim-ask-question" }, text(pendingAsk.question, tr(t, "hitl.question." + pendingHitl.type, ""))), React.createElement(AskOptions, {
		t,
		ask: pendingAsk,
		footnote: props.readonly ? null : tr(t, "brief.answer")
	}), React.createElement("p", { className: "bsim-next" }, React.createElement("strong", null, tr(t, "brief.next") + ": "), nextStepLabel(t, p))) : null, canResumePending ? React.createElement("div", { className: "bsim-notready-actions" }, React.createElement(DshButton, {
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.onResumePendingCase(runPath, {
				type: vm.pendingHitl.type,
				question: vm.pendingHitl.question || pendingAsk && pendingAsk.question || ""
			});
		}
	}, tr(t, "viewer.resumePendingInChat"))) : null, canDraft ? React.createElement("div", { className: "bsim-notready-actions" }, React.createElement(DshButton, {
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.inputActions.setDraft(tr(t, "brief.notReadyDraft"));
			if (typeof props.openView === "function") props.openView("chat", "");
		}
	}, tr(t, "brief.askInChat"))) : null, React.createElement(NotReadyTechDetails, {
		t,
		missing
	}), React.createElement(FinalLink, {
		cwd: props.cwd,
		sessionId: props.sessionId,
		preferRunHref: props.preferRunHref,
		runPath,
		finalExists,
		openDocument: props.openDocument,
		label: tr(t, "brief.final")
	}));
}
function Brief(props) {
	var t = props.t;
	var sessionInfo = props.useSessions ? props.useSessions(function(state) {
		return state && state.byId ? state.byId[props.sessionId] : void 0;
	}) : void 0;
	var cwd = sessionInfo ? sessionInfo.cwd : void 0;
	var view = useProjection(cwdKey(props, cwd));
	var bindRef = React.useRef(null);
	var bindAttemptsRef = React.useRef({
		scope: "",
		count: 0
	});
	var bindRetryState = React.useState(0);
	var bindRetry = bindRetryState[0];
	var setBindRetry = bindRetryState[1];
	var noCase = projectionState(view).kind === "no-case";
	React.useEffect(function() {
		var scope = (props.sessionId || "") + "|" + (cwd || "");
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
		var alive = true;
		var retryTimer = null;
		var scheduleBindRetry = function() {
			if (!alive || retryTimer !== null || typeof setTimeout !== "function") return;
			if (bindAttemptsRef.current.scope !== scope || bindAttemptsRef.current.count >= 3) return;
			bindAttemptsRef.current.count += 1;
			retryTimer = setTimeout(function() {
				retryTimer = null;
				if (alive) setBindRetry(function(value) {
					return value + 1;
				});
			}, POLL_MS);
			if (retryTimer && typeof retryTimer.unref === "function") retryTimer.unref();
		};
		fetch("bizsim/cases", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ paths: [cwd] }),
			cache: "no-store"
		}).then(function(response) {
			return response.ok ? response.json() : null;
		}).then(function(data) {
			if (!alive || !data) return void 0;
			var rows = data.cases || [];
			var match = null;
			for (var i = 0; i < rows.length; i += 1) {
				var runs = rows[i] && rows[i].runs ? rows[i].runs : [];
				for (var j = 0; j < runs.length; j += 1) if (runs[j].isRun && runs[j].sessionId === props.sessionId) {
					match = runs[j];
					break;
				}
				if (match) break;
			}
			if (!match) return void 0;
			var token = props.sessionId + "|" + match.path;
			if (bindRef.current === token) return void 0;
			bindRef.current = token;
			return fetch("bizsim/session/enter", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					sessionId: props.sessionId,
					run: match.path
				}),
				cache: "no-store"
			}).then(function(response) {
				if (!response.ok) {
					if (bindRef.current === token) bindRef.current = null;
					if (alive) scheduleBindRetry();
					return;
				}
				if (alive && typeof view.reload === "function") view.reload();
			}).catch(function() {
				if (bindRef.current === token) bindRef.current = null;
				if (alive) scheduleBindRetry();
			});
		}).catch(function(err) {
			if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: case lookup for auto-bind failed", err);
		});
		return function() {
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
	var p = view.data;
	var vm = deriveCaseViewModel({
		view,
		session: props.session || sessionInfo,
		cwd,
		missingWorkspace: !cwd && !props.sessionId,
		inputActions: props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	});
	var isBlankViewer = vm.capabilities.readonly;
	var level = null;
	var readiness = null;
	var body = null;
	if (p) {
		level = p.process && p.process.level ? tr(t, "level." + p.process.level, p.process.level) : null;
		readiness = p.readiness && p.readiness.state ? {
			label: tr(t, "readiness." + p.readiness.state, p.readiness.state),
			tone: toneForReadiness(p.readiness.state)
		} : null;
	}
	var runPath = vm.runPath;
	if (vm.status === "no-workspace") body = React.createElement(StateBox, null, tr(t, "brief.noWorkspace"));
	else if (vm.status === "loading") body = React.createElement(Skeleton, null);
	else if (vm.status === "run-set") body = React.createElement(RunSetState, {
		t,
		workspace: vm.workspace,
		runSet: cwd
	});
	else if (vm.status === "no-case") body = React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.noCase")), React.createElement("div", null, tr(t, "brief.noCaseHint")));
	else if (vm.status === "error") body = React.createElement(StateBox, { error: true }, tr(t, "brief.error"));
	else if (vm.status === "legacy") body = React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.legacy")), React.createElement(FinalLink, {
		cwd,
		sessionId: props.sessionId,
		runPath,
		finalExists: vm.finalExists,
		openDocument: props.openDocument,
		label: tr(t, "brief.final")
	}));
	else if (vm.status === "not_ready") body = briefNotReady({
		t,
		p,
		cwd,
		sessionId: props.sessionId,
		openDocument: props.openDocument,
		readonly: isBlankViewer,
		inputActions: isBlankViewer ? null : props.inputActions,
		onResumePendingCase: props.onResumePendingCase
	});
	else body = briefDocument({
		t,
		p,
		cwd,
		sessionId: props.sessionId,
		openDocument: props.openDocument,
		onOpenDecision: props.onOpenDecision,
		openView: props.openView,
		readonly: isBlankViewer,
		onResumePendingCase: props.onResumePendingCase
	});
	if (props.embedded) return React.createElement("div", { className: "bsim-embedded" }, body);
	var caseId = p && p.run ? p.run.id : null;
	var header = React.createElement(SurfaceHeader, {
		t,
		title: tr(t, "brief.title"),
		level: [level, caseId].filter(Boolean).join(" · ") || null,
		readiness,
		asOf: p && p.run ? p.run.as_of : null,
		locale: props.locale
	});
	return React.createElement(CockpitShell, {
		kind: "cockpit",
		header,
		children: body
	});
}
function briefDocument(props) {
	var t = props.t;
	var p = props.p;
	var cwd = props.cwd;
	var b = p.brief || {};
	var call = b.call || {};
	var crux = b.crux || [];
	var vm = deriveCaseViewModel({
		projection: p,
		allowImplicitReadiness: true,
		readonly: props.readonly,
		onResumePendingCase: props.onResumePendingCase
	});
	var ask = vm.ask;
	var against = b.against || {};
	var gaps = b.gaps || [];
	var degraded = vm.degraded;
	var recommendation = vm.recommendation ? tr(t, "recommendation." + vm.recommendation, vm.recommendation) : null;
	var confidence = vm.confidence ? tr(t, "confidence." + vm.confidence, vm.confidence) : null;
	var counter = [];
	objectRows(against.dissent).slice(0, 2).forEach(function(item) {
		counter.push({
			label: tr(t, "brief.againstDissent") + " " + text(item.lens, ""),
			body: text(item.claim, "") + (item.what_would_resolve || item.resolved_by ? " — " + tr(t, "view.resolve", "resolve") + ": " + text(item.what_would_resolve, item.resolved_by) : "")
		});
	});
	if (counter.length === 0) objectRows(against.red_team).slice(0, 2).forEach(function(item) {
		counter.push({
			label: tr(t, "brief.againstRedTeam"),
			body: text(item.failure_mode, "") + (item.kill_criterion ? " — " + tr(t, "view.trigger") + ": " + text(item.kill_criterion, "") : "")
		});
	});
	var next = nextStepLabel(t, p);
	var heroTone = call.recommendation ? " bsim-hero--" + String(call.recommendation).replace(/[^a-z_]/gi, "") : "";
	var hitlType = p.ask && p.ask.hitl ? p.ask.hitl.type : null;
	var hitlFocus = hitlType === "H1" || hitlType === "H2" || hitlType === "review_route" || hitlType === "candidate_selection" || hitlType === "candidate_disposition";
	var focusClass = hitlFocus ? "bsim-section--highlight" : void 0;
	return React.createElement("div", { className: "bsim-doc" }, degraded ? React.createElement("div", {
		className: "bsim-state bsim-state--error",
		style: { marginBottom: 10 }
	}, tr(t, "brief.degraded")) : null, React.createElement("section", { className: "bsim-hero" + heroTone }, React.createElement("div", { className: "bsim-hero-meta" }, recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null, confidence ? React.createElement("span", { className: "bsim-hero-confidence" }, confidence, React.createElement(Meter, {
		level: call.confidence,
		label: confidence
	})) : null, typeof props.onOpenDecision === "function" ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		className: "bsim-ml-auto",
		onClick: props.onOpenDecision
	}, tr(t, "ambient.openStudio")) : null), hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText) ? React.createElement(DshMarkdown, {
		className: "bsim-hero-reason",
		text: text(call.confidence_reason, ""),
		t
	}) : React.createElement("p", { className: "bsim-hero-reason" }, text(call.confidence_reason, "")), React.createElement("div", { className: "bsim-brief-meta-strip" }, call.owner ? React.createElement("span", null, tr(t, "view.owner") + ": " + call.owner) : null, call.clock ? React.createElement("span", null, tr(t, "view.clock") + ": " + call.clock) : null, call.reversibility ? React.createElement("span", null, reversibilityLabel(t, call.reversibility)) : null, call.review_date ? React.createElement("span", null, tr(t, "view.review") + ": " + call.review_date) : null), call.trigger ? React.createElement("p", {
		className: "bsim-note",
		style: { marginTop: 2 }
	}, tr(t, "view.trigger") + ": " + call.trigger) : null, p.reliability && p.reliability.evidence ? React.createElement(EvidenceCoverageBar, {
		t,
		evidence: p.reliability.evidence,
		compact: true
	}) : null, React.createElement("p", { className: "bsim-note bsim-reliability" }, React.createElement("strong", null, tr(t, "process.reliability") + ": "), reliabilityText(t, p.reliability)), React.createElement(ValidationConditions, {
		t,
		conditions: vm.conditions
	})), crux.length ? React.createElement(Section, { title: tr(t, "brief.crux") }, crux.slice(0, 3).map(function(item, index) {
		var status = item.status ? tr(t, "crux." + item.status, item.status) : null;
		return React.createElement("div", {
			key: index,
			className: "bsim-crux"
		}, React.createElement("div", { className: "bsim-crux-head" }, React.createElement("span", { className: "bsim-crux-claim" }, text(item.claim, "")), status ? React.createElement(Tag, { tone: item.status === "verified" ? "success" : item.status === "rejected" ? "danger" : "neutral" }, status) : null), item.why ? React.createElement("p", { className: "bsim-crux-why" }, text(item.why, "")) : null, item.falsifier ? React.createElement("p", { className: "bsim-note" }, tr(t, "brief.falsifier") + ": " + text(item.falsifier, "")) : null);
	})) : null, React.createElement(Section, {
		title: tr(t, "brief.against"),
		className: focusClass
	}, counter.length ? React.createElement("div", null, counter.map(function(item, index) {
		return React.createElement(Paragraph, {
			key: index,
			muted: true
		}, item.label + ": " + item.body);
	})) : React.createElement(Paragraph, { muted: true }, tr(t, "brief.noAgainst"))), React.createElement(Section, { title: tr(t, "brief.gaps") }, gaps.length ? React.createElement("div", null, gaps.slice(0, 3).map(function(item, index) {
		var impact = text(item.impact, text(item.why, tr(t, "view.notProvided")));
		return React.createElement(Paragraph, {
			key: index,
			muted: true
		}, text(item.gap, "") + " — " + tr(t, "brief.impact") + ": " + impact + (item.route ? " · " + tr(t, "view.route") + ": " + text(item.route, "") : "") + (item.owner ? " · " + tr(t, "brief.gapOwner") + ": " + text(item.owner, "") : "") + (item.due ? " · " + tr(t, "brief.gapDue") + ": " + text(item.due, "") : ""));
	})) : React.createElement(Paragraph, { muted: true }, tr(t, "brief.noGaps"))), React.createElement(Section, {
		title: tr(t, "brief.ask"),
		className: focusClass
	}, hitlFocus ? React.createElement("div", { className: "bsim-hitl-cue" }, React.createElement(Tag, { tone: "warn" }, tr(t, "hitl." + hitlType, hitlType)), React.createElement("span", {
		className: "bsim-note",
		style: { margin: 0 }
	}, tr(t, "brief.hitlFocus"))) : null, React.createElement("div", { className: "bsim-ask" }, React.createElement("p", { className: "bsim-ask-question" }, text(ask.question, "")), React.createElement(AskOptions, {
		t,
		ask,
		footnote: props.readonly || ask.recorded ? null : tr(t, "brief.answer")
	}), vm.canResumeInChat ? React.createElement("div", { className: "bsim-notready-actions" }, React.createElement(DshButton, {
		variant: "primary",
		size: "sm",
		onClick: function() {
			props.onResumePendingCase(vm.runPath, {
				type: vm.pendingHitl.type,
				question: vm.pendingHitl.question || ask && ask.question || ""
			});
		}
	}, tr(t, "viewer.resumePendingInChat"))) : hitlType && !props.readonly ? React.createElement("div", { className: "bsim-notready-actions bsim-hitl-return" }, typeof props.openView === "function" ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: function() {
			props.openView("chat", "");
		}
	}, tr(t, "brief.answerInChat")) : React.createElement("span", {
		className: "bsim-note",
		style: {
			margin: 0,
			fontWeight: 500
		}
	}, tr(t, "brief.answerInChat"))) : null)), React.createElement("p", { className: "bsim-next" }, React.createElement("strong", null, tr(t, "brief.next") + ": "), next), EvidenceFooter({
		t,
		cwd,
		sessionId: props.sessionId,
		preferRunHref: props.preferRunHref,
		runPath: vm.runPath,
		finalExists: vm.finalExists,
		openDocument: props.openDocument,
		finalLabel: tr(t, "brief.final"),
		steps: p.process && p.process.steps
	}));
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/case-card.mjs
function CasesNavIcon(props) {
	return React.createElement(BizSimMark, { size: props && props.size || 16 });
}
function CaseCard(props) {
	var t = props.t;
	var row = props.row;
	var workspace = props.workspace;
	var busy = props.busy;
	var phase = row.phase ? tr(t, "phase." + row.phase, row.phase) : "—";
	var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, "—");
	var cls = "bsim-case" + (props.selected ? " bsim-case--selected" : "");
	var select = typeof props.onSelect === "function" ? function() {
		props.onSelect(row.path);
	} : void 0;
	var handleKeyDown = select ? function(event) {
		if (!event) return;
		if (event.target !== void 0 && event.currentTarget !== void 0 && event.target !== event.currentTarget) return;
		if (event.key === "Enter" || event.key === " ") {
			if (typeof event.preventDefault === "function") event.preventDefault();
			if (select) select();
		}
	} : void 0;
	var cardProps = select ? {
		className: cls,
		role: "button",
		tabIndex: 0,
		"aria-pressed": Boolean(props.selected),
		onClick: select,
		onKeyDown: handleKeyDown
	} : { className: cls };
	if (row.error) {
		var errorHint = unreadableRowHint(t, row);
		return React.createElement("div", cardProps, React.createElement("p", {
			className: "bsim-case-question-title",
			title: String(row.error)
		}, errorHint), React.createElement("div", { className: "bsim-case-head" }, props.showWorkspace ? React.createElement("span", { className: "bsim-case-ws-pill" }, text(workspace.title, workspace.workspaceId)) : null, React.createElement("span", { className: "bsim-case-slug" }, text(row.slug, "—"))), React.createElement("div", { className: "bsim-case-meta" }, React.createElement(Tag, { tone: "warn" }, tr(t, "cases.unreadable")), React.createElement(DshButton, {
			type: "button",
			disabled: true,
			variant: "ghost",
			size: "sm",
			className: "bsim-ml-auto"
		}, tr(t, "cases.open"))));
	}
	var recLabel = row.recommendation ? tr(t, "recommendation." + row.recommendation, row.recommendation) : null;
	var liveness = props.sessionLiveness || (row.session === "linked" ? "live" : "unlinked");
	var abnormalKey = liveness === "stale" ? "cases.sessionStale" : liveness === "unlinked" ? "cases.unlinked" : null;
	return React.createElement("div", cardProps, React.createElement("div", { className: "bsim-case-row" }, React.createElement("div", { className: "bsim-case-main" }, React.createElement("p", {
		className: "bsim-case-question-title",
		title: text(row.slug, "") || void 0
	}, caseQuestion(t, row.question)), React.createElement("div", { className: "bsim-case-meta" }, recLabel ? React.createElement(Tag, { tone: toneForRecommendation(row.recommendation) }, recLabel) : null, row.pending === "blocked" ? React.createElement(Tag, { tone: "warn" }, tr(t, "cases.blocked")) : row.pending === "human_review" || !row.pending && rowNeedsHuman(row) ? React.createElement(Tag, { tone: "warn" }, tr(t, "cases.humanReview")) : row.pending ? React.createElement(Tag, { tone: "warn" }, tr(t, "cases.pending")) : null, props.current ? React.createElement(Tag, { tone: "success" }, tr(t, "cases.current")) : null, abnormalKey ? React.createElement(Tag, { tone: "warn" }, tr(t, abnormalKey)) : null, props.showWorkspace ? React.createElement("span", { className: "bsim-case-ws-pill" }, text(workspace.title, workspace.workspaceId)) : null, React.createElement("span", null, phase), React.createElement("time", {
		className: "bsim-time",
		dateTime: text(row.updatedAt, ""),
		title: text(row.updatedAt, "")
	}, updated))), React.createElement(DshButton, {
		type: "button",
		disabled: Boolean(busy || props.disableOpen),
		variant: "primary",
		size: "sm",
		className: "bsim-ml-auto",
		onClick: function(event) {
			if (event && typeof event.stopPropagation === "function") event.stopPropagation();
			props.open();
		}
	}, busy ? tr(t, "cases.opening") : tr(t, "cases.open"))));
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/cases.mjs
function unreadableDetailBody(t, row) {
	return React.createElement(StateBox, { error: true }, React.createElement("div", null, unreadableRowHint(t, row)), row && row.error ? React.createElement("p", {
		className: "bsim-note bsim-note--muted",
		style: { marginTop: 6 }
	}, String(row.error)) : null);
}
function CaseDetailPane(props) {
	var t = props.t;
	var selected = props.selected;
	var rowError = selected && selected.row && selected.row.error ? String(selected.row.error) : "";
	var view = useProjection(selected && !rowError ? selected.row.path : null);
	if (!selected) return null;
	var docSessionId = selected.row && selected.row.sessionId || props.sessionId || null;
	var openDetailDocument = typeof props.openWithDoc === "function" ? function(_sid, _rpath, rel) {
		props.openWithDoc(rel);
		return true;
	} : typeof props.openDocument === "function" ? function(sid, rpath, rel) {
		return props.openDocument(sid, rpath, rel) !== false;
	} : void 0;
	var p = view.data;
	var state = projectionState(view);
	var body = rowError ? unreadableDetailBody(t, selected.row) : view.loading && !p ? React.createElement(Skeleton, null) : state.kind === "run-set" ? React.createElement(RunSetState, {
		t,
		workspace: state.workspace,
		runSet: selected.row.path
	}) : state.kind === "no-case" ? React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.noCase")), React.createElement("div", null, tr(t, "brief.noCaseHint"))) : !p ? React.createElement(StateBox, { error: true }, tr(t, "brief.error")) : p.legacy ? React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.legacy")), React.createElement(FinalLink, {
		cwd: selected.row.path,
		sessionId: docSessionId,
		preferRunHref: true,
		runPath: p.run ? p.run.path : selected.row.path,
		finalExists: Boolean(p.final && p.final.exists === true),
		openDocument: openDetailDocument,
		label: tr(t, "brief.final")
	})) : p.readiness && p.readiness.state === "not_ready" ? briefNotReady({
		t,
		p,
		cwd: selected.row.path,
		sessionId: docSessionId,
		preferRunHref: true,
		readonly: true,
		openDocument: openDetailDocument
	}) : briefDocument({
		t,
		p,
		cwd: selected.row.path,
		sessionId: docSessionId,
		preferRunHref: true,
		readonly: true,
		openDocument: openDetailDocument
	});
	var detailTitle = rowError ? text(selected.row.slug, tr(t, "cases.unreadable")) : caseQuestion(t, selected.row.question);
	return React.createElement("aside", {
		className: "bsim-cases-detail",
		"aria-label": selected.row.slug || tr(t, "brief.title")
	}, React.createElement("div", { className: "bsim-cases-detail-head" }, React.createElement("div", { style: {
		minWidth: 0,
		flex: "1 1 200px",
		overflowWrap: "anywhere"
	} }, React.createElement("div", {
		className: "bsim-case-question-title",
		style: { marginBottom: 4 },
		title: text(selected.row.slug, "") || void 0
	}, detailTitle), props.showWorkspace ? React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 6,
		flexWrap: "wrap"
	} }, React.createElement("span", { className: "bsim-case-ws-pill" }, text(selected.workspace.title, selected.workspace.workspaceId))) : null), React.createElement("div", { style: {
		display: "flex",
		gap: 6,
		flexShrink: 0
	} }, React.createElement(DshButton, {
		type: "button",
		variant: "primary",
		size: "sm",
		disabled: Boolean(selected.row.error) || props.busy || props.disableOpen,
		onClick: props.open
	}, props.busy ? tr(t, "cases.opening") : tr(t, "cases.open")), React.createElement(DshButton, {
		type: "button",
		variant: "ghost",
		size: "sm",
		onClick: props.close
	}, tr(t, "cases.closePreview")))), props.openError ? React.createElement("div", {
		className: "bsim-state bsim-state--error bsim-cases-detail-error",
		role: "alert",
		style: { marginBottom: 10 }
	}, tr(t, "cases.openFailed") + ": " + props.openError) : null, body);
}
function filterItems(items, filter, query) {
	var q = String(query || "").trim().toLowerCase();
	return items.filter(function(item) {
		var hasRowError = Boolean(item.row && item.row.error);
		if (filter === "needsYou" && (hasRowError || !rowNeedsHuman(item.row))) return false;
		if (filter === "active" && (hasRowError || isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false;
		if (filter === "closed" && (hasRowError || !isClosedCaseRow(item.row))) return false;
		if (!q) return true;
		return [
			item.workspace.title,
			item.workspace.workspaceId,
			item.row.slug,
			item.row.question
		].join(" ").toLowerCase().indexOf(q) >= 0;
	});
}
function resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, busy, props) {
	return {
		action: hasCustomWorkspace ? typeof props.onNewSimulation === "function" ? props.onNewSimulation : typeof props.onUseDefaultWorkspace === "function" ? props.onUseDefaultWorkspace : null : typeof props.onUseDefaultWorkspace === "function" ? props.onUseDefaultWorkspace : typeof props.onNewSimulation === "function" ? props.onNewSimulation : null,
		label: busy ? tr(t, "settings.switchingWorkspace") : !hasCustomWorkspace && defaultWsName && defaultWsName !== "default-bsim-workspace" ? fill(tr(t, "settings.useDefaultBsimWorkspace"), { name: defaultWsName }) : tr(t, "cases.startFirst")
	};
}
function Cases(props) {
	var t = props.t || function(key) {
		return key;
	};
	var resolvedSessionId = props.useSessions ? props.useSessions(function(state) {
		var byId = state && state.byId ? state.byId : {};
		if (props.sessionId && byId[props.sessionId]) return props.sessionId;
		var keys = Object.keys(byId);
		for (var i = 0; i < keys.length; i += 1) {
			var candidate = byId[keys[i]];
			if (candidate && candidate.retainedBy && (candidate.retainedBy.mainView || 0) > 0) return candidate.id || keys[i];
		}
		return props.sessionId;
	}) : props.sessionId;
	var currentCwd = props.useSessions ? props.useSessions(function(state) {
		var session = state && state.byId && resolvedSessionId ? state.byId[resolvedSessionId] : void 0;
		return session ? session.cwd : void 0;
	}) : void 0;
	var fallbackSessionId = props.useSessions ? props.useSessions(function(state) {
		var byId = state && state.byId ? state.byId : {};
		var keys = Object.keys(byId);
		return keys.length > 0 ? byId[keys[0]] && byId[keys[0]].id || keys[0] : void 0;
	}) : void 0;
	var hookSessionSnapshot = props.useSessions ? props.useSessions(function(state) {
		return state;
	}) : null;
	var sessionsList = props.sessions && props.sessions.list ? props.sessions.list : null;
	var setSessionTick = React.useState(0)[1];
	React.useEffect(function() {
		if (!sessionsList || typeof sessionsList.subscribe !== "function") return void 0;
		return sessionsList.subscribe(function() {
			setSessionTick(function(v) {
				return v + 1;
			});
		});
	}, [sessionsList]);
	var sessionSnapshot = (sessionsList && typeof sessionsList.getSnapshot === "function" ? sessionsList.getSnapshot() : null) || hookSessionSnapshot;
	var refreshState = React.useState(0);
	var refresh = refreshState[0];
	var setRefresh = refreshState[1];
	var filterState = React.useState("all");
	var filter = filterState[0];
	var setFilter = filterState[1];
	var searchState = React.useState("");
	var search = searchState[0];
	var setSearch = searchState[1];
	var selectedState = React.useState(null);
	var selectedPath = selectedState[0];
	var setSelectedPath = selectedState[1];
	var hasHostOverlay = function() {
		return typeof document !== "undefined" && typeof document.querySelector === "function" && Boolean(document.querySelector("[data-shortcut-modal], [role=\"dialog\"], [role=\"menu\"], [role=\"listbox\"]"));
	};
	React.useEffect(function() {
		if (!selectedPath || typeof document === "undefined" || typeof document.addEventListener !== "function") return void 0;
		var onKey = function(event) {
			if (!event || event.key !== "Escape" || event.defaultPrevented) return;
			if (hasHostOverlay()) return;
			setSelectedPath(null);
		};
		document.addEventListener("keydown", onKey);
		return function() {
			document.removeEventListener("keydown", onKey);
		};
	}, [selectedPath]);
	var loaded = useCases(props.workspaces, refresh, resolvedSessionId);
	var view = loaded.view;
	var joined = joinCases(loaded.items, view.rows, loaded.paths);
	var filtered = filterItems(joined.cases, filter, search);
	var selectedItem = selectedPath ? filtered.find(function(item) {
		return normalizePath(item.row.path) === normalizePath(selectedPath);
	}) || null : null;
	var snapshot = loaded.snapshot;
	var workspaceError = snapshot && snapshot.error ? text(snapshot.error.message, String(snapshot.error)) : null;
	var workspacePending = !snapshot || snapshot.phase !== "ready";
	React.useEffect(function() {
		if (selectedPath && !workspacePending && !view.loading && !selectedItem) setSelectedPath(null);
	}, [
		selectedPath,
		workspacePending,
		view.loading,
		selectedItem
	]);
	var openState = React.useState({
		id: null,
		error: null
	});
	var opening = openState[0];
	var setOpening = openState[1];
	var pickState = React.useState({
		busy: false,
		error: null,
		canceled: false,
		workspace: null
	});
	var picking = pickState[0];
	var setPicking = pickState[1];
	var defaultWsState = React.useState({
		busy: false,
		error: null
	});
	var switchingDefault = defaultWsState[0];
	var setSwitchingDefault = defaultWsState[1];
	var hasCustomWorkspace = loaded.items.some(function(w) {
		return Boolean(w && w.path && !isDshDefaultWorkspacePath(w.path));
	});
	var hasAbnormalEmptyRow = Array.isArray(view.rows) && view.rows.some(function(r) {
		return Boolean(r && (r.error || r.legacyRun));
	});
	var defaultWsName = useDefaultWorkspaceName(!workspacePending && !view.loading && !view.error && joined.cases.length === 0 && !hasCustomWorkspace && typeof props.onUseDefaultWorkspace === "function");
	var pickActionRef = React.useRef(null);
	if (!pickActionRef.current) pickActionRef.current = createLatestAction();
	var mountedRef = React.useRef(true);
	React.useEffect(function() {
		mountedRef.current = true;
		return function() {
			mountedRef.current = false;
			if (pickActionRef.current) pickActionRef.current.cancel();
		};
	}, []);
	var retry = function() {
		setRefresh(refresh + 1);
	};
	var retryButton = React.createElement("div", { style: { marginTop: 6 } }, React.createElement(DshButton, {
		type: "button",
		variant: "ghost",
		size: "sm",
		onClick: retry
	}, tr(t, "cases.refresh")));
	var openSeqRef = React.useRef(0);
	function openSelected(workspaceId, runPath, options) {
		if (typeof props.openCase !== "function") {
			setOpening({
				id: null,
				error: tr(t, "cases.noService")
			});
			return;
		}
		var seq = ++openSeqRef.current;
		setOpening({
			id: runPath || workspaceId,
			error: null
		});
		props.openCase(workspaceId, runPath, options).then(function() {
			if (!mountedRef.current || openSeqRef.current !== seq) return;
			setOpening({
				id: null,
				error: null
			});
		}).catch(function(error) {
			if (!mountedRef.current || openSeqRef.current !== seq) return;
			setOpening({
				id: null,
				error: error && error.message ? error.message : String(error)
			});
		});
	}
	var count = joined.cases.length;
	var newAction = React.createElement(DshButton, {
		variant: "primary",
		size: "sm",
		onClick: function() {
			var start = typeof props.onNewSimulation === "function" ? props.onNewSimulation : null;
			if (!start) return;
			Promise.resolve(start()).catch(function(error) {
				setOpening({
					id: null,
					error: error && error.message ? error.message : String(error)
				});
			});
		}
	}, tr(t, "cases.newSession"));
	var renderHeadBar = function(showNewAction) {
		return React.createElement("div", { className: "bsim-cases-head" }, React.createElement("div", { style: {
			display: "flex",
			alignItems: "baseline",
			gap: 10
		} }, React.createElement("h1", null, tr(t, "cases.title")), count ? React.createElement("span", {
			className: "bsim-note",
			style: { margin: 0 }
		}, tr(t, "cases.found").replace("{n}", String(count))) : null), React.createElement("div", { style: {
			display: "flex",
			gap: 8,
			alignItems: "center"
		} }, React.createElement(DshButton, {
			type: "button",
			variant: "ghost",
			size: "sm",
			onClick: retry
		}, tr(t, "cases.refresh")), showNewAction ? newAction : null));
	};
	var headBar = renderHeadBar(count > 0);
	var wrapMaster = function(content, showNewAction) {
		return React.createElement("section", {
			className: "bsim-cases-page",
			"aria-label": tr(t, "cases.title"),
			onKeyDown: function(event) {
				if (event && event.key === "Escape" && !event.defaultPrevented && !hasHostOverlay() && selectedPath) setSelectedPath(null);
			}
		}, React.createElement("div", { className: "bsim-cases-master" }, React.createElement("div", { className: "bsim-cases-inner" }, renderHeadBar(showNewAction !== false), content)));
	};
	if (!props.workspaces) return wrapMaster(React.createElement(StateBox, { error: true }, tr(t, "cases.noService")));
	if (workspaceError) return wrapMaster(React.createElement("div", null, React.createElement(StateBox, { error: true }, tr(t, "cases.error"), retryButton)));
	if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(React.createElement(Skeleton, null), false);
	if (view.error && joined.cases.length === 0) return wrapMaster(React.createElement("div", null, React.createElement(StateBox, { error: true }, tr(t, "cases.error"), retryButton)), false);
	if (joined.cases.length === 0) {
		var emptyPrimary = resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, switchingDefault.busy, props);
		var primaryStart = emptyPrimary.action;
		var primaryLabel = emptyPrimary.label;
		return wrapMaster(React.createElement("div", null, React.createElement(StateBox, null, tr(t, "cases.empty")), React.createElement("p", { className: "bsim-note" }, tr(t, "cases.entryHint")), primaryStart ? React.createElement("div", { style: {
			marginTop: 10,
			display: "flex",
			gap: 8,
			flexWrap: "wrap"
		} }, React.createElement(DshButton, {
			type: "button",
			variant: "primary",
			size: "sm",
			disabled: switchingDefault.busy,
			onClick: function() {
				if (switchingDefault.busy) return;
				setSwitchingDefault({
					busy: true,
					error: null
				});
				Promise.resolve().then(function() {
					return primaryStart();
				}).then(function() {
					setSwitchingDefault({
						busy: false,
						error: null
					});
					retry();
				}).catch(function(error) {
					setSwitchingDefault({
						busy: false,
						error: error && error.message ? error.message : String(error)
					});
				});
			}
		}, primaryLabel)) : null, React.createElement("details", { className: "bsim-cases-advanced" }, React.createElement("summary", null, tr(t, "cases.advancedToggle")), React.createElement("p", {
			className: "bsim-note",
			style: { marginTop: 6 }
		}, tr(t, "cases.pickHint")), React.createElement("div", { style: {
			marginTop: 6,
			display: "flex",
			gap: 8,
			flexWrap: "wrap"
		} }, React.createElement(DshButton, {
			type: "button",
			variant: primaryStart ? "outline" : "primary",
			size: "sm",
			disabled: picking.busy || typeof props.pickProject !== "function",
			onClick: function() {
				if (picking.busy || typeof props.pickProject !== "function") return;
				var timeoutMs = resolvePickerTimeoutMs(props.pickTimeoutMs);
				setPicking({
					busy: true,
					error: null,
					canceled: false,
					workspace: picking.workspace
				});
				pickActionRef.current.run(function() {
					return props.pickProject();
				}, { timeoutMs }).then(function(res) {
					if (!mountedRef.current || res.stale) return;
					var picked = res.value;
					setPicking(function(prev) {
						return {
							busy: false,
							error: null,
							canceled: picked === null,
							workspace: picked || prev.workspace
						};
					});
					if (picked) retry();
				}).catch(function(error) {
					if (!mountedRef.current) return;
					var kind = classifyPickerError(error);
					var msg = kind === "no-picker" ? tr(t, "cases.pickUnavailable") : kind === "timeout" ? tr(t, "cases.pickTimeout") : error && error.message ? error.message : String(error);
					setPicking(function(prev) {
						return {
							busy: false,
							error: msg,
							canceled: false,
							workspace: prev.workspace
						};
					});
				});
			}
		}, picking.busy ? tr(t, "cases.picking") : tr(t, "cases.pickProject")))), switchingDefault.error ? React.createElement("p", { className: "bsim-state bsim-state--error" }, tr(t, "settings.switchFailed") + ": " + switchingDefault.error) : null, picking.canceled ? React.createElement("p", { className: "bsim-note" }, tr(t, "cases.pickCanceled")) : null, picking.error ? React.createElement("p", { className: "bsim-state bsim-state--error" }, tr(t, "cases.pickFailed") + ": " + picking.error) : null, joined.notRun && hasAbnormalEmptyRow ? React.createElement("p", { className: "bsim-note" }, tr(t, "cases.notRun") + ": " + joined.notRun) : null), false);
	}
	var hostBound = !!view && view.currentRun !== void 0;
	var boundRun = hostBound ? view.currentRun : currentCwd;
	if (!hostBound) {
		for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) if (resolvedSessionId && joined.cases[boundIndex].row.sessionId === resolvedSessionId) {
			boundRun = joined.cases[boundIndex].row.path;
			break;
		}
	}
	var groups = groupCases(filtered, boundRun);
	var openItem = function(item, openDoc) {
		if (!item || item.row.error) return;
		openSelected(item.workspace.workspaceId, item.row.path, {
			view: true,
			workspacePath: item.workspace.path,
			sessionId: item.row.sessionId || void 0,
			openDoc
		});
	};
	var anyOpening = opening.id !== null;
	var showWorkspace = joined.workspaceCount > 1;
	var renderGroup = function(key, label, items) {
		if (!items.length) return null;
		return React.createElement(Section, {
			key,
			title: label
		}, React.createElement("div", { className: "bsim-list" }, items.map(function(item) {
			return React.createElement(CaseCard, {
				key: item.row.path,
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
				onSelect: function(nextPath) {
					setSelectedPath(nextPath);
				},
				open: function() {
					openItem(item);
				}
			});
		})));
	};
	var filters = [
		["all", "cases.filterAll"],
		["needsYou", "cases.filterAttention"],
		["active", "cases.filterActive"],
		["closed", "cases.filterClosed"]
	];
	var searchProps = {
		type: "search",
		"aria-label": tr(t, "cases.searchPlaceholder"),
		placeholder: tr(t, "cases.searchPlaceholder"),
		value: search,
		onChange: function(event) {
			setSearch(event && event.target ? event.target.value : "");
		}
	};
	var masterContent = React.createElement("div", { className: "bsim-cases-master" }, React.createElement("div", { className: "bsim-cases-inner" }, headBar, React.createElement("div", {
		className: "bsim-filter-row",
		role: "group",
		"aria-label": tr(t, "cases.title")
	}, filters.map(function(pair) {
		var active = filter === pair[0];
		return React.createElement("button", {
			key: pair[0],
			type: "button",
			"aria-pressed": active,
			className: "bsim-filter-pill" + (active ? " bsim-filter-pill--active" : ""),
			onClick: function() {
				setFilter(pair[0]);
			}
		}, tr(t, pair[1]));
	})), React.createElement("div", { className: "bsim-search-row" }, React.createElement(hasDshPrimitives() || PRIMITIVES && isHostPrimitive(PRIMITIVES.Input) ? DshInput : "input", searchProps)), view.error ? React.createElement("div", {
		className: "bsim-state bsim-state--error",
		style: { marginBottom: 10 }
	}, tr(t, "cases.error"), retryButton) : null, opening.error ? React.createElement("div", {
		className: "bsim-state bsim-state--error",
		style: { marginBottom: 10 }
	}, tr(t, "cases.openFailed") + ": " + opening.error) : null, joined.notRun ? React.createElement("p", { className: "bsim-note" }, tr(t, "cases.notRun") + ": " + joined.notRun) : null, filtered.length === 0 ? React.createElement(StateBox, null, tr(t, "cases.noMatches")) : null, renderGroup("needsYou", tr(t, "cases.needsYou"), groups.needsYou), renderGroup("active", tr(t, "cases.active"), groups.active), renderGroup("closed", tr(t, "cases.closed"), groups.closed), renderGroup("unreadable", tr(t, "cases.unreadableGroup"), groups.unreadable)));
	return React.createElement("section", {
		className: "bsim-cases-page" + (selectedItem ? " bsim-cases-page--detail" : ""),
		"aria-label": tr(t, "cases.title"),
		onKeyDown: function(event) {
			if (event && event.key === "Escape" && !event.defaultPrevented && !hasHostOverlay() && selectedItem) setSelectedPath(null);
		}
	}, masterContent, selectedItem ? React.createElement(CaseDetailPane, {
		t,
		selected: selectedItem,
		showWorkspace,
		sessionId: selectedItem.row && selectedItem.row.sessionId || resolvedSessionId || fallbackSessionId || null,
		openDocument: props.openDocument,
		openWithDoc: typeof props.openCase === "function" ? function(rel) {
			openItem(selectedItem, rel);
		} : void 0,
		openError: opening.error,
		busy: Boolean(opening.id === selectedItem.row.path),
		disableOpen: anyOpening && opening.id !== selectedItem.row.path,
		open: function() {
			openItem(selectedItem);
		},
		close: function() {
			setSelectedPath(null);
		}
	}) : null);
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/process.mjs
function subagentChatAddress(parentSessionId, childSessionId, mode) {
	var validMode = mode === "one-shot" || mode === "continuable" ? mode : "unknown";
	return "dsh-resource://subagentchat/session/" + encodeURIComponent(String(childSessionId || "")) + "?parent=" + encodeURIComponent(String(parentSessionId || "")) + "&mode=" + encodeURIComponent(validMode);
}
function collectSubagents(d) {
	return (Array.isArray(d && d.subagents) ? d.subagents : []).filter(function(item) {
		return item && item.sessionId;
	});
}
function ProcessTab(props) {
	var t = props.t;
	var cwd = props.useSessions ? props.useSessions(function(state) {
		var session = state && state.byId ? state.byId[props.sessionId] : void 0;
		return session ? session.cwd : void 0;
	}) : void 0;
	var key = cwdKey(props, cwd);
	var base = useProjection(key);
	var detail = useProcess(key);
	var p = base.data;
	var d = detail.data;
	var vm = deriveCaseViewModel({
		view: base,
		processDetail: d,
		missingWorkspace: !cwd && !props.sessionId
	});
	var level = p && p.run ? p.run.id : null;
	var readiness = p && p.readiness && p.readiness.state ? {
		label: tr(t, "readiness." + p.readiness.state, p.readiness.state),
		tone: toneForReadiness(p.readiness.state)
	} : null;
	var body = null;
	if (vm.status === "no-workspace") body = React.createElement(StateBox, null, tr(t, "brief.noWorkspace"));
	else if (vm.status === "loading") body = React.createElement(Skeleton, null);
	else if (vm.status === "run-set") body = React.createElement(RunSetState, {
		t,
		workspace: vm.workspace,
		runSet: cwd
	});
	else if (vm.status === "no-case") body = React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.noCase")), React.createElement("div", null, tr(t, "brief.noCaseHint")));
	else if (vm.status === "error") body = React.createElement(StateBox, { error: true }, tr(t, "brief.error"));
	else if (vm.status === "legacy") body = React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.legacy")), React.createElement(FinalLink, {
		cwd,
		sessionId: props.sessionId,
		runPath: vm.runPath,
		finalExists: vm.finalExists,
		openDocument: props.openDocument,
		label: tr(t, "brief.final")
	}));
	else if (detail.loading && !d) body = React.createElement(Skeleton, null);
	else if (!d) body = React.createElement(StateBox, { error: true }, tr(t, "process.error"));
	else if (vm.status === "not_ready" && !d) body = React.createElement(StateBox, null, React.createElement("div", null, tr(t, "brief.notReady")), React.createElement(FinalLink, {
		cwd,
		sessionId: props.sessionId,
		runPath: vm.runPath,
		finalExists: vm.finalExists,
		openDocument: props.openDocument,
		label: tr(t, "brief.final")
	}));
	else body = processDocument({
		t,
		p,
		d,
		cwd,
		sessionId: props.sessionId,
		locale: props.locale,
		openDocument: props.openDocument,
		openResource: props.openResource
	});
	if (props.embedded) return React.createElement("div", { className: "bsim-embedded" }, body);
	var header = React.createElement(SurfaceHeader, {
		t,
		title: tr(t, "process.title"),
		level,
		readiness,
		asOf: p && p.run ? p.run.as_of : null,
		locale: props.locale
	});
	return React.createElement(CockpitShell, {
		kind: "process",
		header,
		children: body
	});
}
function processDocument(props) {
	var t = props.t;
	var p = props.p;
	var d = props.d;
	var scope = d.scope || {
		kind: "unknown",
		counts: {}
	};
	var scopeText = scope.kind === "simulated" ? tr(t, "process.scopeSimulated") : scope.kind === "human" ? tr(t, "process.scopeHuman") : scope.kind === "mixed" ? trParams(t, "process.scopeMixed", {
		o: scope.counts && scope.counts.operator || 0,
		u: scope.counts && scope.counts.user || 0
	}) : tr(t, "process.scopeUnknown");
	var scopeTone = scope.kind === "simulated" || scope.kind === "mixed" ? "warn" : "neutral";
	var exceptions = (d.phases || []).filter(function(phase) {
		return phase.exception;
	});
	var attempts = (d.gates || []).reduce(function(sum, gate) {
		return sum + (gate.attempts || 0);
	}, 0);
	var fails = (d.gates || []).reduce(function(sum, gate) {
		return sum + (gate.fails || 0);
	}, 0);
	var techTitle = tr(t, "process.techDetail") + " · " + trParams(t, "process.techSummary", {
		attempts,
		fails
	});
	var subagents = collectSubagents(d);
	var vm = deriveCaseViewModel({
		projection: p,
		processDetail: d
	});
	var conditions = vm.conditions;
	var detailErrors = vm.errors.process;
	return React.createElement("div", { className: "bsim-doc" }, detailErrors.length ? React.createElement("div", {
		className: "bsim-state bsim-state--error",
		style: { marginBottom: 10 }
	}, React.createElement("div", null, tr(t, "process.degraded")), React.createElement("div", {
		className: "bsim-note",
		style: {
			marginTop: 4,
			marginBottom: 0
		}
	}, detailErrors.slice(0, 5).join("; "))) : null, React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 8,
		flexWrap: "wrap",
		marginBottom: 8
	} }, React.createElement(Tag, { tone: scopeTone }, scopeText), React.createElement("span", {
		className: "bsim-note",
		style: { margin: 0 }
	}, tr(t, "process.notBoard"))), exceptions.length ? React.createElement(Section, { title: tr(t, "process.exceptionTitle") }, exceptions.map(function(phase) {
		return React.createElement("p", {
			key: phase.id,
			className: "bsim-exception"
		}, tr(t, "phase." + phase.id, phase.id) + ": " + exceptionText(t, phase.exception));
	})) : null, React.createElement(Section, { title: tr(t, "process.phases") }, React.createElement("div", { className: "bsim-rail" }, d.phases.map(function(phase) {
		var stage = phase.stage || phase.state;
		var stageLabel = tr(t, "process.stage." + stage, stage);
		return React.createElement("div", {
			key: phase.id,
			className: "bsim-phase" + (stage === "active" ? " bsim-phase--current" : "") + (stage === "blocked" ? " bsim-phase--blocked" : "")
		}, React.createElement(DshStateDot, {
			state: stage,
			style: { marginTop: 5 }
		}), React.createElement("span", { className: "bsim-phase-id" }, tr(t, "phase." + phase.id, phase.id)), React.createElement("span", {
			className: "bsim-note",
			style: { margin: 0 }
		}, stageLabel), React.createElement("div", { className: "bsim-phase-meta" }, React.createElement("span", null, summaryText(t, phase.summary)), phase.exception ? React.createElement("span", { className: "bsim-exception" }, exceptionText(t, phase.exception)) : null));
	}))), React.createElement("details", { className: "bsim-tech" }, React.createElement("summary", null, techTitle), React.createElement("div", { style: { marginTop: 6 } }, (d.phases || []).map(function(phase) {
		return React.createElement("div", {
			key: phase.id,
			className: "bsim-tech-phase"
		}, React.createElement("strong", null, tr(t, "phase." + phase.id, phase.id)), (phase.gates || []).map(function(gate) {
			return React.createElement(Row, {
				key: gate.gate,
				label: gate.gate,
				value: gate.last + " · " + gate.attempts + " / " + gate.fails
			});
		}));
	}), function() {
		var checks = d.checks || {
			total: 0,
			shown: 0,
			rows: []
		};
		return React.createElement(React.Fragment || "div", null, React.createElement("div", null, React.createElement("span", { className: "bsim-note" }, (checks.total || 0) + " → " + (checks.shown || 0)), d.truncated ? React.createElement(Tag, { tone: "warn" }, tr(t, "process.truncated")) : null), checks.rows && checks.rows.length ? React.createElement("div", { style: { marginTop: 4 } }, checks.rows.slice(-10).reverse().map(function(row) {
			return React.createElement(Row, {
				key: row.at + row.gate + row.result,
				label: row.gate,
				value: row.result + " · " + (relativeTime(row.at, localeOf(props)) || row.at)
			});
		})) : React.createElement(Paragraph, { muted: true }, tr(t, "process.noChecks")));
	}())), d.verdicts && d.verdicts.length ? React.createElement(Section, { title: tr(t, "process.verdicts") }, d.verdicts.map(function(verdict) {
		return React.createElement("div", {
			key: verdict.lens,
			className: "bsim-verdict"
		}, React.createElement("div", { style: {
			display: "flex",
			alignItems: "center",
			gap: 8,
			flexWrap: "wrap"
		} }, React.createElement("strong", null, verdict.lens), React.createElement(Tag, { tone: verdict.verdict === "conditional" ? "warn" : verdict.verdict === "oppose" || verdict.verdict === "strong_oppose" ? "danger" : "neutral" }, verdictLabel(t, verdict.verdict)), function() {
			var conf = confidenceDisplay(verdict.confidence);
			return conf ? React.createElement("span", {
				className: "bsim-note",
				style: { margin: 0 }
			}, conf.spaced) : null;
		}()), verdict.dissent ? React.createElement("p", { className: "bsim-note" }, tr(t, "process.dissent") + ": " + verdict.dissent) : null);
	})) : null, d.pev && d.pev.iteration ? React.createElement(Section, { title: tr(t, "process.pev") }, React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 8,
		flexWrap: "wrap"
	} }, React.createElement(Tag, { tone: d.pev.verdict === "pass" ? "success" : "danger" }, tr(t, "process.verdict." + d.pev.verdict, d.pev.verdict || "—")), function() {
		var findings = d.pev && d.pev.findings || {
			total: 0,
			minor: 0,
			major: 0,
			critical: 0
		};
		return React.createElement("span", {
			className: "bsim-note",
			style: { margin: 0 }
		}, d.pev.iteration + " · " + tr(t, "process.findings") + " " + (findings.total || 0) + " (" + (findings.minor || 0) + " " + tr(t, "process.minor", "minor") + " / " + (findings.major || 0) + " " + tr(t, "process.major", "major") + " / " + (findings.critical || 0) + " " + tr(t, "process.critical", "critical") + ")");
	}()), d.pev.items && d.pev.items.length ? React.createElement("div", { style: { marginTop: 6 } }, d.pev.items.map(function(item) {
		var sev = item && item.severity ? String(item.severity) : "";
		var sevLabel = sev ? tr(t, "process." + sev.toLowerCase(), sev) : "";
		return React.createElement(Paragraph, {
			key: item.id,
			muted: true
		}, item.id + " " + sevLabel + " — " + item.summary);
	})) : null, React.createElement(ValidationConditions, {
		t,
		conditions
	})) : conditions.length ? React.createElement(Section, { title: tr(t, "process.conditions") }, React.createElement(ValidationConditions, {
		t,
		conditions,
		hideTitle: true
	})) : null, d.hitl && d.hitl.length ? React.createElement(Section, { title: tr(t, "process.hitl") }, d.hitl.map(function(row) {
		return React.createElement(Row, {
			key: row.id,
			label: row.id + " · " + tr(t, "hitl." + row.type, row.type),
			value: tr(t, "hitl.option." + row.option, row.option) + " · " + tr(t, "hitl.owner." + row.owner, row.owner) + " · " + tr(t, "hitl.status." + row.status, row.status)
		});
	})) : null, subagents.length && props.sessionId && typeof props.openResource === "function" ? React.createElement(Section, { title: tr(t, "process.subagentSection") }, React.createElement("div", { className: "bsim-doc-actions" }, subagents.map(function(sub) {
		var available = sub.available !== false;
		var roleText = sub.role ? tr(t, "tool.role." + sub.role, sub.role) : "";
		var label = tr(t, "process.openSubagent") + (roleText ? " (" + roleText + ")" : "");
		return React.createElement(DshButton, {
			key: sub.sessionId,
			variant: "ghost",
			size: "sm",
			disabled: !available,
			title: available ? void 0 : tr(t, "process.subagentUnavailable"),
			onClick: available ? function() {
				props.openResource(subagentChatAddress(props.sessionId, sub.sessionId, sub.mode), { preferNewPane: true });
			} : void 0
		}, available ? label : label + " · " + tr(t, "process.subagentUnavailable"));
	}))) : null, EvidenceFooter({
		t,
		cwd: props.cwd,
		sessionId: props.sessionId,
		runPath: p.run && p.run.path,
		finalExists: Boolean(p && p.final && p.final.exists === true),
		openDocument: props.openDocument,
		finalLabel: tr(t, "brief.final"),
		steps: p.process && p.process.steps
	}));
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs
var HUB_SECTIONS = [
	"brief",
	"process",
	"settings"
];
var hubInstanceSeq = 0;
function normalizeHubSection(value) {
	var raw = typeof value === "string" ? value.trim().toLowerCase() : "";
	return HUB_SECTIONS.indexOf(raw) >= 0 ? raw : "brief";
}
function readNavigation(props, tabInfo) {
	var tabNav = tabInfo && tabInfo.tab && tabInfo.tab.navigation ? tabInfo.tab.navigation : null;
	var directNav = props && props.navigation ? props.navigation : null;
	var params = tabNav && tabNav.params || directNav && directNav.params || props && props.params || null;
	var rawSection = params && params.section || (props ? props.section : null);
	var revision = tabNav && tabInfo && tabNav.revision !== void 0 ? tabNav.revision : directNav && directNav.revision !== void 0 ? directNav.revision : void 0;
	return {
		explicit: Boolean(rawSection),
		section: normalizeHubSection(rawSection),
		revision
	};
}
/**
* Unified right-sidebar BizSim workbench keeping orthogonal primary tabs
* (`Brief | Process`) while allowing `settings` only as an explicit secondary
* view with a one-click return bar (legacy `decision` maps back to `brief`).
*/
function CockpitHub(props) {
	var t = props.t || function(key) {
		return key;
	};
	var nav = readNavigation(props, typeof props.useTabInfo === "function" ? props.useTabInfo() : null);
	var state = React.useState(nav.section);
	var section = state[0];
	var setSection = state[1];
	var sessionInfo = props.useSessions ? props.useSessions(function(s) {
		return s && s.byId ? s.byId[props.sessionId] : void 0;
	}) : void 0;
	var p = useProjection(cwdKey(props, sessionInfo ? sessionInfo.cwd : void 0)).data;
	var level = p && p.process && p.process.level ? tr(t, "level." + p.process.level, p.process.level) : null;
	var caseLabel = p && p.run ? caseQuestion(t, p.run.question) : null;
	var readiness = p && p.readiness && p.readiness.state ? {
		label: tr(t, "readiness." + p.readiness.state, p.readiness.state),
		tone: toneForReadiness(p.readiness.state)
	} : null;
	React.useEffect(function() {
		if (nav.explicit || nav.revision !== void 0) setSection(nav.section);
	}, [
		nav.explicit,
		nav.section,
		nav.revision
	]);
	var nativeId = typeof React.useId === "function" ? React.useId() : null;
	var uid = React.useState(function() {
		hubInstanceSeq += 1;
		return nativeId || "bsim-hub-" + hubInstanceSeq;
	})[0];
	var items = [{
		value: "brief",
		label: tr(t, "hub.brief"),
		id: uid + "-tab-brief",
		panelId: uid + "-panel-brief"
	}, {
		value: "process",
		label: tr(t, "process.title"),
		id: uid + "-tab-process",
		panelId: uid + "-panel-process"
	}];
	var effectiveSection = section === "process" || section === "settings" ? section : "brief";
	var isSecondary = effectiveSection === "settings";
	var secondaryTitle = tr(t, "settings.title");
	var childProps = Object.assign({}, props, { embedded: true });
	var activePanel = effectiveSection === "process" ? React.createElement(ProcessTab, childProps) : effectiveSection === "settings" ? React.createElement(SettingsTab, childProps) : React.createElement(Brief, childProps);
	return React.createElement(CockpitShell, {
		kind: "cockpit",
		header: React.createElement(SurfaceHeader, {
			t,
			title: tr(t, "tab.title"),
			level: [level, caseLabel].filter(Boolean).join(" · ") || null,
			levelTitle: p && p.run ? p.run.id : void 0,
			readiness,
			asOf: p && p.run ? p.run.as_of : null,
			locale: props.locale
		}),
		children: React.createElement("div", { className: "bsim-hub" }, isSecondary ? React.createElement("div", { className: "bsim-hub-subbar" }, React.createElement(DshButton, {
			variant: "ghost",
			size: "sm",
			onClick: function() {
				setSection("brief");
			}
		}, tr(t, "hub.backToBrief")), React.createElement("span", { className: "bsim-hub-subbar-title" }, secondaryTitle)) : React.createElement("div", { className: "bsim-segmented" }, React.createElement(DshSegmentedTabs, {
			items,
			value: effectiveSection,
			onChange: setSection,
			label: tr(t, "tab.title")
		})), isSecondary ? React.createElement("div", {
			role: "region",
			"aria-label": secondaryTitle
		}, activePanel) : React.createElement("div", {
			role: "tabpanel",
			id: uid + "-panel-" + effectiveSection,
			"aria-labelledby": uid + "-tab-" + effectiveSection
		}, activePanel))
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
var CASE_PATH_RE = /^((?:[\s\S]*[/\\])?runs[/\\](?![._])[^/\\]+)[/\\]/;
var FINAL_RE = /[/\\]deliverables[/\\]FINAL\.md$/i;
function matchCaseDocPath(absolutePath) {
	if (typeof absolutePath !== "string" || !absolutePath) return null;
	var m = absolutePath.match(CASE_PATH_RE);
	if (!m) return null;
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
	var target = normalizeRunKey(runRoot);
	if (!target) return null;
	var keys = Object.keys(store);
	for (var i = 0; i < keys.length; i += 1) {
		var key = keys[i];
		var entry = store[key];
		var p = entry && entry.data;
		if (!p || !p.brief || !p.brief.call) continue;
		var runPath = normalizeRunKey(p.run && p.run.path);
		var keyPath = /^session:/.test(key) ? null : normalizeRunKey(key);
		if (runPath !== target && keyPath !== target) continue;
		var summary = [
			p.run && p.run.id ? p.run.id : "",
			p.brief.call.recommendation || "",
			p.brief.call.confidence_reason || ""
		].filter(Boolean).join("\n");
		if (summary) return summary;
	}
	return null;
}
function parseFinalJson(raw) {
	try {
		var val = JSON.parse(raw);
		if (!val || typeof val !== "object" || Array.isArray(val)) return null;
		return val;
	} catch (err) {
		if (err instanceof SyntaxError) return null;
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: final json parse", err);
		return null;
	}
}
function cachedFallbackResult(runRoot) {
	var fallback = cachedBriefText(runRoot);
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
	return fetch("bizsim/final?run=" + encodeURIComponent(runRoot), { cache: "no-store" }).then(function(response) {
		if (response.status === 404) return cachedFallbackResult(runRoot);
		if (!response.ok) return {
			status: "failed",
			text: null
		};
		return response.text().then(function(raw) {
			var trimmed = typeof raw === "string" ? raw.trim() : "";
			if (!trimmed) return cachedFallbackResult(runRoot);
			var obj = trimmed.charAt(0) === "{" ? parseFinalJson(raw) : null;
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
		});
	}).catch(function(err) {
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: final read failed", err);
		return {
			status: "failed",
			text: null
		};
	});
}
function resolveHeaderElement(node) {
	var cur = node && node.parentElement ? node.parentElement : null;
	while (cur) {
		if ((typeof getComputedStyle === "function" ? getComputedStyle(cur) && getComputedStyle(cur).display || "" : cur.style && cur.style.display || "") !== "contents") return cur;
		cur = cur.parentElement || null;
	}
	return null;
}
function isCompactHeaderViewport(headerEl) {
	if (headerEl && typeof headerEl.clientWidth === "number" && headerEl.clientWidth > 0 && headerEl.clientWidth < 300) return true;
	return typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth > 0 && window.innerWidth <= 480;
}
function horizontalClipBounds(barEl) {
	var vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0;
	var minLeft = vw > 0 ? 8 : -Infinity;
	var maxRight = vw > 0 ? vw - 8 : Infinity;
	for (var cur = barEl && barEl.parentElement ? barEl.parentElement : null; cur; cur = cur.parentElement || null) {
		var style = typeof getComputedStyle === "function" ? getComputedStyle(cur) : cur.style || null;
		var ox = style && (style.overflowX || style.overflow);
		if (style && style.display !== "contents" && (ox === "hidden" || ox === "clip" || ox === "auto" || ox === "scroll") && typeof cur.getBoundingClientRect === "function") {
			var cr = cur.getBoundingClientRect();
			if (cr && cr.width >= 180) {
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
	if (!barEl || typeof barEl.getBoundingClientRect !== "function") return 0;
	var rect = barEl.getBoundingClientRect();
	if (!rect) return 0;
	var measuredWidth = floatingEl && typeof floatingEl.getBoundingClientRect === "function" ? floatingEl.getBoundingClientRect().width : 0;
	var width = measuredWidth > 0 ? measuredWidth : fallbackWidth;
	var bounds = horizontalClipBounds(barEl);
	if (!Number.isFinite(bounds.maxRight) || !Number.isFinite(bounds.minLeft)) return 0;
	var offset = 0;
	var leftEdge = rect.right - width;
	if (rect.right > bounds.maxRight) offset = rect.right - bounds.maxRight;
	else if (leftEdge < bounds.minLeft) offset = -Math.min(bounds.minLeft - leftEdge, Math.max(0, bounds.maxRight - rect.right));
	return Math.round(offset);
}
function CaseDocActions(props) {
	var t = props.t || function(k) {
		return k;
	};
	var statusState = React.useState({
		runRoot: null,
		status: "idle"
	});
	var setStatusState = statusState[1];
	var compactState = typeof React.useState === "function" ? React.useState(function() {
		return isCompactHeaderViewport(null);
	}) : [isCompactHeaderViewport(null), function() {}];
	var compact = compactState[0];
	var setCompact = compactState[1];
	var menuState = typeof React.useState === "function" ? React.useState(false) : [false, function() {}];
	var openMenu = menuState[0];
	var setOpenMenu = menuState[1];
	var alignStartState = typeof React.useState === "function" ? React.useState(false) : [false, function() {}];
	var alignMenuStart = alignStartState[0];
	var setAlignMenuStart = alignStartState[1];
	var menuRightState = typeof React.useState === "function" ? React.useState(0) : [0, function() {}];
	var menuRightOffset = menuRightState[0];
	var setMenuRightOffset = menuRightState[1];
	var statusRightState = typeof React.useState === "function" ? React.useState(0) : [0, function() {}];
	var statusRightOffset = statusRightState[0];
	var setStatusRightOffset = statusRightState[1];
	var barRef = typeof React.useRef === "function" ? React.useRef(null) : { current: null };
	var triggerRef = typeof React.useRef === "function" ? React.useRef(null) : { current: null };
	var statusTimerRef = typeof React.useRef === "function" ? React.useRef(null) : { current: null };
	var matched = matchCaseDocPath(props && props.absolutePath);
	if (typeof usePopoverDismiss === "function") usePopoverDismiss(openMenu, function() {
		setOpenMenu(false);
	}, barRef, triggerRef);
	var shouldAlignMenuStart = function() {
		if (!barRef.current || typeof barRef.current.getBoundingClientRect !== "function") return false;
		var rect = barRef.current.getBoundingClientRect();
		var vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : 0;
		if (!rect || vw <= 0) return false;
		var menuEl = typeof barRef.current.querySelector === "function" ? barRef.current.querySelector(".bsim-doc-actions-menu") : null;
		var menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === "function" ? menuEl.getBoundingClientRect().width : 0) || 210;
		return rect.right - menuWidth < 8 && rect.left + menuWidth <= vw - 8;
	};
	var runRoot = matched ? matched.runRoot : null;
	var copyStatus = runRoot && statusState[0] && statusState[0].runRoot === runRoot ? statusState[0].status : "idle";
	var updateCompactClamp = function() {
		if (!barRef.current || typeof barRef.current.querySelector !== "function") return;
		if (openMenu) {
			var menuEl = barRef.current.querySelector(".bsim-doc-actions-menu");
			setAlignMenuStart(shouldAlignMenuStart());
			setMenuRightOffset(computeCompactRightOffset(barRef.current, menuEl, 160));
		}
		if (copyStatus !== "idle") {
			var statusEl = barRef.current.querySelector(".bsim-doc-actions-status");
			setStatusRightOffset(computeCompactRightOffset(barRef.current, statusEl, 84));
		}
	};
	if (typeof React.useEffect === "function") React.useEffect(function() {
		return function() {
			if (statusTimerRef.current) {
				clearTimeout(statusTimerRef.current);
				statusTimerRef.current = null;
			}
		};
	}, []);
	if (typeof React.useEffect === "function") React.useEffect(function() {
		if (!openMenu && copyStatus === "idle") return void 0;
		updateCompactClamp();
		if (typeof window === "undefined" || typeof window.addEventListener !== "function") return void 0;
		window.addEventListener("resize", updateCompactClamp);
		return function() {
			if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", updateCompactClamp);
		};
	}, [
		openMenu,
		copyStatus,
		compact
	]);
	if (typeof React.useEffect === "function") React.useEffect(function() {
		var update = function() {
			setCompact(isCompactHeaderViewport(resolveHeaderElement(barRef.current)));
		};
		update();
		var observer = null;
		var header = resolveHeaderElement(barRef.current);
		if (header && typeof ResizeObserver === "function") {
			observer = new ResizeObserver(update);
			observer.observe(header);
		}
		if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", update);
		return function() {
			if (observer && typeof observer.disconnect === "function") observer.disconnect();
			if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", update);
		};
	}, []);
	if (!matched) return null;
	var setTimedStatus = function(nextStatus) {
		if (statusTimerRef.current) {
			clearTimeout(statusTimerRef.current);
			statusTimerRef.current = null;
		}
		setStatusState({
			runRoot,
			status: nextStatus
		});
		if (nextStatus !== "idle" && typeof setTimeout === "function") {
			statusTimerRef.current = setTimeout(function() {
				statusTimerRef.current = null;
				setStatusState(function(prev) {
					return prev && prev.runRoot === runRoot ? {
						runRoot,
						status: "idle"
					} : prev;
				});
			}, 3500);
			if (statusTimerRef.current && typeof statusTimerRef.current.unref === "function") statusTimerRef.current.unref();
		}
	};
	var copyOnePager = function() {
		readFinalOnePager(runRoot).then(function(res) {
			if (!res || res.status === "failed") {
				setTimedStatus("failed");
				return;
			}
			if (res.status !== "ok" || !res.text) {
				setTimedStatus("empty");
				return;
			}
			return Promise.resolve(dshWriteClipboard(res.text)).then(function(ok) {
				setTimedStatus(ok ? "copied" : "failed");
			});
		});
	};
	var copyLabelKey = copyStatus === "copied" ? "docActions.copied" : copyStatus === "empty" ? "docActions.emptyFinal" : copyStatus === "failed" ? "docActions.copyFailed" : "docActions.copyFinal";
	var canBackToBrief = Boolean(props.sidebarRight && typeof props.sidebarRight.openTab === "function");
	var hasCopyAction = Boolean(matched.isFinal);
	if (compact && (canBackToBrief ? 1 : 0) + (hasCopyAction ? 1 : 0) > 1) {
		var focusTrigger = function() {
			if (triggerRef.current && typeof triggerRef.current.focus === "function") triggerRef.current.focus();
		};
		return React.createElement("span", {
			ref: barRef,
			className: "bsim-doc-actions-bar bsim-doc-actions-bar--compact",
			onKeyDown: openMenu ? function(event) {
				if (!event || event.key !== "Escape") return;
				if (typeof event.preventDefault === "function") event.preventDefault();
				if (typeof event.stopPropagation === "function") event.stopPropagation();
				setOpenMenu(false);
				focusTrigger();
			} : void 0
		}, React.createElement(DshButton, {
			key: "doc-actions-trigger",
			buttonRef: triggerRef,
			variant: "ghost",
			size: "sm",
			className: "bsim-doc-actions-trigger",
			title: tr(t, "docActions.menuTitle"),
			"aria-label": tr(t, "docActions.menuTitle"),
			"aria-haspopup": "menu",
			"aria-expanded": Boolean(openMenu),
			onClick: function() {
				if (!openMenu) setAlignMenuStart(shouldAlignMenuStart());
				setOpenMenu(!openMenu);
			}
		}, tr(t, "docActions.menu")), copyStatus !== "idle" ? React.createElement("span", {
			className: "bsim-note bsim-doc-actions-status",
			role: "status",
			style: statusRightOffset ? {
				margin: 0,
				right: statusRightOffset + "px",
				left: "auto"
			} : { margin: 0 }
		}, tr(t, copyLabelKey)) : null, openMenu ? React.createElement(DshMenuSurface, {
			className: "bsim-doc-actions-menu" + (alignMenuStart ? " bsim-doc-actions-menu--start" : ""),
			style: !alignMenuStart && menuRightOffset ? {
				right: menuRightOffset + "px",
				left: "auto"
			} : void 0
		}, canBackToBrief ? React.createElement(DshButton, {
			key: "menu-brief",
			role: "menuitem",
			variant: "ghost",
			size: "sm",
			onClick: function() {
				setOpenMenu(false);
				openCockpitTab(props.sidebarRight, "brief");
			}
		}, tr(t, "docActions.backToBriefTitle")) : null, hasCopyAction ? React.createElement(DshButton, {
			key: "menu-copy",
			role: "menuitem",
			variant: "ghost",
			size: "sm",
			onClick: function() {
				setOpenMenu(false);
				copyOnePager();
			}
		}, dshIcon("IconCopyOutlineRegular", { size: 13 }), copyStatus === "idle" ? tr(t, "docActions.copyFinalTitle") : tr(t, copyLabelKey)) : null) : null);
	}
	return React.createElement("span", {
		ref: barRef,
		className: "bsim-doc-actions-bar"
	}, canBackToBrief ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		title: tr(t, "docActions.backToBriefTitle"),
		"aria-label": tr(t, "docActions.backToBriefTitle"),
		onClick: function() {
			openCockpitTab(props.sidebarRight, "brief");
		}
	}, tr(t, "docActions.backToBrief")) : null, hasCopyAction ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		title: tr(t, "docActions.copyFinalTitle"),
		"aria-label": tr(t, "docActions.copyFinalTitle"),
		onClick: copyOnePager
	}, dshIcon("IconCopyOutlineRegular", { size: 13 }), tr(t, copyLabelKey)) : null);
}

//#endregion
//#region packages/bizsim-pack/src/client/surfaces/tool-views.mjs
var EXPERT_TOOL_NAMES = [
	"analyst",
	"critic",
	"panelist",
	"validator"
];
var ROLE_ICONS = {
	analyst: "IconSearchOutlineRegular",
	critic: "IconWarningOutlineRegular",
	panelist: "IconUsersOutlineRegular",
	validator: "IconChecklistOutlineRegular"
};
function readPartialArgs(args) {
	if (!args || typeof args !== "object") return null;
	if (typeof args.text !== "function" && typeof args.value !== "function") return null;
	var out = {};
	var keys = typeof args.keys === "function" ? args.keys() : ["description", "prompt"];
	for (var i = 0; i < keys.length; i += 1) {
		var k = keys[i];
		var str = typeof args.text === "function" ? args.text(k) : void 0;
		if (str !== void 0) out[k] = str;
		else if (typeof args.value === "function") {
			var val = args.value(k);
			if (val !== void 0) out[k] = val;
		}
	}
	return out;
}
function parseToolCallArgs(block) {
	if (!block || typeof block !== "object") return {};
	if (block.phase === "preparing") return {};
	var call = "kind" in block ? block.call : block;
	var rawArgs = block.args !== void 0 ? block.args : call && call.args;
	var partial = readPartialArgs(rawArgs);
	if (partial && Object.keys(partial).length > 0) return partial;
	if (rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) && !partial) return rawArgs;
	var argsRaw = call && call.argsRaw;
	if (typeof argsRaw !== "string" || !argsRaw.trim()) return {};
	try {
		var parsed = JSON.parse(argsRaw);
		return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
	} catch (err) {
		if (err instanceof SyntaxError) return {};
		if (typeof console !== "undefined" && typeof console.warn === "function") console.warn("bizsim: tool args parse", err);
		return {};
	}
}
function extractSubagentReceipt(block) {
	if (!block || typeof block !== "object") return null;
	if (block.meta && typeof block.meta.subagentId === "string" && block.meta.subagentId.trim()) return {
		ref: block.meta.subagentId.trim(),
		kind: "id"
	};
	if (block.meta && typeof block.meta.name === "string" && block.meta.name.trim()) return {
		ref: block.meta.name.trim(),
		kind: "name"
	};
	if (!Array.isArray(block.content)) return null;
	for (var i = 0; i < block.content.length; i += 1) {
		var item = block.content[i];
		if (item && item.type === "text" && typeof item.text === "string") {
			var trimmed = item.text.trim();
			var legacyMatch = trimmed.match(/^started background subagent job (\S+)$/);
			if (legacyMatch && legacyMatch[1]) return {
				ref: legacyMatch[1],
				kind: "id"
			};
			var namedMatch = trimmed.match(/^started subagent (\S+)$/);
			if (namedMatch && namedMatch[1]) return {
				ref: namedMatch[1],
				kind: "name"
			};
		}
	}
	return null;
}
var ARTIFACT_RE = /\b((?:frame|basis|research|scenarios|candidates|panel|assessment|decisions|deliverables)\/[A-Za-z0-9._/-]+\.(?:md|json|txt))\b/;
function extractArtifactPath(prompt) {
	if (typeof prompt !== "string" || !prompt) return null;
	var m = prompt.match(ARTIFACT_RE);
	if (!m || !m[1]) return null;
	var rel = m[1];
	if (rel.indexOf("..") !== -1 || rel.indexOf("\\") !== -1 || rel.indexOf("://") !== -1 || rel.charAt(0) === "/") return null;
	return rel;
}
var ARTIFACT_PREFIX_KEYS = [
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
	for (var i = 0; i < ARTIFACT_PREFIX_KEYS.length; i += 1) if (rel.indexOf(ARTIFACT_PREFIX_KEYS[i][0]) === 0) return ARTIFACT_PREFIX_KEYS[i][1];
	return "tool.openArtifact";
}
function cachedRunPathOf(props) {
	if (props && typeof props.runPath === "string" && props.runPath) return props.runPath.replace(/\/+$/, "");
	var passive = props && props.sessionId ? getCachedProjection(props.sessionId) : null;
	if (passive && passive.data && passive.data.run && typeof passive.data.run.path === "string" && passive.data.run.path) return passive.data.run.path.replace(/\/+$/, "");
	var key = cwdKey(props, props && props.cwd);
	var entry = key && store[key];
	if (entry && entry.data && entry.data.run && typeof entry.data.run.path === "string" && entry.data.run.path) return entry.data.run.path.replace(/\/+$/, "");
	return "";
}
function openExpertArtifact(props, artifactRel, runPath) {
	if (props.sessionId && runPath && typeof props.openDocument === "function") {
		if (props.openDocument(props.sessionId, runPath, artifactRel)) return;
	}
	if (typeof props.openFile !== "function") return;
	props.openFile(runPath ? runPath + "/" + artifactRel : artifactRel);
}
function verdictTone(verdict) {
	if (verdict === "support" || verdict === "strong_support") return "success";
	if (verdict === "oppose" || verdict === "strong_oppose") return "danger";
	if (verdict === "conditional") return "warn";
	return "neutral";
}
function escapeRegex(value) {
	return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function matchVerdictByPath(verdicts, prompt) {
	if (typeof prompt !== "string" || !prompt) return null;
	var match = prompt.match(/\bpanel\/verdicts\/([A-Za-z0-9._-]+)\.json\b/i);
	if (!match || !match[1]) return null;
	var target = match[1].toLowerCase();
	for (var i = 0; i < verdicts.length; i += 1) {
		var row = verdicts[i];
		if (row && row.lens && String(row.lens).toLowerCase() === target) return row;
	}
	return null;
}
function matchVerdictByWordBoundary(verdicts, source) {
	if (typeof source !== "string" || !source) return null;
	var sorted = verdicts.slice().sort(function(a, b) {
		return String(b && b.lens || "").length - String(a && a.lens || "").length;
	});
	for (var i = 0; i < sorted.length; i += 1) {
		var row = sorted[i];
		if (!row || !row.lens) continue;
		if (new RegExp("(?:^|[^a-z0-9_])" + escapeRegex(String(row.lens)) + "(?:$|[^a-z0-9_])", "i").test(source)) return row;
	}
	return null;
}
function cachedPanelistVerdict(props, args) {
	if (props.toolName !== "panelist") return null;
	var key = cwdKey(props, props.cwd);
	var verdicts = Array.isArray(props.cachedVerdicts) ? props.cachedVerdicts : cachedStudioVerdicts(key) || null;
	if (!Array.isArray(verdicts) || !verdicts.length) return null;
	return matchVerdictByPath(verdicts, args.prompt) || matchVerdictByWordBoundary(verdicts, text(args.description, "")) || matchVerdictByWordBoundary(verdicts, text(args.prompt, ""));
}
function elapsedLabel(t, block, phase) {
	if (phase !== "result" || !block) return null;
	var endTs = typeof block.time === "number" ? block.time : null;
	var startTs = typeof block.callTime === "number" ? block.callTime : block.call && typeof block.call.time === "number" ? block.call.time : null;
	if (endTs === null || startTs === null || endTs < startTs) return null;
	var sec = Math.max(0, (endTs - startTs) / 1e3);
	var formatted = sec >= 10 ? String(Math.round(sec)) + "s" : sec.toFixed(1) + "s";
	return tr(t, "tool.elapsed") + " " + formatted;
}
function ExpertToolCard(props) {
	var t = props.t || function(k) {
		return k;
	};
	var toolName = EXPERT_TOOL_NAMES.indexOf(props.toolName) !== -1 ? props.toolName : "analyst";
	var cacheKey = cwdKey(props, props && props.cwd);
	if (typeof React.useState === "function" && typeof React.useEffect === "function") {
		var setCacheTick = React.useState(0)[1];
		React.useEffect(function() {
			if (!cacheKey) return void 0;
			var bumpTick = function(changedKey) {
				if (changedKey === cacheKey) setCacheTick(function(v) {
					return v + 1;
				});
			};
			var offData = onStoreData(bumpTick);
			var offVerdicts = toolName === "panelist" ? onStudioVerdicts(bumpTick) : function() {};
			return function() {
				offData();
				offVerdicts();
			};
		}, [cacheKey, toolName]);
	}
	var block = props.block || {};
	var phase = props.phase || ("kind" in block ? "result" : block.phase === "preparing" ? "preparing" : "start");
	var args = parseToolCallArgs(block);
	var receipt = phase === "result" ? extractSubagentReceipt(block) : null;
	var childRef = receipt ? receipt.ref : null;
	var hasExplicitShortName = Boolean(block.meta && typeof block.meta.name === "string" && block.meta.name.trim());
	var hasRuntimeHooks = typeof props.useSessions === "function" || typeof props.useProjection === "function";
	var liveCatalog = typeof props.useProjection === "function" ? props.useProjection("subagentCatalog") : void 0;
	var resolveFromCatalog = function(catalog, byId) {
		var entry = childRef && Array.isArray(catalog) ? catalog.find(function(item) {
			return item && (item.id === childRef || typeof item.name === "string" && item.name === childRef);
		}) || null : null;
		if (Boolean(entry && entry.mode === "external")) return {
			child: null,
			resolvedId: null,
			catalogMode: entry.mode
		};
		if (entry && typeof entry.id === "string" && entry.id) return {
			child: byId ? byId[entry.id] || null : null,
			resolvedId: entry.id,
			catalogMode: entry.mode
		};
		var knownById = Boolean(childRef && byId && byId[childRef]);
		var resolvedId = !hasExplicitShortName && (receipt && receipt.kind === "id" || knownById || !hasRuntimeHooks) ? childRef : null;
		return {
			child: resolvedId && byId ? byId[resolvedId] || null : null,
			resolvedId,
			catalogMode: null
		};
	};
	var sessionInfo = typeof props.useSessions === "function" ? props.useSessions(function(state) {
		var sessionsCatalog = props.sessionId && state && state.projectionsBySession && state.projectionsBySession[props.sessionId] && state.projectionsBySession[props.sessionId].values ? state.projectionsBySession[props.sessionId].values.subagentCatalog : null;
		return resolveFromCatalog(Array.isArray(liveCatalog) && liveCatalog.length > 0 ? liveCatalog : sessionsCatalog, state && state.byId ? state.byId : null);
	}) : resolveFromCatalog(Array.isArray(liveCatalog) ? liveCatalog : null, null);
	var childId = sessionInfo ? sessionInfo.resolvedId : null;
	var childSession = sessionInfo && sessionInfo.child;
	var childStatus = typeof props.useSessionStatus === "function" ? props.useSessionStatus(function(statuses) {
		if (!childId || !statuses) return null;
		return typeof statuses.get === "function" ? statuses.get(childId) || null : statuses[childId] || null;
	}) : null;
	var isError = phase === "result" && Boolean(block.isError);
	var hasStatusRunning = Boolean(childStatus && typeof childStatus.running === "boolean");
	var childRunning = !isError && Boolean(hasStatusRunning ? childStatus.running : childSession && (childSession.running === true || childSession.status === "running" || childSession.status === "streaming"));
	var isRunning = !isError && (phase === "preparing" || phase === "start" || childRunning);
	var dotState = isError ? "blocked" : isRunning ? "active" : "done";
	var statusLabel = tr(t, isError ? "tool.status.error" : isRunning ? "tool.status.running" : "tool.status.done");
	var desc = text(args.description, "");
	var artifactRel = extractArtifactPath(args.prompt);
	var runPath = cachedRunPathOf(props);
	var duration = elapsedLabel(t, block, phase);
	var panelVerdict = cachedPanelistVerdict(props, args);
	var childMode = sessionInfo && sessionInfo.catalogMode || block.meta && block.meta.mode || childSession && childSession.subagent && childSession.subagent.address && childSession.subagent.address.mode || "continuable";
	var canInspectChild = Boolean(childId && props.sessionId && typeof props.openResource === "function");
	var canOpenArtifact = Boolean(artifactRel && (typeof props.openFile === "function" || typeof props.openDocument === "function" && runPath && props.sessionId));
	return React.createElement("div", {
		className: "bsim-expert-card" + (isError ? " bsim-expert-card--error" : ""),
		"data-expert-role": toolName
	}, React.createElement("div", { className: "bsim-expert-head" }, React.createElement("span", { className: "bsim-expert-role" }, React.createElement(DshStateDot, {
		state: dotState,
		size: 7
	}), dshIcon(ROLE_ICONS[toolName], { size: 14 }), React.createElement(DshTag, { tone: isError ? "danger" : toolName === "critic" ? "warn" : "info" }, tr(t, "tool.role." + toolName)), React.createElement(DshTextShimmer, {
		active: isRunning,
		className: "bsim-expert-status"
	}, statusLabel), duration ? React.createElement("span", {
		className: "bsim-note",
		style: { margin: 0 }
	}, duration) : null), panelVerdict && panelVerdict.verdict ? React.createElement(DshTag, { tone: verdictTone(panelVerdict.verdict) }, verdictLabel(t, panelVerdict.verdict)) : null), desc ? React.createElement("div", { className: "bsim-expert-desc" }, desc) : phase === "preparing" || phase === "start" && !isError ? React.createElement("div", {
		className: "bsim-note",
		style: { margin: 0 }
	}, tr(t, "tool.preparing")) : null, canInspectChild || canOpenArtifact ? React.createElement("div", { className: "bsim-expert-actions" }, canInspectChild ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		onClick: function() {
			props.openResource(subagentChatAddress(props.sessionId, childId, childMode), { preferNewPane: true });
		}
	}, tr(t, "tool.openSubagent")) : null, canOpenArtifact ? React.createElement(DshButton, {
		variant: "ghost",
		size: "sm",
		title: artifactRel,
		onClick: function() {
			openExpertArtifact(props, artifactRel, runPath);
		}
	}, tr(t, artifactLabelKey(artifactRel))) : null) : null);
}
function registerExpertToolViews(ctx, deps) {
	EXPERT_TOOL_NAMES.forEach(function(roleName) {
		ctx.effect(function() {
			return ctx.slots.inject("tool.call.toolview", function() {
				return ctx.slots.register({
					name: "tool.call.toolview",
					key: roleName,
					locale: deps.ns
				}, function(props) {
					return React.createElement(ExpertToolCard, Object.assign({}, props, {
						t: deps.t,
						toolName: props.toolName || roleName,
						openResource: deps.openResource,
						openDocument: deps.openDocument
					}));
				});
			});
		}, "bizsim: toolview " + roleName);
	});
}

//#endregion
//#region packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
var ZH_INTAKE = {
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
//#region packages/bizsim-pack/src/client/dictionaries-zh.mjs
var ZH = Object.assign({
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
	"studio.covConflicting": "冲突"
}, ZH_INTAKE);

//#endregion
//#region packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
var EN_INTAKE = {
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
//#region packages/bizsim-pack/src/client/dictionaries-en.mjs
var EN = Object.assign({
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
	"studio.covConflicting": "Conflicting"
}, EN_INTAKE);

//#endregion
//#region packages/bizsim-pack/src/client/registration.mjs
function apply(ctx) {
	var t = ctx.locale.bind(NS);
	var workspaces = ctx.workspaces || (typeof ctx.get === "function" ? ctx.get("workspaces") : void 0);
	var openSelected = function(workspaceId, runPath, options) {
		return openCase(ctx, workspaceId, runPath, options);
	};
	var openDocument = function(sessionId, runPath, relPath) {
		return openCaseDocument(ctx.sidebarRight, sessionId, runPath, relPath);
	};
	var openResource = function(address, options) {
		if (ctx.sidebarRight && typeof ctx.sidebarRight.openResource === "function") {
			ctx.sidebarRight.openResource(address, options || { preferNewPane: true });
			return true;
		}
		return false;
	};
	var openCasesHub = function() {
		var layout = typeof ctx.get === "function" ? ctx.get("layout") : ctx.layout;
		if (layout && typeof layout.selectPanel === "function") layout.selectPanel(CASES_ID);
	};
	var localeId = function() {
		try {
			var snapshot = ctx.locale && typeof ctx.locale.getLocale === "function" ? ctx.locale.getLocale() : null;
			if (snapshot && snapshot.active) return snapshot.active;
			return snapshot && snapshot.id ? snapshot.id : "zh";
		} catch (error) {
			return "zh";
		}
	};
	var localeSubscribe = function(listener) {
		try {
			return ctx.locale && typeof ctx.locale.subscribe === "function" ? ctx.locale.subscribe(listener) : function() {};
		} catch (error) {
			return function() {};
		}
	};
	ctx.effect(function() {
		return ctx.locale.register(NS, {
			zh: ZH,
			en: EN
		});
	}, "bizsim: locale");
	ctx.effect(function() {
		var disposeStyles = injectSurfaceStyles();
		var disposeGuard = installViewerReuseGuard(ctx);
		var disposeComposerLock = installReadOnlyViewerComposerLock(ctx, t);
		var disposeLocaleSync = installHeadlessLocaleSync(ctx, localeId);
		return function() {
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
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.brand.mark", function() {
			return ctx.slots.register({
				name: "sidebar.brand.mark",
				priority: -1
			}, BizSimMark);
		});
	}, "bizsim: brand mark");
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.brand.name", function() {
			return ctx.slots.register({
				name: "sidebar.brand.name",
				priority: -1
			}, BizSimName);
		});
	}, "bizsim: brand name");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.hero.brand.mark", function() {
			return ctx.slots.register({
				name: "conversation.hero.brand.mark",
				priority: -1
			}, function(props) {
				return React.createElement(BizSimHeroMark, Object.assign({}, props, {
					t,
					trackPreset: true,
					sessions: ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0)
				}));
			});
		});
	}, "bizsim: hero brand mark");
	ctx.effect(function() {
		return ctx.sidebarRightTabs.register({
			id: ID,
			kind: KIND,
			title: function() {
				return t("tab.title");
			},
			guide: [{
				id: ID,
				order: 5,
				icon: BizSimMark,
				title: function() {
					return t("tab.guide");
				},
				description: function() {
					return t("brief.title");
				}
			}]
		});
	}, "bizsim-cockpit: tab type");
	var switchToDefaultWorkspace = function() {
		return useDefaultBsimWorkspace(ctx);
	};
	var resumePendingInChat = function(runPath, hitl) {
		return resumePendingCaseInChat(ctx, runPath, hitl, t);
	};
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.right.pane.tab", function() {
			return ctx.slots.register({
				name: "sidebar.right.pane.tab",
				key: ID
			}, function(props) {
				return React.createElement(CockpitHub, Object.assign({}, props, {
					t,
					locale: localeId,
					localeSubscribe,
					openDocument,
					openResource,
					onUseDefaultWorkspace: switchToDefaultWorkspace,
					onResumePendingCase: resumePendingInChat
				}));
			});
		});
	}, "bizsim-cockpit: tab body");
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.right.pane.tab.title", function() {
			return ctx.slots.register({
				name: "sidebar.right.pane.tab.title",
				key: ID
			}, function() {
				return chipNode(t("tab.title"));
			});
		});
	}, "bizsim-cockpit: tab title");
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.panellist", function() {
			return ctx.slots.register({
				name: "sidebar.panellist",
				id: CASES_ID,
				order: 20,
				label: function() {
					return t("cases.title");
				}
			}, CasesNavIcon);
		});
	}, "bizsim-cases: sidebar panellist");
	var startNewLeadSimulation = function() {
		var uiWorkspace = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : ctx.uiWorkspace;
		var ws = resolveTargetWorkspace(ctx).workspace;
		var wsId = ws && (ws.workspaceId || ws.id);
		if (uiWorkspace && typeof uiWorkspace.openWorkspace === "function") {
			if (wsId) return Promise.resolve(uiWorkspace.openWorkspace(wsId, void 0, { agentPreset: "lead" }));
			if (typeof uiWorkspace.startSession === "function") return Promise.resolve(uiWorkspace.startSession(void 0, { agentPreset: "lead" }));
		}
		if (uiWorkspace && typeof uiWorkspace.startSession === "function") {
			uiWorkspace.startSession(void 0, { agentPreset: "lead" });
			return Promise.resolve({ started: true });
		}
		if (wsId && ctx.sessions && typeof ctx.sessions.create === "function") return retireWorkspaceViewers(ctx, wsId).then(function() {
			return Promise.resolve(ctx.sessions.create({
				workspaceId: wsId,
				agentPreset: "lead"
			})).then(function(sessionId) {
				if (uiWorkspace && typeof uiWorkspace.openSession === "function") uiWorkspace.openSession(sessionId);
				return sessionId;
			});
		});
		if (uiWorkspace && typeof uiWorkspace.pickDirectory === "function") return chooseProject(ctx);
		return Promise.reject(new Error(t("cases.noService")));
	};
	var resolveHostRemote = function() {
		if (typeof ctx.get !== "function") return void 0;
		var agentPresets = ctx.get("remote.agentPresets");
		return agentPresets && typeof agentPresets.list === "function" ? { agentPresets } : void 0;
	};
	var resolveDraftAttachments = function(ids) {
		if (!Array.isArray(ids) || ids.length === 0) return [];
		var conv = typeof ctx.get === "function" ? ctx.get("conversation") : ctx.conversation;
		return conv && typeof conv.resolveDraftAttachments === "function" ? conv.resolveDraftAttachments(ids) : [];
	};
	var triggerImportFolder = function(opts) {
		return importFolderForSession(Object.assign({}, opts, {
			ctx,
			t
		}));
	};
	ctx.effect(function() {
		return ctx.slots.inject("main", function() {
			return ctx.slots.register({
				name: "main",
				key: CASES_ID
			}, function(props) {
				return React.createElement(Cases, Object.assign({}, props, {
					t,
					locale: localeId,
					workspaces,
					sessions: ctx.sessions || (typeof ctx.get === "function" ? ctx.get("sessions") : void 0),
					openCase: openSelected,
					openDocument,
					onNewSimulation: startNewLeadSimulation,
					onUseDefaultWorkspace: switchToDefaultWorkspace,
					pickProject: function() {
						return chooseProject(ctx);
					}
				}));
			});
		});
	}, "bizsim-cases: main panel");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.input.left", function() {
			return ctx.slots.register({
				name: "conversation.input.left",
				id: "bizsim-settings-entry",
				order: 20,
				label: function() {
					return t("settings.entry");
				},
				locale: NS
			}, function(props) {
				return React.createElement(SettingsEntry, Object.assign({}, props, {
					t,
					label: t("settings.entry"),
					title: t("settings.title"),
					locale: localeId,
					localeSubscribe,
					open: function() {
						openCockpitTab(ctx.sidebarRight, "settings");
					}
				}));
			});
		});
	}, "bizsim-settings: composer entry");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.input.left", function() {
			return ctx.slots.register({
				name: "conversation.input.left",
				id: "bizsim-import-folder",
				order: 15,
				label: function() {
					return t("intake.importFolderShort");
				},
				locale: NS
			}, function(props) {
				return React.createElement(ImportFolderEntry, Object.assign({}, props, {
					t,
					resolveRemote: resolveHostRemote,
					onImportFolder: triggerImportFolder
				}));
			});
		});
	}, "bizsim-intake: folder import entry");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.view", function() {
			return ctx.slots.register({
				name: "conversation.view",
				id: VIEW_ID,
				order: 20,
				locale: NS,
				label: function() {
					return t("view.decision");
				},
				inject: function(sessionId) {
					var list = ctx.sessions && ctx.sessions.list && ctx.sessions.list.getSnapshot ? ctx.sessions.list.getSnapshot() : null;
					var summary = list && list.byId ? list.byId[sessionId] : null;
					return {
						cwd: summary ? summary.cwd : void 0,
						sessionId,
						t,
						locale: localeId,
						openDocument,
						openResource,
						onResumePendingCase: resumePendingInChat
					};
				}
			}, DecisionView);
		});
	}, "bizsim: decision view");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.session.header.utilities", function() {
			return ctx.slots.register({
				name: "conversation.session.header.utilities",
				id: "bizsim-status",
				order: -4,
				locale: NS
			}, function(props) {
				return React.createElement(SessionHeaderChip, Object.assign({}, props, {
					t,
					sidebarRight: ctx.sidebarRight,
					openDocument,
					openCases: openCasesHub
				}));
			});
		});
	}, "bizsim: header utilities");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.input.dock", function() {
			return ctx.slots.register({
				name: "conversation.input.dock",
				id: "bizsim-progress",
				order: 20,
				locale: NS
			}, function(props) {
				return React.createElement(CaseProgressDock, Object.assign({}, props, {
					t,
					sidebarRight: ctx.sidebarRight,
					onNewSimulation: startNewLeadSimulation,
					onResumePendingCase: resumePendingInChat
				}));
			});
		});
	}, "bizsim: input dock");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.input.dock", function() {
			return ctx.slots.register({
				name: "conversation.input.dock",
				id: "bizsim-quickstart",
				order: 15,
				locale: NS
			}, function(props) {
				return React.createElement(QuickstartDock, Object.assign({}, props, {
					t,
					resolveRemote: resolveHostRemote,
					resolveDraftAttachments,
					onImportFolder: triggerImportFolder,
					onOpenCases: openCasesHub,
					onUseDefaultWorkspace: switchToDefaultWorkspace
				}));
			});
		});
	}, "bizsim: quickstart dock");
	registerExpertToolViews(ctx, {
		ns: NS,
		t,
		openResource,
		openDocument
	});
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.right.tab.document.actions", function() {
			return ctx.slots.register({
				name: "sidebar.right.tab.document.actions",
				id: "bizsim-doc-actions",
				order: 10,
				locale: NS
			}, function(props) {
				return React.createElement(CaseDocActions, Object.assign({}, props, {
					t,
					sidebarRight: ctx.sidebarRight
				}));
			});
		});
	}, "bizsim: case doc actions");
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.session.row.leading", function() {
			return ctx.slots.register({
				name: "sidebar.session.row.leading",
				id: "bizsim-mark",
				order: 12,
				locale: NS
			}, function(props) {
				return React.createElement(SessionRowMark, Object.assign({}, props, { t }));
			});
		});
	}, "bizsim: session row mark");
	ctx.effect(function() {
		return ctx.slots.inject("sidebar.session.row.hover", function() {
			return ctx.slots.register({
				name: "sidebar.session.row.hover",
				id: "bizsim-hover",
				order: 12,
				locale: NS
			}, function(props) {
				return React.createElement(SessionRowHover, Object.assign({}, props, { t }));
			});
		});
	}, "bizsim: session row hover");
	ctx.effect(function() {
		return ctx.slots.inject("conversation.chat.turnTail", function() {
			return ctx.slots.register({
				name: "conversation.chat.turnTail",
				id: "bizsim-deliverable",
				order: 25,
				locale: NS
			}, function(props) {
				return React.createElement(DeliverableTurnCard, Object.assign({}, props, {
					t,
					sidebarRight: ctx.sidebarRight,
					openDocument
				}));
			});
		});
	}, "bizsim: turn tail");
	mountEnhancements(ctx, t, {
		openCasesHub,
		localeId,
		localeSubscribe,
		workspaces,
		resolveRemote: resolveHostRemote
	});
}
const inject = [
	"slots",
	"sessions",
	"sidebarRightTabs",
	"sidebarRight",
	"locale",
	"workspaces"
];

//#endregion
//#region packages/bizsim-pack/src/client/index.mjs
function createClient(react, primitives) {
	setReact(react);
	setDshPrimitives(primitives || null);
	resetStore();
	resetSettings();
	return {
		apply,
		inject
	};
}

//#endregion
exports.createClient = createClient;
    var _react = require('react');
    var _dshPrimitives = null;
    try { _dshPrimitives = require('@deepseek-ai/dsh-client-ui-primitives'); } catch (_e) { _dshPrimitives = null; }
    return exports.createClient(_react, _dshPrimitives);
  },
});
