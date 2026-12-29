# Keycloak setup

Replace `<...>` with your values.

## Client

Create `botyard-web`, the client of this app:

- Client authentication off (public client), Standard flow on, PKCE method S256.
- Direct access grants and implicit flow off.
- Valid redirect URIs: `https://<host>/auth/callback`; for local development also `http://localhost:5173/auth/callback`.
- Valid post logout redirect URIs: `https://<host>/`; Web origins: `https://<host>`.
- Full scope allowed off.

## Mappers

Add these to the dedicated scope of `botyard-web`, with "Add to access token" on:

1. **Audience**: included client audience `part-numbers-api`. Without it the API answers 401.
2. **Audience** for work-orders, when `apis.workOrders` is configured: `work-orders-api`. Without it the work orders pages say that the sign-in was not accepted. Each further backend adds one audience mapper.
3. **Group Membership**: token claim name `groups`, **Full group path on**. Without this claim, people whose access comes from a group binding are treated as having no access.

## Roles

Assign to the dedicated scope only the roles that part-numbers and work-orders name in `ADMIN_ROLES` and `ALLOWED_ROLES`, and roles used in role bindings. With Full scope allowed off, other roles do not reach the token.

## Token lifetimes

- Access token lifespan: 5 minutes.
- Revoke Refresh Token on, Refresh Token Max Reuse 0.
- `offline_access` is never requested.
- SSO Session Idle: by usage, for example 30 minutes to a few hours.

## Logout redirect

The app signs out with `post_logout_redirect_uri` set to its root, `https://<host>/`. Register it as above; Keycloak compares it literally.
