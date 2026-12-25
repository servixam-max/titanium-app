import { describe, it, expect, vi } from "vitest";
import jwt from "jsonwebtoken";
import { resolveJwtSecrets, MIN_JWT_SECRET_LENGTH } from "./auth";

const SAFE_ACCESS = "test-access-secret-0123456789abcdef-ACCESS";
const SAFE_REFRESH = "test-refresh-secret-fedcba9876543210-REFRESH";
const TOKEN_PAYLOAD = { userId: "u1", email: "a@b.com", username: "XAM" };
const ENV_KEYS = ["NODE_ENV", "JWT_SECRET", "JWT_REFRESH_SECRET"] as const;

function productionEnv(overrides: Record<string, string | undefined> = {}) {
  return { NODE_ENV: "production", ...overrides };
}

function errorMessage(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("Expected function to throw");
}

async function withJwtEnv<T>(
  nodeEnv: string,
  overrides: Record<string, string | undefined>,
  fn: (auth: typeof import("./auth")) => T | Promise<T>,
): Promise<T> {
  const env = process.env as Record<string, string | undefined>;
  const previous = new Map<string, string | undefined>();
  for (const key of ENV_KEYS) previous.set(key, env[key]);

  try {
    env.NODE_ENV = nodeEnv;
    for (const key of ["JWT_SECRET", "JWT_REFRESH_SECRET"] as const) {
      const value = key in overrides ? overrides[key] : undefined;
      if (value === undefined) delete env[key];
      else env[key] = value;
    }

    vi.resetModules();
    const auth = await import("./auth");
    return await fn(auth);
  } finally {
    for (const key of ENV_KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
    vi.resetModules();
  }
}

function tokenTtlSeconds(token: string): number {
  const claims = jwt.decode(token) as { iat: number; exp: number };
  return claims.exp - claims.iat;
}

describe("JWT secret configuration", () => {
  it("allows development fallback outside production", () => {
    const fallback = resolveJwtSecrets({ NODE_ENV: "test" });
    expect(fallback.accessSecret.length).toBeGreaterThan(0);
    expect(fallback.refreshSecret.length).toBeGreaterThan(0);
    expect(fallback.refreshSecret).not.toBe(fallback.accessSecret);

    const custom = resolveJwtSecrets({ NODE_ENV: "development", JWT_SECRET: SAFE_ACCESS });
    expect(custom.accessSecret).toBe(SAFE_ACCESS);
    expect(custom.refreshSecret).toBe(`${SAFE_ACCESS}-refresh`);
  });

  it("accepts distinct, long, non-public secrets in production", () => {
    const secrets = resolveJwtSecrets(
      productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: SAFE_REFRESH }),
    );
    expect(secrets).toEqual({ accessSecret: SAFE_ACCESS, refreshSecret: SAFE_REFRESH });
  });

  it("rejects missing secrets in production", () => {
    expect(() => resolveJwtSecrets(productionEnv())).toThrow(/JWT_SECRET is required/);
    expect(() =>
      resolveJwtSecrets(productionEnv({ JWT_SECRET: SAFE_ACCESS })),
    ).toThrow(/JWT_REFRESH_SECRET is required/);
    expect(() =>
      resolveJwtSecrets(productionEnv({ JWT_REFRESH_SECRET: SAFE_REFRESH })),
    ).toThrow(/JWT_SECRET is required/);
  });

  it("rejects empty or whitespace-only secrets in production", () => {
    for (const empty of ["", "   ", " ".repeat(MIN_JWT_SECRET_LENGTH)]) {
      expect(() =>
        resolveJwtSecrets(productionEnv({ JWT_SECRET: empty, JWT_REFRESH_SECRET: SAFE_REFRESH })),
      ).toThrow(/JWT_SECRET must not be empty/);
      expect(() =>
        resolveJwtSecrets(productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: empty })),
      ).toThrow(/JWT_REFRESH_SECRET must not be empty/);
    }
  });

  it("rejects short secrets in production", () => {
    const shortSecret = "x".repeat(MIN_JWT_SECRET_LENGTH - 1);
    expect(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: shortSecret, JWT_REFRESH_SECRET: SAFE_REFRESH }),
      ),
    ).toThrow(/JWT_SECRET must be at least 32/);
    expect(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: shortSecret }),
      ),
    ).toThrow(/JWT_REFRESH_SECRET must be at least 32/);
  });

  it("rejects identical access and refresh secrets in production", () => {
    expect(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: SAFE_ACCESS }),
      ),
    ).toThrow(/must be different/);
  });

  it("rejects a refresh secret derived from the access secret in production", () => {
    expect(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: `${SAFE_ACCESS}-refresh` }),
      ),
    ).toThrow(/must not be derived/);
  });

  it("rejects public dev defaults in production", () => {
    const dev = resolveJwtSecrets({ NODE_ENV: "development" });
    expect(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: dev.accessSecret, JWT_REFRESH_SECRET: SAFE_REFRESH }),
      ),
    ).toThrow(/JWT_SECRET must not use a known public default/);
    expect(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: dev.refreshSecret }),
      ),
    ).toThrow(/JWT_REFRESH_SECRET must not use a known public default/);
  });

  it("does not leak secret values in error messages", () => {
    const shortSecret = "leak-me-" + "x".repeat(20);

    const shortMessage = errorMessage(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: shortSecret, JWT_REFRESH_SECRET: SAFE_REFRESH }),
      ),
    );
    expect(shortMessage).not.toContain(shortSecret);
    expect(shortMessage).not.toContain(SAFE_REFRESH);

    const equalMessage = errorMessage(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: SAFE_ACCESS }),
      ),
    );
    expect(equalMessage).not.toContain(SAFE_ACCESS);

    const derivedMessage = errorMessage(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: `${SAFE_ACCESS}-refresh` }),
      ),
    );
    expect(derivedMessage).not.toContain(SAFE_ACCESS);

    const dev = resolveJwtSecrets({ NODE_ENV: "development" });
    const publicDefaultMessage = errorMessage(() =>
      resolveJwtSecrets(
        productionEnv({ JWT_SECRET: dev.accessSecret, JWT_REFRESH_SECRET: SAFE_REFRESH }),
      ),
    );
    expect(publicDefaultMessage).not.toContain(dev.accessSecret);
  });
});

describe("JWT runtime secret resolution", () => {
  it("imports in production without secrets, then fails closed on first sign/verify", async () => {
    await withJwtEnv("production", {}, (auth) => {
      expect(() => auth.signAccessToken(TOKEN_PAYLOAD)).toThrow(
        /JWT_SECRET is required in production/,
      );
      expect(() => auth.verifyAccessToken("not-a-token")).toThrow(
        /JWT_SECRET is required in production/,
      );
      expect(() => auth.signRefreshToken(TOKEN_PAYLOAD)).toThrow(
        /JWT_SECRET is required in production/,
      );
      expect(() => auth.verifyRefreshToken("not-a-token")).toThrow(
        /JWT_SECRET is required in production/,
      );
      expect(auth.getBearerUserId("Bearer not-a-token")).toBeNull();
    });
  });

  it("fails closed at runtime in production when configured secrets are invalid", async () => {
    for (const overrides of [
      { JWT_SECRET: "short-secret", JWT_REFRESH_SECRET: SAFE_REFRESH },
      { JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: SAFE_ACCESS },
      { JWT_SECRET: SAFE_ACCESS },
    ]) {
      await withJwtEnv("production", overrides, (auth) => {
        const message = errorMessage(() => auth.signAccessToken(TOKEN_PAYLOAD));
        expect(message).toMatch(/in production/);
        expect(message).not.toContain(SAFE_ACCESS);
        expect(message).not.toContain(SAFE_REFRESH);
        for (const value of Object.values(overrides)) {
          if (value) expect(message).not.toContain(value);
        }

        const verifyMessage = errorMessage(() => auth.verifyAccessToken("not-a-token"));
        expect(verifyMessage).toMatch(/in production/);
        expect(verifyMessage).not.toContain(SAFE_ACCESS);
        expect(verifyMessage).not.toContain(SAFE_REFRESH);
      });
    }
  });

  it("signs and verifies access and refresh tokens with distinct production keys", async () => {
    await withJwtEnv(
      "production",
      { JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: SAFE_REFRESH },
      (auth) => {
        const accessToken = auth.signAccessToken(TOKEN_PAYLOAD);
        const refreshToken = auth.signRefreshToken(TOKEN_PAYLOAD);

        const accessPayload = auth.verifyAccessToken(accessToken);
        expect(accessPayload).toMatchObject(TOKEN_PAYLOAD);
        expect(tokenTtlSeconds(accessToken)).toBe(15 * 60);

        const refreshPayload = auth.verifyRefreshToken(refreshToken);
        expect(refreshPayload).toMatchObject({ userId: "u1" });
        expect(tokenTtlSeconds(refreshToken)).toBe(30 * 24 * 60 * 60);

        expect(auth.getBearerUserId(`Bearer ${accessToken}`)).toBe("u1");
      },
    );
  });

  it("rejects cross-verification between access and refresh tokens in production", async () => {
    await withJwtEnv(
      "production",
      { JWT_SECRET: SAFE_ACCESS, JWT_REFRESH_SECRET: SAFE_REFRESH },
      (auth) => {
        const accessToken = auth.signAccessToken(TOKEN_PAYLOAD);
        const refreshToken = auth.signRefreshToken(TOKEN_PAYLOAD);

        const refreshOnAccess = errorMessage(() => auth.verifyRefreshToken(accessToken));
        expect(refreshOnAccess).toMatch(/invalid signature/i);
        expect(refreshOnAccess).not.toContain(SAFE_ACCESS);
        expect(refreshOnAccess).not.toContain(SAFE_REFRESH);

        const accessOnRefresh = errorMessage(() => auth.verifyAccessToken(refreshToken));
        expect(accessOnRefresh).toMatch(/invalid signature/i);
        expect(accessOnRefresh).not.toContain(SAFE_ACCESS);
        expect(accessOnRefresh).not.toContain(SAFE_REFRESH);
      },
    );
  });

  it("keeps existing development/test callers working", async () => {
    await withJwtEnv("test", {}, (auth) => {
      const accessToken = auth.signAccessToken(TOKEN_PAYLOAD);
      expect(auth.verifyAccessToken(accessToken)).toMatchObject(TOKEN_PAYLOAD);
      const refreshToken = auth.signRefreshToken(TOKEN_PAYLOAD);
      expect(auth.verifyRefreshToken(refreshToken)).toMatchObject({ userId: "u1" });
    });

    await withJwtEnv("development", { JWT_SECRET: SAFE_ACCESS }, (auth) => {
      const accessToken = auth.signAccessToken(TOKEN_PAYLOAD);
      expect(auth.verifyAccessToken(accessToken)).toMatchObject(TOKEN_PAYLOAD);
      const refreshToken = auth.signRefreshToken(TOKEN_PAYLOAD);
      expect(auth.verifyRefreshToken(refreshToken)).toMatchObject({ userId: "u1" });
    });
  });
});
