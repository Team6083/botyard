# Configuration

The build contains no environment values. The app loads `config.json` (relative to its base path) before anything else; a missing or invalid file shows a configuration error page. The schema is strict: unknown fields are rejected.

| Field | Required | Meaning |
| --- | --- | --- |
| `apis.partNumbers.baseUrl` | yes | Origin of the part-numbers service, without a path. The app adds `/api/v1`. That service must list this app's origin in `CORS_ALLOWED_ORIGINS`. |
| `apis.workOrders.baseUrl` | no | Origin of the work-orders service, in the same form; it too must list this app's origin in `CORS_ALLOWED_ORIGINS`. Left out, the app has no work orders. |
| `oidc.authority` | yes | OIDC issuer (Keycloak realm URL). |
| `oidc.clientId` | yes | This app's public client, see [keycloak.md](keycloak.md). |
| `oidc.scope` | no | Default `openid profile email`. Must not include `offline_access`. |
| `orgName` | no | Organization name shown in the header. |

Share links to BOM releases need `SHARE_LINKS_ENABLED` and `SHARE_LINK_KEY` on part-numbers. The app cannot tell whether they are on: without them, creating a link is refused with a message.

`config.example.json` is an example. For local development copy it to `public/config.json`; http origins are accepted there.

## Build variables

| Variable | Meaning |
| --- | --- |
| `APP_CONFIG` | `build:cloudflare` only, required: the whole `config.json`. The build fails when it is missing, invalid, or names an origin that is not https. |
| `APP_COMMIT` | Commit of the build. Falls back to `CF_PAGES_COMMIT_SHA`, `WORKERS_CI_COMMIT_SHA`, then git. A production build without a commit fails. |
| `VITE_BASE_PATH` | Base path, only for deployments under a sub-path. Default `/`. |
| `WORKERS_DEV` | `build:cloudflare` only: `false` turns off the `workers.dev` address. |

## What `build:cloudflare` writes

- `dist/config.json`: the validated config.
- `dist/_headers`: the Content-Security-Policy (from `default-src 'none'`, with the API and OIDC origins in `connect-src`), `Permissions-Policy` and the other security headers, and a one-year cache for `/assets/*`.
- `wrangler.generated.jsonc` (not committed): Workers static assets with the single-page-application fallback.

Every build also writes `dist/version.json` with its commit. The running app checks it and asks the user to reload when a newer build is deployed.
