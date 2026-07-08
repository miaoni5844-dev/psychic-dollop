import { randomUUID } from "node:crypto";
import { buildPlan } from "./intelligence.js";

const now = () => new Date().toISOString();
const shortId = (prefix) => `${prefix}_${randomUUID().slice(0, 8)}`;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function summarizePlan(plan) {
  return {
    name: plan.app.name,
    domain: plan.app.domain,
    stage: plan.app.stage,
    complexity: plan.app.complexity,
    entityCount: plan.entities.length,
    workflowCount: plan.workflows.length
  };
}

function buildMemory(plan) {
  return [
    {
      key: "business_goal",
      value: plan.app.mission,
      source: "prompt",
      updatedAt: now()
    },
    {
      key: "domain_model",
      value: `${plan.app.domain}: ${plan.entities.map((entity) => entity.label).join(", ")}`,
      source: "planner",
      updatedAt: now()
    },
    {
      key: "automation_policy",
      value: plan.workflows.map((workflow) => `${workflow.name}/${workflow.controlMode}`).join("; "),
      source: "runtime",
      updatedAt: now()
    },
    {
      key: "security_model",
      value: `${plan.security.auth}; roles=${plan.security.roles.join(",")}`,
      source: "guardrail",
      updatedAt: now()
    }
  ];
}

function buildSprint(plan) {
  return {
    id: shortId("sprint"),
    name: "Agent Core 启动迭代",
    status: "active",
    tasks: plan.nextActions.map((action, index) => ({
      id: shortId("task"),
      title: action,
      status: index === 0 ? "in_progress" : "todo"
    }))
  };
}

function event(appId, type, message, payload = {}) {
  return {
    id: shortId("evt"),
    appId,
    type,
    message,
    payload,
    createdAt: now()
  };
}

function ensureEntity(plan, entity) {
  if (!plan.entities.some((item) => item.id === entity.id)) {
    plan.entities.push(entity);
  }
}

function ensurePage(plan, page) {
  if (!plan.pages.some((item) => item.id === page.id)) {
    plan.pages.push(page);
  }
}

function ensureWorkflow(plan, workflow) {
  if (!plan.workflows.some((item) => item.name === workflow.name)) {
    plan.workflows.push({ id: `workflow_${plan.workflows.length + 1}`, ...workflow });
  }
}

function ensureIntegration(plan, name) {
  if (!plan.integrations.some((item) => item.name === name)) {
    plan.integrations.push({ name, status: "ready-to-configure", secretRequired: true });
  }
}

function applyChangeDirectives(plan, changeRequest) {
  const text = String(changeRequest || "").toLowerCase();

  if (text.includes("移动") || text.includes("mobile") || text.includes("小程序")) {
    ensurePage(plan, {
      id: "mobile-console",
      name: "移动工作台",
      purpose: "面向一线人员的移动处理、提醒和轻量审批",
      components: ["MobileTaskList", "QuickActionBar", "PushInbox", "OfflineDrafts"]
    });
  }

  if (text.includes("客服") || text.includes("工单") || text.includes("support")) {
    ensureEntity(plan, {
      id: "SupportTicket",
      label: "服务工单",
      fields: [
        { name: "title", type: "string", required: true, indexed: false },
        { name: "requesterId", type: "relation", required: true, indexed: true },
        { name: "priority", type: "enum", required: true, indexed: false },
        { name: "status", type: "enum", required: true, indexed: true },
        { name: "slaDueAt", type: "datetime", required: true, indexed: false }
      ]
    });
    ensureWorkflow(plan, {
      name: "智能客服分流",
      trigger: "新工单创建或客户追问",
      steps: ["读取客户上下文", "判断问题类型和优先级", "匹配负责人或知识库", "生成回复建议", "更新服务记录"],
      controlMode: "系统建议，人工确认",
      riskLevel: "medium"
    });
    ensureIntegration(plan, "AI 客服");
  }

  if (text.includes("预算") || text.includes("财务") || text.includes("结算")) {
    ensureEntity(plan, {
      id: "Budget",
      label: "预算",
      fields: [
        { name: "ownerId", type: "relation", required: true, indexed: true },
        { name: "period", type: "string", required: true, indexed: false },
        { name: "amount", type: "number", required: true, indexed: false },
        { name: "used", type: "number", required: true, indexed: false },
        { name: "state", type: "enum", required: true, indexed: true }
      ]
    });
    ensureWorkflow(plan, {
      name: "预算超额预警",
      trigger: "费用或订单金额变更",
      steps: ["读取预算池", "计算已用额度", "识别超额风险", "通知负责人", "生成审批任务"],
      controlMode: "系统建议，人工确认",
      riskLevel: "high"
    });
  }

  if (text.includes("报表") || text.includes("分析") || text.includes("bi")) {
    ensurePage(plan, {
      id: "analytics",
      name: "经营分析",
      purpose: "按角色查看趋势、漏斗、异常和预测",
      components: ["ReportBuilder", "TrendChart", "DrilldownTable", "AnomalyList"]
    });
  }

  return plan;
}

function buildDiff(previousPlan, nextPlan) {
  const previousEntities = new Set(previousPlan.entities.map((entity) => entity.id));
  const nextEntities = new Set(nextPlan.entities.map((entity) => entity.id));
  const previousPages = new Set(previousPlan.pages.map((page) => page.id));
  const nextPages = new Set(nextPlan.pages.map((page) => page.id));
  const previousWorkflows = new Set(previousPlan.workflows.map((workflow) => workflow.name));
  const nextWorkflows = new Set(nextPlan.workflows.map((workflow) => workflow.name));

  return {
    entitiesAdded: [...nextEntities].filter((id) => !previousEntities.has(id)),
    pagesAdded: [...nextPages].filter((id) => !previousPages.has(id)),
    workflowsAdded: [...nextWorkflows].filter((name) => !previousWorkflows.has(name)),
    complexity: {
      before: previousPlan.app.complexity,
      after: nextPlan.app.complexity
    }
  };
}

function buildRunSteps(workflow, input = {}) {
  const steps = workflow.steps.map((name, index) => ({
    id: shortId("step"),
    name,
    status: "completed",
    output:
      index === 0
        ? "上下文已加载"
        : index === 1
          ? "权限和状态校验通过"
          : index === workflow.steps.length - 1
            ? "已写入事件流和审计日志"
            : "已生成可执行建议",
    durationMs: 120 + index * 35
  }));

  const needsApproval = workflow.riskLevel === "high" && input.approved !== true;
  if (needsApproval) {
    const lastStep = steps[steps.length - 1];
    lastStep.status = "waiting";
    lastStep.output = "高风险动作等待人工复核";
  }

  return { steps, needsApproval };
}

function auditRecord(run) {
  return {
    id: shortId("audit"),
    actorId: run.actor,
    action: `workflow.${run.workflowId}`,
    target: run.appId,
    createdAt: run.createdAt,
    metadata: {
      runId: run.id,
      status: run.status,
      workflowName: run.workflowName
    }
  };
}

export class AgentCore {
  constructor({ store }) {
    this.store = store;
  }

  async createApp({ prompt, options = {} }) {
    const plan = await buildPlan(prompt, options);
    const appId = shortId("app");
    const app = {
      id: appId,
      name: plan.app.name,
      version: 1,
      status: "active",
      prompt: plan.app.mission,
      plan,
      memory: buildMemory(plan),
      activeSprint: buildSprint(plan),
      stats: {
        generations: 1,
        evolutions: 0,
        workflowRuns: 0
      },
      createdAt: now(),
      updatedAt: now()
    };

    return this.store.update((state) => {
      state.apps.unshift(app);
      state.records[appId] = { AuditLog: [] };
      state.events.unshift(event(appId, "app.created", `${app.name} 已进入 Agent Core`, summarizePlan(plan)));
      return { app: clone(app) };
    });
  }

  async listApps() {
    const state = await this.store.read();
    return {
      apps: state.apps.map((app) => ({
        id: app.id,
        name: app.name,
        version: app.version,
        status: app.status,
        updatedAt: app.updatedAt,
        summary: summarizePlan(app.plan)
      }))
    };
  }

  async getApp(appId) {
    const state = await this.store.read();
    const app = state.apps.find((item) => item.id === appId);
    if (!app) throw new Error("App not found.");
    return {
      app: clone(app),
      runs: state.runs.filter((run) => run.appId === appId).slice(0, 20),
      events: state.events.filter((item) => item.appId === appId).slice(0, 30),
      records: state.records[appId] || {}
    };
  }

  async evolveApp({ appId, changeRequest, options = {} }) {
    if (!String(changeRequest || "").trim()) {
      throw new Error("Change request is required.");
    }

    return this.store.update(async (state) => {
      const app = state.apps.find((item) => item.id === appId);
      if (!app) throw new Error("App not found.");

      const previousPlan = clone(app.plan);
      const mergedPrompt = `${app.plan.app.mission}\n演进要求：${changeRequest}`;
      const nextPlan = applyChangeDirectives(
        await buildPlan(mergedPrompt, {
          level: app.plan.app.stage,
          provider: app.plan.intelligence.provider,
          ...options
        }),
        changeRequest
      );
      nextPlan.app.name = app.name;
      nextPlan.app.mission = mergedPrompt;
      nextPlan.agentRuntime = {
        appId,
        version: app.version + 1,
        previousPlanId: app.plan.id
      };

      const diff = buildDiff(previousPlan, nextPlan);
      app.version += 1;
      app.plan = nextPlan;
      app.memory = buildMemory(nextPlan).concat([
        {
          key: `change_${app.version}`,
          value: changeRequest,
          source: "evolution",
          updatedAt: now()
        }
      ]);
      app.activeSprint = buildSprint(nextPlan);
      app.stats.evolutions += 1;
      app.updatedAt = now();

      state.events.unshift(event(appId, "app.evolved", `${app.name} 已演进到 v${app.version}`, diff));
      return { app: clone(app), diff };
    });
  }

  async runWorkflow({ appId, workflowId, input = {}, actor = "operator" }) {
    return this.store.update((state) => {
      const app = state.apps.find((item) => item.id === appId);
      if (!app) throw new Error("App not found.");
      const workflow = app.plan.workflows.find((item) => item.id === workflowId);
      if (!workflow) throw new Error("Workflow not found.");

      const { steps, needsApproval } = buildRunSteps(workflow, input);
      const run = {
        id: shortId("run"),
        appId,
        workflowId,
        workflowName: workflow.name,
        actor,
        input,
        status: needsApproval ? "waiting_approval" : "completed",
        riskLevel: workflow.riskLevel,
        steps,
        decision: {
          action: needsApproval ? "request_human_review" : "execute_and_record",
          confidence: workflow.riskLevel === "low" ? 0.89 : workflow.riskLevel === "medium" ? 0.76 : 0.62,
          rationale: needsApproval ? "该流程风险较高，需要人工确认后继续执行。" : "业务规则、权限和状态校验通过，可以执行。"
        },
        createdAt: now(),
        completedAt: needsApproval ? null : now()
      };

      state.runs.unshift(run);
      state.records[appId] ||= {};
      state.records[appId].AuditLog ||= [];
      state.records[appId].AuditLog.unshift(auditRecord(run));
      state.events.unshift(event(appId, "workflow.run", `${workflow.name} ${needsApproval ? "等待复核" : "执行完成"}`, { runId: run.id }));
      app.stats.workflowRuns += 1;
      app.updatedAt = now();

      return { run: clone(run), app: clone(app) };
    });
  }

  async listRuns(appId) {
    const state = await this.store.read();
    const runs = appId ? state.runs.filter((run) => run.appId === appId) : state.runs;
    return { runs: runs.slice(0, 50) };
  }

  async listEvents(appId) {
    const state = await this.store.read();
    const events = appId ? state.events.filter((item) => item.appId === appId) : state.events;
    return { events: events.slice(0, 80) };
  }
}
