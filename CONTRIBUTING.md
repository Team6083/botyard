# Contributing

## Checks

CI runs these on every pull request and on `main`; run them before you push:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The end-to-end tests need Docker and `npx playwright install chromium`: `npm run e2e:ci`. They also save every page to `e2e/screenshots/`; look at these when you change a page. CI runs them on `main`, and on a pull request with the `e2e` label.

## OpenAPI pins

The API types come from each backend's `api/openapi.yaml` at the commit in `package.json` `config.partNumbersOpenapi` and `config.workOrdersOpenapi`, a full commit SHA on the backend's `main` branch. To move to a newer contract, change the SHA, run `npm run gen:api` and fix what the typecheck reports. The downloaded files and the generated types are not committed.

## Rules

- Every visible string goes through i18n, in both `en` and `zh-TW` (`src/i18n/locales/`, and `locales/` in each module). A test checks that both have the same keys.
- Nothing organization-specific goes into the repository: no real host names, organization names, identity provider addresses or account ids. Use `example.org` names. The organization name shown in the app comes from `config.json`.
- Show or hide actions by the `myScopes` of the project, organization or workshop only; never work out a role.
- Every change of an existing resource sends `If-Match` with the version it was read at.
- Do not use `dangerouslySetInnerHTML` or load third-party scripts.
