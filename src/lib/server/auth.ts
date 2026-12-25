import { createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

export const MIN_JWT_SECRET_LENGTH = 32;

const ACCESS_TTL = "15m";
const REFRESH_TTL = "30d";

// Único fallback permitido, y solo fuera de production (tests/desarrollo local).
const DEV_ACCESS_SECRET = "fortixam-dev-secret-change-me";

// Huellas SHA-256 de los defaults públicos de desarrollo/Compose. Guardar solo
// hashes evita repetir sus valores literales en el código y en los errores.
const PUBLIC_DEFAULT_SECRET_FINGERPRINTS: ReadonlySet<string> = new Set([
  "7667e5463c40523051af8e8d299342e6f9c4a7ae2a1d5eb6b480e6582b223aef", // dev access
  "2217a0d9ac4df92e17dbb3bf44e6657cd117cc9565196a0722637c61afee8d70", // dev refresh derivada
  "85d2f8ecc430a5aad6b711bf8d4de7a39085142acd92c35f70593097e37ced7d", // Compose access legado
  "a40e58ee119b97ebc8a9fefd2ba440e3fe3baa3504fcf173875fde26b9862044", // Compose refresh legado
]);

export interface JwtSecrets {
  accessSecret: string;
  refreshSecret: string;
}

type JwtEnv = Readonly<Record<string, string | undefined>>;

function isKnownPublicJwtSecret(secret: string): boolean {
  const fingerprint = createHash("sha256").update(secret, "utf8").digest("hex");
  if (PUBLIC_DEFAULT_SECRET_FINGERPRINTS.has(fingerprint)) return true;
  const trimmed = secret.trim();
  if (trimmed === secret) return false;
  const trimmedFingerprint = createHash("sha256").update(trimmed, "utf8").digest("hex");
  return PUBLIC_DEFAULT_SECRET_FINGERPRINTS.has(trimmedFingerprint);
}

function validateProductionSecret(
  name: "JWT_SECRET" | "JWT_REFRESH_SECRET",
  value: string | undefined,
): string {
  if (value === undefined) {
    throw new Error(`${name} is required in production`);
  }
  if (value.trim().length === 0) {
    throw new Error(`${name} must not be empty in production`);
  }
  if (value !== value.trim()) {
    throw new Error(`${name} must not have leading or trailing whitespace in production`);
  }
  if (isKnownPublicJwtSecret(value)) {
    throw new Error(`${name} must not use a known public default in production`);
  }
  if (value.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`${name} must be at least ${MIN_JWT_SECRET_LENGTH} characters in production`);
  }
  return value;
}

/**
 * Resuelve los secretos JWT a partir del entorno indicado (por defecto process.env).
 * En production falla cerrado y nunca usa fallbacks ni revela valores en errores.
 */
export function resolveJwtSecrets(env: JwtEnv = process.env): JwtSecrets {
  if (env.NODE_ENV === "production") {
    const accessSecret = validateProductionSecret("JWT_SECRET", env.JWT_SECRET);
    const refreshSecret = validateProductionSecret("JWT_REFRESH_SECRET", env.JWT_REFRESH_SECRET);

    if (accessSecret === refreshSecret) {
      throw new Error("JWT_SECRET and JWT_REFRESH_SECRET must be different in production");
    }
    if (refreshSecret === `${accessSecret}-refresh`) {
      throw new Error("JWT_REFRESH_SECRET must not be derived from JWT_SECRET in production");
    }

    return { accessSecret, refreshSecret };
  }

  const envAccess = env.JWT_SECRET;
  const envRefresh = env.JWT_REFRESH_SECRET;
  const accessSecret = envAccess && envAccess.trim().length > 0 ? envAccess : DEV_ACCESS_SECRET;
  const refreshSecret =
    envRefresh && envRefresh.trim().length > 0 ? envRefresh : `${accessSecret}-refresh`;

  return { accessSecret, refreshSecret };
}

// Los secretos se resuelven al usar la API (no al importar el módulo) para que
// `next build` pueda cargar los Route Handlers sin secretos en tiempo de build.

export interface TokenPayload {
  userId: string;
  email: string;
  username: string;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signAccessToken(payload: TokenPayload): string {
  const { accessSecret } = resolveJwtSecrets();
  return jwt.sign(payload, accessSecret, { expiresIn: ACCESS_TTL });
}

export function signRefreshToken(payload: TokenPayload): string {
  const { refreshSecret } = resolveJwtSecrets();
  return jwt.sign({ userId: payload.userId }, refreshSecret, { expiresIn: REFRESH_TTL });
}

export function verifyAccessToken(token: string): TokenPayload {
  const { accessSecret } = resolveJwtSecrets();
  return jwt.verify(token, accessSecret) as TokenPayload;
}

export function verifyRefreshToken(token: string): { userId: string } {
  const { refreshSecret } = resolveJwtSecrets();
  return jwt.verify(token, refreshSecret) as { userId: string };
}

export function getBearerUserId(authHeader?: string | null): string | null {
  if (!authHeader?.startsWith("Bearer ")) return null;
  try {
    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);
    return payload.userId;
  } catch {
    return null;
  }
}
