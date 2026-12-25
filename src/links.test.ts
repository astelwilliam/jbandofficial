import {describe, expect, it} from 'vitest';
import {cleanLink, linkName} from './links';

describe('cleanLink', () => {
  it('keeps web addresses and trims spaces', () => {
    expect(cleanLink('  https://www.youtube.com/watch?v=abc123&t=42s ')).toBe('https://www.youtube.com/watch?v=abc123&t=42s');
    expect(cleanLink('http://example.com/a')).toBe('http://example.com/a');
    expect(cleanLink('HTTPS://Example.com/Path')).toBe('https://example.com/Path');
  });
  it('adds https:// when it is missing', () => {
    expect(cleanLink('youtu.be/abc123')).toBe('https://youtu.be/abc123');
  });
  it('refuses anything that is not a web address', () => {
    for (const bad of ['', '   ', 'hello', 'two words.com', 'javascript:alert(1)', 'data:text/html,hi', 'mailto:a@example.com', 'ftp://example.com/a', 'https://', 'https://user:pass@example.com', 'https://example.com/' + 'a'.repeat(1000)]) {
      expect(cleanLink(bad), bad).toBeNull();
    }
  });
  it('gives the same result when run twice', () => {
    const once = cleanLink('example.com/പാട്ട്')!;
    expect(once).toMatch(/^https:\/\/example\.com\/[!-~]+$/);
    expect(cleanLink(once)).toBe(once);
  });
});

describe('linkName', () => {
  it('names well-known sites and shows the address for others', () => {
    expect(linkName('https://www.youtube.com/watch?v=a')).toBe('YouTube');
    expect(linkName('https://m.youtube.com/watch?v=a')).toBe('YouTube');
    expect(linkName('https://youtu.be/a')).toBe('YouTube');
    expect(linkName('https://open.spotify.com/track/a')).toBe('Spotify');
    expect(linkName('https://drive.google.com/file/d/a')).toBe('Google Drive');
    expect(linkName('https://www.example.com/a')).toBe('example.com');
    expect(linkName('https://youtube.com.example.net/a')).toBe('youtube.com.example.net');
  });
});
