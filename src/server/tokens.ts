import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function newNonce(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * The private-link token is HMAC(secret, nonce). The database holds the nonce and a
 * hash of the token, never the token itself, so a leaked database file alone does not
 * open any booking. A retried submission can still be handed the same link again.
 */
export function deriveToken(secret: string, nonce: string): string {
  return createHmac("sha256", secret).update(nonce).digest("base64url");
}

/** Human-friendly label for talking to staff. It grants no access. */
export function newReference(): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 6; i += 1) code += alphabet[randomInt(alphabet.length)];
  return `MR-${code}`;
}

export function appSecret(): string {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("APP_SECRET is missing or shorter than 32 characters. Run `npm run setup`.");
  }
  return secret;
}
