import { LuFolderKanban } from 'react-icons/lu';
import type { AppModule } from '../types';
import { HomePage } from './HomePage';
import { OrgPage } from './OrgPage';

export const projectsModule: AppModule = {
  nav: [{ href: '/', label: 'projects:nav', icon: <LuFolderKanban />, prefixes: ['/projects', '/orgs', '/pn'] }],
  routes: [
    { path: '/', element: <HomePage /> },
    { path: '/orgs/:org', element: <OrgPage /> },
  ],
};
