import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  getActiveUser,
  getActiveUserId,
  setActiveUserId,
  logoutUser,
  isExplicitlyAuthenticated,
  markExplicitlyAuthenticated,
  loginUser,
  registerUser,
  resetUserPassword,
  loginAsGuest,
  getGuestUser,
  getAllAccounts,
  getAccessToken,
  getRefreshToken,
  getServerUser,
  setTokens,
  setServerUser,
  hashPassword,
} from "./auth";
import type { UserAccount } from "./types";
import { syncNow } from "./sync";
import { buildApiUrl, getServerUrl, setServerUrl } from "./api-config";

const LEGACY_ACCOUNTS_KEY = "fortixam_user_accounts";
// Hash del seed XAM antiguo. Solo se usa en tests regresivos para comprobar
// que esa credencial ya no sirve.
const OLD_DEFAULT_XAM_HASH = "h_qw3src_8";

function account(overrides: Partial<UserAccount> = {}): UserAccount {
  const now = "2026-05-01T00:00:00.000Z";
  return {
    id: "legacy-custom-id",
    clientId: "offline",
    ownerUserId: "legacy-custom-id",
    username: "LegacyUser",
    email: "legacy@example.test",
    passwordHash: hashPassword("Pass-Legacy-1"),
    createdAt: now,
    modifiedAt: now,
    version: 1,
    authProvider: "local",
    ...overrides,
  };
}

function seedLegacy(accounts: UserAccount[]): void {
  localStorage.setItem(LEGACY_ACCOUNTS_KEY, JSON.stringify(accounts));
}

describe("Client Auth and Initial Login Prompt", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns null on fresh launch so that login modal is shown first", () => {
    expect(isExplicitlyAuthenticated()).toBe(false);
    expect(getActiveUser()).toBeNull();
  });

  it("does not create a shared identity on a cold install", async () => {
    expect(getGuestUser()).toBeNull();
    expect(getAllAccounts()).toEqual([]);
    expect(localStorage.getItem(LEGACY_ACCOUNTS_KEY)).toBeNull();

    const res = await loginUser("XAM", "MUSHROOM");
    expect(res.success).toBe(false);
    expect(isExplicitlyAuthenticated()).toBe(false);
    expect(localStorage.getItem(LEGACY_ACCOUNTS_KEY)).toBeNull();
  });

  it("returns null even if legacy storage had xam-seed-id before explicit login", () => {
    localStorage.setItem("fortixam_active_user_id", "xam-seed-id");
    // Without explicit auth flag, it must not auto-login
    expect(isExplicitlyAuthenticated()).toBe(false);
    expect(getActiveUser()).toBeNull();
  });

  it("returns active user after explicit login of an existing local account", () => {
    seedLegacy([account()]);
    markExplicitlyAuthenticated(true);
    setActiveUserId("legacy-custom-id");
    const active = getActiveUser();
    expect(active).not.toBeNull();
    expect(active?.username).toBe("LegacyUser");
  });

  it("resets active user and explicit auth on logout", () => {
    seedLegacy([account()]);
    markExplicitlyAuthenticated(true);
    setActiveUserId("legacy-custom-id");
    expect(getActiveUser()).not.toBeNull();

    logoutUser();
    expect(isExplicitlyAuthenticated()).toBe(false);
    expect(getActiveUserId()).toBeNull();
    expect(getActiveUser()).toBeNull();
  });
});

describe("Guest profile (local-only)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a cryptographically random guest id that is not shared and not XAM", () => {
    const res = loginAsGuest();
    expect(res.success).toBe(true);
    expect(res.user?.id).toMatch(/^guest_[0-9a-f-]{20,}$/i);
    expect(res.user?.id).not.toBe("xam-seed-id");
    expect(res.user?.username?.toUpperCase()).not.toBe("XAM");
  });

  it("produces different guest ids on two installations", () => {
    const first = loginAsGuest();
    expect(first.success).toBe(true);
    const firstId = first.user?.id;

    localStorage.clear();

    const second = loginAsGuest();
    expect(second.success).toBe(true);
    expect(second.user?.id).not.toBe(firstId);
    expect(second.user?.id).toMatch(/^guest_/);
  });

  it("recovers the same guest after logout and after a simulated restart", () => {
    const first = loginAsGuest();
    const guestId = first.user?.id;
    expect(getActiveUser()?.id).toBe(guestId);

    logoutUser();
    expect(getActiveUser()).toBeNull();
    expect(getGuestUser()?.id).toBe(guestId);

    // "Reinicio": la selección explícita persiste en localStorage.
    markExplicitlyAuthenticated(true);
    setActiveUserId(guestId!);
    expect(getActiveUser()?.id).toBe(guestId);

    // Volver a pulsar el botón reabre el mismo invitado guardado.
    const again = loginAsGuest();
    expect(again.user?.id).toBe(guestId);
    expect(getGuestUser()?.id).toBe(guestId);
    expect(isExplicitlyAuthenticated()).toBe(true);
  });

  it("clears any server session, never gets server tokens and does not sync", async () => {
    setTokens("server-access-token", "server-refresh-token");
    setServerUser(account({ id: "server-user-id", username: "Remote" }));
    const fetchSpy = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetchSpy);

    const res = loginAsGuest();
    expect(res.success).toBe(true);

    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(getServerUser()).toBeNull();
    expect(isExplicitlyAuthenticated()).toBe(true);
    expect(getActiveUser()?.id).toBe(res.user?.id);

    const outcome = await syncNow();
    expect(outcome.ok).toBe(true);
    expect(outcome.applied).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("Legacy seed and offline credentials", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("revokes the old default XAM seed credential without deleting the account or local data", async () => {
    seedLegacy([
      account({
        id: "xam-seed-id",
        ownerUserId: "xam-seed-id",
        username: "XAM",
        email: "seed@example.test",
        passwordHash: OLD_DEFAULT_XAM_HASH,
      }),
    ]);
    localStorage.setItem("fortixam_offline_training_cache", "sesiones-locales");

    const oldCredential = await loginUser("XAM", "MUSHROOM");
    expect(oldCredential.success).toBe(false);
    expect(oldCredential.error).toBe("Contraseña incorrecta.");
    expect(isExplicitlyAuthenticated()).toBe(false);

    const accounts = getAllAccounts();
    expect(accounts).toHaveLength(1);
    expect(accounts[0].id).toBe("xam-seed-id");
    expect(accounts[0].email).toBe("seed@example.test");
    expect(accounts[0].passwordHash).toBe("");
    expect(localStorage.getItem("fortixam_offline_training_cache")).toBe("sesiones-locales");

    // El flujo de recuperación local no puede reactivar una cuenta revocada.
    const reset = resetUserPassword("seed@example.test", "Nueva-Clave-1", "123456");
    expect(reset.success).toBe(false);
    expect(getAllAccounts()[0].passwordHash).toBe("");
  });

  it("does not keep a previously persisted XAM session alive after the revocation", () => {
    const revoked = account({
      id: "xam-seed-id",
      ownerUserId: "xam-seed-id",
      username: "XAM",
      email: "seed@example.test",
      passwordHash: OLD_DEFAULT_XAM_HASH,
    });
    seedLegacy([revoked]);
    setServerUser(revoked);
    setActiveUserId("xam-seed-id");
    markExplicitlyAuthenticated(true);

    expect(getActiveUser()).toBeNull();
    expect(getServerUser()).toBeNull();
    expect(getActiveUserId()).toBeNull();
    expect(isExplicitlyAuthenticated()).toBe(false);
  });

  it("does not keep a persisted server session of the seed alive after the revocation", () => {
    const revokedServerSeed = account({
      id: "xam-seed-id",
      ownerUserId: "xam-seed-id",
      username: "XAM",
      email: "seed@example.test",
      passwordHash: "",
      clientId: "server",
      serverUserId: "xam-seed-id",
    });
    setServerUser(revokedServerSeed);
    setTokens("seed-access-token", "seed-refresh-token");
    setActiveUserId("xam-seed-id");
    markExplicitlyAuthenticated(true);

    expect(getActiveUser()).toBeNull();
    expect(getServerUser()).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(getActiveUserId()).toBeNull();
    expect(isExplicitlyAuthenticated()).toBe(false);
  });

  it("keeps a normal server session alive", () => {
    const serverUser = account({
      id: "srv-4a1c9e70-2b7d-4f3a-9c11-8d2ea6f0b510",
      ownerUserId: "srv-4a1c9e70-2b7d-4f3a-9c11-8d2ea6f0b510",
      username: "XAM",
      email: "remote@example.test",
      passwordHash: "",
      clientId: "server",
      serverUserId: "srv-4a1c9e70-2b7d-4f3a-9c11-8d2ea6f0b510",
    });
    setServerUser(serverUser);
    setTokens("real-access-token", "real-refresh-token");
    setActiveUserId(serverUser.id);
    markExplicitlyAuthenticated(true);

    expect(getActiveUser()?.id).toBe(serverUser.id);
    expect(getServerUser()?.id).toBe(serverUser.id);
    expect(getAccessToken()).toBe("real-access-token");
    expect(getRefreshToken()).toBe("real-refresh-token");
    expect(getActiveUserId()).toBe(serverUser.id);
    expect(isExplicitlyAuthenticated()).toBe(true);
  });

  it("never logs in an account that has no stored password hash", async () => {
    seedLegacy([
      account({
        id: "sin-hash",
        ownerUserId: "sin-hash",
        username: "SinHash",
        email: "sinhash@example.test",
        passwordHash: "",
      }),
    ]);

    const res = await loginUser("SinHash", "cualquier-cosa");
    expect(res.success).toBe(false);
    expect(res.error).toBe("Contraseña incorrecta.");
    expect(isExplicitlyAuthenticated()).toBe(false);
  });

  it("keeps a legacy XAM account with a custom password valid and preserves local data", async () => {
    const customHash = hashPassword("Personal-Pass-2026");
    seedLegacy([
      account({
        id: "xam-seed-id",
        ownerUserId: "xam-seed-id",
        username: "XAM",
        email: "custom@example.test",
        passwordHash: customHash,
      }),
    ]);
    localStorage.setItem("fortixam_offline_training_cache", "datos-intactos");

    const oldCredential = await loginUser("XAM", "MUSHROOM");
    expect(oldCredential.success).toBe(false);

    const custom = await loginUser("XAM", "Personal-Pass-2026");
    expect(custom.success).toBe(true);
    expect(custom.user?.id).toBe("xam-seed-id");

    const stored = JSON.parse(localStorage.getItem(LEGACY_ACCOUNTS_KEY) || "[]");
    expect(stored[0].passwordHash).toBe(customHash);
    expect(localStorage.getItem("fortixam_offline_training_cache")).toBe("datos-intactos");
  });

  it("keeps offline-registered accounts working", async () => {
    const created = await registerUser("nuevo-local", "nuevo@example.test", "Clave-Nueva-1");
    expect(created.success).toBe(true);
    expect(created.user?.id).toMatch(/^local_/);

    logoutUser();

    const login = await loginUser("nuevo-local", "Clave-Nueva-1");
    expect(login.success).toBe(true);
    expect(login.user?.email).toBe("nuevo@example.test");
  });
});

describe("API Config and URL builder", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("formats relative paths when not native app", () => {
    expect(buildApiUrl("/api/auth/login")).toBe("/api/auth/login");
  });

  it("preserves full http/https URLs", () => {
    expect(buildApiUrl("http://example.com/api/test")).toBe("http://example.com/api/test");
  });

  it("respects custom server URL when configured", () => {
    setServerUrl("http://192.168.2.107:3001");
    expect(getServerUrl()).toBe("http://192.168.2.107:3001");
  });
});
