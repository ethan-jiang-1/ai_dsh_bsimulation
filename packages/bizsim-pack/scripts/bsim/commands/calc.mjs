import { requireDir, validateFlags } from '../args.mjs';
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
import { basisUnits, computeMetric, numericBasisValues } from '../../../src/lib/calc.mjs';
import { describeArtifactProblem, readJsonObject } from '../../../src/lib/read.mjs';
import { writeAtomic } from '../../../src/lib/write.mjs';

export const calc = {
  usage: 'bsim calc <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, calc.flags);
    const runDir = requireDir(positional[1]);
    assertAgentPack(runDir);
    const modelRes = readJsonObject(runDir, 'scenarios/model.json');
    if (!modelRes.ok) {
      throw new Error(modelRes.status === 'absent'
        ? 'scenarios/model.json is missing; this run has not reached the scenario phase'
        : describeArtifactProblem('scenarios/model.json', modelRes));
    }
    const basisRes = readJsonObject(runDir, 'basis/basis.json');
    if (!basisRes.ok) {
      throw new Error(basisRes.status === 'absent'
        ? 'basis/basis.json is missing; this run has not reached the basis phase'
        : describeArtifactProblem('basis/basis.json', basisRes));
    }
    const model = modelRes.value;
    const basis = basisRes.value;
    if (!Array.isArray(model.derived)) throw new Error('scenarios/model.json needs a derived array');
    const naReason = typeof model.derived_not_applicable_reason === 'string'
      ? model.derived_not_applicable_reason.trim()
      : '';
    if (model.derived.length === 0 && naReason) {
      process.stdout.write(`derived: not applicable (${naReason})\n`);
      return 0;
    }
    const values = numericBasisValues(basis.items);
    const units = basisUnits(basis.items);
    for (const entry of model.derived) {
      const args = {};
      const inputUnits = {};
      for (const [param, basisId] of Object.entries(entry.inputs ?? {})) {
        if (!values.has(basisId)) throw new Error(`${entry.metric_id} input ${basisId} is missing or non-numeric`);
        args[param] = values.get(basisId);
        if (units.has(basisId)) inputUnits[param] = units.get(basisId);
      }
      const result = computeMetric(entry.formula_ref, args, { inputUnits });
      entry.output = result.value;
      entry.unit = result.unit;
      process.stdout.write(`${entry.metric_id} ${entry.formula_ref} = ${result.value} ${result.unit}\n`);
    }
    writeAtomic(runDir, 'scenarios/model.json', `${JSON.stringify(model, null, 2)}\n`);
    return 0;
  },
};
