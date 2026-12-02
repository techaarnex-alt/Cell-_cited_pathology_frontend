import test from 'node:test';
import assert from 'node:assert/strict';
import definitions from '../../../Cell_cited_Backend/src/constants/formulaDrafts.js';
import backend from '../../../Cell_cited_Backend/src/services/formula.service.js';
import backendGraph from '../../../Cell_cited_Backend/src/utils/formulaGraph.js';
import { calculate } from '../src/utils/formulaEngine/formulaCalculation.js';
import { calculateReport } from '../src/utils/formulaEngine/formulaGraph.js';
import { hasBookedDependency } from '../src/utils/formulaEngine/formulaDependency.js';
import { normalizeReportItems } from '../src/utils/reportRows.js';

for (const definition of definitions) {
  test(definition.key + ' matches backend arithmetic and report dependency handling', () => {
    const inputs = definition.sample.values;
    const result = calculate(definition, inputs);
    assert.deepEqual(result, backend.calculate(definition, inputs));
    assert.equal(result.status, 'CALCULATED');
    const measured = definition.dependencies.filter((dependency) => dependency.source !== 'constant');
    const items = measured.map((dependency) => ({
      _id: dependency.variable, parameterDefId: dependency.variable, bookedServiceId: 'fixture',
      value: String(inputs[dependency.variable]), unitSnapshot: dependency.requiredUnit,
    }));
    const target = {
      _id: 'target', bookedServiceId: 'fixture', unitSnapshot: definition.outputUnit,
      formulaSnapshot: { definition, bindings: definition.dependencies.map((dependency) => ({
        variable: dependency.variable,
        ...(dependency.source === 'constant' ? { constant: inputs[dependency.variable] } : { parameterId: dependency.variable }),
      })) },
    };
    const report = { items: [...items, target] };
    const preview = calculateReport(report);
    assert.deepEqual(preview, backendGraph.calculateReport(report));
    assert.equal(preview.get('target').status, definition.requiredContext ? 'REVIEW_REQUIRED' : result.status);
    if (definition.requiredContext) return;
    assert.equal(preview.get('target').value, result.value);
    items[0].value = '';
    assert.equal(calculateReport(report).get('target').status, 'PENDING_INPUTS');
  });
}

test('method restrictions, adult eligibility, missing INR calibration and division by zero', () => {
  for (const [key, inputs, status] of [
    ['ldl', { tg: 400 }, 'METHOD_NOT_APPLICABLE'],
    ['egfr', { age: 17 }, 'INVALID_INPUT'],
    ['inr', { isi: '' }, 'PENDING_INPUTS'],
    ['nlr', { alc: 0 }, 'DIVISION_BY_ZERO'],
  ]) {
    const definition = definitions.find((item) => item.key === key);
    const values = { ...definition.sample.values, ...inputs };
    const result = calculate(definition, values);
    assert.deepEqual(result, backend.calculate(definition, values));
    assert.equal(result.status, status, key);
  }
});

test('supplemental input is unnecessary when an approved source is already booked', () => {
  const context = { specimenId: 'S1', specimenType: 'blood', collectedAt: '2026-12-02T00:00:00Z', method: 'method' };
  const output = { reportItemId: 'output', specimenContext: context };
  const measured = { reportItemId: 'source', parameterDefId: 'nested', bookableTestId: 'cbc', testId: 'master' };
  const crossService = { sourceType: 'cross-service', sourceTestId: 'cbc', parameterId: 'nested' };
  assert.equal(hasBookedDependency([output, measured], crossService, output), true);
  assert.equal(hasBookedDependency([measured], { sourceType: 'master', masterTestId: 'master' }, output), true);
  assert.equal(hasBookedDependency([measured], { sourceType: 'required-measurement', masterTestId: 'master' }, output), false);
  assert.equal(hasBookedDependency([{ ...measured, specimenContext: { ...context, specimenId: 'S2' } }], crossService, output), false);
  assert.equal(hasBookedDependency([{ ...measured, parameterDefId: 'other' }], crossService, output), false);
});

test('browser and backend formula graph match on verified specimen, pending booked input message, and cells/cumm -> thou/mm³ conversion', () => {
  const context = { specimenId: 'CCPL-R-100', specimenType: 'Blood', collectedAt: '2026-12-02T00:00:00.000Z', method: 'sample-collection:blood' };
  const ancDef = definitions.find((item) => item.key === 'anc');
  const tlc = { _id: 'tlc-row', bookableTestId: 'cbc', parameterDefId: 'tlc-p', testNameSnapshot: 'Total Leucocyte Count (TLC)', unitSnapshot: 'cells/cumm', value: '', specimenContext: context };
  const neut = { _id: 'neut-row', bookableTestId: 'cbc', parameterDefId: 'neut-p', testNameSnapshot: 'Neutrophils', unitSnapshot: '%', value: '60', specimenContext: context };
  const anc = {
    _id: 'anc-row', bookableTestId: 'abs', parameterDefId: 'anc-p', testNameSnapshot: 'Absolute Neutrophil Count', unitSnapshot: 'thou/mm³', specimenContext: context,
    formulaSnapshot: {
      definition: ancDef,
      bindings: [
        { variable: 'tlc', sourceType: 'master', masterTestId: 'missing-id', sourceName: 'Total Leucocyte Count (TLC)' },
        { variable: 'neutrophil', sourceType: 'master', masterTestId: 'missing-id-2', sourceName: 'Neutrophils' },
      ],
    },
  };
  const pendingReport = { items: [tlc, neut, anc] };
  const pendingBrowser = calculateReport(pendingReport);
  assert.deepEqual(pendingBrowser, backendGraph.calculateReport(pendingReport));
  assert.equal(pendingBrowser.get('anc-row').status, 'PENDING_INPUTS');
  assert.equal(pendingBrowser.get('anc-row').message, 'Enter Total Leucocyte Count (TLC) in Result Entry.');

  tlc.value = '8000';
  const calculatedBrowser = calculateReport(pendingReport);
  assert.deepEqual(calculatedBrowser, backendGraph.calculateReport(pendingReport));
  assert.equal(calculatedBrowser.get('anc-row').status, 'CALCULATED');
  assert.equal(calculatedBrowser.get('anc-row').value, '4.80');
});

test('normalizeReportItems drops stale empty resultDisplay on manual update and preserves zero values', () => {
  const previous = normalizeReportItems([{ _id: 'm1', testNameSnapshot: 'Direct Bilirubin', value: '', resultDisplay: '' }]);
  const [updated] = normalizeReportItems([{ _id: 'm1', testNameSnapshot: 'Direct Bilirubin', value: '0' }], previous);
  assert.equal(updated.value, '0');
  assert.equal(updated.resultDisplay, undefined);
});
