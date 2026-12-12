import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceLoader } from '../src/context/workspaceData.js';

function setup() {
  const calls = [];
  const api = new Proxy({}, { get: (_, method) => async params => {
    calls.push(params?.status || method);
    return [];
  } });
  return { load: createWorkspaceLoader(api), calls };
}

test('dashboard only reads patients and reports, including concurrent renders', async () => {
  const { load, calls } = setup();
  await Promise.all([load('dashboard'), load('dashboard')]);
  assert.deepEqual(calls, ['getPatients', 'getReports']);
  await load('dashboard');
  assert.equal(calls.length, 4);
});

test('booking shares pending reads with dashboard and loads catalogue once', async () => {
  const { load, calls } = setup();
  await Promise.all([load('dashboard'), load('newreport')]);
  assert.deepEqual(calls, ['getPatients', 'getReports', 'getDoctors', 'getTests', 'getTestGroups']);
});

test('catalogue manages its own calls and results still load drafts and ordering', async () => {
  const { load, calls } = setup();
  await load('tests');
  assert.equal(calls.length, 0);
  await load('results');
  assert.deepEqual(calls, ['getPatients', 'getReports', 'Draft', 'getTestGroups', 'getLaboratory']);
});
