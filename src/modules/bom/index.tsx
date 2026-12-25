import { LuListTree } from 'react-icons/lu';
import type { AppModule } from '../types';
import { BomLayout } from './BomLayout';
import { CustomPartsPage } from './CustomPartsPage';
import { LinesPage } from './LinesPage';
import { OverridesPage } from './OverridesPage';
import { ReleasePage } from './ReleasePage';
import { ReleasesPage } from './ReleasesPage';
import { SharedReleasePage } from './SharedReleasePage';
import { SpareRulesPage } from './SpareRulesPage';
import { TotalsPage } from './TotalsPage';

export const bomModule: AppModule = {
  routes: [{ path: '/shared/bom-releases/:token', element: <SharedReleasePage /> }],
  projectTabs: [
    {
      path: 'bom',
      label: 'bom:tab',
      icon: <LuListTree />,
      routes: [
        {
          element: <BomLayout />,
          children: [
            { index: true, element: <LinesPage /> },
            { path: 'totals', element: <TotalsPage /> },
            { path: 'overrides', element: <OverridesPage /> },
            { path: 'custom-parts', element: <CustomPartsPage /> },
            { path: 'spare-rules', element: <SpareRulesPage /> },
            { path: 'releases', element: <ReleasesPage /> },
          ],
        },
        // A release is read-only and has nothing to do with the draft's state above.
        { path: 'releases/:no', element: <ReleasePage /> },
      ],
    },
  ],
};
