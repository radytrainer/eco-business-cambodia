import { htmlToBlocks } from '@/lib/html';

describe('htmlToBlocks', () => {
  it('keeps headings, paragraphs and list items in order', () => {
    expect(htmlToBlocks('<h2>Sort</h2><p>Use <strong>three</strong> bins.</p><ul><li>Plastic</li><li>Paper</li></ul>')).toEqual([
      { kind: 'h', text: 'Sort' },
      { kind: 'p', text: 'Use three bins.' },
      { kind: 'li', text: 'Plastic' },
      { kind: 'li', text: 'Paper' },
    ]);
  });

  it('decodes entities and line breaks', () => {
    expect(htmlToBlocks('<p>Fish &amp; chips&nbsp;&#8212; &#x1F331;<br>next</p>')).toEqual([{ kind: 'p', text: 'Fish & chips — 🌱\nnext' }]);
  });

  it('falls back to plain text when there are no block tags', () => {
    expect(htmlToBlocks('Just <em>text</em>')).toEqual([{ kind: 'p', text: 'Just text' }]);
    expect(htmlToBlocks('')).toEqual([]);
  });
});
