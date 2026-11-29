/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SSO_DEMO?: string;
  /** Development only: "false" hides the test-account password form. */
  readonly VITE_DEV_PASSWORD_LOGIN?: string;
}
