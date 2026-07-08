import test from "node:test";
import assert from "node:assert/strict";
import { buildPlan, buildExportBundle } from "../src/intelligence.js";

test("buildPlan detects commerce scenarios", async () => {
  const plan = await buildPlan("做一个电商订单和库存管理系统，支持支付、物流、退款审核");
  assert.equal(plan.app.domain, "电商与交易");
  assert.ok(plan.entities.some((entity) => entity.id === "Order"));
  assert.ok(plan.integrations.some((integration) => integration.name === "支付网关"));
});

test("buildExportBundle creates scaffold files", async () => {
  const plan = await buildPlan("做一个销售 CRM，管理线索、客户、商机和合同审批");
  const bundle = buildExportBundle(plan);
  assert.ok(bundle.files["app-spec.json"]);
  assert.ok(bundle.files["agent/runtime-contract.json"]);
  assert.ok(bundle.files["agent/orchestrator-contract.json"]);
  assert.ok(bundle.files["backend/schema.json"]);
  assert.ok(bundle.files["frontend/AppShell.tsx"]);
  assert.ok(bundle.files["ops/production-launch-plan.md"]);
});

test("buildPlan supports one-sentence AGI apps with users payments logic and partners", async () => {
  const plan = await buildPlan(
    "一句话从零构建一个 AGI 应用，包含用户注册登录、角色权限、支付订阅、自定义业务逻辑、自动化运营、AI伙伴编队和每日运营简报，一行代码都不用写。",
    { level: "enterprise", autonomy: 88 }
  );

  const entityIds = plan.entities.map((entity) => entity.id);
  assert.equal(plan.capabilities.productionReady, true);
  assert.ok(entityIds.includes("Subscription"));
  assert.ok(entityIds.includes("Payment"));
  assert.ok(entityIds.includes("CustomLogicBlock"));
  assert.ok(entityIds.includes("AgentPartner"));
  assert.ok(entityIds.includes("AutomationRule"));
  assert.ok(plan.aiPartners.length >= 5);
  assert.ok(plan.noCodeRuntime.requiredBlocks.includes("BillingBlock"));
});
