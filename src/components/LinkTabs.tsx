import { Tabs, type TabsRootProps } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

export interface LinkTab {
  to: string;
  label: string;
  icon?: ReactNode;
  /** Only the page itself, not the pages below it. */
  end?: boolean;
}

/** Tabs that are links to pages. */
export function LinkTabs({ tabs, variant }: { tabs: LinkTab[]; variant?: TabsRootProps['variant'] }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = tabs.find((tab) => pathname === tab.to || (!tab.end && pathname.startsWith(`${tab.to}/`)));
  return (
    // Tabs keeps a plain click on a link to itself and calls `navigate`; arrow keys only move the focus.
    <Tabs.Root value={current?.to ?? ''} navigate={({ value }) => void navigate(value)} activationMode="manual" variant={variant} size="sm" minW="0">
      <Tabs.List overflowX="auto" overflowY="hidden" maxW="full">
        {tabs.map((tab) => (
          <Tabs.Trigger key={tab.to} value={tab.to} asChild flexShrink="0">
            <Link to={tab.to}>
              {tab.icon}
              {tab.label}
            </Link>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs.Root>
  );
}
