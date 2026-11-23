import { requireDir, validateFlags } from '../args.mjs';
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
import { computeMetric, numericBasisValues } from '../../../src/lib/calc.mjs';
import { caseFiles } from '../../../src/lib/read.mjs';
import { writeAtomic } from '../../../src/lib/write.mjs';

export const calc = {
  usage: 'bsim calc <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, calc.flags);
    const runDir = requireDir(positional[1]);
    assertAgentPack(runDir);
    const files = caseFiles(runDir);
    const model = JSON.parse(files.read('scenarios/model.json'));
    const basis = JSON.parse(files.read('basis/basis.json'));
    if (!Array.isArray(model.derived)) throw new Error('scenarios/model.json needs a derived array');
    const values = numericBasisValues(basis.items);
    for (const entry of model.derived) {
      const args = {};
      for (const [param, basisId] of Object.entries(entry.inputs ?? {})) {
        if (!values.has(basisId)) throw new Error(`${entry.metric_id} input ${basisId} is missing or non-numeric`);
        args[param] = values.get(basisId);
      }
      const result = computeMetric(entry.formula_ref, args);
      entry.output = result.value;
      entry.unit = result.unit;
      process.stdout.write(`${entry.metric_id} ${entry.formula_ref} = ${result.value} ${result.unit}\n`);
    }
    writeAtomic(runDir, 'scenarios/model.json', `${JSON.stringify(model, null, 2)}\n`);
    return 0;
  },
};
