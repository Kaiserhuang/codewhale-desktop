/**
 * CodeWhale Desktop — 配置管理
 */

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULT_CONFIG = {
  llm: {
    provider: 'deepseek',
    apiKey: '',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    maxTokens: 4096,
    temperature: 0.7,
  },
  workingDir: process.env.USERPROFILE || 'C:\\',
  permissions: {
    shell: false,
    network: false,
    code: false,
    fileWrite: true,
  },
  subAgent: {
    maxConcurrent: 10,
    defaultTimeoutMs: 60000,
  },
  ui: {
    theme: 'dark',
    fontSize: 14,
    sidebarWidth: 260,
  },
  window: {
    width: 1200,
    height: 800,
    x: undefined,
    y: undefined,
  },
};

class ConfigStore {
  constructor() {
    this.configPath = path.join(app.getPath('userData'), 'config.json');
    this.config = this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.configPath)) {
        const data = fs.readFileSync(this.configPath, 'utf-8');
        const saved = JSON.parse(data);
        return { ...DEFAULT_CONFIG, ...saved, permissions: { ...DEFAULT_CONFIG.permissions, ...saved.permissions } };
      }
    } catch (e) {
      console.error('Config load error:', e);
    }
    return { ...DEFAULT_CONFIG };
  }

  save() {
    try {
      const dir = path.dirname(this.configPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch (e) {
      console.error('Config save error:', e);
    }
  }

  get(key) {
    return key ? this.config[key] : this.config;
  }

  set(key, value) {
    this.config[key] = value;
    this.save();
  }

  update(partial) {
    Object.assign(this.config, partial);
    this.save();
  }

  getPath() { return this.configPath; }
}

module.exports = { ConfigStore };
