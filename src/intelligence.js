import { buildBase44CompatibleFiles } from "./platformModel.js";

const PLAN_SCHEMA_VERSION = "2026-07-04.2";
const now = () => new Date().toISOString();

const domainProfiles = [
  {
    id: "no_code_agi",
    name: "无代码 AGI 应用",
    keywords: [
      "agi",
      "ai伙伴",
      "ai 伙伴",
      "智能伙伴",
      "自动化运营",
      "一行代码",
      "不用写代码",
      "无代码",
      "一句话",
      "用户",
      "支付",
      "订阅",
      "自定义逻辑",
      "伙伴们",
      "agent team",
      "no-code"
    ],
    entities: [
      ["AgentPartner", "AI伙伴", ["name:string", "role:enum", "mission:text", "status:enum", "lastRunAt:datetime"]],
      ["AutomationRule", "自动化规则", ["name:string", "trigger:enum", "condition:text", "action:text", "enabled:boolean"]],
      ["Subscription", "订阅", ["userId:relation", "plan:enum", "status:enum", "currentPeriodEnd:datetime", "renewalAmount:number"]],
      ["Payment", "支付", ["userId:relation", "provider:enum", "amount:number", "currency:string", "status:enum"]],
      ["CustomLogicBlock", "自定义逻辑", ["name:string", "inputSchema:json", "logic:text", "outputSchema:json", "version:number"]]
    ],
    workflows: ["用户注册与权限开通", "支付订阅开通", "自定义逻辑执行", "AI伙伴协同", "自动化运营巡检"],
    integrations: ["身份认证", "支付网关", "大模型 Provider", "邮件短信", "Webhook"]
  },
  {
    id: "commerce",
    name: "电商与交易",
    keywords: ["电商", "商城", "订单", "商品", "库存", "支付", "退款", "购物", "交易", "店铺", "供应商", "commerce", "shop", "order"],
    entities: [
      ["Product", "商品", ["name:string", "sku:string", "price:number", "inventory:number", "status:enum"]],
      ["Order", "订单", ["orderNo:string", "customerId:relation", "total:number", "paymentStatus:enum", "fulfillmentStatus:enum"]],
      ["Customer", "客户", ["name:string", "phone:string", "tier:enum", "lastPurchaseAt:datetime"]]
    ],
    workflows: ["库存预警", "下单支付", "发货履约", "退款审核"],
    integrations: ["支付网关", "短信通知", "物流查询", "发票服务"]
  },
  {
    id: "crm",
    name: "CRM 与销售",
    keywords: ["客户", "销售", "线索", "商机", "跟进", "合同", "报价", "crm", "lead", "deal", "pipeline"],
    entities: [
      ["Lead", "线索", ["name:string", "source:enum", "score:number", "ownerId:relation", "status:enum"]],
      ["Account", "客户", ["name:string", "industry:string", "level:enum", "annualValue:number"]],
      ["Deal", "商机", ["title:string", "stage:enum", "amount:number", "closeDate:date", "probability:number"]]
    ],
    workflows: ["线索评分", "销售跟进", "报价审批", "合同归档"],
    integrations: ["企业微信", "邮件服务", "合同签署", "日历"]
  },
  {
    id: "education",
    name: "教育与培训",
    keywords: ["课程", "学生", "老师", "班级", "作业", "考试", "学习", "培训", "education", "course", "student"],
    entities: [
      ["Course", "课程", ["title:string", "category:string", "level:enum", "published:boolean"]],
      ["Enrollment", "报名", ["studentId:relation", "courseId:relation", "progress:number", "status:enum"]],
      ["Assignment", "作业", ["title:string", "courseId:relation", "dueAt:datetime", "score:number"]]
    ],
    workflows: ["课程发布", "学习进度追踪", "作业批改", "证书发放"],
    integrations: ["视频会议", "短信通知", "支付网关", "文件存储"]
  },
  {
    id: "operations",
    name: "企业运营",
    keywords: ["审批", "流程", "工单", "项目", "任务", "报表", "运营", "后台", "管理", "workflow", "ticket", "task", "project"],
    entities: [
      ["Project", "项目", ["name:string", "ownerId:relation", "priority:enum", "status:enum", "deadline:date"]],
      ["Task", "任务", ["title:string", "assigneeId:relation", "status:enum", "dueAt:datetime", "effort:number"]],
      ["Approval", "审批", ["subject:string", "requesterId:relation", "approverId:relation", "state:enum", "submittedAt:datetime"]]
    ],
    workflows: ["任务分派", "多级审批", "超时提醒", "运营看板"],
    integrations: ["企业微信", "邮件服务", "BI 看板", "对象存储"]
  },
  {
    id: "content",
    name: "内容与社区",
    keywords: ["内容", "文章", "社区", "帖子", "评论", "审核", "发布", "创作者", "content", "post", "community"],
    entities: [
      ["Post", "内容", ["title:string", "authorId:relation", "status:enum", "publishedAt:datetime", "tags:string[]"]],
      ["Comment", "评论", ["postId:relation", "authorId:relation", "body:text", "moderationStatus:enum"]],
      ["Creator", "创作者", ["name:string", "level:enum", "followers:number", "verified:boolean"]]
    ],
    workflows: ["内容审核", "定时发布", "评论风控", "创作者结算"],
    integrations: ["内容安全", "对象存储", "消息推送", "数据分析"]
  }
];

const commonEntities = [
  ["User", "用户", ["name:string", "email:string", "role:enum", "status:enum", "lastLoginAt:datetime"]],
  ["AuditLog", "审计日志", ["actorId:relation", "action:string", "target:string", "createdAt:datetime", "metadata:json"]]
];

const capabilityEntityPacks = {
  payments: [
    ["Subscription", "订阅", ["userId:relation", "plan:enum", "status:enum", "currentPeriodEnd:datetime", "renewalAmount:number"]],
    ["Payment", "支付", ["userId:relation", "provider:enum", "amount:number", "currency:string", "status:enum"]]
  ],
  customLogic: [["CustomLogicBlock", "自定义逻辑", ["name:string", "inputSchema:json", "logic:text", "outputSchema:json", "version:number"]]],
  aiPartners: [["AgentPartner", "AI伙伴", ["name:string", "role:enum", "mission:text", "status:enum", "lastRunAt:datetime"]]],
  automatedOps: [["AutomationRule", "自动化规则", ["name:string", "trigger:enum", "condition:text", "action:text", "enabled:boolean"]]]
};

function normalizePrompt(prompt) {
  return String(prompt || "").trim();
}

function scoreDomain(prompt, profile) {
  const text = prompt.toLowerCase();
  return profile.keywords.reduce((score, keyword) => {
    return score + (text.includes(keyword.toLowerCase()) ? 1 : 0);
  }, 0);
}

function pickDomain(prompt) {
  const ranked = domainProfiles
    .map((profile) => ({ profile, score: scoreDomain(prompt, profile) }))
    .sort((a, b) => b.score - a.score);
  return ranked[0].score > 0 ? ranked[0].profile : domainProfiles.find((profile) => profile.id === "operations");
}

function includesAny(prompt, keywords) {
  const text = prompt.toLowerCase();
  return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
}

function analyzeCapabilities(prompt, options = {}) {
  const userAccounts = options.auth !== false || includesAny(prompt, ["用户", "登录", "注册", "权限", "会员", "account", "auth"]);
  const payments = includesAny(prompt, ["支付", "订阅", "收费", "订单", "会员费", "stripe", "payment", "billing"]);
  const customLogic = includesAny(prompt, ["自定义逻辑", "业务规则", "规则引擎", "逻辑", "函数", "workflow", "custom logic"]);
  const aiPartners = includesAny(prompt, ["agi", "ai伙伴", "ai 伙伴", "伙伴们", "agent", "智能伙伴", "协同"]);
  const automatedOps = includesAny(prompt, ["自动化运营", "自动运营", "运营", "巡检", "自动化", "autopilot", "ops"]);
  const noCode = includesAny(prompt, ["一句话", "一行代码", "不用写代码", "无代码", "no-code", "zero code"]);
  return {
    oneSentenceBuild: noCode || includesAny(prompt, ["一句话从零", "从零"]),
    userAccounts,
    payments,
    customLogic,
    aiPartners,
    automatedOps,
    noCode,
    productionReady: userAccounts && payments && customLogic && aiPartners && automatedOps
  };
}

function titleFromPrompt(prompt, domain) {
  const clean = prompt
    .replace(/[，。！？,.!?；;:\n\r]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return `${domain.name}智能应用`;

  const candidate = clean
    .replace(/^(请帮我|帮我|我要|我想|需要|请)?(从0)?(开发|构建|创建|制作|做)(一个|一套|一款)?/i, "")
    .split(/\s*(支持|用于|实现|包含|管理|with|for)\s*/i)[0]
    .trim();

  if (candidate.length >= 2) {
    const short = candidate.slice(0, 18);
    return /(系统|平台|应用|工具|工作台|CRM|ERP|SaaS)$/i.test(short) ? short : `${short}智能应用`;
  }

  return `${domain.name}智能应用`;
}

function complexityFromPrompt(prompt, optionLevel) {
  const level = optionLevel || "growth";
  const lengthScore = Math.min(4, Math.ceil(prompt.length / 80));
  const integrationScore = ["支付", "物流", "ERP", "CRM", "API", "接口", "微信", "飞书", "钉钉", "oauth"].some((word) =>
    prompt.toLowerCase().includes(word.toLowerCase())
  )
    ? 2
    : 0;
  const base = level === "enterprise" ? 5 : level === "mvp" ? 2 : 3;
  return Math.min(10, base + lengthScore + integrationScore);
}

function entityToObject([id, label, fields]) {
  return {
    id,
    label,
    fields: fields.map((field) => {
      const [name, type] = field.split(":");
      return {
        name,
        type,
        required: !["metadata", "lastLoginAt", "publishedAt"].includes(name),
        indexed: ["id", "email", "status", "ownerId", "customerId", "courseId", "postId", "orderNo", "sku"].includes(name)
      };
    })
  };
}

function buildPages(domain, options, capabilities = {}) {
  const basePages = [
    {
      id: "dashboard",
      name: "总览",
      purpose: "关键指标、待办、风险和近期活动",
      components: ["MetricStrip", "WorkQueue", "ActivityTimeline", "InsightPanel"]
    },
    {
      id: "records",
      name: `${domain.name}工作台`,
      purpose: "批量筛选、编辑、分派和导出核心记录",
      components: ["DataTable", "SmartFilters", "BulkActions", "SavedViews"]
    },
    {
      id: "detail",
      name: "详情页",
      purpose: "集中呈现关系数据、状态流转和操作历史",
      components: ["RecordHeader", "RelatedRecords", "WorkflowActions", "AuditTrail"]
    },
    {
      id: "automation",
      name: "自动化",
      purpose: "配置触发器、条件、动作和通知",
      components: ["RuleBuilder", "TriggerList", "RunHistory", "FailureInbox"]
    },
    {
      id: "settings",
      name: "系统设置",
      purpose: "管理角色、权限、集成密钥和数据策略",
      components: ["RoleMatrix", "SecretVault", "IntegrationStatus", "DataRetention"]
    }
  ];

  if (options.level === "enterprise") {
    basePages.splice(3, 0, {
      id: "analytics",
      name: "经营分析",
      purpose: "按角色查看漏斗、趋势、留存和异常指标",
      components: ["ReportBuilder", "CohortChart", "ForecastTable", "AnomalyList"]
    });
  }
  const addPage = (page) => {
    if (!basePages.some((item) => item.id === page.id)) basePages.splice(Math.max(basePages.length - 1, 0), 0, page);
  };

  if (capabilities.userAccounts) {
    addPage({
      id: "users-auth",
      name: "用户与权限",
      purpose: "管理注册、登录、角色、套餐权益和访问控制",
      components: ["UserDirectory", "RoleMatrix", "EntitlementPanel", "LoginAudit"]
    });
  }
  if (capabilities.payments) {
    addPage({
      id: "billing",
      name: "支付与订阅",
      purpose: "管理套餐、收款、续费、退款和支付异常",
      components: ["PlanCatalog", "CheckoutConsole", "InvoiceTable", "PaymentRiskQueue"]
    });
  }
  if (capabilities.customLogic || capabilities.noCode) {
    addPage({
      id: "logic-builder",
      name: "无代码逻辑",
      purpose: "用触发器、条件和动作配置自定义业务逻辑",
      components: ["TriggerPicker", "ConditionBuilder", "ActionComposer", "TestRunPanel"]
    });
  }
  if (capabilities.aiPartners) {
    addPage({
      id: "agent-team",
      name: "AI伙伴编队",
      purpose: "配置产品、运营、客服、财务和增长 AI 伙伴的职责与协作",
      components: ["PartnerRoster", "MissionBoard", "HandoffGraph", "AgentRunLog"]
    });
  }
  if (capabilities.automatedOps) {
    addPage({
      id: "ops-autopilot",
      name: "自动化运营",
      purpose: "自动巡检、异常处理、增长动作和每日运营简报",
      components: ["OpsCommandCenter", "AutopilotRules", "ExceptionInbox", "DailyBrief"]
    });
  }
  return basePages;
}

function buildWorkflows(domain, complexity, options, capabilities = {}) {
  const autonomy = Number(options.autonomy || 65);
  const mode = autonomy >= 75 ? "自动执行，异常转人工" : autonomy >= 45 ? "系统建议，人工确认" : "人工主导，系统辅助";
  const workflows = domain.workflows.map((name, index) => ({
    id: `workflow_${index + 1}`,
    name,
    trigger: index === 0 ? "记录创建或状态变更" : "定时任务或人工操作",
    steps: [
      "读取上下文和关联记录",
      "校验权限、状态和业务规则",
      autonomy >= 45 ? "生成建议动作和说明" : "生成检查清单",
      autonomy >= 75 ? "执行动作并写入审计日志" : "等待负责人确认",
      "发送通知并更新看板"
    ],
    controlMode: mode,
    riskLevel: complexity >= 8 && index < 2 ? "high" : index === 0 ? "medium" : "low"
  }));

  const addWorkflow = (workflow) => {
    if (!workflows.some((item) => item.name === workflow.name)) {
      workflows.push({ id: `workflow_${workflows.length + 1}`, controlMode: mode, ...workflow });
    }
  };

  if (capabilities.userAccounts) {
    addWorkflow({
      name: "用户注册与权限开通",
      trigger: "新用户注册、套餐变更或管理员邀请",
      steps: ["创建用户资料", "绑定角色与权益", "写入审计日志", "发送欢迎通知", "触发首次引导任务"],
      riskLevel: "medium"
    });
  }
  if (capabilities.payments) {
    addWorkflow({
      name: "支付订阅开通",
      trigger: "支付成功、续费失败或退款请求",
      steps: ["校验支付回调", "更新订阅状态", "开通或回收权益", "生成发票记录", "通知用户和财务伙伴"],
      riskLevel: "high"
    });
  }
  if (capabilities.customLogic || capabilities.noCode) {
    addWorkflow({
      name: "自定义逻辑执行",
      trigger: "无代码规则触发",
      steps: ["读取规则版本", "校验输入结构", "执行条件分支", "调用动作链", "记录测试与生产运行结果"],
      riskLevel: "medium"
    });
  }
  if (capabilities.aiPartners) {
    addWorkflow({
      name: "AI伙伴协同",
      trigger: "新任务、异常事件或每日运营计划",
      steps: ["路由到负责伙伴", "读取共享记忆", "生成行动建议", "交接给下一个伙伴", "汇总结果给负责人"],
      riskLevel: "medium"
    });
  }
  if (capabilities.automatedOps) {
    addWorkflow({
      name: "自动化运营巡检",
      trigger: "每日定时、指标异常或客户行为变化",
      steps: ["扫描关键指标", "发现异常与机会", "生成运营动作", "自动执行低风险任务", "输出每日运营简报"],
      riskLevel: "medium"
    });
  }
  return workflows;
}

function buildApiSurface(entities, options) {
  const resources = entities.map((entity) => entity.id.replace(/([A-Z])/g, "-$1").toLowerCase().replace(/^-/, ""));
  return resources.map((resource) => ({
    resource,
    endpoints: [
      `GET /api/${resource}`,
      `POST /api/${resource}`,
      `GET /api/${resource}/:id`,
      `PATCH /api/${resource}/:id`
    ],
    auth: options.publicAccess ? "public-read + role-write" : "role-based"
  }));
}

function buildSecurity(options, complexity) {
  return {
    auth: options.auth === false ? "后续接入" : "邮箱/手机号登录 + 角色权限",
    roles: ["Owner", "Admin", "Operator", "Viewer"],
    dataControls: ["字段级权限", "审计日志", "导出水印", "密钥托管"],
    reviewGates: complexity >= 8 ? ["高风险自动化需人工复核", "外部 API 调用需重试和熔断"] : ["关键状态变更写入审计日志"]
  };
}

function appendEntityPack(entities, pack) {
  for (const entity of pack.map(entityToObject)) {
    if (!entities.some((item) => item.id === entity.id)) entities.push(entity);
  }
}

function buildAiPartners(capabilities) {
  if (!capabilities.aiPartners && !capabilities.automatedOps) return [];
  return [
    {
      id: "product_partner",
      name: "产品伙伴",
      role: "把一句话需求拆成页面、实体、流程和验收标准",
      autonomy: "suggest"
    },
    {
      id: "ops_partner",
      name: "运营伙伴",
      role: "监控指标、生成运营动作并执行低风险自动化",
      autonomy: capabilities.automatedOps ? "auto-low-risk" : "suggest"
    },
    {
      id: "support_partner",
      name: "客服伙伴",
      role: "处理用户问题、沉淀知识库并升级复杂工单",
      autonomy: "human-review"
    },
    {
      id: "finance_partner",
      name: "财务伙伴",
      role: "处理支付、订阅、退款和异常账务",
      autonomy: capabilities.payments ? "human-review-high-risk" : "suggest"
    },
    {
      id: "growth_partner",
      name: "增长伙伴",
      role: "识别转化机会、生成活动策略并跟踪效果",
      autonomy: "suggest"
    }
  ];
}

function buildNoCodeRuntime(capabilities) {
  return {
    promptToApp: capabilities.oneSentenceBuild,
    zeroCode: capabilities.noCode,
    requiredBlocks: [
      capabilities.userAccounts && "AuthBlock",
      capabilities.payments && "BillingBlock",
      capabilities.customLogic && "LogicBuilderBlock",
      capabilities.aiPartners && "AgentTeamBlock",
      capabilities.automatedOps && "OpsAutopilotBlock"
    ].filter(Boolean),
    publishPath: ["生成应用规格", "生成 Base44-compatible 资源树", "配置用户与支付", "绑定 AI 伙伴", "启用自动化运营"],
    humanReview: ["高风险支付/退款", "权限升级", "外部系统写入", "批量自动化操作"]
  };
}

export async function buildPlan(promptInput, options = {}) {
  const prompt = normalizePrompt(promptInput);
  const safePrompt =
    prompt ||
    "构建一个企业运营应用，支持数据管理、审批自动化、权限控制、外部系统集成和经营看板。";
  const domain = pickDomain(safePrompt);
  const complexity = complexityFromPrompt(safePrompt, options.level);
  const capabilities = analyzeCapabilities(safePrompt, options);
  const entities = [...commonEntities, ...domain.entities].map(entityToObject);
  if (capabilities.payments) appendEntityPack(entities, capabilityEntityPacks.payments);
  if (capabilities.customLogic || capabilities.noCode) appendEntityPack(entities, capabilityEntityPacks.customLogic);
  if (capabilities.aiPartners) appendEntityPack(entities, capabilityEntityPacks.aiPartners);
  if (capabilities.automatedOps) appendEntityPack(entities, capabilityEntityPacks.automatedOps);

  return {
    id: `plan_${Date.now()}`,
    schemaVersion: PLAN_SCHEMA_VERSION,
    createdAt: now(),
    app: {
      name: titleFromPrompt(safePrompt, domain),
      domain: domain.name,
      stage: options.level || "growth",
      mission: safePrompt,
      complexity,
      targetUsers: ["业务负责人", "运营人员", "管理员", "外部协作者"].slice(0, options.level === "mvp" ? 3 : 4)
    },
    capabilities,
    intelligence: {
      planner: "需求拆解、模块边界、实体关系和迭代路线",
      builder: "页面、数据模型、工作流和 API 生成",
      operator: "待办排序、异常检测、动作建议和自动执行",
      memory: "用户偏好、业务规则、历史审批和外部系统映射",
      provider: options.provider || "local-rules-first"
    },
    modules: [
      capabilities.noCode ? "一句话无代码生成" : null,
      "智能需求分析",
      "数据模型生成",
      capabilities.userAccounts ? "用户与权限" : null,
      capabilities.payments ? "支付与订阅" : null,
      capabilities.customLogic ? "自定义逻辑引擎" : null,
      capabilities.aiPartners ? "AI伙伴编队" : null,
      capabilities.automatedOps ? "自动化运营" : null,
      "页面与权限生成",
      "自动化工作流",
      "外部 API 集成",
      "运行监控与审计"
    ].filter(Boolean),
    entities,
    pages: buildPages(domain, options, capabilities),
    workflows: buildWorkflows(domain, complexity, options, capabilities),
    integrations: Array.from(
      new Set(
        domain.integrations.concat([
          capabilities.userAccounts ? "身份认证" : null,
          capabilities.payments ? "支付网关" : null,
          capabilities.aiPartners ? "大模型 Provider" : null,
          capabilities.customLogic ? "Webhook" : null,
          capabilities.automatedOps ? "邮件短信" : null
        ].filter(Boolean))
      )
    ).map((name) => ({
      name,
      status: options.externalApi === false ? "planned" : "ready-to-configure",
      secretRequired: true
    })),
    apiSurface: buildApiSurface(entities, options),
    security: buildSecurity(options, complexity),
    aiPartners: buildAiPartners(capabilities),
    noCodeRuntime: buildNoCodeRuntime(capabilities),
    roadmap: [
      { phase: "P0", name: "可运行原型", goals: ["录入需求", "生成蓝图", "导出项目骨架"] },
      { phase: "P1", name: "一句话生成闭环", goals: ["用户体系", "支付订阅", "自定义逻辑", "AI伙伴编队"] },
      { phase: "P2", name: "真实模型接入", goals: ["Provider 适配", "提示词版本管理", "生成结果评估"] },
      { phase: "P3", name: "应用运行时", goals: ["数据库", "鉴权", "后端函数", "自动化队列"] },
      { phase: "P4", name: "平台化", goals: ["多租户", "插件市场", "审计合规", "发布流水线"] }
    ],
    nextActions: [
      "确认第一批业务实体和角色",
      "接入真实大模型 Provider",
      "选择数据库和鉴权方案",
      "为一个典型流程做端到端闭环"
    ]
  };
}

function slugify(value) {
  return String(value || "smart-app")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function renderSchema(plan) {
  return JSON.stringify(
    {
      app: plan.app.name,
      entities: plan.entities.reduce((acc, entity) => {
        acc[entity.id] = {
          label: entity.label,
          fields: entity.fields
        };
        return acc;
      }, {})
    },
    null,
    2
  );
}

function renderBackendFunctions(plan) {
  const workflowNames = plan.workflows.map((workflow) => workflow.name).join(", ");
  return `export async function runWorkflow({ workflowId, recordId, actor }) {
  const context = await loadContext(recordId);
  const decision = await appIntelligence.decide({
    workflowId,
    actor,
    context,
    guardrails: ["role-check", "audit-log", "human-review-on-risk"]
  });

  if (decision.requiresApproval) {
    return createApprovalTask(decision);
  }

  return executeDecision(decision);
}

export const availableWorkflows = ${JSON.stringify(plan.workflows.map((workflow) => workflow.id), null, 2)};

// Generated workflow set: ${workflowNames}
`;
}

function renderFrontendShell(plan) {
  return `import { useState } from "react";

export default function AppShell() {
  const [activePage, setActivePage] = useState("${plan.pages[0]?.id || "dashboard"}");
  const pages = ${JSON.stringify(plan.pages.map(({ id, name, components }) => ({ id, name, components })), null, 2)};

  return (
    <main className="app-shell">
      <aside>
        <h1>${plan.app.name}</h1>
        {pages.map((page) => (
          <button key={page.id} onClick={() => setActivePage(page.id)}>
            {page.name}
          </button>
        ))}
      </aside>
      <section>
        <h2>{pages.find((page) => page.id === activePage)?.name}</h2>
      </section>
    </main>
  );
}
`;
}

function renderReadme(plan) {
  return `# ${plan.app.name}

Generated by Qin App Intelligence Agent Core.

## Product Intent

${plan.app.mission}

## Core Modules

${plan.modules.map((module) => `- ${module}`).join("\n")}

## One-Sentence Runtime

${plan.noCodeRuntime ? plan.noCodeRuntime.publishPath.map((step) => `- ${step}`).join("\n") : "- Not enabled"}

## AI Partners

${(plan.aiPartners || []).map((partner) => `- ${partner.name}: ${partner.role}`).join("\n") || "- Not enabled"}

## Data Model

${plan.entities.map((entity) => `- ${entity.label} (${entity.id})`).join("\n")}

## Next Steps

${plan.nextActions.map((action) => `- ${action}`).join("\n")}
`;
}

function renderAgentRuntime(plan) {
  return JSON.stringify(
    {
      app: plan.app.name,
      plannerContract: {
        input: ["mission", "options", "memory", "changeRequest"],
        output: ["app", "entities", "pages", "workflows", "apiSurface", "security"]
      },
      runtimeContract: {
        events: ["app.created", "app.evolved", "workflow.run"],
        runStates: ["completed", "waiting_approval", "failed"],
        requiredStores: ["apps", "runs", "events", "records"]
      },
      guardrails: plan.security.reviewGates,
      workflows: plan.workflows.map((workflow) => ({
        id: workflow.id,
        name: workflow.name,
        riskLevel: workflow.riskLevel,
        controlMode: workflow.controlMode
      })),
      aiPartners: plan.aiPartners || [],
      noCodeRuntime: plan.noCodeRuntime || null
    },
    null,
    2
  );
}

function renderProductionLaunchPlan(plan) {
  return `# ${plan.app.name} Production Launch Plan

## Tool Strategy

- 一体化应用构建器：Base44、Lovable、Bolt.new，用于一句话生成应用、后端、数据库和托管结构。
- AI 代码编辑器：Cursor、Windsurf、GitHub Copilot，用于维护真实代码仓库。
- AI 编码代理：Replit Agent、Claude Code、Codex，用于自主规划、实现、测试和部署。

## Launch Phases

- P0 本地原型：生成蓝图、数据模型、页面、工作流和 Base44-compatible 资源树。
- P1 产品骨架：用户、权限、支付、自定义逻辑、AI伙伴和自动化运营。
- P2 真实后端：数据库、认证、支付、对象存储和任务队列。
- P3 GitHub：初始化仓库、推送代码、配置测试和部署流水线。
- P4 上线发布：部署服务、绑定域名、配置 HTTPS、环境变量和监控。
- P5 自动运营：每日简报、异常监控、支付失败处理和增长建议。

## Production Checklist

- 部署服务
- 购买或绑定域名
- 配置 HTTPS 证书
- 连接真实数据库
- 配置登录认证
- 配置真实支付
- 连接 GitHub
- 配置 CI/CD
- 配置日志监控
- 完成支付回调测试
- 完成首个真实用户流程
`;
}

function renderOrchestratorContract(plan) {
  return JSON.stringify(
    {
      name: "Qin AI Orchestrator",
      app: plan.app.name,
      providerEnv: ["LLM_PROVIDER", "LLM_API_KEY", "LLM_BASE_URL", "LLM_MODEL"],
      routes: ["planner", "builder", "identity", "billing", "operations", "launch", "agent-team"],
      defaultMode: "auto",
      fallback: "local-rules",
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
      ],
      appCapabilities: plan.capabilities || {}
    },
    null,
    2
  );
}

export function buildExportBundle(plan) {
  const slug = `${slugify(plan.app.name)}-${Date.now()}`;
  const base44Compatible = buildBase44CompatibleFiles(plan, plan.agentRuntime?.appId || plan.id);
  return {
    slug,
    files: {
      "README.md": renderReadme(plan),
      "app-spec.json": JSON.stringify(plan, null, 2),
      "agent/runtime-contract.json": renderAgentRuntime(plan),
      "agent/orchestrator-contract.json": renderOrchestratorContract(plan),
      "backend/schema.json": renderSchema(plan),
      "backend/functions.ts": renderBackendFunctions(plan),
      "frontend/AppShell.tsx": renderFrontendShell(plan),
      "ops/roadmap.json": JSON.stringify(plan.roadmap, null, 2),
      "ops/production-launch-plan.md": renderProductionLaunchPlan(plan),
      ...base44Compatible.files
    }
  };
}
