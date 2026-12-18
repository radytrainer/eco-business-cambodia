import { csvEscape } from './csv';
import { cleanHtml } from './html';

describe('csvEscape', () => {
  it('neutralises formula injection', () => {
    expect(csvEscape('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvEscape('+1')).toBe("'+1");
    expect(csvEscape('-2')).toBe("'-2");
    expect(csvEscape('@SUM(A1)')).toBe("'@SUM(A1)");
  });
  it('quotes commas, quotes and newlines', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape('l1\nl2')).toBe('"l1\nl2"');
  });
  it('handles null, dates and numbers', () => {
    expect(csvEscape(null)).toBe('');
    expect(csvEscape(undefined)).toBe('');
    expect(csvEscape(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z');
    expect(csvEscape(42)).toBe('42');
  });
});

describe('cleanHtml', () => {
  it('removes scripts, event handlers and inline styles', () => {
    const out = cleanHtml('<p style="color:red" onclick="alert(1)">Hi<script>alert(1)</script></p><img src="x" onerror="alert(1)">');
    expect(out).not.toMatch(/script|onclick|onerror|style=/i);
    expect(out).toContain('<p>Hi</p>');
  });
  it('blocks javascript: URLs and hardens links', () => {
    const out = cleanHtml('<a href="javascript:alert(1)">x</a><a href="https://example.org">ok</a>');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
  });
  it('keeps the allowed formatting subset', () => {
    expect(cleanHtml('<h2>T</h2><ul><li><strong>a</strong></li></ul>')).toBe('<h2>T</h2><ul><li><strong>a</strong></li></ul>');
  });
  it('keeps tables and merged cells but not their styling', () => {
    const out = cleanHtml('<table style="min-width:75px"><colgroup><col style="width:25px"></colgroup><tbody><tr><th colspan="2" rowspan="1" onclick="x()"><p>Bin</p></th></tr></tbody></table>');
    expect(out).toBe('<table><tbody><tr><th colspan="2" rowspan="1"><p>Bin</p></th></tr></tbody></table>');
  });
});
