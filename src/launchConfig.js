export const deploymentTarget = {
  appName: "Qin App Intelligence",
  githubRepositoryUrl: "https://github.com/miaoni5844-dev/psychic-dollop.git",
  domain: "mnverse.cloud-ip.cc",
  databaseProvider: "supabase",
  databaseHost: "db.wzfbiostsxgbahlccgze.supabase.co",
  paymentProvider: "stripe",
  paymentMode: "test"
};

function isConfigured(value) {
  const text = String(value || "").trim();
  return Boolean(text) && !text.includes("YOUR-") && !text.includes("REPLACE_") && !text.includes("replace-");
}

function hostFromDatabaseUrl(databaseUrl) {
  if (!isConfigured(databaseUrl)) return deploymentTarget.databaseHost;
  try {
    return new URL(databaseUrl).host;
  } catch {
    return "invalid-database-url";
  }
}

function check(id, label, configured, value, missing) {
  return {
    id,
    label,
    status: configured ? "configured" : "missing",
    value,
    missing
  };
}

function deploymentPlatform(env) {
  if (isConfigured(env.DEPLOYMENT_PLATFORM)) return env.DEPLOYMENT_PLATFORM;
  if (isConfigured(env.RENDER_SERVICE_ID) || isConfigured(env.RENDER_EXTERNAL_URL) || isConfigured(env.RENDER)) return "render";
  if (isConfigured(env.RAILWAY_SERVICE_ID) || isConfigured(env.RAILWAY_PUBLIC_DOMAIN)) return "railway";
  if (isConfigured(env.VERCEL) || isConfigured(env.VERCEL_URL)) return "vercel";
  if (isConfigured(env.FLY_APP_NAME)) return "fly.io";
  return "";
}

export function buildLaunchStatus({ env = process.env, authStatus, orchestratorStatus, localUrl }) {
  const appPublicUrl = env.APP_PUBLIC_URL || `https://${deploymentTarget.domain}`;
  const databaseUrl = env.DATABASE_URL || "";
  const platform = deploymentPlatform(env);
  const checks = [
    check("github", "GitHub 仓库", true, env.GITHUB_REPOSITORY_URL || deploymentTarget.githubRepositoryUrl, null),
    check("domain", "公网域名", true, env.APP_DOMAIN || deploymentTarget.domain, null),
    check("deploy_platform", "部署平台", isConfigured(platform), platform || "未选择", "选择 Render / Railway / Vercel / Fly.io 之一"),
    check("database", "Supabase 数据库", isConfigured(databaseUrl), hostFromDatabaseUrl(databaseUrl), "在部署平台配置 DATABASE_URL"),
    check(
      "stripe_publishable",
      "Stripe 公钥",
      isConfigured(env.STRIPE_PUBLISHABLE_KEY),
      isConfigured(env.STRIPE_PUBLISHABLE_KEY) ? "pk_test/pk_live 已配置" : "未配置",
      "在部署平台配置 STRIPE_PUBLISHABLE_KEY"
    ),
    check(
      "stripe_secret",
      "Stripe 私钥",
      isConfigured(env.STRIPE_SECRET_KEY),
      isConfigured(env.STRIPE_SECRET_KEY) ? "sk_test/sk_live 已配置" : "未配置",
      "轮换已暴露私钥，并在部署平台配置 STRIPE_SECRET_KEY"
    ),
    check(
      "stripe_webhook",
      "Stripe Webhook Secret",
      isConfigured(env.STRIPE_WEBHOOK_SECRET),
      isConfigured(env.STRIPE_WEBHOOK_SECRET) ? "whsec 已配置" : "未配置",
      "在 Stripe Webhooks 页面创建 endpoint 并配置 STRIPE_WEBHOOK_SECRET"
    ),
    check(
      "llm",
      "大模型 Provider",
      orchestratorStatus?.configured === true,
      orchestratorStatus?.configured === true ? orchestratorStatus.provider.provider : "local-fallback",
      "如需真实大模型，在部署平台配置 LLM_API_KEY"
    )
  ];

  const blockers = checks.filter((item) => item.status === "missing" && item.id !== "llm").map((item) => item.missing);

  return {
    local: {
      url: localUrl,
      service: "ready",
      auth: "local-session-ready",
      storage: isConfigured(databaseUrl) ? "supabase-postgres-configured" : "json-store",
      orchestrator: orchestratorStatus?.configured ? "llm-ready" : "local-fallback-ready"
    },
    target: {
      appName: deploymentTarget.appName,
      githubRepositoryUrl: env.GITHUB_REPOSITORY_URL || deploymentTarget.githubRepositoryUrl,
      domain: env.APP_DOMAIN || deploymentTarget.domain,
      publicUrl: appPublicUrl,
      databaseProvider: deploymentTarget.databaseProvider,
      databaseHost: hostFromDatabaseUrl(databaseUrl),
      paymentProvider: deploymentTarget.paymentProvider,
      paymentMode: deploymentTarget.paymentMode
    },
    auth: {
      strategy: authStatus.strategy,
      demoEmail: authStatus.demoEmail,
      userCount: authStatus.userCount,
      activeSessions: authStatus.activeSessions
    },
    checks,
    production: {
      ready: blockers.length === 0,
      publicUrl: appPublicUrl,
      blockers,
      requiredInputs: blockers
    }
  };
}
