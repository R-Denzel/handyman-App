import test from 'node:test';
import assert from 'node:assert/strict';
import { findObjectionable } from '../services/contentFilter.js';

test('lets ordinary job talk through', () => {
  for (const text of [
    'The kitchen sink pipe has been leaking since yesterday.', 'Dick Dickson from Scunthorpe', 'Please kill the power first',
    'Shoot me a message when you arrive', 'The cocktail cabinet door is stuck', 'Kikuyu Road, next to the class', '', null, undefined, 42,
  ]) assert.equal(findObjectionable(text), false, String(text));
});

test('catches abuse, whatever the case, spacing or punctuation', () => {
  for (const text of ['I will KILL you', 'kill   your family', 'you bitch!', 'send me nudes', '(whore)', 'fuck off']) {
    assert.equal(findObjectionable(text), true, text);
  }
});
