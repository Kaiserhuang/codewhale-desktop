/**
 * CodeWhale Desktop — Preload 脚本
 * 安全地将主进程 API 暴露给渲染进程
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('codewhale', {
  // ======== 工具系统 ========
  getTools: () => ipcRenderer.invoke('get-tools'),
  executeTool: (name, args) => ipcRenderer.invoke('execute-tool', { name, args }),

  // ======== 配置 ========
  getConfig: () => ipcRenderer.invoke('get-config'),
  updateConfig: (config) => ipcRenderer.invoke('update-config', config),
  saveConfig: () => ipcRenderer.invoke('save-config'),

  // ======== 文件系统 ========
  listDirTree: (dirPath) => ipcRenderer.invoke('list-dir-tree', dirPath),
  selectDirectory: () => ipcRenderer.invoke('select-directory'),

  // ======== 对话系统 ========
  chatSend: (text) => ipcRenderer.invoke('chat-send', { text }),
  chatReset: () => ipcRenderer.invoke('chat-reset'),
  llmStatus: () => ipcRenderer.invoke('llm-status'),

  // ======== 对话事件监听 ========
  onChatChunk: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('chat-chunk', handler);
    return () => ipcRenderer.removeListener('chat-chunk', handler);
  },
  onChatError: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('chat-error', handler);
    return () => ipcRenderer.removeListener('chat-error', handler);
  },
  onToolStart: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('chat-tool-start', handler);
    return () => ipcRenderer.removeListener('chat-tool-start', handler);
  },
  onToolResult: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('chat-tool-result', handler);
    return () => ipcRenderer.removeListener('chat-tool-result', handler);
  },
  onToolDone: (callback) => {
    const handler = (_, data) => callback(data);
    ipcRenderer.on('chat-tool-done', handler);
    return () => ipcRenderer.removeListener('chat-tool-done', handler);
  },
  onChatReset: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('chat-reset', handler);
    return () => ipcRenderer.removeListener('chat-reset', handler);
  },

  // ======== 其他 ========
  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  // ======== 菜单事件 ========
  onOpenSettings: (callback) => ipcRenderer.on('open-settings', callback),
  onWorkingDirChanged: (callback) => ipcRenderer.on('working-dir-changed', (_, dir) => callback(dir)),
});
