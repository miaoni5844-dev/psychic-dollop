import test from "node:test";
import assert from "node:assert/strict";
import { buildPlan, buildExportBundle } from "../src/intelligence.js";
import { buildBase44CompatibleFiles, buildBase44CompatibleModel } from "../src/platformModel.js";

test("buildBase44CompatibleModel mirrors public Base44 project structure", async () => {
  const plan = await buildPlan("做一个电商运营系统，支持商品库存、订单支付、退款审核和物流跟踪");
  const model = buildBase44CompatibleModel(plan, "app_test");

  assert.equal(model.projectStructure.config, "base44/config.jsonc");
  assert.equal(model.projectStructure.entitiesDir, "base44/entities");
  assert.equal(model.projectStructure.functionsDir, "base44/functions");
  assert.equal(model.projectStructure.agentsDir, "base44/agents");
  assert.ok(model.entities.some((entity) => entity.name === "Order"));
  assert.ok(model.functions.length >= 1);
  assert.ok(model.agents.some((agent) => agent.config.name === "builder_agent"));
});

test("buildBase44CompatibleFiles exports base44 resource files", async () => {
  const plan = await buildPlan("做一个销售CRM，支持线索评分、客户跟进和合同审批");
  const { files } = buildBase44CompatibleFiles(plan, "app_test");

  assert.ok(files["base44/config.jsonc"]);
  assert.ok(files["base44/auth/config.jsonc"]);
  assert.ok(files["base44/entities/Lead.jsonc"]);
  assert.ok(files["base44/agents/builder_agent.jsonc"]);
  assert.ok(Object.keys(files).some((file) => file.endsWith("/function.jsonc")));
});

test("export bundle includes Base44-compatible project structure", async () => {
  const plan = await buildPlan("做一个项目审批系统，支持任务分派、多级审批和超时提醒");
  const bundle = buildExportBundle(plan);

  assert.ok(bundle.files["base44/base44-compatible-model.json"]);
  assert.ok(bundle.files["base44/config.jsonc"]);
  assert.ok(bundle.files["base44/.app.jsonc"]);
  assert.ok(Object.keys(bundle.files).some((file) => file.startsWith("base44/functions/")));
});

test("Base44-compatible model includes generated partner agents", async () => {
  const plan = await buildPlan(
    "一句话生成一个包含用户、支付、自定义逻辑、自动化运营和AI伙伴编队的 AGI 应用，一行代码不用写。",
    { level: "enterprise" }
  );
  const model = buildBase44CompatibleModel(plan, "app_test");
  const agentNames = model.agents.map((agent) => agent.config.name);

  assert.ok(agentNames.includes("builder_agent"));
  assert.ok(agentNames.includes("operator_agent"));
  assert.ok(agentNames.includes("product_partner"));
  assert.ok(agentNames.includes("ops_partner"));
  assert.ok(model.connectors.some((connector) => connector.config.name === "支付网关"));
});
