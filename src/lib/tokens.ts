import { createHash, randomBytes } from "node:crypto";

export const TOKEN_PREFIX = "pulse_";

export function generateToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

/** O banco guarda só o hash: um vazamento do banco não entrega tokens utilizáveis. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
