const DEV_SECRET = "dev-only-secret-do-not-use-in-production";

/** Signs widget tokens and file links. Older variable names still work. */
export function appSecret(): string {
  const secret = process.env.APP_SECRET || process.env.JWT_SECRET || process.env.WS_JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    if (!secret || secret.length < 32) {
      throw new Error("APP_SECRET must be set to at least 32 characters in production. Generate one with: openssl rand -hex 32");
    }
    return secret;
  }
  return secret || DEV_SECRET;
}

export function baseUrl(): string {
  return (process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
}

export type SignupMode = "open" | "first" | "closed";
export function signupMode(): SignupMode {
  const mode = process.env.SIGNUP_MODE;
  return mode === "first" || mode === "closed" ? mode : "open";
}

export const emailConfigured = () => Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);
