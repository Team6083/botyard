import type { ReactNode } from 'react';
import type { RouteObject } from 'react-router';
import type { Scope } from '../api/part-numbers/client';

/** A tab of the project page. */
export interface ProjectTab {
  /** The path segment under /projects/:org/:proj, also the prefix of the tab's routes. */
  path: string;
  /** i18n key with its namespace, e.g. `parts:tab`. */
  label: string;
  icon: ReactNode;
  /** Shown only to users with this scope on the project, or with one of these. */
  scope?: Scope | Scope[];
  /** Routes relative to the tab. They read the project with useProject(). */
  routes: RouteObject[];
}

/** An entry of the main navigation. */
export interface NavEntry {
  href: string;
  /** i18n key with its namespace. */
  label: string;
  icon: ReactNode;
  /** Shown after the label, e.g. how much waits for the user. */
  badge?: ReactNode;
  /** Path prefixes of the pages that belong to this entry, besides `href` itself. */
  prefixes?: string[];
  /** Shown only to server admins. */
  adminOnly?: boolean;
  /** Shown only when this deployment has the work-orders service. */
  needsWorkOrders?: boolean;
}

/**
 * One area of the app. A module registers what it adds here and in `modules/index.tsx`; its texts are the files
 * `locales/en.json` and `locales/zh-TW.json` in its folder, under the namespace of the folder's name.
 */
export interface AppModule {
  nav?: NavEntry[];
  /** Top-level routes, inside the app frame. */
  routes?: RouteObject[];
  projectTabs?: ProjectTab[];
}
