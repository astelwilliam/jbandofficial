export const MAX_LINKS = 10;

/** Tidy a typed or pasted link. Adds https:// when it is missing. Returns null if it is not a web address. */
export function cleanLink(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t);
    if (!url.hostname.includes('.') || url.username || url.password || url.href.length > 1000) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Short name to show for a link, such as "YouTube" or "example.com". */
export function linkName(link: string): string {
  let host: string;
  try {
    host = new URL(link).hostname.replace(/^(www|m)\./, '');
  } catch {
    return link;
  }
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'music.youtube.com') return 'YouTube';
  if (host === 'open.spotify.com') return 'Spotify';
  if (host === 'drive.google.com') return 'Google Drive';
  return host;
}
