import { test, expect } from '@playwright/test';
import { mapsKeyConfigured, subscribeMapsAuthFailure } from '../../lib/maps';

test('missing and placeholder Maps keys do not enable the API', () => {
  for (const value of [undefined, '', '   ', 'replace-with-your-browser-key', 'YOUR_API_KEY']) {
    expect(mapsKeyConfigured(value)).toBe(false);
  }
  expect(mapsKeyConfigured('AIza-test-key')).toBe(true);
});

test('Google authentication rejection notifies every mounted map and restores previous callbacks', () => {
  let previousCalls = 0;
  const previous = () => { previousCalls++; };
  const target = { gm_authFailure: previous };
  let firstCalls = 0;
  let secondCalls = 0;
  const first = subscribeMapsAuthFailure(() => { firstCalls++; }, target);
  const second = subscribeMapsAuthFailure(() => { secondCalls++; }, target);
  target.gm_authFailure();
  expect([firstCalls, secondCalls, previousCalls]).toEqual([1, 1, 1]);
  first();
  target.gm_authFailure();
  expect([firstCalls, secondCalls, previousCalls]).toEqual([1, 2, 2]);
  let lateCalls = 0;
  const late = subscribeMapsAuthFailure(() => { lateCalls++; }, target);
  expect(lateCalls).toBe(1);
  second();
  late();
  expect(target.gm_authFailure).toBe(previous);
});
