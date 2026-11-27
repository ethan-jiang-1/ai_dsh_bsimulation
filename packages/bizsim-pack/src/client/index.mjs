// The client entry: one real ES module. Tests import this and call
// `createClient(react)`; the browser bundle calls it with the loader's React
// and exposes only `{ apply, inject }` to DSH's client plugin loader.
import { setReact } from './react.mjs';
import { setDshPrimitives } from './dsh-primitives.mjs';
import { apply, inject } from './registration.mjs';
import { resetStore } from './store.mjs';
import { resetSettings } from './settings.mjs';

export function createClient(react, primitives) {
  setReact(react);
  setDshPrimitives(primitives || null);
  resetStore();
  resetSettings();
  return {
    apply,
    inject,
  };
}
