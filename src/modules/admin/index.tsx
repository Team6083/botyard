import { LuShieldCheck } from 'react-icons/lu';
import type { AppModule } from '../types';
import { MaterialsPage } from './MaterialsPage';

/** What only server admins do, for the whole server. */
export const adminModule: AppModule = {
  nav: [{ href: '/admin/materials', label: 'admin:nav', icon: <LuShieldCheck />, prefixes: ['/admin'], adminOnly: true }],
  routes: [{ path: '/admin/materials', element: <MaterialsPage /> }],
};
