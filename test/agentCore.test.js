import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { JsonStore } from "../src/store.js";
import { AgentCore } from "../src/agentCore.js";

async function createTestCore() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qin-agent-core-"));
  const store = new JsonStore(path.join(dir, "state.json"));
  return new AgentCore({ store });
}

test("AgentCore creates persistent app records", async () => {
  const core = await createTestCore();
  const result = await core.createApp({
    prompt: "做一个电商运营系统，支持商品库存、订单支付和物流跟踪",
    options: { level: "growth" }
  });

  assert.ok(result.app.id.startsWith("app_"));
  assert.equal(result.app.version, 1);

  const list = await core.listApps();
  assert.equal(list.apps.length, 1);
  assert.equal(list.apps[0].summary.domain, "电商与交易");
});

test("AgentCore evolves apps with change directives", async () => {
  const core = await createTestCore();
  const created = await core.createApp({
    prompt: "做一个销售CRM，支持线索、客户和商机管理",
    options: { level: "enterprise" }
  });

  const evolved = await core.evolveApp({
    appId: created.app.id,
    changeRequest: "新增移动工作台、客服工单和经营分析报表"
  });

  assert.equal(evolved.app.version, 2);
  assert.ok(evolved.diff.entitiesAdded.includes("SupportTicket"));
  assert.ok(evolved.diff.pagesAdded.includes("mobile-console"));
});

test("AgentCore executes workflow runs and writes audit records", async () => {
  const core = await createTestCore();
  const created = await core.createApp({
    prompt: "做一个项目审批系统，支持任务分派、多级审批和超时提醒",
    options: { level: "mvp" }
  });
  const workflowId = created.app.plan.workflows[0].id;

  const executed = await core.runWorkflow({
    appId: created.app.id,
    workflowId,
    input: { source: "test" },
    actor: "tester"
  });

  assert.ok(["completed", "waiting_approval"].includes(executed.run.status));
  assert.equal(executed.run.steps.length, created.app.plan.workflows[0].steps.length);

  const snapshot = await core.getApp(created.app.id);
  assert.equal(snapshot.runs.length, 1);
  assert.equal(snapshot.records.AuditLog.length, 1);
});
