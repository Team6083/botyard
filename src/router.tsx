import { StatusPage } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppFrame } from './components/AppFrame';
import { BASE_PATH } from './config';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';

/** Errors thrown while rendering a page stay inside the frame instead of replacing the app. */
function RouteError() {
  const { t } = useTranslation();
  return <StatusPage title={t('routeError.title')} description={t('routeError.body')} />;
}

/** The route tree. Paths are relative to the basename. */
export const routes: RouteObject[] = [
  {
    element: <AppFrame />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

/** react-router's basename for a Vite base path: "/" -> "/", "/sub/" -> "/sub". */
export function toBasename(base: string): string {
  return base.replace(/\/+$/, '') || '/';
}

export function createAppRouter(base = BASE_PATH) {
  return createBrowserRouter(routes, { basename: toBasename(base) });
}
