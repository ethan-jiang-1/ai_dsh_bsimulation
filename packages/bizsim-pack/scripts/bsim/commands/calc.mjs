import fs from 'node:fs';
import path from 'node:path';
import { requireDir, validateFlags } from '../args.mjs';
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
import { computeMetric, numericBasisValues } from '../../../src/lib/calc.mjs';
import { writeAtomic } from '../../../src/lib/write.mjs';

export const calc = {
  usage: 'bsim calc <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, calc.flags);
    const runDir = requireDir(positional[1]);
    assertAgentPack(runDir);
    const modelFile = path.join(runDir, 'scenarios/model.json');
    const basisFile = path.join(runDir, 'basis/basis.json');
    const model = JSON.parse(fs.readFileSync(modelFile, 'utf8'));
    const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8'));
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
