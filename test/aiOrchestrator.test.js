import test from "node:test";
import assert from "node:assert/strict";
import { AiOrchestrator } from "../src/aiOrchestrator.js";
import { LlmProvider } from "../src/llmProvider.js";

test("AiOrchestrator falls back to local routing without provider", async () => {
  const orchestrator = new AiOrchestrator({ provider: new LlmProvider() });
  const result = await orchestrator.run({
    mission: "配置支付订阅和支付失败自动化处理"
  });

  assert.equal(result.route, "billing");
  assert.equal(result.source, "local-fallback");
  assert.ok(result.result.actions.some((action) => action.tool === "payments.configure"));
});

test("AiOrchestrator can use configured provider", async () => {
  const provider = {
    configured: true,
    describe: () => ({
      provider: "mock-provider",
      model: "mock-model",
      baseUrl: "mock://local",
      configured: true
    }),
    complete: async () =>
      JSON.stringify({
        summary: "provider result",
        actions: [{ tool: "planner", status: "ready" }],
        toolCalls: [],
        risks: [],
        nextHumanInputs: []
      })
  };
  const orchestrator = new AiOrchestrator({ provider });
  const result = await orchestrator.run({
    mission: "规划上线部署",
    useProvider: true
  });

  assert.equal(result.route, "launch");
  assert.equal(result.source, "mock-provider");
  assert.equal(result.result.summary, "provider result");
});

test("AiOrchestrator dispatches routed work to partner team", async () => {
  const orchestrator = new AiOrchestrator({ provider: new LlmProvider() });
  const dispatch = await orchestrator.dispatch({
    mission: "上线前配置域名、HTTPS、GitHub 和部署流水线"
  });

  assert.equal(dispatch.orchestration.route, "launch");
  assert.ok(dispatch.handoff.partners.some((partner) => partner.id === "product_partner"));
  assert.ok(dispatch.handoff.partners.some((partner) => partner.id === "ops_partner"));
  assert.ok(dispatch.handoff.phases.some((phase) => phase.id === "review" && phase.status === "waiting"));
});
