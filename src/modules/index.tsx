import type { RouteObject } from 'react-router';
import { adminModule } from './admin';
import { bomModule } from './bom';
import { partsModule } from './parts';
import { projectsModule } from './projects';
import { ProjectLayout } from './projects/ProjectLayout';
import { ProjectHome } from './projects/ProjectHome';
import type { AppModule } from './types';
import { workOrdersModule } from './work-orders';

/** Every module of the app, in the order of the navigation and of the project tabs. */
export const modules: AppModule[] = [partsModule, bomModule, projectsModule, workOrdersModule, adminModule];

const tabs = modules.flatMap((m) => m.projectTabs ?? []);

/** Every page of the modules: their own routes, and the project page holding the tabs. */
export const moduleRoutes: RouteObject[] = [
  ...modules.flatMap((m) => m.routes ?? []),
  {
    path: '/projects/:org/:proj',
    element: <ProjectLayout tabs={tabs} />,
    children: [
      { index: true, element: <ProjectHome tabs={tabs} /> },
      ...tabs.map((tab): RouteObject => ({ path: tab.path, children: tab.routes })),
    ],
  },
];
