/** Turns a public video link into a privacy-friendly embed URL. Unknown hosts return null (link out instead). */
export function videoEmbed(url: string | null | undefined): { src: string; provider: 'youtube' | 'vimeo' | 'facebook' } | null {
  if (!url) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  const yt = youtubeId(u, host);
  if (yt) return { src: `https://www.youtube-nocookie.com/embed/${yt}?rel=0`, provider: 'youtube' };
  if (host === 'vimeo.com') {
    const id = u.pathname.split('/').find((p) => /^\d+$/.test(p));
    if (id) return { src: `https://player.vimeo.com/video/${id}?dnt=1`, provider: 'vimeo' };
  }
  if (host === 'facebook.com' || host === 'fb.watch') return { src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`, provider: 'facebook' };
  return null;
}

function youtubeId(u: URL, host: string) {
  if (host === 'youtu.be') return clean(u.pathname.slice(1));
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.searchParams.get('v')) return clean(u.searchParams.get('v')!);
    const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
    if (m) return clean(m[1]);
  }
  return null;
}
const clean = (id: string) => (/^[\w-]{6,20}$/.test(id) ? id : null);

/** Still image for a video card when no cover was uploaded (YouTube only). */
export function videoThumbnail(url: string | null | undefined) {
  const e = videoEmbed(url);
  if (e?.provider !== 'youtube') return null;
  const id = e.src.split('/embed/')[1]?.split('?')[0];
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
