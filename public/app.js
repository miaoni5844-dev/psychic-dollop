const state = {
  plan: null,
  agent: null,
  base44Model: null,
  orchestratorStatus: null,
  orchestration: null,
  dispatch: null,
  user: null,
  launchStatus: null,
  runs: [],
  events: [],
  records: {},
  activeTab: "blueprint"
};

const PLAN_SCHEMA_VERSION = "2026-07-04.2";
const AGENT_CACHE_KEY = "qin-agent-app";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const promptInput = $("#promptInput");
const levelSelect = $("#levelSelect");
const providerSelect = $("#providerSelect");
const autonomyRange = $("#autonomyRange");
const authToggle = $("#authToggle");
const apiToggle = $("#apiToggle");
const statusLine = $("#statusLine");
const complexityBadge = $("#complexityBadge");
const generateButton = $("#generateButton");
const exportButton = $("#exportButton");
const resetButton = $("#resetButton");
const agiTemplateButton = $("#agiTemplateButton");
const authStatus = $("#authStatus");
const loginButton = $("#loginButton");
const logoutButton = $("#logoutButton");
const loginDialog = $("#loginDialog");
const loginForm = $("#loginForm");
const closeLoginButton = $("#closeLoginButton");
const cancelLoginButton = $("#cancelLoginButton");

function optionsFromUi() {
  return {
    level: levelSelect.value,
    provider: providerSelect.value,
    autonomy: Number(autonomyRange.value),
    auth: authToggle.checked,
    externalApi: apiToggle.checked
  };
}

function setBusy(isBusy) {
  generateButton.disabled = isBusy;
  exportButton.disabled = isBusy || !state.plan;
  if (loginButton) loginButton.disabled = isBusy;
  if (logoutButton) logoutButton.disabled = isBusy;
  $$(".agent-action").forEach((button) => {
    button.disabled = isBusy || !state.agent;
  });
  $$(".orchestrator-action").forEach((button) => {
    button.disabled = isBusy;
  });
}

function renderAuth() {
  if (!authStatus || !loginButton || !logoutButton) return;
  if (state.user) {
    authStatus.textContent = `${state.user.name} · ${state.user.role}`;
    loginButton.hidden = true;
    logoutButton.hidden = false;
    return;
  }

  authStatus.textContent = "未登录";
  loginButton.hidden = false;
  logoutButton.hidden = true;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderPills(items) {
  return `<div class="pill-list">${items.map((item) => `<span class="pill">${escapeHtml(item)}</span>`).join("")}</div>`;
}

function renderMetrics(plan) {
  return `
    <div class="metric-strip">
      <div class="metric"><span>DOMAIN</span><strong>${escapeHtml(plan.app.domain)}</strong></div>
      <div class="metric"><span>COMPLEXITY</span><strong>${plan.app.complexity}/10</strong></div>
      <div class="metric"><span>ENTITIES</span><strong>${plan.entities.length}</strong></div>
      <div class="metric"><span>WORKFLOWS</span><strong>${plan.workflows.length}</strong></div>
    </div>
  `;
}

function renderBlueprint(plan) {
  $("#blueprintPanel").innerHTML = `
    ${renderMetrics(plan)}
    <div class="section-grid">
      <article class="card wide">
        <h2>${escapeHtml(plan.app.name)}</h2>
        <p>${escapeHtml(plan.app.mission)}</p>
      </article>
      <article class="card wide">
        <h3>一句话能力</h3>
        ${renderPills(
          Object.entries(plan.capabilities || {})
            .filter(([, enabled]) => enabled === true)
            .map(([name]) => name)
        )}
      </article>
      <article class="card">
        <h3>智能层</h3>
        <p>${escapeHtml(plan.intelligence.planner)}</p>
        <p>${escapeHtml(plan.intelligence.builder)}</p>
        <p>${escapeHtml(plan.intelligence.operator)}</p>
      </article>
      <article class="card">
        <h3>角色</h3>
        ${renderPills(plan.app.targetUsers)}
      </article>
      <article class="card wide">
        <h3>模块</h3>
        ${renderPills(plan.modules)}
      </article>
      ${
        plan.aiPartners?.length
          ? `<article class="card wide">
        <h3>AI伙伴</h3>
        <table class="field-table">
          <tbody>
            ${plan.aiPartners
              .map(
                (partner) => `
              <tr>
                <td>${escapeHtml(partner.name)}</td>
                <td>${escapeHtml(partner.role)}</td>
                <td>${escapeHtml(partner.autonomy)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>`
          : ""
      }
      <article class="card wide">
        <h3>页面</h3>
        <table class="field-table">
          <thead><tr><th>Page</th><th>Purpose</th><th>Components</th></tr></thead>
          <tbody>
            ${plan.pages
              .map(
                (page) => `
              <tr>
                <td>${escapeHtml(page.name)}</td>
                <td>${escapeHtml(page.purpose)}</td>
                <td>${escapeHtml(page.components.join(", "))}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
    </div>
  `;
}

function renderData(plan) {
  $("#dataPanel").innerHTML = `
    <div class="section-grid">
      ${plan.entities
        .map(
          (entity) => `
        <article class="card">
          <h3>${escapeHtml(entity.label)} <span class="pill">${escapeHtml(entity.id)}</span></h3>
          <table class="field-table">
            <thead><tr><th>Field</th><th>Type</th><th>Index</th></tr></thead>
            <tbody>
              ${entity.fields
                .map(
                  (field) => `
                <tr>
                  <td>${escapeHtml(field.name)}</td>
                  <td>${escapeHtml(field.type)}</td>
                  <td>${field.indexed ? "Yes" : "No"}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </article>
      `
        )
        .join("")}
    </div>
  `;
}

function renderWorkflow(plan) {
  $("#workflowPanel").innerHTML = `
    <div class="section-grid">
      ${plan.workflows
        .map(
          (workflow) => `
        <article class="card">
          <h3>${escapeHtml(workflow.name)}</h3>
          <p>${escapeHtml(workflow.trigger)}</p>
          <p>${escapeHtml(workflow.controlMode)}</p>
          <p class="risk-${escapeHtml(workflow.riskLevel)}">${escapeHtml(workflow.riskLevel.toUpperCase())}</p>
          ${renderPills(workflow.steps)}
        </article>
      `
        )
        .join("")}
    </div>
  `;
}

function renderApi(plan) {
  $("#apiPanel").innerHTML = `
    <div class="section-grid">
      <article class="card wide">
        <h3>API Surface</h3>
        <table class="api-table">
          <thead><tr><th>Resource</th><th>Endpoints</th><th>Auth</th></tr></thead>
          <tbody>
            ${plan.apiSurface
              .map(
                (api) => `
              <tr>
                <td>${escapeHtml(api.resource)}</td>
                <td>${escapeHtml(api.endpoints.join(" | "))}</td>
                <td>${escapeHtml(api.auth)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card">
        <h3>Integrations</h3>
        ${renderPills(plan.integrations.map((item) => `${item.name}: ${item.status}`))}
      </article>
      <article class="card">
        <h3>Security</h3>
        <p>${escapeHtml(plan.security.auth)}</p>
        ${renderPills(plan.security.dataControls)}
      </article>
    </div>
  `;
}

function renderTree(items) {
  return `<div class="tree-list">${items.map((item) => `<div class="tree-row">${escapeHtml(item)}</div>`).join("")}</div>`;
}

function renderBase44Model() {
  const model = state.base44Model;
  if (!model) {
    $("#base44Panel").innerHTML = `<div class="empty-state">No Base44-compatible model</div>`;
    return;
  }

  $("#base44Panel").innerHTML = `
    <div class="metric-strip">
      <div class="metric"><span>ENTITIES</span><strong>${model.entities.length}</strong></div>
      <div class="metric"><span>FUNCTIONS</span><strong>${model.functions.length}</strong></div>
      <div class="metric"><span>AGENTS</span><strong>${model.agents.length}</strong></div>
      <div class="metric"><span>CONNECTORS</span><strong>${model.connectors.length}</strong></div>
    </div>
    <div class="section-grid">
      <article class="card">
        <h3>Project Tree</h3>
        ${renderTree([
          model.projectStructure.config,
          model.projectStructure.appLink,
          model.projectStructure.types,
          model.projectStructure.authDir,
          model.projectStructure.entitiesDir,
          model.projectStructure.functionsDir,
          model.projectStructure.agentsDir,
          model.projectStructure.connectorsDir,
          ...model.projectStructure.frontend
        ])}
      </article>
      <article class="card">
        <h3>SDK Surface</h3>
        ${renderPills(model.sdk.modules)}
        <p>${escapeHtml(model.sdk.functionCall)}</p>
        <p>${escapeHtml(model.sdk.serviceRole)}</p>
      </article>
      <article class="card wide">
        <h3>Entities</h3>
        <table class="field-table">
          <thead><tr><th>File</th><th>Schema</th><th>Required</th></tr></thead>
          <tbody>
            ${model.entities
              .map(
                (entity) => `
              <tr>
                <td>${escapeHtml(entity.path)}</td>
                <td>${escapeHtml(entity.name)}</td>
                <td>${escapeHtml(entity.schema.required.join(", "))}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card">
        <h3>Functions</h3>
        <table class="field-table">
          <tbody>
            ${model.functions
              .map(
                (fn) => `
              <tr>
                <td>${escapeHtml(fn.name)}</td>
                <td>${escapeHtml(fn.path)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card">
        <h3>Agents</h3>
        ${renderPills(model.agents.map((agent) => agent.config.name))}
      </article>
      <article class="card">
        <h3>Connectors</h3>
        ${renderPills(model.connectors.map((connector) => connector.config.name))}
      </article>
      <article class="card">
        <h3>Deploy Commands</h3>
        ${renderTree(model.deploy.commands.concat(model.deploy.resourcePush))}
      </article>
      <article class="card wide">
        <h3>Compatibility</h3>
        <p>${escapeHtml(model.compatibility.mode)}</p>
        <p>${escapeHtml(model.compatibility.mirrors)}</p>
      </article>
    </div>
  `;
}

function renderAgent(plan) {
  if (!state.agent) {
    $("#agentPanel").innerHTML = `<div class="empty-state">No Agent App</div>`;
    return;
  }

  const workflows = plan.workflows
    .map((workflow) => `<option value="${escapeHtml(workflow.id)}">${escapeHtml(workflow.name)} (${escapeHtml(workflow.riskLevel)})</option>`)
    .join("");
  const tasks = state.agent.activeSprint?.tasks || [];

  $("#agentPanel").innerHTML = `
    <div class="metric-strip">
      <div class="metric"><span>APP</span><strong>v${state.agent.version}</strong></div>
      <div class="metric"><span>STATUS</span><strong>${escapeHtml(state.agent.status)}</strong></div>
      <div class="metric"><span>RUNS</span><strong>${state.runs.length}</strong></div>
      <div class="metric"><span>EVENTS</span><strong>${state.events.length}</strong></div>
    </div>
    <div class="section-grid">
      <article class="card">
        <h3>Agent Memory</h3>
        <table class="field-table">
          <tbody>
            ${state.agent.memory
              .map(
                (item) => `
              <tr>
                <td>${escapeHtml(item.key)}</td>
                <td>${escapeHtml(item.value)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card">
        <h3>Active Sprint</h3>
        <div class="task-list">
          ${tasks
            .map(
              (task) => `
            <div class="task-row">
              <span class="status-dot ${escapeHtml(task.status)}"></span>
              <span>${escapeHtml(task.title)}</span>
              <strong>${escapeHtml(task.status)}</strong>
            </div>
          `
            )
            .join("")}
        </div>
      </article>
      <article class="card wide">
        <h3>Execution</h3>
        <div class="agent-controls">
          <label>
            <span>Workflow</span>
            <select id="workflowSelect">${workflows}</select>
          </label>
          <label class="inline-check">
            <input id="approvalToggle" type="checkbox" />
            <span>Approved</span>
          </label>
          <button class="secondary-button agent-action" id="runWorkflowButton">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7V5Z" /></svg>
            <span>执行流程</span>
          </button>
        </div>
      </article>
      <article class="card wide">
        <h3>Evolution</h3>
        <textarea class="mini-textarea" id="changeInput" spellcheck="false">新增移动工作台、客服工单和经营分析报表。</textarea>
        <button class="secondary-button agent-action" id="evolveButton">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v4m0 10v4m9-9h-4M7 12H3m15.4-6.4-2.8 2.8M8.4 15.6l-2.8 2.8m12.8 0-2.8-2.8M8.4 8.4 5.6 5.6" /></svg>
          <span>演进应用</span>
        </button>
      </article>
      <article class="card">
        <h3>Run History</h3>
        <div class="timeline">
          ${state.runs
            .map(
              (run) => `
            <div class="timeline-row">
              <strong>${escapeHtml(run.workflowName)}</strong>
              <span>${escapeHtml(run.status)} · ${escapeHtml(run.riskLevel)}</span>
            </div>
          `
            )
            .join("") || "<p>No runs yet</p>"}
        </div>
      </article>
      <article class="card">
        <h3>Event Stream</h3>
        <div class="timeline">
          ${state.events
            .map(
              (item) => `
            <div class="timeline-row">
              <strong>${escapeHtml(item.type)}</strong>
              <span>${escapeHtml(item.message)}</span>
            </div>
          `
            )
            .join("") || "<p>No events yet</p>"}
        </div>
      </article>
    </div>
  `;

  $("#runWorkflowButton")?.addEventListener("click", runSelectedWorkflow);
  $("#evolveButton")?.addEventListener("click", evolveApp);
  setBusy(false);
}

function renderOrchestrator(plan) {
  const status = state.orchestratorStatus;
  if (!status) {
    $("#orchestratorPanel").innerHTML = `<div class="empty-state">Loading orchestrator</div>`;
    return;
  }

  const latest = state.orchestration;
  $("#orchestratorPanel").innerHTML = `
    <div class="metric-strip">
      <div class="metric"><span>PROVIDER</span><strong>${status.configured ? "Ready" : "Local"}</strong></div>
      <div class="metric"><span>MODEL</span><strong>${escapeHtml(status.provider.model)}</strong></div>
      <div class="metric"><span>ROUTES</span><strong>${status.routes.length}</strong></div>
      <div class="metric"><span>TOOLS</span><strong>${status.toolAdapters.length}</strong></div>
    </div>
    <div class="section-grid">
      <article class="card wide">
        <h3>Run Orchestration</h3>
        <textarea class="mini-textarea" id="orchestratorMission" spellcheck="false">把当前应用接入真实大模型，优先规划登录、支付、自动化运营和上线部署。</textarea>
        <div class="agent-controls">
          <label>
            <span>Route</span>
            <select id="orchestratorRoute">
              <option value="auto">auto</option>
              ${status.routes.map((route) => `<option value="${escapeHtml(route)}">${escapeHtml(route)}</option>`).join("")}
            </select>
          </label>
          <label class="inline-check">
            <input id="useProviderToggle" type="checkbox" ${status.configured ? "" : "disabled"} />
            <span>Use LLM</span>
          </label>
          <button class="secondary-button orchestrator-action" id="runOrchestratorButton">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18" /></svg>
            <span>运行编排</span>
          </button>
          <button class="secondary-button orchestrator-action" id="dispatchOrchestratorButton">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h8m-8 5h16M4 17h10" /></svg>
            <span>派发给伙伴</span>
          </button>
        </div>
      </article>
      <article class="card">
        <h3>Provider</h3>
        <table class="field-table">
          <tbody>
            <tr><td>provider</td><td>${escapeHtml(status.provider.provider)}</td></tr>
            <tr><td>baseUrl</td><td>${escapeHtml(status.provider.baseUrl)}</td></tr>
            <tr><td>configured</td><td>${status.configured ? "true" : "false"}</td></tr>
          </tbody>
        </table>
      </article>
      <article class="card">
        <h3>Routes</h3>
        ${renderPills(status.routes)}
      </article>
      <article class="card">
        <h3>Tool Adapters</h3>
        ${renderPills(status.toolAdapters)}
      </article>
      <article class="card">
        <h3>Guardrails</h3>
        ${renderPills(status.guardrails)}
      </article>
      <article class="card wide">
        <h3>Latest Result</h3>
        ${
          latest
            ? `<table class="field-table">
          <tbody>
            <tr><td>route</td><td>${escapeHtml(latest.route)}</td></tr>
            <tr><td>source</td><td>${escapeHtml(latest.source)}</td></tr>
            <tr><td>summary</td><td>${escapeHtml(latest.result.summary)}</td></tr>
          </tbody>
        </table>
        ${renderPills((latest.result.actions || []).map((action) => `${action.tool}: ${action.status}`))}
        ${latest.result.risks?.length ? `<h3>Risks</h3>${renderPills(latest.result.risks)}` : ""}`
            : "<p>No orchestration run yet</p>"
        }
      </article>
      <article class="card wide">
        <h3>Partner Handoff</h3>
        ${
          state.dispatch
            ? `<table class="field-table">
          <tbody>
            <tr><td>summary</td><td>${escapeHtml(state.dispatch.summary)}</td></tr>
            <tr><td>route</td><td>${escapeHtml(state.dispatch.orchestration.route)}</td></tr>
            <tr><td>primary</td><td>${escapeHtml(state.dispatch.handoff.primaryPartner.name)}</td></tr>
          </tbody>
        </table>
        <h3>Partners</h3>
        ${renderPills(state.dispatch.handoff.partners.map((partner) => `${partner.name}: ${partner.responsibility || partner.role}`))}
        <h3>Handoff Phases</h3>
        <table class="field-table">
          <tbody>
            ${state.dispatch.handoff.phases
              .map(
                (phase) => `
              <tr>
                <td>${escapeHtml(phase.name)}</td>
                <td>${escapeHtml(phase.owner)}</td>
                <td>${escapeHtml(phase.status)}</td>
                <td>${escapeHtml(phase.output)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>`
            : "<p>No partner dispatch yet</p>"
        }
      </article>
    </div>
  `;

  $("#runOrchestratorButton")?.addEventListener("click", runOrchestrator);
  $("#dispatchOrchestratorButton")?.addEventListener("click", dispatchToPartners);
  setBusy(false);
}

function renderLaunch(plan) {
  const launch = state.launchStatus;
  const localRows = [
    ["本地网站", launch?.local?.url || "http://127.0.0.1:4173", "ready"],
    ["登录系统", state.user ? `已登录：${state.user.email}` : "可用本地账号登录测试", state.user ? "signed-in" : "ready"],
    ["数据存储", launch?.local?.storage || "json-store", "ready"],
    ["AI 编排", launch?.local?.orchestrator || "local-fallback-ready", "ready"]
  ];
  const targetRows = [
    ["GitHub", launch?.target?.githubRepositoryUrl || "https://github.com/miaoni5844-dev/psychic-dollop.git"],
    ["域名", launch?.target?.domain || "mnverse.cloud-ip.cc"],
    ["公网 URL", launch?.target?.publicUrl || "https://mnverse.cloud-ip.cc"],
    ["数据库", `${launch?.target?.databaseProvider || "supabase"} · ${launch?.target?.databaseHost || "db.wzfbiostsxgbahlccgze.supabase.co"}`],
    ["支付", `${launch?.target?.paymentProvider || "stripe"} · ${launch?.target?.paymentMode || "test"}`]
  ];
  const launchChecks = launch?.checks || [];
  const categories = [
    {
      name: "一体化应用构建器",
      tools: ["Base44", "Lovable", "Bolt.new"],
      fit: "适合从一句话直接生成前端、后端、数据库和托管。"
    },
    {
      name: "AI 代码编辑器",
      tools: ["Cursor", "Windsurf", "GitHub Copilot"],
      fit: "适合保留真实代码文件，由 AI 辅助生成、修改和维护。"
    },
    {
      name: "AI 编码代理",
      tools: ["Replit Agent", "Claude Code", "Codex"],
      fit: "适合让 Agent 自主规划、编写、测试和部署复杂应用。"
    }
  ];
  const launchSteps = [
    ["P0", "本地原型", "一句话生成蓝图、数据模型、页面、工作流和 Base44-compatible 资源树"],
    ["P1", "产品骨架", "用户、权限、支付、自定义逻辑、AI伙伴和自动化运营"],
    ["P2", "真实后端", "连接真实数据库、认证、支付、对象存储和任务队列"],
    ["P3", "GitHub", "初始化仓库、推送代码、配置测试和部署流水线"],
    ["P4", "上线发布", "部署服务、绑定域名、配置 HTTPS、环境变量和监控"],
    ["P5", "自动运营", "每日简报、异常监控、支付失败处理和增长建议"]
  ];
  const checklist = [
    "部署服务",
    "购买或绑定域名",
    "配置 HTTPS 证书",
    "连接真实数据库",
    "配置登录认证",
    "配置真实支付",
    "连接 GitHub",
    "配置 CI/CD",
    "配置日志监控",
    "完成支付回调测试",
    "完成首个真实用户流程"
  ];
  const productionBlockers = launch?.production?.blockers || ["部署平台", "真实数据库", "支付密钥"];

  $("#launchPanel").innerHTML = `
    <div class="metric-strip">
      <div class="metric"><span>MODE</span><strong>Production</strong></div>
      <div class="metric"><span>APP</span><strong>${escapeHtml(plan.app.stage)}</strong></div>
      <div class="metric"><span>LOCAL</span><strong>${state.user ? "Login OK" : "Open OK"}</strong></div>
      <div class="metric"><span>NEXT</span><strong>Public Deploy</strong></div>
    </div>
    <div class="section-grid">
      <article class="card wide">
        <h3>上线状态</h3>
        <table class="field-table">
          <tbody>
            ${localRows
              .map(
                ([name, value, status]) => `
              <tr>
                <td>${escapeHtml(name)}</td>
                <td>${escapeHtml(value)}</td>
                <td>${escapeHtml(status)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card wide">
        <h3>上线目标</h3>
        <table class="field-table">
          <tbody>
            ${targetRows
              .map(
                ([name, value]) => `
              <tr>
                <td>${escapeHtml(name)}</td>
                <td>${escapeHtml(value)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card wide">
        <h3>配置检查</h3>
        <table class="field-table">
          <tbody>
            ${launchChecks
              .map(
                (item) => `
              <tr>
                <td>${escapeHtml(item.label)}</td>
                <td>${escapeHtml(item.value)}</td>
                <td>${escapeHtml(item.status)}</td>
              </tr>
            `
              )
              .join("") || "<tr><td>Launch API</td><td>等待加载</td><td>pending</td></tr>"}
          </tbody>
        </table>
      </article>
      <article class="card wide">
        <h3>三类 AI 构建工具</h3>
        <table class="field-table">
          <tbody>
            ${categories
              .map(
                (item) => `
              <tr>
                <td>${escapeHtml(item.name)}</td>
                <td>${escapeHtml(item.tools.join(", "))}</td>
                <td>${escapeHtml(item.fit)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card wide">
        <h3>从零到上线</h3>
        <table class="field-table">
          <tbody>
            ${launchSteps
              .map(
                ([phase, title, detail]) => `
              <tr>
                <td>${phase}</td>
                <td>${escapeHtml(title)}</td>
                <td>${escapeHtml(detail)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card">
        <h3>上线 Checklist</h3>
        ${renderPills(checklist)}
      </article>
      <article class="card">
        <h3>公网发布缺口</h3>
        ${renderPills(productionBlockers)}
      </article>
    </div>
  `;
}

function renderBuild(plan, exportInfo) {
  $("#buildPanel").innerHTML = `
    <div class="section-grid">
      <article class="card">
        <h3>Roadmap</h3>
        <table class="field-table">
          <tbody>
            ${plan.roadmap
              .map(
                (phase) => `
              <tr>
                <td>${escapeHtml(phase.phase)}</td>
                <td>${escapeHtml(phase.name)}</td>
                <td>${escapeHtml(phase.goals.join(", "))}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </article>
      <article class="card">
        <h3>Next Actions</h3>
        ${renderPills(plan.nextActions)}
      </article>
      <article class="card wide">
        <h3>Export</h3>
        <p>${exportInfo ? escapeHtml(exportInfo.path) : "No export yet"}</p>
        ${
          exportInfo
            ? `<div class="file-list">${exportInfo.files.map((file) => `<span class="pill">${escapeHtml(file)}</span>`).join("")}</div>`
            : ""
        }
      </article>
    </div>
  `;
}

function renderAll(exportInfo) {
  if (!state.plan) {
    $$(".tab-panel").forEach((panel) => {
      panel.innerHTML = `<div class="empty-state">Ready</div>`;
    });
    return;
  }

  complexityBadge.textContent = `${state.plan.app.stage} ${state.plan.app.complexity}/10`;
  renderBlueprint(state.plan);
  renderData(state.plan);
  renderWorkflow(state.plan);
  renderApi(state.plan);
  renderBase44Model();
  renderAgent(state.plan);
  renderOrchestrator(state.plan);
  renderLaunch(state.plan);
  renderBuild(state.plan, exportInfo);
}

async function getJson(url) {
  const response = await fetch(url, { credentials: "same-origin" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

async function refreshAuth() {
  const auth = await getJson("/api/auth/me").catch(() => ({ authenticated: false, user: null }));
  state.user = auth.authenticated ? auth.user : null;
  renderAuth();
  return auth;
}

async function refreshLaunchStatus() {
  state.launchStatus = await getJson("/api/launch/status").catch(() => null);
  if (state.plan) renderLaunch(state.plan);
}

function openLoginDialog() {
  if (!loginDialog) return;
  loginDialog.hidden = false;
  $("#loginEmail")?.focus();
}

function closeLoginDialog() {
  if (!loginDialog) return;
  loginDialog.hidden = true;
}

async function loginUser(event) {
  event.preventDefault();
  const form = new FormData(loginForm);
  setBusy(true);
  statusLine.textContent = "Logging in";
  try {
    const result = await postJson("/api/auth/login", {
      email: form.get("email"),
      password: form.get("password")
    });
    state.user = result.user;
    renderAuth();
    closeLoginDialog();
    await refreshLaunchStatus();
    renderAll();
    statusLine.textContent = `已登录：${state.user.email}`;
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function logoutUser() {
  setBusy(true);
  statusLine.textContent = "Logging out";
  try {
    await postJson("/api/auth/logout", {});
    state.user = null;
    renderAuth();
    await refreshLaunchStatus();
    renderAll();
    statusLine.textContent = "已退出";
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function refreshAgent(appId = state.agent?.id) {
  if (!appId) return;
  const snapshot = await getJson(`/api/agent/apps/${appId}`);
  state.orchestratorStatus = await getJson("/api/orchestrator/status");
  state.agent = snapshot.app;
  state.plan = snapshot.app.plan;
  state.runs = snapshot.runs || [];
  state.events = snapshot.events || [];
  state.records = snapshot.records || {};
  state.base44Model = await getJson(`/api/agent/apps/${appId}/base44-model`);
  localStorage.setItem(AGENT_CACHE_KEY, JSON.stringify({ appId: state.agent.id, schemaVersion: PLAN_SCHEMA_VERSION }));
  localStorage.setItem("qin-app-plan", JSON.stringify(state.plan));
  renderAll();
}

async function generatePlan() {
  setBusy(true);
  statusLine.textContent = "Generating Agent App";
  try {
    const result = await postJson("/api/agent/apps", {
      prompt: promptInput.value,
      options: optionsFromUi()
    });
    state.agent = result.app;
    state.plan = result.app.plan;
    await refreshAgent(state.agent.id);
    statusLine.textContent = `Agent App v${state.agent.version} ready`;
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function exportPlan() {
  if (!state.plan) return;
  setBusy(true);
  statusLine.textContent = "Exporting";
  try {
    const exportInfo = await postJson("/api/export", { appId: state.agent?.id, plan: state.plan });
    statusLine.textContent = "Exported";
    renderBuild(state.plan, exportInfo);
    activateTab("build");
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function runSelectedWorkflow() {
  if (!state.agent) return;
  const workflowId = $("#workflowSelect")?.value || state.plan.workflows[0]?.id;
  if (!workflowId) return;

  setBusy(true);
  statusLine.textContent = "Running workflow";
  try {
    const result = await postJson(`/api/agent/apps/${state.agent.id}/workflows/${workflowId}/run`, {
      actor: state.user?.email || "operator",
      input: {
        approved: $("#approvalToggle")?.checked === true,
        source: "agent-console"
      }
    });
    statusLine.textContent = `${result.run.workflowName}: ${result.run.status}`;
    await refreshAgent(state.agent.id);
    activateTab("agent");
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function evolveApp() {
  if (!state.agent) return;
  const changeRequest = $("#changeInput")?.value || "";

  setBusy(true);
  statusLine.textContent = "Evolving";
  try {
    const result = await postJson(`/api/agent/apps/${state.agent.id}/evolve`, {
      changeRequest,
      options: optionsFromUi()
    });
    state.agent = result.app;
    state.plan = result.app.plan;
    statusLine.textContent = `Evolved to v${state.agent.version}`;
    await refreshAgent(state.agent.id);
    activateTab("agent");
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function runOrchestrator() {
  setBusy(true);
  statusLine.textContent = "Running orchestrator";
  try {
    state.orchestration = await postJson("/api/orchestrator/run", {
      appId: state.agent?.id,
      mission: $("#orchestratorMission")?.value || promptInput.value,
      mode: $("#orchestratorRoute")?.value || "auto",
      useProvider: $("#useProviderToggle")?.checked === true
    });
    statusLine.textContent = `${state.orchestration.route}: ${state.orchestration.source}`;
    renderOrchestrator(state.plan);
    activateTab("orchestrator");
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function dispatchToPartners() {
  setBusy(true);
  statusLine.textContent = "Dispatching to partners";
  try {
    state.dispatch = await postJson("/api/orchestrator/dispatch", {
      appId: state.agent?.id,
      mission: $("#orchestratorMission")?.value || promptInput.value,
      mode: $("#orchestratorRoute")?.value || "auto",
      useProvider: $("#useProviderToggle")?.checked === true
    });
    state.orchestration = state.dispatch.orchestration;
    statusLine.textContent = `${state.dispatch.orchestration.route}: ${state.dispatch.handoff.primaryPartner.name}`;
    renderOrchestrator(state.plan);
    activateTab("orchestrator");
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

function activateTab(name) {
  state.activeTab = name;
  $$(".tab").forEach((tab) => tab.classList.toggle("is-active", tab.dataset.tab === name));
  $$(".tab-panel").forEach((panel) => panel.classList.remove("is-active"));
  $(`#${name}Panel`).classList.add("is-active");
}

function resetApp() {
  localStorage.removeItem("qin-app-plan");
  localStorage.removeItem(AGENT_CACHE_KEY);
  state.plan = null;
  state.agent = null;
  state.runs = [];
  state.events = [];
  state.records = {};
  state.base44Model = null;
  state.orchestration = null;
  state.dispatch = null;
  statusLine.textContent = "Ready";
  complexityBadge.textContent = "Growth";
  renderAll();
  setBusy(false);
}

function applyAgiTemplate() {
  promptInput.value =
    "一句话从零构建一个 AGI 应用，包含用户注册登录、角色权限、支付订阅、自定义业务逻辑、自动化运营、AI伙伴编队和每日运营简报，一行代码都不用写。";
  levelSelect.value = "enterprise";
  providerSelect.value = "llm-ready";
  autonomyRange.value = "88";
  authToggle.checked = true;
  apiToggle.checked = true;
  complexityBadge.textContent = "enterprise";
  statusLine.textContent = "AGI one-sentence template ready";
}

async function boot() {
  renderAuth();
  await refreshAuth();
  state.orchestratorStatus = await getJson("/api/orchestrator/status").catch(() => null);
  await refreshLaunchStatus();
  const cachedAgent = localStorage.getItem(AGENT_CACHE_KEY);
  if (cachedAgent) {
    try {
      const parsed = JSON.parse(cachedAgent);
      if (parsed.schemaVersion === PLAN_SCHEMA_VERSION && parsed.appId) {
        await refreshAgent(parsed.appId);
        setBusy(false);
        return;
      }
    } catch {
      localStorage.removeItem(AGENT_CACHE_KEY);
    }
  }

  try {
    const list = await getJson("/api/agent/apps");
    if (list.apps?.[0]?.id) {
      await refreshAgent(list.apps[0].id);
      setBusy(false);
      return;
    }
  } catch {
    localStorage.removeItem(AGENT_CACHE_KEY);
  }

  const cached = localStorage.getItem("qin-app-plan");
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (parsed.schemaVersion === PLAN_SCHEMA_VERSION) {
        state.plan = parsed;
        renderAll();
        setBusy(false);
        return;
      }
    } catch {
      localStorage.removeItem("qin-app-plan");
    }
  }

  renderAll();
  setBusy(false);
  await generatePlan();
}

$$(".tab").forEach((tab) => {
  tab.addEventListener("click", () => activateTab(tab.dataset.tab));
});

generateButton.addEventListener("click", generatePlan);
exportButton.addEventListener("click", exportPlan);
resetButton.addEventListener("click", resetApp);
agiTemplateButton.addEventListener("click", applyAgiTemplate);
loginButton?.addEventListener("click", openLoginDialog);
logoutButton?.addEventListener("click", logoutUser);
loginForm?.addEventListener("submit", loginUser);
closeLoginButton?.addEventListener("click", closeLoginDialog);
cancelLoginButton?.addEventListener("click", closeLoginDialog);
loginDialog?.addEventListener("click", (event) => {
  if (event.target === loginDialog) closeLoginDialog();
});
levelSelect.addEventListener("change", () => {
  complexityBadge.textContent = levelSelect.value;
});

boot();
