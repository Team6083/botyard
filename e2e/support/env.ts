/** Addresses of the e2e environment (e2e/docker-compose.yml). */
export const WEB_URL = 'http://localhost:28173';
export const API_URL = 'http://localhost:28080/api/v1';

export const WORK_ORDERS_URL = 'http://localhost:28082/api/v1';

/** partbook as the seed reaches it. */
export const PARTBOOK_URL = 'http://localhost:28081/api/v1';

export const READY_URLS = [
  `${WEB_URL}/config.json`,
  'http://localhost:28090/readyz',
  'http://localhost:28091/readyz',
  'http://localhost:28092/readyz',
  // Keycloak as seen from the test runner; the browser uses http://keycloak:28180.
  'http://localhost:28180/realms/example/.well-known/openid-configuration',
];

export const PASSWORD = 'e2e-password';

/** Users of e2e/keycloak/realm-example.json. */
export const users = {
  /** Server admin. */
  ada: 'Ada Admin',
  /** Editor of the seeded projects, only through the group /robotics/mech. */
  eva: 'Eva Editor',
  /** Has none of ALLOWED_ROLES. */
  nora: 'Nora Norole',
} as const;

export type UserKey = keyof typeof users;
