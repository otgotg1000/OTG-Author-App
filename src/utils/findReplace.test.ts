import test from 'node:test';
import assert from 'node:assert/strict';
import { findMatchesInText, replaceInHtmlPreservingTags } from './findReplace';

test('findMatchesInText locates matches with case sensitivity option', () => {
  const text = 'Nadia menatap laut. nadia tersenyum tipis.';
  assert.equal(findMatchesInText(text, 'Nadia', false).length, 2);
  assert.equal(findMatchesInText(text, 'Nadia', true).length, 1);
  assert.equal(findMatchesInText(text, '', false).length, 0);
});

test('replaceInHtmlPreservingTags never modifies HTML tag names or attributes', () => {
  const html = '<p class="prose">Pagi di <strong>pantai</strong> pagi itu.</p>';
  const resAll = replaceInHtmlPreservingTags(html, 'pagi', 'senja', {
    matchCase: false,
    replaceAll: true,
  });
  assert.equal(resAll.count, 2);
  assert.equal(resAll.html, '<p class="prose">senja di <strong>pantai</strong> senja itu.</p>');

  const resTagSafe = replaceInHtmlPreservingTags('<p>strong winds</p>', 'strong', 'calm', {
    matchCase: true,
    replaceAll: true,
  });
  assert.equal(resTagSafe.count, 1);
  assert.equal(resTagSafe.html, '<p>calm winds</p>');

  const resSingle = replaceInHtmlPreservingTags('<p>satu dua satu</p>', 'satu', 'tiga', {
    replaceAll: false,
  });
  assert.equal(resSingle.count, 1);
  assert.equal(resSingle.html, '<p>tiga dua satu</p>');
});
