// Client constants: ids, kinds, and limits shared by the bridge, the surfaces,
// and the slot registration. No React and no side effects.
//
// Section map: constants -> dictionaries -> style tokens -> host bridge -> pure helpers
// -> surface renderers -> run settings surface -> slot registration -> entry.

export var ID = 'dsh-bizsim-pack';
    export var KIND = 'bizsim-cockpit';
    export var CASES_ID = 'dsh-bizsim-cases';
    export var CASES_KIND = 'bizsim-cases';
    export var PROCESS_ID = 'dsh-bizsim-process';
    export var PROCESS_KIND = 'bizsim-process';
    export var VIEW_ID = 'bizsim-decision';
    export var NEW_ID = 'bizsim-new';
    export var NEW_KIND = 'bizsim-new';
    export var SETTINGS_ID = 'bizsim-settings';
    export var SETTINGS_KIND = 'bizsim-settings';
    export var NS = 'bizsim';
    export var POLL_MS = 2000;
    export var MAX_CASE_PATHS = 50;
    export var MAX_NEW_BP_BYTES = 1024 * 1024;
