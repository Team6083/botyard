import { LuFolderKanban, LuSettings } from 'react-icons/lu';
import type { AppModule } from '../types';
import { HomePage } from './HomePage';
import { OrgPage } from './OrgPage';
import { SettingsPage } from './SettingsPage';

export const projectsModule: AppModule = {
  nav: [{ href: '/', label: 'projects:nav', icon: <LuFolderKanban />, prefixes: ['/projects', '/orgs', '/pn'] }],
  routes: [
    { path: '/', element: <HomePage /> },
    { path: '/orgs/:org', element: <OrgPage /> },
  ],
  projectTabs: [{ path: 'settings', label: 'projects:settings', icon: <LuSettings />, scope: ['core:manage_settings', 'core:manage_members'], routes: [{ index: true, element: <SettingsPage /> }] }],
};
