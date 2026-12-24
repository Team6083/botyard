import { LuPackage } from 'react-icons/lu';
import type { AppModule } from '../types';
import { ItemPage } from './ItemPage';
import { PartNumberPage } from './PartNumberPage';
import { PartsPage } from './PartsPage';

export const partsModule: AppModule = {
  routes: [{ path: '/pn/:partNumber', element: <PartNumberPage /> }],
  projectTabs: [
    {
      path: 'parts',
      label: 'parts:tab',
      icon: <LuPackage />,
      routes: [
        { index: true, element: <PartsPage /> },
        { path: ':code', element: <ItemPage /> },
      ],
    },
  ],
};
