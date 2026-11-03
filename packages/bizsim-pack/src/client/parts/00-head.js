// GENERATED FILE — do not edit. Source: src/client/parts/*.js; run pnpm build:client.
window.__ModuleLoader__.load({
  id: 'dsh-bizsim-pack',
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    // Section map: dictionaries -> UI primitives/shell -> host bridge ->
    // pure helpers -> surface renderers -> slot registration. Read one group
    // at a time; the exported helpers are at the end of the factory.
    var React = require('react');
    var ID = 'dsh-bizsim-pack';
    var KIND = 'bizsim-cockpit';
    var CASES_ID = 'dsh-bizsim-cases';
    var CASES_KIND = 'bizsim-cases';
    var PROCESS_ID = 'dsh-bizsim-process';
    var PROCESS_KIND = 'bizsim-process';
    var VIEW_ID = 'bizsim-decision';
    var NEW_ID = 'bizsim-new';
    var NEW_KIND = 'bizsim-new';
    var NS = 'bizsim';
    var POLL_MS = 2000;
    var MAX_CASE_PATHS = 50;
    var MAX_NEW_BP_BYTES = 1024 * 1024;

