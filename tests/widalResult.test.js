import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUseWidalMatrix,
  findWidalPanels,
  isCompleteWidalMatrix,
  readWidalMatrix,
  serializeWidalMatrix,
  WIDAL_DILUTIONS,
  WIDAL_PARAMETERS,
} from '../src/utils/widalResult.js';

const widalNames = WIDAL_PARAMETERS.map(({ name }) => name);

function widalReport({ serviceName = 'Widal Test', separateService = false } = {}) {
  const serviceId = 'booked-widal';
  const parentId = 'parent-widal';
  const parameterDefIds = ['to-id', 'th-id', 'ah-id', 'bh-id'];
  return {
    bookedServices: [{ serviceId, bookableTestId: parentId, name: serviceName, parameterDefIds }],
    tests: widalNames.map((name, index) => ({
      reportItemId: `row-${index}`,
      bookedServiceId: separateService && index === 3 ? 'other-service' : serviceId,
      bookableTestId: parentId,
      parameterDefId: parameterDefIds[index],
      name,
      value: '',
    })).reverse(),
  };
}

test('activates only for the exact Widal Test booked panel with four distinct declared parameters', () => {
  const report = widalReport();
  const [panel] = findWidalPanels(report);
  assert.ok(panel);
  assert.equal(panel.members.size, 4);
  assert.equal(canUseWidalMatrix(panel), true);

  assert.deepEqual(findWidalPanels(widalReport({ serviceName: 'Widal Tube Method' })), []);
  assert.deepEqual(findWidalPanels(widalReport({ serviceName: 'Widal Slide Method' })), []);
  assert.deepEqual(findWidalPanels(widalReport({ separateService: true })), []);
});

test('round-trips all 24 Widal reactions and the independently selected final result', () => {
  const report = widalReport();
  const [panel] = findWidalPanels(report);
  const { matrix } = readWidalMatrix(panel);
  WIDAL_PARAMETERS.forEach(({ label }, rowIndex) => {
    WIDAL_DILUTIONS.forEach((dilution, columnIndex) => {
      matrix[label][dilution] = (rowIndex + columnIndex) % 2 ? '−' : '+';
    });
  });

  const values = Object.fromEntries(Object.entries(serializeWidalMatrix(panel, matrix, 'Inconclusive'))
    .map(([key, value]) => [key, { value }]));
  const restored = readWidalMatrix(panel, values);
  assert.equal(restored.persisted, true);
  assert.deepEqual(restored.matrix, matrix);
  assert.equal(restored.result, 'Inconclusive');
  assert.equal(isCompleteWidalMatrix(restored.matrix, restored.result), true);
});

test('keeps a separately booked CBC outside the Widal matrix', () => {
  const report = widalReport();
  report.bookedServices.push({
    serviceId: 'booked-cbc',
    bookableTestId: 'parent-cbc',
    name: 'CBC',
    parameterDefIds: ['cbc-hb'],
  });
  report.tests.push({
    reportItemId: 'cbc-hb-row',
    bookedServiceId: 'booked-cbc',
    bookableTestId: 'parent-cbc',
    parameterDefId: 'cbc-hb',
    name: 'Haemoglobin',
    value: '13.2',
  });

  const [panel] = findWidalPanels(report);
  assert.ok(panel);
  assert.equal(panel.rowKeys.has('cbc-hb-row'), false);
  assert.equal(panel.rowKeys.size, 4);
});

test('does not replace pre-existing generic Widal values or configured/calculated rows', () => {
  const report = widalReport();
  const [panel] = findWidalPanels(report);
  const first = [...panel.members.values()][0];
  assert.equal(canUseWidalMatrix(panel, { [first.rowKey]: { value: '1:80' } }), false);

  first.row.resultConfig = { control: 'select', options: [] };
  assert.equal(canUseWidalMatrix(panel), false);
});
