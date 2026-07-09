import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPlan, buildExportBundle } from "./src/intelligence.js";
import { JsonStore } from "./src/store.js";
import { AgentCore } from "./src/agentCore.js";
import { buildBase44CompatibleModel } from "./src/platformModel.js";
import { createProviderFromEnv } from "./src/llmProvider.js";
import { AiOrchestrator } from "./src/aiOrchestrator.js";
import { AuthService } from "./src/authService.js";
import { PaymentService } from "./src/paymentService.js";
import { buildLaunchStatus } from "./src/launchConfig.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const exportDir = path.join(__dirname, "exports");
const dataDir = path.join(__dirname, "data");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";
const store = new JsonStore(path.join(dataDir, "agent-state.json"));
const agentCore = new AgentCore({ store });
const aiOrchestrator = new AiOrchestrator({ provider: createProviderFromEnv() });
const authService = new AuthService({ store });
const paymentService = new PaymentService({ store });
const sessionCookieName = "qin_session";

const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "application/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml; charset=utf-8"]
]);

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers
  });
  res.end(body);
}

function parseCookies(header = "") {
  return Object.fromEntries(
    String(header || "")
      .split(";")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const index = item.indexOf("=");
        if (index === -1) return [item, ""];
        return [item.slice(0, index), decodeURIComponent(item.slice(index + 1))];
      })
  );
}

function getSessionToken(req) {
  return parseCookies(req.headers.cookie || "")[sessionCookieName] || "";
}

function sessionCookie(token, expiresAt) {
  const maxAge = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  return `${sessionCookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

function clearSessionCookie() {
  return `${sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", reject);
  });
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function writeExport(bundle) {
  const target = path.join(exportDir, bundle.slug);
  await fs.mkdir(target, { recursive: true });
  await Promise.all(
    Object.entries(bundle.files).map(async ([name, content]) => {
      const filePath = path.join(target, name);
      const normalized = path.normalize(filePath);
      if (!normalized.startsWith(target)) {
        throw new Error("Unsafe export path.");
      }
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, content, "utf8");
    })
  );
  return target;
}

async function handleAgentApi(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean);

  if (req.method === "GET" && parts.length === 3 && parts[2] === "apps") {
    sendJson(res, 200, await agentCore.listApps());
    return true;
  }

  if (req.method === "POST" && parts.length === 3 && parts[2] === "apps") {
    const body = await readBody(req);
    sendJson(res, 200, await agentCore.createApp({ prompt: body.prompt, options: body.options || {} }));
    return true;
  }

  if (req.method === "GET" && parts.length === 4 && parts[2] === "apps") {
    sendJson(res, 200, await agentCore.getApp(parts[3]));
    return true;
  }

  if (req.method === "GET" && parts.length === 5 && parts[2] === "apps" && parts[4] === "base44-model") {
    const snapshot = await agentCore.getApp(parts[3]);
    sendJson(res, 200, buildBase44CompatibleModel(snapshot.app.plan, snapshot.app.id));
    return true;
  }

  if (req.method === "POST" && parts.length === 5 && parts[2] === "apps" && parts[4] === "evolve") {
    const body = await readBody(req);
    sendJson(
      res,
      200,
      await agentCore.evolveApp({
        appId: parts[3],
        changeRequest: body.changeRequest,
        options: body.options || {}
      })
    );
    return true;
  }

  if (req.method === "POST" && parts.length === 7 && parts[2] === "apps" && parts[4] === "workflows" && parts[6] === "run") {
    const body = await readBody(req);
    const auth = await authService.me(getSessionToken(req));
    sendJson(
      res,
      200,
      await agentCore.runWorkflow({
        appId: parts[3],
        workflowId: parts[5],
        input: body.input || {},
        actor: body.actor || auth.user?.email || "operator"
      })
    );
    return true;
  }

  if (req.method === "GET" && parts.length === 3 && parts[2] === "runs") {
    sendJson(res, 200, await agentCore.listRuns(url.searchParams.get("appId")));
    return true;
  }

  if (req.method === "GET" && parts.length === 3 && parts[2] === "events") {
    sendJson(res, 200, await agentCore.listEvents(url.searchParams.get("appId")));
    return true;
  }

  return false;
}

async function handleAuthApi(req, res, url) {
  const pathname = url.pathname;

  if (req.method === "GET" && pathname === "/api/auth/me") {
    sendJson(res, 200, await authService.me(getSessionToken(req)));
    return true;
  }

  if (req.method === "POST" && pathname === "/api/auth/login") {
    const body = await readBody(req);
    const result = await authService.login({
      email: body.email,
      password: body.password,
      userAgent: req.headers["user-agent"] || ""
    });
    sendJson(
      res,
      200,
      {
        authenticated: true,
        user: result.user,
        session: result.session
      },
      {
        "set-cookie": sessionCookie(result.token, result.session.expiresAt)
      }
    );
    return true;
  }

  if (req.method === "POST" && pathname === "/api/auth/logout") {
    await authService.logout(getSessionToken(req));
    sendJson(
      res,
      200,
      {
        ok: true,
        authenticated: false,
        user: null
      },
      {
        "set-cookie": clearSessionCookie()
      }
    );
    return true;
  }

  return false;
}

async function handlePaymentApi(req, res, url) {
  const pathname = url.pathname;

  if (req.method === "POST" && pathname === "/api/payments/stripe/webhook") {
    try {
      const payload = await readRawBody(req);
      const result = await paymentService.handleStripeWebhook({
        payload,
        signatureHeader: req.headers["stripe-signature"] || ""
      });
      sendJson(res, 200, result);
    } catch (error) {
      const status = error.message?.includes("not configured") ? 503 : 400;
      sendJson(res, status, { error: error.message || "Invalid Stripe webhook." });
    }
    return true;
  }

  return false;
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  if (req.method === "GET" && pathname === "/api/health") {
    sendJson(res, 200, { ok: true, service: "base44-intelligence", port });
    return;
  }

  if (pathname.startsWith("/api/auth/") && (await handleAuthApi(req, res, url))) {
    return;
  }

  if (pathname.startsWith("/api/payments/") && (await handlePaymentApi(req, res, url))) {
    return;
  }

  if (req.method === "GET" && pathname === "/api/launch/status") {
    const authStatus = await authService.status();
    sendJson(
      res,
      200,
      buildLaunchStatus({
        authStatus,
        orchestratorStatus: aiOrchestrator.status(),
        localUrl: `http://${host}:${port}`
      })
    );
    return;
  }

  if (req.method === "GET" && pathname === "/api/orchestrator/status") {
    sendJson(res, 200, aiOrchestrator.status());
    return;
  }

  if (req.method === "POST" && pathname === "/api/orchestrator/run") {
    const body = await readBody(req);
    const snapshot = body.appId ? await agentCore.getApp(body.appId) : null;
    sendJson(
      res,
      200,
      await aiOrchestrator.run({
        mission: body.mission,
        app: snapshot?.app || body.app || null,
        mode: body.mode || "auto",
        useProvider: body.useProvider === true
      })
    );
    return;
  }

  if (req.method === "POST" && pathname === "/api/orchestrator/dispatch") {
    const body = await readBody(req);
    const snapshot = body.appId ? await agentCore.getApp(body.appId) : null;
    sendJson(
      res,
      200,
      await aiOrchestrator.dispatch({
        mission: body.mission,
        app: snapshot?.app || body.app || null,
        mode: body.mode || "auto",
        useProvider: body.useProvider === true
      })
    );
    return;
  }

  if (pathname.startsWith("/api/agent/") && (await handleAgentApi(req, res, url))) {
    return;
  }

  if (req.method === "POST" && pathname === "/api/plan") {
    const body = await readBody(req);
    const plan = await buildPlan(body.prompt, body.options || {});
    sendJson(res, 200, plan);
    return;
  }

  if (req.method === "POST" && pathname === "/api/export") {
    const body = await readBody(req);
    const appSnapshot = body.appId ? await agentCore.getApp(body.appId) : null;
    const plan = body.plan || appSnapshot?.app?.plan || (await buildPlan(body.prompt, body.options || {}));
    const bundle = buildExportBundle(plan);
    const target = await writeExport(bundle);
    sendJson(res, 200, {
      ok: true,
      slug: bundle.slug,
      path: target,
      files: Object.keys(bundle.files)
    });
    return;
  }

  sendJson(res, 404, { error: "Not found." });
}

async function serveStatic(req, res, pathname) {
  const requestPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(publicDir, requestPath));

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, {
      "content-type": contentTypes.get(ext) || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(content);
  } catch {
    const fallback = await fs.readFile(path.join(publicDir, "index.html"));
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(fallback);
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    await serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Internal server error." });
  }
});

server.listen(port, host, () => {
  console.log(`Base44 Intelligence is running at http://${host}:${port}`);
});
