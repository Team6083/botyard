import { Text } from '@chakra-ui/react';
import { Fragment } from 'react';
import { ExternalLink } from './ExternalLink';
import { linkParts } from './linkParts';

/** Text people wrote, with the web addresses in it as links and everything else as it is. */
export function LinkedText({ children }: { children: string }) {
  return (
    <Text textStyle="sm" whiteSpace="pre-wrap" overflowWrap="anywhere">
      {linkParts(children).map((p, i) => (p.link ? <ExternalLink key={i} url={p.text}>{p.text}</ExternalLink> : <Fragment key={i}>{p.text}</Fragment>))}
    </Text>
  );
}
