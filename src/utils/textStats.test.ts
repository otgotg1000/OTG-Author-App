import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTextMetrics,
  countWords,
  estimateReadingMinutes,
  stripHtmlToText,
} from './textStats';

test('stripHtmlToText normalizes HTML paragraphs and entities', () => {
  const html = '<p>Hujan&nbsp;turun di &quot;dermaga&quot;.</p><p>Dia menatap laut &amp; langit.</p>';
  assert.equal(stripHtmlToText(html), 'Hujan turun di "dermaga".\nDia menatap laut & langit.');
});

test('countWords handles prose and ignores scene break ornaments', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n  '), 0);
  assert.equal(countWords('* * *'), 0);
  assert.equal(countWords('Bab pertama dimulai.\n\n* * *\n\nMalam semakin larut.'), 6);
});

test('estimateReadingMinutes enforces minimum 1 minute for non-empty prose', () => {
  assert.equal(estimateReadingMinutes(0), 0);
  assert.equal(estimateReadingMinutes(15), 1);
  assert.equal(estimateReadingMinutes(400, 200), 2);
});

test('computeTextMetrics returns consistent word and character totals', () => {
  const metrics = computeTextMetrics('Kata satu dua tiga.');
  assert.equal(metrics.wordCount, 4);
  assert.equal(metrics.charCount, 19);
  assert.equal(metrics.charCountNoSpaces, 16);
  assert.equal(metrics.readingMinutes, 1);
});
