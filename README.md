# botyard-web

The web front end of the botyard platform: a static single-page app (React, Vite, Chakra UI) that signs users in with OIDC and calls backend APIs directly from the browser. It serves no API of its own.

The first phase covers part numbers and bills of materials, both served by [part-numbers](https://github.com/Team6083/part-numbers). The project is set up; its pages and sign-in are not built yet.

## Setup

Requires the Node version in `engines` of `package.json`.

```sh
npm ci                                   # also downloads the pinned OpenAPI file and generates the API types
mkdir -p public && cp config.example.json public/config.json
npm run dev
```

Edit `public/config.json` (git-ignored) to point at your part-numbers service and OIDC provider: see [docs/configuration.md](docs/configuration.md) and [docs/keycloak.md](docs/keycloak.md).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Typecheck and production build into `dist/` |
| `npm run build:cloudflare` | `build`, then writes `dist/config.json`, `dist/_headers` and `wrangler.generated.jsonc` from `APP_CONFIG` |
| `npm run typecheck`, `npm run lint`, `npm test` | The checks CI runs |
| `npm run gen:api` | Downloads the pinned OpenAPI file and generates the types (also runs on install, dev and build) |

## Deployment

Cloudflare Workers static assets:

```sh
APP_CONFIG='{ ... }' npm run build:cloudflare
npx wrangler deploy -c wrangler.generated.jsonc
```

## License

Apache-2.0. See [LICENSE](LICENSE). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md). Security: [SECURITY.md](SECURITY.md).
