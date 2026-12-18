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

  it('keeps tables as rows and cells', () => {
    expect(htmlToBlocks('<p>Before</p><table><tbody><tr><th><p>Bin</p></th><th><p>Use</p></th></tr><tr><td><p>Green</p></td><td><p>Food &amp; leaves</p><p>Daily</p></td></tr><tr><td><p></p></td><td><p></p></td></tr></tbody></table><p>After</p>')).toEqual([
      { kind: 'p', text: 'Before' },
      { kind: 'table', rows: [{ header: true, cells: ['Bin', 'Use'] }, { header: false, cells: ['Green', 'Food & leaves\nDaily'] }] },
      { kind: 'p', text: 'After' },
    ]);
  });

  it('lines up columns around merged cells', () => {
    expect(htmlToBlocks('<table><tr><td rowspan="2">A</td><td colspan="2">B</td></tr><tr><td>C</td><td>D</td></tr></table>')).toEqual([
      { kind: 'table', rows: [{ header: false, cells: ['A', 'B', ''] }, { header: false, cells: ['', 'C', 'D'] }] },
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
