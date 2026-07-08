export class LlmProvider {
  constructor({ apiKey, baseUrl, model, provider = "openai-compatible", timeoutMs = 30000 } = {}) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
    this.model = model;
    this.provider = provider;
    this.timeoutMs = timeoutMs;
  }

  get configured() {
    return Boolean(this.apiKey && this.baseUrl && this.model);
  }

  describe() {
    return {
      provider: this.provider,
      model: this.model || "not-configured",
      baseUrl: this.baseUrl || "not-configured",
      configured: this.configured
    };
  }

  async complete({ system, prompt, temperature = 0.2, responseFormat = "json_object" }) {
    if (!this.configured) {
      throw new Error("LLM provider is not configured.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(this.resolveChatUrl(), {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: this.model,
          temperature,
          response_format: responseFormat ? { type: responseFormat } : undefined,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt }
          ]
        }),
        signal: controller.signal
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error?.message || `LLM request failed with status ${response.status}.`);
      }

      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("LLM response did not include message content.");
      }
      return content;
    } finally {
      clearTimeout(timeout);
    }
  }

  resolveChatUrl() {
    const base = this.baseUrl.replace(/\/+$/, "");
    if (base.endsWith("/chat/completions")) return base;
    if (base.endsWith("/v1")) return `${base}/chat/completions`;
    return `${base}/v1/chat/completions`;
  }
}

export function createProviderFromEnv(env = process.env) {
  return new LlmProvider({
    provider: env.LLM_PROVIDER || "openai-compatible",
    apiKey: env.LLM_API_KEY || env.OPENAI_API_KEY,
    baseUrl: env.LLM_BASE_URL || env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    model: env.LLM_MODEL || env.OPENAI_MODEL || "gpt-4.1-mini"
  });
}
