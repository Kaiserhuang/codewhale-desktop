/**
 * CodeWhale Desktop — 渲染进程逻辑
 * 负责 UI 交互、AI 对话、面板切换
 */

// ==================== 状态 ====================
let state = {
  tools: [],
  config: null,
  currentDir: '',
  messages: [],
  isProcessing: false,
  isStreaming: false,
  currentAssistantEl: null,
};

// ==================== DOM 引用 ====================
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);

const chatMessages = $('chat-messages');
const chatInput = $('chat-input');
const btnSend = $('btn-send');
const inputStatus = $('input-status');
const statusText = $('status-text');
const statusDot = $('status-dot');

// ==================== 初始化 ====================
async function init() {
  // 加载配置
  state.config = await window.codewhale.getConfig();
  state.currentDir = state.config.workingDir;

  // 加载工具列表
  state.tools = await window.codewhale.getTools();

  // 注册事件监听
  registerChatEvents();

  // 初始化所有面板
  initSidebar();
  initChat();
  initFileBrowser();
  initToolsPanel();
  initSettings();
  initTasksPanel();

  // 菜单事件
  window.codewhale.onOpenSettings(() => switchPanel('settings'));
  window.codewhale.onWorkingDirChanged((dir) => {
    state.currentDir = dir;
    updateSettingsWorkdir(dir);
    if ($('panel-files').classList.contains('active')) {
      loadFileList(dir);
    }
  });

  // 自动加载文件列表
  loadFileList(state.currentDir);
}

// ==================== AI 对话事件监听 ====================

function registerChatEvents() {
  // AI 回复流式增量
  window.codewhale.onChatChunk((data) => {
    if (data.done) {
      finalizeAssistantMessage(data.content);
    } else {
      updateAssistantMessage(data.content);
    }
  });

  // 错误
  window.codewhale.onChatError((data) => {
    state.isStreaming = false;
    state.isProcessing = false;
    setStatus('错误', 'error');
    addMessage('system', `❌ ${data.error}`);
  });

  // 工具调用开始
  window.codewhale.onToolStart((data) => {
    addToolCallCard(data.tool, data.args, 'running');
  });

  // 工具调用结果
  window.codewhale.onToolResult((data) => {
    updateToolCallCard(data.tool, data.success, data.data, data.duration);
  });

  // 工具调用完成（开始新一轮 AI 回复）
  window.codewhale.onToolDone(() => {
    // 准备新的 AI 回复气泡
    createAssistantMessage();
  });

  // 对话重置
  window.codewhale.onChatReset(() => {
    state.messages = [];
    state.isProcessing = false;
    state.isStreaming = false;
    // 移除所有消息，显示欢迎页
    const msgs = chatMessages.querySelectorAll('.message');
    msgs.forEach(m => m.remove());
    showWelcome();
    setStatus('就绪');
  });
}

// ==================== 侧边栏导航 ====================

function initSidebar() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const panel = item.dataset.panel;
      switchPanel(panel);
    });
  });
}

function switchPanel(panelId) {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelector(`.nav-item[data-panel="${panelId}"]`)?.classList.add('active');
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const panel = $(`panel-${panelId}`);
  if (panel) panel.classList.add('active');
}

// ==================== 欢迎界面 ====================

function showWelcome() {
  const existing = document.querySelector('.welcome');
  if (existing) return;

  const welcome = document.createElement('div');
  welcome.className = 'welcome';
  welcome.innerHTML = `
    <div class="welcome-icon">🐋</div>
    <h2>CodeWhale Desktop</h2>
    <p>Windows 原生 AI 代理工具 — 已连接 LLM</p>
    <div class="welcome-hints">
      <div class="hint" onclick="sendQuickPrompt('帮我列出当前工作目录的文件')">
        <span class="hint-icon">📁</span>
        <span>列出目录文件</span>
      </div>
      <div class="hint" onclick="sendQuickPrompt('搜索当前目录中包含 import 的文件')">
        <span class="hint-icon">🔍</span>
        <span>搜索文件内容</span>
      </div>
      <div class="hint" onclick="sendQuickPrompt('创建一个 hello.txt 文件')">
        <span class="hint-icon">✏️</span>
        <span>创建文件</span>
      </div>
      <div class="hint" onclick="sendQuickPrompt('查看可用的工具有哪些')">
        <span class="hint-icon">🔧</span>
        <span>查看工具</span>
      </div>
    </div>
  `;
  chatMessages.appendChild(welcome);
}

// ==================== 对话系统 ====================

function initChat() {
  btnSend.addEventListener('click', sendMessage);
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
    setTimeout(() => {
      chatInput.style.height = 'auto';
      chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
    }, 0);
  });

  // 检查 LLM 状态
  checkLLMStatus();
}

async function checkLLMStatus() {
  try {
    const status = await window.codewhale.llmStatus();
    if (!status.ready) {
      addMessage('system', [
        '⚠️ **LLM 未配置**',
        '',
        '请前往「设置」面板填写以下信息：',
        `- **API Key**: 你的 DeepSeek / ZHIPU API 密钥`,
        `- **API 地址**: 如 https://api.deepseek.com`,
        `- **模型**: 如 deepseek-chat`,
        '',
        '填写后点击「保存设置」即可开始对话。',
      ].join('\n'));
    } else {
      addMessage('system', `✅ LLM 就绪 — 模型: ${status.config.model}`);
    }
  } catch {
    // LLM 状态获取失败，忽略
  }
}

async function sendMessage() {
  const text = chatInput.value.trim();
  if (!text || state.isProcessing) return;

  chatInput.value = '';
  chatInput.style.height = 'auto';

  // 显示用户消息
  addMessage('user', text);

  // 设置状态
  state.isProcessing = true;
  state.isStreaming = true;
  setStatus('AI 思考中...', 'busy');

  // 准备 AI 回复气泡
  createAssistantMessage();

  // 直接调用工具名（快捷方式）
  const toolMatch = text.match(/^(\w+)\s+(.+)/);
  if (toolMatch) {
    const toolName = toolMatch[1];
    const knownTool = state.tools.find(t => t.name === toolName);
    if (knownTool) {
      const args = parseArgs(toolMatch[2]);
      // 直接执行工具并显示结果
      const result = await window.codewhale.executeTool(toolName, args);
      state.isProcessing = false;
      state.isStreaming = false;
      if (result.success) {
        const dataStr = typeof result.data === 'object' ? JSON.stringify(result.data, null, 2) : String(result.data);
        addToolResult(toolName, true, dataStr, result.duration);
        setStatus('就绪');
      } else {
        addToolResult(toolName, false, result.error || '执行失败');
        setStatus('失败', 'error');
      }
      return;
    }
  }

  // AI 对话
  try {
    await window.codewhale.chatSend(text);
  } catch (err) {
    state.isProcessing = false;
    state.isStreaming = false;
    setStatus('错误', 'error');
    addMessage('system', `❌ ${err.message}`);
  }
}

// 解析工具参数
function parseArgs(argStr) {
  const args = {};
  const pairs = argStr.match(/(\w+)=(?:"([^"]*)"|(\S+))/g);
  if (pairs) {
    pairs.forEach(p => {
      const m = p.match(/(\w+)=(?:"([^"]*)"|(\S+))/);
      if (m) args[m[1]] = m[2] || m[3];
    });
  }
  return args;
}

// ==================== AI 消息管理 ====================

function createAssistantMessage() {
  removeWelcome();
  state.currentAssistantEl = null;

  const div = document.createElement('div');
  div.className = 'message system';

  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = '🐋';

  const body = document.createElement('div');
  body.className = 'message-body';
  body.innerHTML = '<span class="thinking-dots">思考中<span>.</span><span>.</span><span>.</span></span>';

  div.appendChild(avatar);
  div.appendChild(body);
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  state.currentAssistantEl = body;
}

function updateAssistantMessage(content) {
  if (!state.currentAssistantEl) return;
  // 简单转义 HTML，但保留换行
  const escaped = escapeHtml(content);
  state.currentAssistantEl.innerHTML = escaped.replace(/\n/g, '<br>');
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function finalizeAssistantMessage(content) {
  state.isStreaming = false;
  state.isProcessing = false;
  setStatus('就绪');

  if (!state.currentAssistantEl) return;

  // 渲染 Markdown（使用 marked）
  try {
    const html = marked.parse(content);
    state.currentAssistantEl.innerHTML = html;
    // 为代码块添加复制按钮
    state.currentAssistantEl.querySelectorAll('pre code').forEach(block => {
      const pre = block.parentElement;
      const copyBtn = document.createElement('button');
      copyBtn.className = 'code-copy-btn';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(block.textContent);
        copyBtn.textContent = '已复制';
        setTimeout(() => { copyBtn.textContent = '复制'; }, 2000);
      });
      // 让 pre 成为相对定位的容器
      if (getComputedStyle(pre).position === 'static') {
        pre.style.position = 'relative';
      }
      pre.appendChild(copyBtn);
    });
  } catch {
    // marked 不可用时降级
    const escaped = escapeHtml(content);
    state.currentAssistantEl.innerHTML = escaped.replace(/\n/g, '<br>');
  }

  state.currentAssistantEl = null;
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// ==================== 工具调用卡片 ====================

function addToolCallCard(toolName, args, status) {
  removeWelcome();

  const div = document.createElement('div');
  div.className = 'message system';

  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = '🔧';

  const body = document.createElement('div');
  body.className = 'message-body';
  body.style.padding = '0';

  const def = state.tools.find(t => t.name === toolName);
  const icon = def ? def.icon : '🔧';

  const card = document.createElement('div');
  card.className = 'tool-result-card';
  card.dataset.tool = toolName;

  const argsStr = Object.entries(args || {})
    .map(([k, v]) => `${k}: ${v}`)
    .join(' | ');

  card.innerHTML = `
    <div class="tool-result-header running">
      ${icon} ${toolName} <span class="tool-status">⏳ 执行中...</span>
    </div>
    <div class="tool-result-body">${escapeHtml(argsStr) || '无参数'}</div>
  `;

  body.appendChild(card);
  div.appendChild(avatar);
  div.appendChild(body);
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function updateToolCallCard(toolName, success, data, duration) {
  const cards = chatMessages.querySelectorAll('.tool-result-card');
  const card = Array.from(cards).find(c => c.dataset.tool === toolName);
  if (!card) return;

  const header = card.querySelector('.tool-result-header');
  const body = card.querySelector('.tool-result-body');

  if (success) {
    header.className = 'tool-result-header success';
    header.innerHTML = `${card.querySelector('.tool-result-header').innerHTML.split('<span')[0]}${toolName} ✓ ${duration || ''}ms`;
    const dataStr = typeof data === 'object' ? JSON.stringify(data, null, 2) : String(data);
    body.textContent = dataStr.slice(0, 2000);
  } else {
    header.className = 'tool-result-header error';
    header.innerHTML = `${card.querySelector('.tool-result-header').innerHTML.split('<span')[0]}${toolName} ✗`;
    body.textContent = `错误: ${data || '执行失败'}`;
    body.style.color = 'var(--danger)';
  }
}

// ==================== 消息渲染 ====================

function addMessage(role, content) {
  removeWelcome();

  const div = document.createElement('div');
  div.className = `message ${role}`;

  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = role === 'user' ? '👤' : '🐋';

  const body = document.createElement('div');
  body.className = 'message-body';

  if (role === 'user') {
    body.textContent = content;
  } else {
    try {
      body.innerHTML = marked.parse(content);
    } catch {
      body.textContent = content;
    }
  }

  div.appendChild(avatar);
  div.appendChild(body);
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addToolResult(name, success, data, duration) {
  removeWelcome();

  const div = document.createElement('div');
  div.className = 'message system';

  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = '🔧';

  const body = document.createElement('div');
  body.className = 'message-body';
  body.style.padding = '0';

  const def = state.tools.find(t => t.name === name);
  const icon = def ? def.icon : '🔧';

  const card = document.createElement('div');
  card.className = 'tool-result-card';

  const header = document.createElement('div');
  header.className = `tool-result-header ${success ? 'success' : 'error'}`;
  header.innerHTML = `${icon} ${name} ${success ? `✓ ${duration || ''}ms` : '✗'}`;

  const bodyContent = document.createElement('div');
  bodyContent.className = 'tool-result-body';
  const dataStr = typeof data === 'object' ? JSON.stringify(data, null, 2) : String(data);
  bodyContent.textContent = dataStr;

  card.appendChild(header);
  card.appendChild(bodyContent);
  body.appendChild(card);
  div.appendChild(avatar);
  div.appendChild(body);
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeWelcome() {
  const welcome = document.querySelector('.welcome');
  if (welcome) welcome.remove();
}

// 快速提示
function sendQuickPrompt(text) {
  chatInput.value = text;
  sendMessage();
}

// ==================== 文件浏览器 ====================

function initFileBrowser() {
  $('btn-change-dir').addEventListener('click', async () => {
    const dir = await window.codewhale.selectDirectory();
    if (dir) {
      state.currentDir = dir;
      loadFileList(dir);
      $('current-dir-path').textContent = dir;
    }
  });

  $('btn-refresh-files').addEventListener('click', () => {
    loadFileList(state.currentDir);
  });

  $('btn-close-preview').addEventListener('click', () => {
    $('file-preview').classList.remove('open');
  });
}

async function loadFileList(dirPath) {
  const list = $('file-list');
  list.innerHTML = '<div class="loading">加载中...</div>';
  $('current-dir-path').textContent = dirPath;

  const result = await window.codewhale.listDirTree(dirPath);
  if (result.error) {
    list.innerHTML = `<div class="empty-state">${result.error}</div>`;
    return;
  }

  if (result.entries.length === 0) {
    list.innerHTML = '<div class="empty-state">空目录</div>';
    return;
  }

  list.innerHTML = '';

  // 父目录导航
  const parentItem = document.createElement('div');
  parentItem.className = 'file-item';
  parentItem.innerHTML = '<span class="file-icon">📂</span><span class="file-name">..</span>';
  parentItem.addEventListener('click', () => {
    const parent = dirPath.split('\\').slice(0, -1).join('\\') || dirPath;
    loadFileList(parent);
  });
  list.appendChild(parentItem);

  result.entries.forEach(entry => {
    const item = document.createElement('div');
    item.className = 'file-item';
    const icon = entry.type === 'dir' ? '📁' : '📄';
    const sizeStr = entry.size ? `(${(entry.size / 1024).toFixed(1)} KB)` : '';

    item.innerHTML = `<span class="file-icon">${icon}</span><span class="file-name">${entry.name}</span><span class="file-size">${sizeStr}</span>`;

    if (entry.type === 'dir') {
      item.addEventListener('click', () => {
        loadFileList(`${dirPath}\\${entry.name}`.replace(/\\\\/g, '\\'));
      });
    } else {
      item.addEventListener('click', async () => {
        const filePath = `${dirPath}\\${entry.name}`.replace(/\\\\/g, '\\');
        const result = await window.codewhale.executeTool('read_file', { path: filePath, max_lines: 200 });
        if (result.success) {
          $('preview-filename').textContent = entry.name;
          $('preview-content').textContent = result.data.content;
          $('file-preview').classList.add('open');
        }
      });
    }

    list.appendChild(item);
  });
}

// ==================== 工具面板 ====================

function initToolsPanel() {
  const grid = $('tools-grid');
  grid.innerHTML = '';

  state.tools.forEach(tool => {
    const card = document.createElement('div');
    card.className = 'tool-card';

    const badge = tool.readOnly ? '<span class="tool-badge readonly">只读</span>' :
                  tool.danger ? '<span class="tool-badge danger">危险</span>' :
                  '<span class="tool-badge" style="background:rgba(76,175,125,0.15);color:var(--success)">安全</span>';

    const params = (tool.params || []).map(p =>
      `<span class="tool-param-tag">${p.label}${p.required ? '*' : ''}</span>`
    ).join('');

    card.innerHTML = `
      <div class="tool-card-header">
        <span class="tool-icon">${tool.icon}</span>
        <span class="tool-name">${tool.name}</span>
        ${badge}
      </div>
      <div class="tool-card-desc">${tool.description}</div>
      <div class="tool-card-params">${params}</div>
    `;

    card.addEventListener('click', () => {
      chatInput.value = `${tool.name} `;
      switchPanel('chat');
      chatInput.focus();
    });

    grid.appendChild(card);
  });
}

// ==================== 设置面板 ====================

function initSettings() {
  const config = state.config;

  if (config.llm) {
    $('setting-apikey').value = config.llm.apiKey || '';
    $('setting-baseurl').value = config.llm.baseUrl || '';
    $('setting-model').value = config.llm.model || '';
    $('setting-maxtokens').value = config.llm.maxTokens || 4096;
    $('setting-temperature').value = config.llm.temperature || 0.7;
  }

  if (config.permissions) {
    $('perm-filewrite').checked = config.permissions.fileWrite !== false;
    $('perm-shell').checked = config.permissions.shell === true;
    $('perm-network').checked = config.permissions.network === true;
    $('perm-code').checked = config.permissions.code === true;
  }

  updateSettingsWorkdir(config.workingDir);

  $('btn-select-workdir').addEventListener('click', async () => {
    const dir = await window.codewhale.selectDirectory();
    if (dir) {
      state.currentDir = dir;
      updateSettingsWorkdir(dir);
    }
  });

  $('btn-save-settings').addEventListener('click', async () => {
    const newConfig = {
      llm: {
        apiKey: $('setting-apikey').value,
        baseUrl: $('setting-baseurl').value,
        model: $('setting-model').value,
        maxTokens: parseInt($('setting-maxtokens').value) || 4096,
        temperature: parseFloat($('setting-temperature').value) || 0.7,
      },
      permissions: {
        fileWrite: $('perm-filewrite').checked,
        shell: $('perm-shell').checked,
        network: $('perm-network').checked,
        code: $('perm-code').checked,
      },
      workingDir: state.currentDir,
    };

    await window.codewhale.updateConfig(newConfig);
    state.config = newConfig;

    const btn = $('btn-save-settings');
    btn.textContent = '✓ 已保存';
    setTimeout(() => { btn.textContent = '保存设置'; }, 2000);
  });

  window.codewhale.onOpenSettings(() => {
    switchPanel('settings');
  });
}

function updateSettingsWorkdir(dir) {
  $('setting-workdir').value = dir;
}

// ==================== 任务面板 ====================

function initTasksPanel() {
  $('task-list').innerHTML = '<div class="empty-state">任务功能即将上线</div>';
}

// ==================== 工具函数 ====================

function setStatus(text, type = '') {
  statusText.textContent = text;
  statusDot.className = 'status-dot' + (type ? ' ' + type : '');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ==================== 启动 ====================
document.addEventListener('DOMContentLoaded', init);
