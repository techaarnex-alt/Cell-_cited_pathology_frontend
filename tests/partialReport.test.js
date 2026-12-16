import test from 'node:test';
import assert from 'node:assert/strict';
import { finalReportRows, hasObservedResult } from '../src/utils/reportRows.js';
import { planReportPages } from '../src/utils/reportPagination.js';

test('partial final report retains only its saved included IDs before pagination', () => {
  const report = {
    status: 'Final',
    isPartial: true,
    includedResultItemIds: ['one', 'three'],
    bookedServices: [{ serviceId: 'service-1', name: 'CBC', parameterDefIds: [] }],
    tests: [
      { reportItemId: 'one', bookedServiceId: 'service-1', name: 'Haemoglobin', value: '14.5' },
      { reportItemId: 'two', bookedServiceId: 'service-1', name: 'TLC', value: '' },
      { reportItemId: 'three', bookedServiceId: 'service-1', name: 'Basophils', value: '0' },
    ],
  };

  const printable = { ...report, tests: finalReportRows(report) };
  assert.deepEqual(printable.tests.map((row) => row.reportItemId), ['one', 'three']);
  assert.equal(planReportPages(printable)[0].rows.length, 2);
});

test('zero is observed while null and whitespace are blank', () => {
  assert.equal(hasObservedResult(0), true);
  assert.equal(hasObservedResult('0'), true);
  assert.equal(hasObservedResult(null), false);
  assert.equal(hasObservedResult(undefined), false);
  assert.equal(hasObservedResult('   '), false);
});

test('normal final reports retain every booked row', () => {
  const rows = [{ reportItemId: 'one' }, { reportItemId: 'two' }];
  assert.equal(finalReportRows({ status: 'Final', isPartial: false, tests: rows }).length, 2);
});
