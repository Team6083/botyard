# botyard-web

The web front end of the botyard platform: a static single-page app (React, Vite, Chakra UI) that signs users in with OIDC and calls backend APIs directly from the browser. It serves no API of its own.

It covers part numbers and bills of materials, both served by [part-numbers](https://github.com/Team6083/part-numbers), and work orders with their outsource jobs, the batches made by a vendor, served by [work-orders](https://github.com/Team6083/work-orders). Work orders are optional.

## Setup

Requires the Node version in `engines` of `package.json`.

```sh
npm ci                                   # also downloads the pinned OpenAPI files and generates the API types
mkdir -p public && cp config.example.json public/config.json
npm run dev
```

Edit `public/config.json` (git-ignored) to point at your services and OIDC provider: see [docs/configuration.md](docs/configuration.md) and [docs/keycloak.md](docs/keycloak.md).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Typecheck and production build into `dist/` |
| `npm run build:cloudflare` | `build`, then writes `dist/config.json`, `dist/_headers` and `wrangler.generated.jsonc` from `APP_CONFIG` |
| `npm run typecheck`, `npm run lint`, `npm test` | The checks CI runs |
| `npm run e2e:ci` | Starts Keycloak, MongoDB, part-numbers, work-orders and partbook in Docker, runs the Playwright tests in `e2e/`, stops everything. `e2e:up`, `e2e` and `e2e:down` do the steps one by one |
| `npm run gen:api` | Downloads the pinned OpenAPI files and generates the types (also runs on install, dev and build) |

## Structure

- `src/modules/<name>/` is one area of the app. Its `index.tsx` declares the navigation entries, routes and project tabs it adds (`src/modules/types.ts`), and its texts are in `locales/`. A new area is a new folder plus one line in `src/modules/index.tsx`.
- `src/api/` holds the fetch that adds the token and turns failures into errors, and one client per backend.
- `src/auth/` holds sign-in. Signing in is optional: anonymous visitors can read public projects.

## Deployment

Cloudflare Workers static assets:

```sh
APP_CONFIG='{ ... }' npm run build:cloudflare
npx wrangler deploy -c wrangler.generated.jsonc
```

## License

Apache-2.0. See [LICENSE](LICENSE). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md). Security: [SECURITY.md](SECURITY.md).
