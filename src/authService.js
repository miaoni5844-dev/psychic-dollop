import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const DEMO_EMAIL = "admin@qin.local";
const DEFAULT_DEMO_PASSWORD = "qin123456";

const now = () => new Date().toISOString();
const clone = (value) => JSON.parse(JSON.stringify(value));

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function demoPassword(env = process.env) {
  return env.AUTH_DEMO_PASSWORD || DEFAULT_DEMO_PASSWORD;
}

export function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const hash = scryptSync(String(password), salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [scheme, salt, hash] = String(storedHash || "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;

  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(String(password), salt, 32);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function ensureAuthState(state, env = process.env) {
  state.users ||= [];
  state.sessions ||= [];
  state.authEvents ||= [];

  const password = demoPassword(env);
  const demoUser = state.users.find((user) => normalizeEmail(user.email) === DEMO_EMAIL);
  if (!demoUser) {
    const timestamp = now();
    state.users.unshift({
      id: "user_admin",
      name: "Qin Admin",
      email: DEMO_EMAIL,
      role: "owner",
      status: "active",
      passwordHash: hashPassword(password),
      lastLoginAt: null,
      createdAt: timestamp,
      updatedAt: timestamp
    });
    return;
  }

  if (!verifyPassword(password, demoUser.passwordHash)) {
    demoUser.passwordHash = hashPassword(password);
    demoUser.updatedAt = now();
    state.sessions = state.sessions.filter((session) => session.userId !== demoUser.id);
    state.authEvents.unshift(authEvent("auth.demo_password_synced", "管理员登录密码已同步到环境变量", { userId: demoUser.id }));
  }
}

function pruneExpiredSessions(state) {
  const timestamp = Date.now();
  state.sessions = (state.sessions || []).filter((session) => Date.parse(session.expiresAt) > timestamp);
}

function authEvent(type, message, payload = {}) {
  return {
    id: `auth_${randomUUID().slice(0, 8)}`,
    type,
    message,
    payload,
    createdAt: now()
  };
}

export class AuthService {
  constructor({ store, env = process.env }) {
    this.store = store;
    this.env = env;
  }

  async status() {
    return this.store.update((state) => {
      ensureAuthState(state, this.env);
      pruneExpiredSessions(state);
      return {
        strategy: "local-json-session",
        demoEmail: DEMO_EMAIL,
        userCount: state.users.length,
        activeSessions: state.sessions.length,
        users: state.users.map(publicUser)
      };
    });
  }

  async login({ email, password, userAgent = "" } = {}) {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !String(password || "")) {
      throw new Error("Email and password are required.");
    }

    return this.store.update((state) => {
      ensureAuthState(state, this.env);
      pruneExpiredSessions(state);

      const user = state.users.find((item) => normalizeEmail(item.email) === normalizedEmail);
      if (!user || user.status !== "active" || !verifyPassword(password, user.passwordHash)) {
        state.authEvents.unshift(authEvent("auth.login_failed", "登录失败", { email: normalizedEmail }));
        throw new Error("Invalid email or password.");
      }

      const timestamp = now();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      const session = {
        id: `session_${randomUUID().slice(0, 8)}`,
        token: `${randomUUID()}${randomBytes(24).toString("hex")}`,
        userId: user.id,
        userAgent: String(userAgent || "").slice(0, 240),
        createdAt: timestamp,
        lastSeenAt: timestamp,
        expiresAt
      };

      user.lastLoginAt = timestamp;
      user.updatedAt = timestamp;
      state.sessions.unshift(session);
      state.authEvents.unshift(authEvent("auth.login", "登录成功", { userId: user.id, email: user.email }));

      return {
        token: session.token,
        session: {
          id: session.id,
          createdAt: session.createdAt,
          expiresAt: session.expiresAt
        },
        user: publicUser(user)
      };
    });
  }

  async me(token) {
    if (!token) {
      return { authenticated: false, user: null, session: null };
    }

    return this.store.update((state) => {
      ensureAuthState(state, this.env);
      pruneExpiredSessions(state);

      const session = state.sessions.find((item) => item.token === token);
      if (!session) {
        return { authenticated: false, user: null, session: null };
      }

      const user = state.users.find((item) => item.id === session.userId && item.status === "active");
      if (!user) {
        state.sessions = state.sessions.filter((item) => item.id !== session.id);
        return { authenticated: false, user: null, session: null };
      }

      session.lastSeenAt = now();
      return {
        authenticated: true,
        user: publicUser(user),
        session: clone({
          id: session.id,
          createdAt: session.createdAt,
          lastSeenAt: session.lastSeenAt,
          expiresAt: session.expiresAt
        })
      };
    });
  }

  async logout(token) {
    if (!token) return { ok: true };

    return this.store.update((state) => {
      ensureAuthState(state, this.env);
      const session = state.sessions.find((item) => item.token === token);
      state.sessions = state.sessions.filter((item) => item.token !== token);
      if (session) {
        state.authEvents.unshift(authEvent("auth.logout", "退出登录", { userId: session.userId }));
      }
      return { ok: true };
    });
  }
}
