export interface TextPart {
  text: string;
  link: boolean;
}

// An address ends at a space, a quote, an angle bracket or full-width punctuation, which Chinese text puts right after it.
const ADDRESS = /https?:\/\/[^\s<>"'`，。、；：！？（）「」『』【】《》]+/gi;

/** What ends the sentence rather than the address; a closing bracket only when it was not opened in the address. */
function withoutEnd(address: string): string {
  let url = address;
  while (/[.,;:!?]$/.test(url) || (url.endsWith(')') && url.split(')').length > url.split('(').length)) url = url.slice(0, -1);
  return url;
}

/** Cuts text at its http and https addresses. The parts put together are the text again. */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const url = withoutEnd(match[0]);
    if (match.index > end) parts.push({ text: text.slice(end, match.index), link: false });
    parts.push({ text: url, link: true });
    end = match.index + url.length;
  }
  if (end < text.length) parts.push({ text: text.slice(end), link: false });
  return parts;
}
