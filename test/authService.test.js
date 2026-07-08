import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { JsonStore } from "../src/store.js";
import { AuthService, hashPassword, verifyPassword } from "../src/authService.js";

async function createAuthService() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qin-auth-"));
  const store = new JsonStore(path.join(dir, "state.json"));
  return new AuthService({ store });
}

test("AuthService seeds a local owner account", async () => {
  const auth = await createAuthService();
  const status = await auth.status();

  assert.equal(status.strategy, "local-json-session");
  assert.equal(status.demoEmail, "admin@qin.local");
  assert.equal(status.userCount, 1);
  assert.equal(status.users[0].role, "owner");
});

test("AuthService logs in, reads current user, and logs out", async () => {
  const auth = await createAuthService();
  const login = await auth.login({
    email: "admin@qin.local",
    password: "qin123456",
    userAgent: "node-test"
  });

  assert.equal(login.user.email, "admin@qin.local");
  assert.ok(login.token.length > 40);

  const current = await auth.me(login.token);
  assert.equal(current.authenticated, true);
  assert.equal(current.user.role, "owner");

  await auth.logout(login.token);
  const afterLogout = await auth.me(login.token);
  assert.equal(afterLogout.authenticated, false);
});

test("AuthService rejects invalid passwords", async () => {
  const auth = await createAuthService();

  await assert.rejects(
    () =>
      auth.login({
        email: "admin@qin.local",
        password: "wrong-password"
      }),
    /Invalid email or password/
  );
});

test("password hashes are not plain text", () => {
  const hash = hashPassword("secret");

  assert.notEqual(hash, "secret");
  assert.equal(verifyPassword("secret", hash), true);
  assert.equal(verifyPassword("nope", hash), false);
});
