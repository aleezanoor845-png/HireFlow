import assert from 'node:assert/strict';
import test from 'node:test';
import { cvActionLabel, finishCvAction, tryBeginCvAction } from './cv-action-state.ts';

test('opening and analyzing show independent action labels', () => {
  assert.equal(cvActionLabel('open', 'open'), 'Opening…');
  assert.equal(cvActionLabel('analyze', 'open'), 'Analyze CV skills');
  assert.equal(cvActionLabel('open', 'analyze'), 'Open CV');
  assert.equal(cvActionLabel('analyze', 'analyze'), 'Analyzing…');
  assert.equal(cvActionLabel('analyze', undefined, true), 'Refresh CV skill analysis');
});

test('prevents duplicate actions for the same application and permits retry after completion', () => {
  const inFlight = new Set();
  assert.equal(tryBeginCvAction(inFlight, 'application-1'), true);
  assert.equal(tryBeginCvAction(inFlight, 'application-1'), false);
  assert.equal(tryBeginCvAction(inFlight, 'application-2'), true);
  finishCvAction(inFlight, 'application-1');
  assert.equal(tryBeginCvAction(inFlight, 'application-1'), true);
});
