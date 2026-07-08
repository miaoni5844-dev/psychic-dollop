import { randomUUID } from "node:crypto";

const now = () => new Date().toISOString();

function shortId(prefix) {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

function detectRoute(mission = "", app) {
  const text = String(mission).toLowerCase();
  if (text.includes("支付") || text.includes("订阅") || text.includes("billing") || text.includes("payment")) return "billing";
  if (text.includes("登录") || text.includes("权限") || text.includes("auth") || text.includes("用户")) return "identity";
  if (text.includes("部署") || text.includes("域名") || text.includes("上线") || text.includes("github") || text.includes("https")) return "launch";
  if (text.includes("自动") || text.includes("运营") || text.includes("巡检") || text.includes("ops")) return "operations";
  if (text.includes("页面") || text.includes("前端") || text.includes("ui")) return "builder";
  if (app?.plan?.capabilities?.aiPartners) return "agent-team";
  return "planner";
}

const partnerCatalog = [
  {
    id: "product_partner",
    name: "产品伙伴",
    routes: ["planner", "builder", "launch", "agent-team"],
    responsibility: "把目标拆成产品结构、页面、实体、流程和验收标准"
  },
  {
    id: "ops_partner",
    name: "运营伙伴",
    routes: ["operations", "launch", "agent-team"],
    responsibility: "监控运营指标、生成自动化规则、输出每日运营动作"
  },
  {
    id: "support_partner",
    name: "客服伙伴",
    routes: ["identity", "operations", "agent-team"],
    responsibility: "处理用户问题、沉淀知识库、升级复杂工单"
  },
  {
    id: "finance_partner",
    name: "财务伙伴",
    routes: ["billing", "launch", "agent-team"],
    responsibility: "处理支付、订阅、退款、发票和账务异常"
  },
  {
    id: "growth_partner",
    name: "增长伙伴",
    routes: ["planner", "operations", "launch", "agent-team"],
    responsibility: "识别转化机会、设计增长实验、跟踪效果"
  }
];

function partnersForRoute(route, app) {
  const appPartners = new Map((app?.plan?.aiPartners || []).map((partner) => [partner.id, partner]));
  return partnerCatalog
    .filter((partner) => partner.routes.includes(route))
    .map((partner) => ({
      ...partner,
      ...(appPartners.get(partner.id) || {})
    }));
}

function buildHandoff({ mission, app, route, result }) {
  const partners = partnersForRoute(route, app);
  const primary = partners[0] || partnerCatalog[0];
  const needsReview = ["billing", "identity", "launch"].includes(route) || (result.risks || []).length > 0;
  const phases = [
    {
      id: "intake",
      name: "目标接收",
      owner: "orchestrator",
      status: "completed",
      output: `接收目标：${String(mission).slice(0, 120)}`
    },
    {
      id: "route",
      name: "路由决策",
      owner: "orchestrator",
      status: "completed",
      output: `选择 ${route} 路由，原因是目标中出现相关业务信号。`
    },
    {
      id: "assign",
      name: "伙伴分派",
      owner: primary.id,
      status: "ready",
      output: `${primary.name} 作为主责，${partners.slice(1).map((partner) => partner.name).join("、") || "无需额外伙伴"} 参与协作。`
    },
    {
      id: "execute",
      name: "工具执行",
      owner: primary.id,
      status: "planned",
      output: (result.actions || []).map((action) => action.tool).join(" -> ")
    },
    {
      id: "review",
      name: "风险复核",
      owner: needsReview ? "human" : "orchestrator",
      status: needsReview ? "waiting" : "skipped",
      output: needsReview ? "高风险登录、支付或上线动作需要人工确认。" : "无高风险动作，记录审计即可。"
    },
    {
      id: "memory",
      name: "记忆沉淀",
      owner: "agent-memory",
      status: "planned",
      output: "将路由、工具结果、人工反馈和下一步输入写入共享记忆。"
    }
  ];

  return {
    primaryPartner: primary,
    partners,
    phases,
    nextHumanInputs: result.nextHumanInputs || [],
    audit: {
      required: true,
      reason: "所有 AI 伙伴交接都需要可追溯记录。",
      eventType: "orchestrator.dispatch"
    }
  };
}

function buildPromptPack({ mission, app, route }) {
  const appSummary = app
    ? {
        id: app.id,
        name: app.name,
        version: app.version,
        domain: app.plan?.app?.domain,
        capabilities: app.plan?.capabilities,
        entities: app.plan?.entities?.map((entity) => entity.id),
        workflows: app.plan?.workflows?.map((workflow) => workflow.name)
      }
    : null;

  return {
    system:
      "You are an AI application launch orchestrator. Return strict JSON. Prefer safe, reversible actions. Escalate high-risk payment, auth, deployment, and destructive operations.",
    user: JSON.stringify(
      {
        mission,
        route,
        app: appSummary,
        outputContract: {
          summary: "short result summary",
          actions: ["ordered actions"],
          toolCalls: [{ tool: "tool-name", purpose: "why it is called" }],
          risks: ["risk or empty"],
          nextHumanInputs: ["input needed from user"]
        }
      },
      null,
      2
    )
  };
}

function localResult({ mission, app, route }) {
  const toolPlan = {
    planner: ["requirements.extract", "app.plan.update", "memory.write"],
    builder: ["pages.generate", "entities.sync", "base44.resources.emit"],
    identity: ["auth.configure", "roles.generate", "rls.apply", "audit.write"],
    billing: ["plans.generate", "payments.configure", "webhook.prepare", "finance_partner.review"],
    operations: ["automation.rules.generate", "ops_partner.runbook", "daily_brief.schedule"],
    launch: ["github.prepare", "env.check", "deploy.plan", "domain.https.checklist"],
    "agent-team": ["partner.route", "shared_memory.read", "handoff.plan", "agent_run.log"]
  };
  const actions = (toolPlan[route] || toolPlan.planner).map((tool, index) => ({
    id: `action_${index + 1}`,
    tool,
    status: index === 0 ? "ready" : "planned",
    description: describeTool(tool, mission, app)
  }));

  return {
    summary: `${route} 编排已生成。当前使用本地规则回退，可配置 LLM_API_KEY 切换到真实大模型。`,
    actions,
    toolCalls: actions.map((action) => ({
      tool: action.tool,
      purpose: action.description
    })),
    risks: route === "billing" ? ["支付、退款和订阅变更需要人工复核与真实回调测试。"] : [],
    nextHumanInputs: route === "launch" ? ["部署平台", "域名", "数据库连接串", "支付密钥"] : ["确认是否执行这些动作"]
  };
}

function describeTool(tool, mission, app) {
  const descriptions = {
    "requirements.extract": "从用户目标提取产品、数据、流程和约束",
    "app.plan.update": "更新应用蓝图和执行路线",
    "memory.write": "把关键偏好写入 Agent Memory",
    "pages.generate": "生成页面、组件和交互结构",
    "entities.sync": "同步实体、字段、关系和权限",
    "base44.resources.emit": "生成 Base44-compatible 资源树",
    "auth.configure": "配置登录、角色、权限和审计",
    "roles.generate": "生成 Owner/Admin/Operator/Viewer 等角色策略",
    "rls.apply": "生成行级/字段级访问控制规则",
    "audit.write": "记录权限和身份相关操作",
    "plans.generate": "生成套餐、权益和订阅周期",
    "payments.configure": "准备支付网关配置和密钥需求",
    "webhook.prepare": "生成支付成功、失败、退款等回调契约",
    "finance_partner.review": "把高风险支付动作交给财务伙伴复核",
    "automation.rules.generate": "生成运营自动化规则",
    "ops_partner.runbook": "生成运营伙伴执行手册",
    "daily_brief.schedule": "安排每日运营简报",
    "github.prepare": "准备 GitHub 仓库和分支策略",
    "env.check": "检查生产环境变量和密钥",
    "deploy.plan": "生成部署步骤",
    "domain.https.checklist": "生成域名和 HTTPS checklist",
    "partner.route": "选择合适的 AI 伙伴",
    "shared_memory.read": "读取共享记忆和上下文",
    "handoff.plan": "生成伙伴交接计划",
    "agent_run.log": "记录 AI 伙伴运行日志"
  };
  return `${descriptions[tool] || "执行编排动作"}：${app?.name || "当前应用"} / ${String(mission).slice(0, 80)}`;
}

function safeJsonParse(content) {
  try {
    return JSON.parse(content);
  } catch {
    return {
      summary: content,
      actions: [],
      toolCalls: [],
      risks: ["模型返回了非 JSON 内容，已保留原文。"],
      nextHumanInputs: []
    };
  }
}

export class AiOrchestrator {
  constructor({ provider } = {}) {
    this.provider = provider;
  }

  status() {
    return {
      id: "qin-ai-orchestrator",
      configured: this.provider?.configured === true,
      provider: this.provider?.describe?.() || { configured: false },
      routes: ["planner", "builder", "identity", "billing", "operations", "launch", "agent-team"],
      partnerTeam: partnerCatalog,
      guardrails: ["human-review-high-risk", "audit-log", "read-before-write", "local-fallback"],
      toolAdapters: [
        "requirements",
        "app-plan",
        "base44-resources",
        "auth",
        "billing",
        "automation",
        "github",
        "deploy",
        "agent-memory"
      ]
    };
  }

  async run({ mission, app = null, mode = "auto", useProvider = false } = {}) {
    if (!String(mission || "").trim()) {
      throw new Error("Mission is required.");
    }

    const route = mode === "auto" ? detectRoute(mission, app) : mode;
    const promptPack = buildPromptPack({ mission, app, route });
    const providerConfigured = this.provider?.configured === true;
    let result;
    let source = "local-fallback";

    if (useProvider && providerConfigured) {
      const content = await this.provider.complete({
        system: promptPack.system,
        prompt: promptPack.user
      });
      result = safeJsonParse(content);
      source = this.provider.describe().provider;
    } else {
      result = localResult({ mission, app, route });
    }

    return {
      id: shortId("orch"),
      createdAt: now(),
      route,
      source,
      providerConfigured,
      promptPack,
      result
    };
  }

  async dispatch({ mission, app = null, mode = "auto", useProvider = false } = {}) {
    const orchestration = await this.run({ mission, app, mode, useProvider });
    const handoff = buildHandoff({
      mission,
      app,
      route: orchestration.route,
      result: orchestration.result
    });

    return {
      id: shortId("dispatch"),
      createdAt: now(),
      orchestration,
      handoff,
      summary: `${handoff.primaryPartner.name} 已接收 ${orchestration.route} 路由，准备按 ${handoff.phases.length} 个阶段处理。`
    };
  }
}
