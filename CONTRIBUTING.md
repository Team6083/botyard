# Contributing

## Checks

CI runs these on every pull request and on `main`; run them before you push:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

## OpenAPI pin

The API types come from the backend's `api/openapi.yaml` at the commit in `package.json` `config.partNumbersOpenapi`, a full commit SHA on the backend's `main` branch. To move to a newer contract, change the SHA, run `npm run gen:api` and fix what the typecheck reports. The downloaded file and the generated types are not committed.

## Rules

- Every visible string goes through i18n, in both `en` and `zh-TW` (`src/i18n/locales/`). A test checks that both have the same keys.
- Nothing organization-specific goes into the repository: no real host names, organization names, identity provider addresses or account ids. Use `example.org` names. The organization name shown in the app comes from `config.json`.
- Do not use `dangerouslySetInnerHTML` or load third-party scripts.
