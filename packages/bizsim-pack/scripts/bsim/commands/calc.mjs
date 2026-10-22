import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, requireDir } from '../args.mjs';
import { computeMetric } from '../../../src/lib/calc.mjs';

function numeric(value, label) {
  const number = Number(String(value ?? '').replaceAll(',', '').trim());
  if (!Number.isFinite(number)) throw new Error(`${label} is not numeric`);
  return number;
}

export const calc = {
  usage: 'bsim calc <runDir>',
  run({ positional, flags }) {
    allowFlags(flags, []);
    const runDir = requireDir(positional[1]);
    const modelFile = path.join(runDir, 'scenarios/model.json');
    const basisFile = path.join(runDir, 'basis/basis.json');
    const model = JSON.parse(fs.readFileSync(modelFile, 'utf8'));
    const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8'));
    if (!Array.isArray(model.derived)) throw new Error('scenarios/model.json needs a derived array');
    const values = new Map((basis.items ?? []).map((item) => [item.basis_id, numeric(item.value, `${item.basis_id} value`)]));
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
    fs.writeFileSync(modelFile, `${JSON.stringify(model, null, 2)}\n`, 'utf8');
    return 0;
  },
};
