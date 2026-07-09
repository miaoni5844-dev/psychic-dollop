import { promises as fs } from "node:fs";
import path from "node:path";

function emptyState() {
  return {
    version: 1,
    apps: [],
    runs: [],
    events: [],
    paymentEvents: [],
    users: [],
    sessions: [],
    authEvents: [],
    records: {}
  };
}

export class JsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.pending = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      await fs.access(this.filePath);
    } catch {
      await fs.writeFile(this.filePath, JSON.stringify(emptyState(), null, 2), "utf8");
    }
  }

  async read() {
    await this.init();
    const content = await fs.readFile(this.filePath, "utf8");
    if (!content.trim()) return emptyState();
    return { ...emptyState(), ...JSON.parse(content) };
  }

  async write(state) {
    await this.init();
    await fs.writeFile(this.filePath, JSON.stringify(state, null, 2), "utf8");
  }

  async update(mutator) {
    const operation = this.pending.catch(() => {}).then(async () => {
      const state = await this.read();
      const result = await mutator(state);
      await this.write(state);
      return result;
    });
    this.pending = operation.catch(() => {});
    return operation;
  }
}
