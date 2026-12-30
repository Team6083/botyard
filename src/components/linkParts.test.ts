import { describe, expect, it } from 'vitest';
import { linkParts } from './linkParts';

const links = (text: string) => linkParts(text).filter((p) => p.link).map((p) => p.text);

describe('linkParts', () => {
  it.each([
    ['nothing to link', []],
    ['Quote: https://example.org/q?id=1&x=2#a, thanks.', ['https://example.org/q?id=1&x=2#a']],
    ['(see http://example.org/a_(b)) or HTTPS://EXAMPLE.ORG/c!', ['http://example.org/a_(b)', 'HTTPS://EXAMPLE.ORG/c']],
    ['報價https://example.org/報價單，請看', ['https://example.org/報價單']],
    ['javascript:alert(1) ftp://example.org www.example.org', []],
    ['<a href="https://example.org/x">x</a>', ['https://example.org/x']],
  ])('%s', (text, want) => {
    expect(links(text)).toEqual(want);
    expect(linkParts(text).map((p) => p.text).join('')).toBe(text);
  });
});
