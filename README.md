# 🐋 CodeWhale Desktop

> **Windows 原生 AI 代理桌面工具** — 基于 Electron + DeepSeek，让 AI 直接操控你的电脑

> **Windows Native AI Agent Desktop Tool** — Electron + DeepSeek powered, let AI take control of your PC

[![Version](https://img.shields.io/badge/version-0.1.0-blue)](package.json)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-28-9cf)](package.json)
[![DeepSeek](https://img.shields.io/badge/LLM-DeepSeek-536DFE)](https://deepseek.com)

---

## 📖 中文

### 项目简介

**CodeWhale Desktop** 是一款 Windows 原生的图形化 AI 代理（AI Agent）工具。它通过 [DeepSeek](https://deepseek.com) 大语言模型驱动，具备完整的工具调用能力，能够直接读取/写入文件、执行 Shell/Python/JavaScript 代码、搜索网络等 — 让 AI 真正成为你的桌面助手。

### ✨ 核心特性

| 特性 | 说明 |
|------|------|
| 🖥️ **Windows 原生** | Electron 构建，原生 Windows 窗口体验，系统级菜单 & 快捷键 |
| 🧠 **DeepSeek 驱动** | 默认集成 DeepSeek `deepseek-chat` 模型，亦兼容 OpenAI API |
| 🎛️ **图形化 GUI** | 侧边栏导航：对话 / 文件浏览 / 任务 / 工具 / 设置 |
| 🔧 **9 大内置工具** | 读/写文件、列目录、搜索、Shell 命令、JS/Python 执行、网页抓取、网络搜索 |
| 🔄 **流式对话** | 支持 AI 回复实时流式输出 |
| 🔁 **工具调用循环** | AI 自动调用工具 → 获取结果 → 继续推理，直至任务完成 |
| 🛡️ **权限控制** | Shell、网络、代码执行等危险操作可逐一开关 |
| 📁 **文件浏览器** | 内置文件树浏览 & 文件内容预览 |
| 🎨 **暗色主题** | 现代深色 UI，专注编程场景 |
| ⚙️ **灵活配置** | API Key、模型、温度、Token 上限均可自定义 |

### 🛠️ 内置工具

| 工具 | 图标 | 类型 | 说明 |
|------|------|------|------|
| `read_file` | 📄 | 只读 | 读取文件，支持行范围截断 |
| `write_file` | ✏️ | 写入 | 创建/覆写文件 |
| `list_dir` | 📁 | 只读 | 列出目录内容 |
| `grep_files` | 🔍 | 只读 | 在文件中搜索文本（正则） |
| `exec_shell` | ⚡ | 危险 | 执行 Windows CMD 命令 |
| `js_execution` | 🟨 | 危险 | 执行 JavaScript 代码 |
| `python_execution` | 🐍 | 危险 | 执行 Python 代码 |
| `fetch_url` | 🌐 | 只读 | HTTP/HTTPS GET 请求 |
| `web_search` | 🔎 | 只读 | DuckDuckGo 网络搜索 |

### 🚀 快速开始

#### 前提条件

- **Windows 10/11**
- [Node.js](https://nodejs.org/) ≥ 18
- [DeepSeek API Key](https://platform.deepseek.com/)（或其他 OpenAI 兼容 API）

#### 安装 & 运行

```bash
git clone https://github.com/yourname/codewhale-desktop.git
cd codewhale-desktop

npm install
npm start            # 启动应用
# npm run dev        # 开发模式（自动打开 DevTools）
```

#### 配置

1. 启动 CodeWhale Desktop
2. 点击左侧 **⚙️ 设置**
3. 填入 DeepSeek API Key（默认模型 `deepseek-chat`）
4. 亦可填写自定义 API 地址和模型名
5. 点击 **保存设置**

### 📁 项目结构

```
codewhale-desktop/
├── main.js              # Electron 主进程 — 窗口、IPC、对话循环
├── preload.js           # 安全上下文桥接（contextBridge）
├── verify.js            # 构建校验脚本
├── core/
│   ├── llm.js           # LLM 集成层（OpenAI SDK → DeepSeek）
│   ├── tools.js         # 工具系统 — 9 大工具定义 & 执行器
│   ├── chat.js          # 对话管理 — 历史、系统提示词、工具调度
│   └── config.js        # 配置持久化（JSON）
├── renderer/
│   ├── index.html        # 前端 UI（对话 / 文件 / 任务 / 工具 / 设置）
│   ├── renderer.js       # 前端逻辑
│   └── styles.css        # 样式（暗色主题）
├── scripts/
│   └── build.ps1         # 构建脚本
└── package.json
```

### 🔒 安全说明

- 使用 Electron `contextBridge` 隔离渲染进程与主进程，不暴露 `nodeIntegration`
- Shell 命令执行、代码执行、网络请求默认**关闭**，需在设置中手动开启
- 写入操作会弹出确认对话框
- 请勿在不信任的环境下开启全部权限

---

## 📖 English

### Overview

**CodeWhale Desktop** is a native Windows GUI AI Agent tool powered by [DeepSeek](https://deepseek.com) large language models. It features a full tool-calling system that can read/write files, execute Shell/Python/JavaScript code, and search the web — turning AI into a true desktop assistant.

### ✨ Key Features

| Feature | Description |
|---------|-------------|
| 🖥️ **Windows Native** | Built with Electron, native window experience with system menus & shortcuts |
| 🧠 **DeepSeek Powered** | Default `deepseek-chat` model, OpenAI API compatible |
| 🎛️ **Graphical GUI** | Sidebar navigation: Chat / File Browser / Tasks / Tools / Settings |
| 🔧 **9 Built-in Tools** | Read/write files, list dirs, grep, Shell, JS/Python exec, HTTP fetch, web search |
| 🔄 **Streaming Chat** | Real-time streaming AI responses |
| 🔁 **Tool Call Loop** | AI autonomously calls tools → gets results → continues reasoning until done |
| 🛡️ **Permission Control** | Toggle Shell, Network, Code execution on/off individually |
| 📁 **File Browser** | Built-in directory tree view & file preview |
| 🎨 **Dark Theme** | Modern dark UI optimized for coding |
| ⚙️ **Flexible Config** | API Key, model, temperature, token limit all customizable |

### 🛠️ Built-in Tools

| Tool | Icon | Type | Description |
|------|------|------|-------------|
| `read_file` | 📄 | Read-only | Read file with line range truncation |
| `write_file` | ✏️ | Write | Create/overwrite files |
| `list_dir` | 📁 | Read-only | List directory contents |
| `grep_files` | 🔍 | Read-only | Search text in files (regex) |
| `exec_shell` | ⚡ | Dangerous | Execute Windows CMD commands |
| `js_execution` | 🟨 | Dangerous | Execute JavaScript code |
| `python_execution` | 🐍 | Dangerous | Execute Python code |
| `fetch_url` | 🌐 | Read-only | HTTP/HTTPS GET requests |
| `web_search` | 🔎 | Read-only | DuckDuckGo web search |

### 🚀 Quick Start

#### Prerequisites

- **Windows 10/11**
- [Node.js](https://nodejs.org/) ≥ 18
- [DeepSeek API Key](https://platform.deepseek.com/) (or any OpenAI-compatible API)

#### Install & Run

```bash
git clone https://github.com/yourname/codewhale-desktop.git
cd codewhale-desktop

npm install
npm start            # Launch the app
# npm run dev        # Dev mode (DevTools open by default)
```

#### Configuration

1. Launch CodeWhale Desktop
2. Click **⚙️ Settings** in the sidebar
3. Enter your DeepSeek API Key (default model: `deepseek-chat`)
4. Optionally customize API base URL and model name
5. Click **Save Settings**

### 📁 Project Structure

```
codewhale-desktop/
├── main.js              # Electron main process — window, IPC, chat loop
├── preload.js           # Context bridge (contextBridge)
├── verify.js            # Build verification script
├── core/
│   ├── llm.js           # LLM integration layer (OpenAI SDK → DeepSeek)
│   ├── tools.js         # Tool system — 9 tool definitions & executors
│   ├── chat.js          # Chat manager — history, system prompt, tool orchestration
│   └── config.js        # Config persistence (JSON)
├── renderer/
│   ├── index.html       # Frontend UI (Chat / Files / Tasks / Tools / Settings)
│   ├── renderer.js      # Frontend logic
│   └── styles.css       # Styles (dark theme)
├── scripts/
│   └── build.ps1        # Build script
└── package.json
```

### 🔒 Security

- Uses Electron `contextBridge` to isolate renderer from main process; `nodeIntegration` is **off**
- Shell execution, code execution, and network requests are **disabled by default** — enable manually in Settings
- Write operations trigger a confirmation dialog
- Do NOT enable all permissions in untrusted environments

---

## 📄 License

[MIT](LICENSE) © CodeWhale
