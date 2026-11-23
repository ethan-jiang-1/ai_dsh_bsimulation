// The React runtime seam. The browser wrapper installs the loader-provided
// React; a keyless suite installs its own stub. Modules read the live binding at
// render time, so one installation per client instance is enough.
/** @type {any} */
export let React = null;

export function setReact(react) {
  React = react;
}
