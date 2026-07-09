# Qin App Intelligence

一个 Base44 类“应用智能”Agent Core：输入业务目标，生成并持久化应用，持续演进应用规格，执行工作流，记录事件流和审计日志，并导出工程骨架。

项目愿景：创建生命之源。

## 运行

```bash
npm run dev
```

默认地址：

```text
http://127.0.0.1:4173
```

## 当前能力

- Agent Core：每次生成都会创建持久 App 记录。
- Local Auth：内置本地登录、会话 Cookie、退出登录和登录事件。
- Memory：保存业务目标、领域模型、自动化策略和安全模型。
- Evolution：提交变更需求后生成新版本，并输出实体、页面、工作流差异。
- Runtime：执行工作流，产生 run、event 和 AuditLog。
- Base44-compatible Model：按公开 Base44 项目结构生成 `base44/` 资源树。
- One-Sentence AGI Mode：一句话自动补齐用户、支付、自定义逻辑、自动化运营和 AI 伙伴编队。
- AI Orchestrator：将大模型接入应用，按 planner/builder/identity/billing/operations/launch/agent-team 路由任务。
- Launch Center：规划从本地原型到真实上线的部署、域名、HTTPS、数据库、支付、GitHub 和 CI/CD。
- 本地规则智能：不依赖 API Key，也能生成可用应用规格。
- 导出：生成 `README.md`、`app-spec.json`、`agent/runtime-contract.json`、后端 schema、函数草案和前端 shell。

## 一句话 AGI 模式

在左侧点击 `AGI 一句话模板`，或者直接输入：

```text
一句话从零构建一个 AGI 应用，包含用户注册登录、角色权限、支付订阅、自定义业务逻辑、自动化运营、AI伙伴编队和每日运营简报，一行代码都不用写。
```

系统会自动生成：

- 用户体系：`User`、角色、权限、审计。
- 支付体系：`Subscription`、`Payment`、支付订阅工作流。
- 自定义逻辑：`CustomLogicBlock`、无代码逻辑页面、规则执行工作流。
- 自动化运营：`AutomationRule`、运营巡检、异常处理、每日简报。
- AI 伙伴：产品伙伴、运营伙伴、客服伙伴、财务伙伴、增长伙伴。
- Base44-compatible 资源：entities、functions、agents、connectors、auth、config。

## Agent API

```text
GET  /api/agent/apps
POST /api/agent/apps
GET  /api/agent/apps/:id
GET  /api/agent/apps/:id/base44-model
POST /api/agent/apps/:id/evolve
POST /api/agent/apps/:id/workflows/:workflowId/run
GET  /api/agent/runs?appId=:id
GET  /api/agent/events?appId=:id
```

## AI Orchestrator

状态：

```text
GET /api/orchestrator/status
```

运行编排：

```text
POST /api/orchestrator/run
```

派发给 AI 伙伴团队：

```text
POST /api/orchestrator/dispatch
```

目标进入后的处理顺序：

1. `intake`：接收用户目标。
2. `route`：Orchestrator 判断目标属于 `planner / builder / identity / billing / operations / launch / agent-team` 哪条路线。
3. `assign`：选择主责 AI 伙伴，例如产品伙伴、运营伙伴、客服伙伴、财务伙伴、增长伙伴。
4. `execute`：把任务拆成工具调用，例如 `auth.configure`、`payments.configure`、`deploy.plan`。
5. `review`：登录、支付、部署等高风险动作进入人工复核。
6. `memory`：把结果、反馈和下一步输入写入 Agent Memory。

请求示例：

```bash
curl -s -X POST http://127.0.0.1:4173/api/orchestrator/run \
  -H 'content-type: application/json' \
  --data '{"mission":"把当前应用接入真实大模型，并规划登录、支付和上线部署","mode":"auto"}'
```

伙伴派发示例：

```bash
curl -s -X POST http://127.0.0.1:4173/api/orchestrator/dispatch \
  -H 'content-type: application/json' \
  --data '{"mission":"上线前配置域名、HTTPS、GitHub 和部署流水线","mode":"auto"}'
```

默认没有密钥时会使用本地规则回退。接真实大模型时设置：

```bash
LLM_API_KEY=your_key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4.1-mini
npm run dev
```

也可以使用 OpenAI-compatible 网关，只要提供兼容 `/chat/completions` 的 `LLM_BASE_URL`。

## 登录测试

本地测试账号：

```text
Email: admin@qin.local
Password: qin123456
```

认证 API：

```text
GET  /api/auth/me
POST /api/auth/login
POST /api/auth/logout
GET  /api/launch/status
```

当前登录系统用于本地上线前测试。真正公网发布时，建议替换为 Supabase Auth、Auth0、Clerk 或自建认证服务，并连接真实数据库、密钥管理、HTTPS 和监控。

## 公网上线配置

已准备的非敏感上线目标：

```text
GitHub: https://github.com/miaoni5844-dev/psychic-dollop.git
Domain: mnverse.cloud-ip.cc
Database: Supabase Postgres / db.wzfbiostsxgbahlccgze.supabase.co
Payments: Stripe test mode
```

上线前在部署平台配置 `.env.example` 里的环境变量。不要把 `.env`、数据库密码、Stripe 私钥或 Webhook Secret 提交到 GitHub。

建议第一版部署到 Render/Railway 这类长期运行的 Node Web Service。项目已包含 `render.yaml`，可以从 GitHub 导入后配置环境变量：

```text
DATABASE_URL
STRIPE_PUBLISHABLE_KEY
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
AUTH_DEMO_PASSWORD
LLM_API_KEY
```

注意：如果 Stripe 私钥曾经出现在聊天、截图、文档或仓库里，请先在 Stripe Dashboard 轮换/删除旧 key，再把新的 key 填到部署平台。

## Base44-compatible 结构

这个项目会生成一个 clean-room 的 Base44 风格结构，基于公开文档里的资源目录，而不是复制官方私有代码：

```text
base44/
  config.jsonc
  .app.jsonc
  .types/types.d.ts
  auth/config.jsonc
  entities/*.jsonc
  functions/*/entry.ts
  functions/*/function.jsonc
  agents/*.jsonc
  connectors/*.jsonc
  base44-compatible-model.json
```

浏览器里可以在 `Base44` 标签页查看结构、实体、函数、Agent、Connector、SDK Surface 和部署命令。

导出包里会包含同样的 `base44/` 目录，方便后续迁移到真实 Base44 CLI / SDK / 后端函数模式，或继续发展成自研兼容平台。

生成 App：

```bash
curl -s -X POST http://127.0.0.1:4173/api/agent/apps \
  -H 'content-type: application/json' \
  --data '{"prompt":"做一个销售CRM，支持线索评分、客户跟进和合同审批","options":{"level":"enterprise"}}'
```

演进 App：

```bash
curl -s -X POST http://127.0.0.1:4173/api/agent/apps/:id/evolve \
  -H 'content-type: application/json' \
  --data '{"changeRequest":"新增移动工作台、客服工单和经营分析报表"}'
```

执行工作流：

```bash
curl -s -X POST http://127.0.0.1:4173/api/agent/apps/:id/workflows/:workflowId/run \
  -H 'content-type: application/json' \
  --data '{"actor":"operator","input":{"approved":true}}'
```

## 真实大模型接入

`src/llmProvider.js` 是预留的 Provider 适配层。建议下一步把 Agent Core 的规划阶段改成：

1. 先用本地规则生成基础结构。
2. 调用大模型补全业务细节。
3. 用 JSON Schema 校验模型输出。
4. 失败时回退到本地规则结果。

推荐输出结构保持与 `src/intelligence.js` 的 `buildPlan()` 一致，这样前端和导出链路不用改。

## 测试

```bash
npm test
```
