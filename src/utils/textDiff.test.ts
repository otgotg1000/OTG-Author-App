import test from 'node:test';
import assert from 'node:assert/strict';
import { computeParagraphDiff } from './textDiff';

test('computeParagraphDiff identifies unchanged, removed, and added paragraphs', () => {
  const oldText = 'Paragraf satu.\nParagraf lama.\nParagraf penutup.';
  const newText = 'Paragraf satu.\nParagraf baru.\nParagraf penutup.';
  const diff = computeParagraphDiff(oldText, newText);

  assert.deepEqual(diff, [
    { type: 'same', text: 'Paragraf satu.' },
    { type: 'removed', text: 'Paragraf lama.' },
    { type: 'added', text: 'Paragraf baru.' },
    { type: 'same', text: 'Paragraf penutup.' },
  ]);
});

test('computeParagraphDiff handles empty texts gracefully', () => {
  assert.deepEqual(computeParagraphDiff('', 'Halo dunia'), [{ type: 'added', text: 'Halo dunia' }]);
  assert.deepEqual(computeParagraphDiff('Halo dunia', ''), [
    { type: 'removed', text: 'Halo dunia' },
  ]);
});
