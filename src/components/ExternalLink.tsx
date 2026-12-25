import { Link, Text } from '@chakra-ui/react';
import type { ReactNode } from 'react';

/** The address, when it is one a browser may open: other schemes could run something. */
function webUrl(url: string | null | undefined): URL | null {
  try {
    const parsed = new URL(url ?? '');
    return /^https?:$/.test(parsed.protocol) ? parsed : null;
  } catch {
    return null;
  }
}

/** Text that leads to another site, or the site's name without one. Without a web address only the text is left. */
export function ExternalLink({ url, children }: { url: string | null | undefined; children?: ReactNode }) {
  const to = webUrl(url);
  if (!to) return children ? <Text as="span" overflowWrap="anywhere">{children}</Text> : null;
  return <Link href={to.href} target="_blank" rel="noopener noreferrer" variant="underline" overflowWrap="anywhere">{children || to.hostname}</Link>;
}
