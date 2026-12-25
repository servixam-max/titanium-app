// FORTIXAM v8 — client authentication
// Hybrid server-first with offline fallback for MVP continuity.

import { UserAccount, UserProfile } from "./types";
import { buildApiUrl, isNativeApp, detectActiveServer } from "./api-config";
import { fetchLocal } from "./http-local";

const ACTIVE_USER_ID_KEY = "fortixam_active_user_id";
const ACCESS_TOKEN_KEY = "fortixam_access_token";
const REFRESH_TOKEN_KEY = "fortixam_refresh_token";
const SERVER_USER_KEY = "fortixam_server_user";
const EXPLICIT_AUTH_KEY = "fortixam_explicit_auth_v1";

// Perfil invitado local-only: una identidad por instalación, generada con
// aleatoriedad criptográfica y guardada en localStorage. Nunca se sincroniza.
const GUEST_USER_KEY = "fortixam_guest_profile_v1";
const GUEST_ID_PREFIX = "guest_";

// Hash del registro seed legacy XAM (contraseña por defecto conocida).
// No es una credencial utilizable: solo sirve para detectar y revocar ese
// registro antiguo sin borrar la cuenta ni sus datos locales.
const LEGACY_XAM_ID = "xam-seed-id";
const LEGACY_DEFAULT_XAM_PASSWORD_HASH = "h_qw3src_8";

export function isExplicitlyAuthenticated(): boolean {
  if (typeof window === "undefined") return false;
  return (
    Boolean(localStorage.getItem(ACCESS_TOKEN_KEY)) ||
    localStorage.getItem(EXPLICIT_AUTH_KEY) === "true"
  );
}

export function markExplicitlyAuthenticated(isAuth: boolean): void {
  if (typeof window === "undefined") return;
  if (isAuth) {
    localStorage.setItem(EXPLICIT_AUTH_KEY, "true");
  } else {
    localStorage.removeItem(EXPLICIT_AUTH_KEY);
  }
}

// Legacy offline accounts (kept for migration/fallback)
const ACCOUNTS_STORAGE_KEY = "fortixam_user_accounts";

export interface AuthResult {
  success: boolean;
  user?: UserAccount;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
}

// Hash local legacy. No es un algoritmo seguro; se conserva para poder
// validar las cuentas offline ya existentes. Exportado para migraciones/tests.
export function hashPassword(password: string): string {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return `h_${Math.abs(hash).toString(36)}_${password.length}`;
}

export function getActiveUserId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACTIVE_USER_ID_KEY);
}

export function setActiveUserId(id: string | null): void {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(ACTIVE_USER_ID_KEY, id);
  else localStorage.removeItem(ACTIVE_USER_ID_KEY);
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(accessToken: string, refreshToken: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(SERVER_USER_KEY);
}

export function getServerUser(): UserAccount | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SERVER_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setServerUser(user: UserAccount | null): void {
  if (typeof window === "undefined") return;
  if (user) localStorage.setItem(SERVER_USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(SERVER_USER_KEY);
}

export async function isServerAvailable(): Promise<boolean> {
  try {
    // En el APK la API vive en http://<mac>:3001 y la petición sale nativa
    // (CapacitorHttp): el WebView está en modo estricto desde F6.3.
    const res = await fetchLocal(buildApiUrl("/api/health"), { method: "GET", cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  try {
    const res = await fetchLocal(buildApiUrl("/api/auth/refresh"), {
      method: "POST",
      headers: { "x-refresh-token": refreshToken },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.accessToken && data.refreshToken) {
      setTokens(data.accessToken, data.refreshToken);
      if (data.user) setServerUser(data.user);
    }
    return data.accessToken || null;
  } catch {
    return null;
  }
}

export async function fetchWithAuth(
  input: RequestInfo,
  init: RequestInit = {}
): Promise<Response> {
  let token = getAccessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const target = typeof input === "string" ? buildApiUrl(input) : input;
  // Las URLs de la API local son http: dentro del APK van nativas.
  const pedir = () =>
    typeof target === "string"
      ? fetchLocal(target, { ...init, headers })
      : fetch(target, { ...init, headers });

  let res = await pedir();
  if (res.status === 401) {
    token = await refreshAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
      res = await pedir();
    }
  }
  return res;
}

async function serverLogin(email: string, password: string): Promise<AuthResult> {
  try {
    const url = buildApiUrl("/api/auth/login");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const res = await fetchLocal(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const data = await res.json();
    if (!res.ok) return { success: false, error: data.error || "Error de servidor" };

    const now = new Date().toISOString();
    const user: UserAccount = {
      id: data.user.userId,
      clientId: "server",
      ownerUserId: data.user.userId,
      username: data.user.username,
      email: data.user.email,
      passwordHash: "",
      avatarColor: "#00F59B",
      createdAt: now,
      modifiedAt: now,
      lastLogin: now,
      version: 1,
      serverUserId: data.user.userId,
      authProvider: "local",
    };

    setActiveUserId(user.id);
    setTokens(data.accessToken, data.refreshToken);
    setServerUser(user);
    markExplicitlyAuthenticated(true);
    return { success: true, user, accessToken: data.accessToken, refreshToken: data.refreshToken };
  } catch (_err) {
    return { success: false, error: "Sin conexión con el servidor" };
  }
}

async function serverRegister(username: string, email: string, password: string): Promise<AuthResult> {
  try {
    const url = buildApiUrl("/api/auth/register");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetchLocal(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, email, password }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const data = await res.json();
    if (!res.ok) return { success: false, error: data.error || "Error de servidor" };

    const now = new Date().toISOString();
    const user: UserAccount = {
      id: data.user.userId,
      clientId: "server",
      ownerUserId: data.user.userId,
      username: data.user.username,
      email: data.user.email,
      passwordHash: "",
      avatarColor: "#00F59B",
      createdAt: now,
      modifiedAt: now,
      lastLogin: now,
      version: 1,
      serverUserId: data.user.userId,
      authProvider: "local",
    };

    setActiveUserId(user.id);
    setTokens(data.accessToken, data.refreshToken);
    setServerUser(user);
    markExplicitlyAuthenticated(true);
    return { success: true, user, accessToken: data.accessToken, refreshToken: data.refreshToken };
  } catch (_err) {
    return { success: false, error: "Sin conexión con el servidor" };
  }
}

// Legacy offline account helpers (fallback)
function isLegacyXamAccount(account: UserAccount): boolean {
  if (!account || typeof account !== "object") return false;
  if (account.id === LEGACY_XAM_ID) return true;
  return typeof account.username === "string" && account.username.trim().toUpperCase() === "XAM";
}

/**
 * Sesión legacy XAM que ya no puede considerarse autenticada: conserva la
 * credencial por defecto conocida o se quedó sin hash tras la revocación.
 * Las sesiones de servidor solo se invalidan si son del registro seed
 * (id "xam-seed-id"); las cuentas reales del backend siguen vigentes.
 */
function isRevokedLegacySession(user: UserAccount): boolean {
  if (!user || typeof user !== "object") return false;
  if (user.clientId === "server") return user.id === LEGACY_XAM_ID;
  if (user.clientId !== "offline" || !isLegacyXamAccount(user)) return false;
  return (
    user.passwordHash === LEGACY_DEFAULT_XAM_PASSWORD_HASH ||
    typeof user.passwordHash !== "string" ||
    user.passwordHash.length === 0
  );
}

/**
 * Revoca la credencial por defecto conocida del registro seed XAM.
 * No borra la cuenta (su id referencia entrenamiento/progreso local) ni toca
 * hashes que el usuario ya haya cambiado.
 */
function revokeLegacyDefaultCredential(accounts: UserAccount[]): {
  accounts: UserAccount[];
  changed: boolean;
} {
  let changed = false;
  const next = accounts.map((account) => {
    if (!isLegacyXamAccount(account)) return account;
    if (account.passwordHash !== LEGACY_DEFAULT_XAM_PASSWORD_HASH) return account;
    changed = true;
    return { ...account, passwordHash: "" };
  });
  return { accounts: next, changed };
}

export function getLegacyAccounts(): UserAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    // Instalación limpia: no se inyecta ninguna cuenta compartida/seed.
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const accounts = parsed.filter(
      (item): item is UserAccount =>
        Boolean(item) && typeof item === "object" && typeof (item as UserAccount).id === "string",
    );
    const migrated = revokeLegacyDefaultCredential(accounts);
    if (migrated.changed) saveLegacyAccounts(migrated.accounts);
    return migrated.accounts;
  } catch {
    return [];
  }
}

function saveLegacyAccounts(accounts: UserAccount[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
}

function offlineLogin(usernameOrEmail: string, passwordPlain: string): AuthResult {
  const cleanInput = usernameOrEmail.trim().toLowerCase();
  const accounts = getLegacyAccounts();
  const user = accounts.find(
    (a) => a.username.toLowerCase() === cleanInput || a.email.toLowerCase() === cleanInput
  );
  if (!user) return { success: false, error: "No existe cuenta offline con esos datos." };

  // Sin atajos: una cuenta sin hash almacenado no tiene credencial válida y
  // nunca puede iniciar sesión (incluye el registro legacy XAM revocado).
  if (typeof user.passwordHash !== "string" || user.passwordHash.length === 0) {
    return { success: false, error: "Contraseña incorrecta." };
  }

  // Sin atajos: se compara únicamente contra el hash almacenado de la cuenta.
  const passMatch = user.passwordHash === hashPassword(passwordPlain);

  if (!passMatch) {
    return { success: false, error: "Contraseña incorrecta." };
  }
  setActiveUserId(user.id);
  setServerUser(user);
  markExplicitlyAuthenticated(true);
  return { success: true, user };
}

function offlineRegister(username: string, email: string, passwordPlain: string): AuthResult {
  const accounts = getLegacyAccounts();
  const exists = accounts.some(
    (a) => a.username.toLowerCase() === username.toLowerCase() || a.email.toLowerCase() === email.toLowerCase()
  );
  if (exists) return { success: false, error: "Ese usuario o correo ya existe en modo offline." };

  const now = new Date().toISOString();
  const colors = ["#10B981", "#00E1FF", "#7C3AED", "#FF6B00", "#FF007A"];
  const user: UserAccount = {
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    clientId: "offline",
    ownerUserId: `local_${Date.now()}`,
    username,
    email,
    passwordHash: hashPassword(passwordPlain),
    avatarColor: colors[Math.floor(Math.random() * colors.length)],
    createdAt: now,
    modifiedAt: now,
    lastLogin: now,
    version: 1,
    authProvider: "local",
  };
  accounts.push(user);
  saveLegacyAccounts(accounts);
  setActiveUserId(user.id);
  setServerUser(user);
  markExplicitlyAuthenticated(true);
  return { success: true, user };
}

function randomGuestId(): string {
  const cryptoApi = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return `${GUEST_ID_PREFIX}${cryptoApi.randomUUID()}`;
  }
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
    const bytes = new Uint8Array(24);
    cryptoApi.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${GUEST_ID_PREFIX}${hex}`;
  }
  throw new Error("No hay fuente criptográfica disponible para crear el perfil invitado.");
}

export function isGuestUser(user: UserAccount | null | undefined): boolean {
  return Boolean(user && typeof user.id === "string" && user.id.startsWith(GUEST_ID_PREFIX));
}

/** ¿La sesión activa es el perfil invitado local-only de esta instalación? */
export function isGuestSession(): boolean {
  return isGuestUser(getActiveUser());
}

/**
 * Devuelve el invitado guardado en esta instalación, sin crearlo.
 * El id es único por dispositivo y estable entre arranques.
 */
export function getGuestUser(): UserAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(GUEST_USER_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const user = parsed as UserAccount;
    return isGuestUser(user) ? user : null;
  } catch {
    return null;
  }
}

/** Crea (una sola vez por instalación) el perfil invitado local. */
function getOrCreateGuestUser(): UserAccount {
  const existing = getGuestUser();
  if (existing) return existing;

  const now = new Date().toISOString();
  const id = randomGuestId();
  const user: UserAccount = {
    id,
    clientId: "offline",
    ownerUserId: id,
    username: "Invitado",
    email: `${id}@invitado.local`,
    passwordHash: "",
    avatarColor: "#64748B",
    createdAt: now,
    modifiedAt: now,
    lastLogin: now,
    version: 1,
    authProvider: "local",
  };
  localStorage.setItem(GUEST_USER_KEY, JSON.stringify(user));
  return user;
}

/**
 * Entra como invitado: identidad local-only, sin credencial y sin servidor.
 * Limpia cualquier token/usuario de servidor previo y persiste la selección
 * para que al reabrir la app se recupere el mismo invitado.
 */
export function loginAsGuest(): AuthResult {
  if (typeof window === "undefined") {
    return { success: false, error: "El modo invitado solo está disponible en la app." };
  }
  try {
    // Nunca heredar una sesión de servidor (tokens, refresh o usuario remoto).
    clearTokens();
    setActiveUserId(null);
    const guest = getOrCreateGuestUser();
    const now = new Date().toISOString();
    const activeGuest: UserAccount = { ...guest, lastLogin: now, modifiedAt: now };
    localStorage.setItem(GUEST_USER_KEY, JSON.stringify(activeGuest));
    setActiveUserId(activeGuest.id);
    setServerUser(null);
    markExplicitlyAuthenticated(true);
    return { success: true, user: activeGuest };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "No se pudo crear el perfil invitado.",
    };
  }
}

export async function loginUser(usernameOrEmail: string, passwordPlain: string): Promise<AuthResult> {
  // On native mobile app, auto-detect active server if possible
  if (isNativeApp()) {
    try {
      await detectActiveServer();
    } catch {}
  }

  // 1. Try server login if server endpoint is available
  try {
    const serverResult = await serverLogin(usernameOrEmail, passwordPlain);
    if (serverResult.success) return serverResult;

    // If server rejected with a specific credential error (e.g. wrong password), don't silently ignore if user intended server login
    if (serverResult.error && serverResult.error !== "Sin conexión con el servidor") {
      const offline = offlineLogin(usernameOrEmail, passwordPlain);
      if (offline.success) return offline;
      return serverResult;
    }
  } catch {}

  // 2. Fallback to offline accounts
  const offline = offlineLogin(usernameOrEmail, passwordPlain);
  if (offline.success) return offline;

  // 3. Return offline error rather than misleading "Sin conexión con el servidor"
  return {
    success: false,
    error: offline.error || "No existe cuenta offline con esos datos. Pulsa 'CREAR CUENTA' o 'Entrar como invitado'.",
  };
}

export async function registerUser(username: string, email: string, passwordPlain: string): Promise<AuthResult> {
  try {
    const serverResult = await serverRegister(username, email, passwordPlain);
    if (serverResult.success) return serverResult;
  } catch {}

  const offline = offlineRegister(username, email, passwordPlain);
  return offline;
}

export async function fetchMe(): Promise<{ user?: UserAccount; profile?: UserProfile; error?: string }> {
  const res = await fetchWithAuth("/api/auth/me");
  if (!res.ok) {
    return { error: "No se pudo obtener el perfil" };
  }
  const data = await res.json();
  if (data.user) setServerUser(data.user);
  return { user: data.user, profile: data.profile };
}

export function logoutUser(): void {
  clearTokens();
  setActiveUserId(null);
  markExplicitlyAuthenticated(false);
}

export function getActiveUser(): UserAccount | null {
  // If the user has not explicitly authenticated in this app, show login prompt
  if (!isExplicitlyAuthenticated()) {
    return null;
  }

  // 1. Check server user
  const serverUser = getServerUser();
  if (serverUser) {
    if (isRevokedLegacySession(serverUser)) {
      // Sesión antigua del seed XAM: no debe sobrevivir a la revocación.
      clearTokens();
      setActiveUserId(null);
      markExplicitlyAuthenticated(false);
    } else {
      return serverUser;
    }
  }

  // 2. Check active user ID (invitado local o cuenta legacy)
  const activeId = getActiveUserId();
  if (activeId) {
    const guest = getGuestUser();
    if (guest && guest.id === activeId) return guest;
    const accounts = getLegacyAccounts();
    const found = accounts.find((a) => a.id === activeId);
    if (found) {
      // Una cuenta sin hash está revocada y no mantiene la sesión abierta.
      if (!found.passwordHash) {
        setActiveUserId(null);
        markExplicitlyAuthenticated(false);
        return null;
      }
      return found;
    }
  }

  return null;
}

// Legacy offline account compatibility helpers
export function getAllAccounts(): UserAccount[] {
  return getLegacyAccounts();
}

export function resetUserPassword(
  email: string,
  newPasswordPlain: string,
  verificationCode: string,
): { success: boolean; error?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const accounts = getLegacyAccounts();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === cleanEmail);
  if (idx === -1) return { success: false, error: "No se encontró cuenta offline con este correo." };
  if (!accounts[idx].passwordHash) {
    // Cuentas revocadas (seed legacy sin credencial) no se pueden reactivar
    // por el flujo local de recuperación.
    return { success: false, error: "Esta cuenta local está desactivada. Crea una cuenta nueva." };
  }
  if (!verificationCode || verificationCode.trim().length !== 6) {
    return { success: false, error: "Debes ingresar el código de verificación de 6 dígitos." };
  }
  accounts[idx].passwordHash = hashPassword(newPasswordPlain);
  saveLegacyAccounts(accounts);
  return { success: true };
}
