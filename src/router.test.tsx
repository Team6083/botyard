import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Provider } from './components/Provider';
import i18n from './i18n';
import { routes, toBasename } from './router';

vi.mock('./config', async (original) => ({
  ...(await original<typeof import('./config')>()),
  useRuntimeConfig: () => ({ orgName: 'Example Robotics Club' }),
}));

beforeAll(() => i18n.changeLanguage('en'));

function open(path: string) {
  render(
    <I18nextProvider i18n={i18n}>
      <Provider>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
      </Provider>
    </I18nextProvider>,
  );
}

describe('routes', () => {
  it('shows the home page inside the frame', async () => {
    open('/');
    expect(await screen.findByText(i18n.t('home.body'))).toBeTruthy();
    expect(screen.getAllByText('Example Robotics Club').length).toBeGreaterThan(0);
  });
  it('shows the not-found page for an unknown path', async () => {
    open('/nope');
    expect(await screen.findByText(i18n.t('notFound.body'))).toBeTruthy();
  });
});

describe('toBasename', () => {
  it('drops the trailing slash', () => {
    expect(toBasename('/')).toBe('/');
    expect(toBasename('/sub/')).toBe('/sub');
  });
});
