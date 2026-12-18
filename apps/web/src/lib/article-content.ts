/**
 * Tidies an article body for display:
 * - pulls "Topics: …" / "Tags: …" lines out so they can be shown as chips,
 * - drops the "Read the full article on …" paragraph when the page shows its own source card,
 * - drops the excerpt when the body opens with the same text (no repeated paragraph).
 * - wraps tables so wide ones scroll sideways on phones instead of stretching the page.
 */
export function prepareArticle(html: string, excerpt: string | null, hasSourceCard: boolean) {
  let body = html ?? '';
  const topics: string[] = [];
  body = body.replace(/<p>\s*<em>\s*(?:Topics|Tags):\s*([^<]*)<\/em>\s*<\/p>/gi, (_, list: string) => {
    topics.push(...decode(list).split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean));
    return '';
  });
  if (hasSourceCard) body = body.replace(/<p>\s*<a\b[^>]*>\s*Read the full article[^<]*<\/a>\s*<\/p>/gi, '');
  body = body.replace(/<table\b[^>]*>/gi, (tag) => `<div class="article-table">${tag}`).replace(/<\/table>/gi, '</table></div>');
  const plain = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().toLowerCase();
  const bodyText = plain(body);
  const showExcerpt = !!excerpt && !bodyText.startsWith(plain(excerpt).slice(0, 120));
  const words = bodyText ? bodyText.split(' ').length : 0;
  return { body: body.trim(), topics: [...new Set(topics)], showExcerpt, readingMinutes: Math.max(1, Math.round(words / 220)), isEmpty: bodyText.length === 0 };
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export const hostOf = (url: string | null | undefined) => {
  if (!url) return null;
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
};

/** Only public licences (e.g. Creative Commons) are shown to readers; internal permission notes are not. */
export { isPublicLicence } from '@eco/shared-types';
