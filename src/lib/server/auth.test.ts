import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword, verifyPassword, signAccessToken, verifyAccessToken, signRefreshToken, verifyRefreshToken } from "./auth";

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));

vi.mock("@/lib/server/db", () => ({
  pool: { query: queryMock },
}));

// Se importa después del mock (vitest lo eleva) para no tocar una DB real.
import { POST } from "@/app/api/auth/login/route";

describe("server auth", () => {
  it("hashes and verifies passwords", () => {
    const hash = hashPassword("MUSHROOM");
    expect(verifyPassword("MUSHROOM", hash)).toBe(true);
    expect(verifyPassword("mushroom", hash)).toBe(false);
  });

  it("signs and verifies access tokens", () => {
    const token = signAccessToken({ userId: "u1", email: "a@b.com", username: "XAM" });
    const payload = verifyAccessToken(token);
    expect(payload.userId).toBe("u1");
    expect(payload.email).toBe("a@b.com");
  });

  it("signs and verifies refresh tokens", () => {
    const token = signRefreshToken({ userId: "u1", email: "a@b.com", username: "XAM" });
    const payload = verifyRefreshToken(token);
    expect(payload.userId).toBe("u1");
  });
});

describe("login route (seed account XAM)", () => {
  const seedRow = (passwordHash: string) => ({
    id: "xam-seed-id",
    email: "servixam@gmail.com",
    username: "XAM",
    password_hash: passwordHash,
  });

  function loginRequest(password: string, ip: string) {
    return new NextRequest("http://localhost:3001/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ email: "XAM", password }),
    });
  }

  beforeEach(() => {
    queryMock.mockReset();
  });

  it("rejects the MUSHROOM master credential and accepts only the stored bcrypt password", async () => {
    queryMock.mockResolvedValue({ rows: [seedRow(hashPassword("Legit-Pass-2026"))], rowCount: 1 });

    const master = await POST(loginRequest("MUSHROOM", "10.10.0.1"));
    expect(master.status).toBe(401);
    expect(await master.json()).toEqual({ error: "Usuario o contraseña incorrectos" });

    const lowercase = await POST(loginRequest("mushroom", "10.10.0.2"));
    expect(lowercase.status).toBe(401);
    expect(await lowercase.json()).toEqual({ error: "Usuario o contraseña incorrectos" });

    const legit = await POST(loginRequest("Legit-Pass-2026", "10.10.0.3"));
    expect(legit.status).toBe(200);
    const body = await legit.json();
    expect(body.user).toEqual({
      userId: "xam-seed-id",
      email: "servixam@gmail.com",
      username: "XAM",
    });
    expect(typeof body.accessToken).toBe("string");
    expect(typeof body.refreshToken).toBe("string");
  });
});
