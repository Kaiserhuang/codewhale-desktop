/**
 * CodeWhale Desktop — Electron 主进程
 * Windows 原生桌面应用入口
 */

const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const { ToolRegistry } = require('./core/tools');
const { ConfigStore } = require('./core/config');
const { LLMService } = require('./core/llm');
const { ChatManager } = require('./core/chat');

let mainWindow = null;
let toolRegistry = null;
let configStore = null;
let llmService = null;
let chatManager = null;

// ==================== 窗口创建 ====================

function createWindow() {
  const winConfig = configStore.get('window');

  mainWindow = new BrowserWindow({
    width: winConfig.width,
    height: winConfig.height,
    x: winConfig.x,
    y: winConfig.y,
    minWidth: 900,
    minHeight: 600,
    title: 'CodeWhale Desktop',
    icon: path.join(__dirname, 'renderer', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    backgroundColor: '#1a1a2e',
    show: false,
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', () => {
    const bounds = mainWindow.getBounds();
    configStore.set('window', { width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y });
  });

  mainWindow.on('closed', () => { mainWindow = null; });

  // 构建菜单
  const menu = Menu.buildFromTemplate(createMenuTemplate());
  Menu.setApplicationMenu(menu);
}

function createMenuTemplate() {
  return [
    {
      label: '文件',
      submenu: [
        { label: '切换工作目录', click: () => selectWorkingDir() },
        { type: 'separator' },
        { label: '设置', accelerator: 'Ctrl+,', click: () => mainWindow?.webContents.send('open-settings') },
        { type: 'separator' },
        { label: '退出', accelerator: 'Alt+F4', click: () => app.quit() },
      ],
    },
    {
      label: '对话',
      submenu: [
        { label: '新对话', accelerator: 'Ctrl+N', click: () => resetChat() },
        { type: 'separator' },
        { label: 'LLM 状态', click: () => showLLMStatus() },
      ],
    },
    {
      label: '工具',
      submenu: [
        { label: '打开开发者工具', accelerator: 'F12', click: () => mainWindow?.webContents.toggleDevTools() },
        { label: '刷新', accelerator: 'Ctrl+R', click: () => mainWindow?.webContents.reload() },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '关于 CodeWhale', click: () => dialog.showMessageBox(mainWindow, {
          title: '关于 CodeWhale Desktop',
          message: 'CodeWhale Desktop v0.1.0',
          detail: 'Windows 原生 AI 代理桌面工具\n基于 Electron 构建',
        })},
      ],
    },
  ];
}

// ==================== 对话功能 ====================

function resetChat() {
  if (chatManager) {
    chatManager.reset();
    mainWindow?.webContents.send('chat-reset');
  }
}

function showLLMStatus() {
  const ready = llmService?.isReady();
  const config = configStore.get('llm');
  dialog.showMessageBox(mainWindow, {
    type: ready ? 'info' : 'warning',
    title: 'LLM 状态',
    message: ready ? 'LLM 已就绪' : 'LLM 未配置',
    detail: ready
      ? `模型: ${config?.model || 'deepseek-chat'}\nAPI: ${config?.baseUrl || 'https://api.deepseek.com'}`
      : '请在「设置」面板中填写 API Key 和模型信息。',
  });
}

/**
 * 运行一次完整的 AI 对话循环（含工具调用）
 * 通过 webContents.send 向渲染进程推送流式事件
 */
async function runChatLoop(userText) {
  if (!llmService?.isReady()) {
    mainWindow?.webContents.send('chat-error', { error: 'LLM 未配置，请在设置中填写 API Key' });
    return;
  }

  chatManager.addUserMessage(userText);

  let maxIterations = 10; // 防止无限工具调用循环

  while (maxIterations-- > 0) {
    // AI 思考并回复
    let fullContent = '';
    try {
      await llmService.sendMessageStream(chatManager.getMessages(), {
        onChunk: (delta, full) => {
          fullContent = full;
          mainWindow?.webContents.send('chat-chunk', { delta, content: full, done: false });
        },
      });
    } catch (err) {
      mainWindow?.webContents.send('chat-error', { error: err.message });
      return;
    }

    chatManager.addAssistantMessage(fullContent);

    // 检查是否有工具调用
    const toolCall = chatManager.parseToolCall(fullContent);
    if (!toolCall) {
      // 纯文本回复，结束
      mainWindow?.webContents.send('chat-chunk', { delta: '', content: fullContent, done: true });
      return;
    }

    // 有工具调用 — 通知渲染进程
    mainWindow?.webContents.send('chat-tool-start', { tool: toolCall.tool, args: toolCall.args });

    // 执行工具
    const result = await chatManager.executeToolCall(toolCall);

    // 通知工具结果
    mainWindow?.webContents.send('chat-tool-result', {
      tool: toolCall.tool,
      success: result.success,
      data: result.success ? result.data : result.error,
      duration: result.duration,
    });

    // 将工具结果加入对话历史
    chatManager.addToolResult(toolCall.tool, result.success ? result.data : { error: result.error });

    // 通知渲染进程：工具循环结束，开始下一轮 AI 回复
    mainWindow?.webContents.send('chat-tool-done', { tool: toolCall.tool });
  }

  // 超过最大迭代次数
  mainWindow?.webContents.send('chat-chunk', {
    delta: '',
    content: '已达到最大工具调用次数限制，请简化指令或重试。',
    done: true,
  });
}

// ==================== IPC 处理 ====================

function setupIPC() {
  // 获取工具定义列表
  ipcMain.handle('get-tools', () => {
    return toolRegistry.getDefinitions();
  });

  // 执行工具
  ipcMain.handle('execute-tool', async (event, { name, args }) => {
    // 检查权限
    if (!toolRegistry.checkPermission(name)) {
      const def = toolRegistry.getDefinitions().find(d => d.name === name);
      return {
        success: false,
        error: `工具 "${name}" 被禁用。请在设置中开启对应权限。`,
        permissionDenied: true,
        toolName: name,
      };
    }

    // 检查是否需要用户确认
    const def = toolRegistry.getDefinitions().find(d => d.name === name);
    if (def && !def.readOnly) {
      const confirmed = await confirmToolCall(name, args);
      if (!confirmed) {
        return { success: false, error: '用户取消', cancelled: true };
      }
    }

    return toolRegistry.execute(name, args);
  });

  // 获取配置
  ipcMain.handle('get-config', () => {
    return configStore.get();
  });

  // 更新配置
  ipcMain.handle('update-config', (event, config) => {
    configStore.update(config);
    // 同步工具权限
    if (config.permissions) {
      toolRegistry.permissions = { ...toolRegistry.permissions, ...config.permissions };
    }
    // 同步 LLM 配置
    if (config.llm && llmService) {
      llmService.updateConfig(config.llm);
    }
    return { success: true };
  });

  // 保存配置
  ipcMain.handle('save-config', () => {
    configStore.save();
    return { success: true };
  });

  // 读取文件（文件浏览器用）
  ipcMain.handle('list-dir-tree', async (event, dirPath) => {
    try {
      const absPath = path.resolve(dirPath);
      if (!fs.existsSync(absPath)) return { error: '目录不存在' };
      const entries = fs.readdirSync(absPath, { withFileTypes: true });
      const list = entries
        .filter(e => !e.name.startsWith('.'))
        .map(e => ({
          name: e.name,
          type: e.isDirectory() ? 'dir' : 'file',
          size: e.isFile() ? fs.statSync(path.join(absPath, e.name)).size : undefined,
        }))
        .sort((a, b) => {
          if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
      return { path: absPath, entries: list };
    } catch (e) {
      return { error: e.message };
    }
  });

  // 选择工作目录
  ipcMain.handle('select-directory', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      defaultPath: configStore.get('workingDir'),
    });
    if (!result.canceled && result.filePaths.length > 0) {
      configStore.set('workingDir', result.filePaths[0]);
      return result.filePaths[0];
    }
    return null;
  });

  // 打开外部链接
  ipcMain.handle('open-external', (event, url) => {
    shell.openExternal(url);
  });

  // ========== 对话 IPC ==========

  // 发送消息（触发 AI 对话循环）
  ipcMain.handle('chat-send', async (event, { text }) => {
    if (!text || !text.trim()) return { success: false, error: '消息不能为空' };
    // 异步启动对话循环（结果通过事件推送）
    runChatLoop(text.trim()).catch(err => {
      mainWindow?.webContents.send('chat-error', { error: err.message });
    });
    return { success: true };
  });

  // 重置对话
  ipcMain.handle('chat-reset', () => {
    resetChat();
    return { success: true };
  });

  // LLM 状态检查
  ipcMain.handle('llm-status', () => {
    return {
      ready: llmService?.isReady() || false,
      config: {
        model: configStore.get('llm')?.model || 'deepseek-chat',
        baseUrl: configStore.get('llm')?.baseUrl || 'https://api.deepseek.com',
        hasApiKey: !!(configStore.get('llm')?.apiKey),
      },
    };
  });

  // 确认对话框
  async function confirmToolCall(name, args) {
    const def = toolRegistry.getDefinitions().find(d => d.name === name);
    const argsStr = Object.entries(args)
      .map(([k, v]) => `${k}: ${typeof v === 'string' && v.length > 100 ? v.slice(0, 100) + '...' : JSON.stringify(v)}`)
      .join('\n');

    const result = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['取消', '允许执行'],
      defaultId: 0,
      cancelId: 0,
      title: `确认工具调用: ${name}`,
      message: `是否允许执行 "${name}"？`,
      detail: `工具: ${def?.icon || ''} ${name}\n${def?.description || ''}\n\n参数:\n${argsStr}`,
    });
    return result.response === 1;
  }
}

async function selectWorkingDir() {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    defaultPath: configStore.get('workingDir'),
  });
  if (!result.canceled && result.filePaths.length > 0) {
    configStore.set('workingDir', result.filePaths[0]);
    mainWindow?.webContents.send('working-dir-changed', result.filePaths[0]);
  }
}

// ==================== 应用生命周期 ====================

app.whenReady().then(() => {
  configStore = new ConfigStore();
  toolRegistry = new ToolRegistry();

  // 同步权限
  const perms = configStore.get('permissions');
  toolRegistry.permissions = { ...toolRegistry.permissions, ...perms };

  // 初始化 LLM 服务和对话管理器
  llmService = new LLMService(configStore.get('llm'));
  chatManager = new ChatManager(toolRegistry);

  setupIPC();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
