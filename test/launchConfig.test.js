import test from "node:test";
import assert from "node:assert/strict";
import { buildLaunchStatus, deploymentTarget } from "../src/launchConfig.js";

const authStatus = {
  strategy: "local-json-session",
  demoEmail: "admin@qin.local",
  userCount: 1,
  activeSessions: 0
};

test("buildLaunchStatus includes provided deployment targets without secrets", () => {
  const status = buildLaunchStatus({
    env: {},
    authStatus,
    orchestratorStatus: { configured: false },
    localUrl: "http://127.0.0.1:4173"
  });

  assert.equal(status.target.githubRepositoryUrl, deploymentTarget.githubRepositoryUrl);
  assert.equal(status.target.domain, "mnverse.cloud-ip.cc");
  assert.equal(status.target.databaseHost, "db.wzfbiostsxgbahlccgze.supabase.co");
  assert.ok(status.production.blockers.includes("在部署平台配置 DATABASE_URL"));
});

test("buildLaunchStatus marks production ready when required environment variables exist", () => {
  const status = buildLaunchStatus({
    env: {
      DEPLOYMENT_PLATFORM: "render",
      DATABASE_URL: "postgresql://postgres:secret@db.wzfbiostsxgbahlccgze.supabase.co:5432/postgres",
      STRIPE_PUBLISHABLE_KEY: "pk_test_ready",
      STRIPE_SECRET_KEY: "sk_test_ready",
      STRIPE_WEBHOOK_SECRET: "whsec_ready"
    },
    authStatus,
    orchestratorStatus: { configured: true, provider: { provider: "mock-llm" } },
    localUrl: "http://127.0.0.1:4173"
  });

  assert.equal(status.production.ready, true);
  assert.equal(status.local.storage, "supabase-postgres-configured");
  assert.equal(status.checks.find((item) => item.id === "stripe_secret").status, "configured");
});

test("buildLaunchStatus auto-detects Render as the deployment platform", () => {
  const status = buildLaunchStatus({
    env: {
      RENDER_SERVICE_ID: "srv_qin",
      DATABASE_URL: "postgresql://postgres:secret@db.wzfbiostsxgbahlccgze.supabase.co:5432/postgres",
      STRIPE_PUBLISHABLE_KEY: "pk_test_ready",
      STRIPE_SECRET_KEY: "sk_test_ready",
      STRIPE_WEBHOOK_SECRET: "whsec_ready"
    },
    authStatus,
    orchestratorStatus: { configured: false },
    localUrl: "http://0.0.0.0:10000"
  });

  assert.equal(status.checks.find((item) => item.id === "deploy_platform").value, "render");
  assert.equal(status.checks.find((item) => item.id === "deploy_platform").status, "configured");
});
