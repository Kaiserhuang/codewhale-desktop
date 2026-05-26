/**
 * CodeWhale Desktop — 工具系统
 * 在主进程中运行的各类工具
 */

const fs = require('fs');
const fse = require('fs-extra');
const path = require('path');
const { execSync } = require('child_process');

// ==================== 工具定义 ====================

const TOOL_DEFINITIONS = [
  {
    name: 'read_file',
    description: '读取文件内容，支持行范围截断',
    icon: '📄',
    readOnly: true,
    params: [
      { key: 'path', label: '文件路径', type: 'string', required: true },
      { key: 'start_line', label: '起始行', type: 'number', default: 1 },
      { key: 'max_lines', label: '最大行数', type: 'number', default: 200 },
    ],
  },
  {
    name: 'write_file',
    description: '写入/创建文件',
    icon: '✏️',
    readOnly: false,
    params: [
      { key: 'path', label: '文件路径', type: 'string', required: true },
      { key: 'content', label: '内容', type: 'text', required: true },
    ],
  },
  {
    name: 'list_dir',
    description: '列出目录内容',
    icon: '📁',
    readOnly: true,
    params: [
      { key: 'path', label: '目录路径', type: 'string' },
    ],
  },
  {
    name: 'grep_files',
    description: '在文件中搜索文本',
    icon: '🔍',
    readOnly: true,
    params: [
      { key: 'pattern', label: '搜索模式', type: 'string', required: true },
      { key: 'path', label: '搜索路径', type: 'string' },
      { key: 'max_results', label: '最大结果', type: 'number', default: 50 },
    ],
  },
  {
    name: 'exec_shell',
    description: '执行 Shell 命令（Windows cmd）',
    icon: '⚡',
    readOnly: false,
    danger: true,
    params: [
      { key: 'command', label: '命令', type: 'string', required: true },
      { key: 'timeout_ms', label: '超时(ms)', type: 'number', default: 30000 },
    ],
  },
  {
    name: 'js_execution',
    description: '执行 JavaScript 代码',
    icon: '🟨',
    readOnly: false,
    danger: true,
    params: [
      { key: 'code', label: 'JS 代码', type: 'text', required: true },
    ],
  },
  {
    name: 'python_execution',
    description: '执行 Python 代码',
    icon: '🐍',
    readOnly: false,
    danger: true,
    params: [
      { key: 'code', label: 'Python 代码', type: 'text', required: true },
    ],
  },
  {
    name: 'fetch_url',
    description: '获取 URL 内容',
    icon: '🌐',
    readOnly: true,
    params: [
      { key: 'url', label: 'URL', type: 'string', required: true },
      { key: 'timeout_ms', label: '超时(ms)', type: 'number', default: 15000 },
    ],
  },
  {
    name: 'web_search',
    description: 'DuckDuckGo 网络搜索',
    icon: '🔎',
    readOnly: true,
    params: [
      { key: 'query', label: '搜索词', type: 'string', required: true },
      { key: 'max_results', label: '结果数', type: 'number', default: 5 },
    ],
  },
];

// ==================== 工具执行器 ====================

class FileTools {
  readFile(filePath, startLine = 1, maxLines = 200) {
    if (!fs.existsSync(filePath)) throw new Error(`文件不存在: ${filePath}`);
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    const total = lines.length;
    const start = Math.max(0, startLine - 1);
    const end = Math.min(total, start + maxLines);
    return {
      path: filePath,
      content: lines.slice(start, end).join('\n'),
      totalLines: total,
      startLine, endLine: end,
      truncated: end < total,
      size: fs.statSync(filePath).size,
    };
  }

  writeFile(filePath, content) {
    fse.ensureDirSync(path.dirname(filePath));
    fs.writeFileSync(filePath, content, 'utf-8');
    return { path: filePath, size: Buffer.byteLength(content, 'utf-8') };
  }

  listDir(dirPath) {
    if (!fs.existsSync(dirPath)) throw new Error(`目录不存在: ${dirPath}`);
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return {
      path: dirPath,
      entries: entries.map(e => ({
        name: e.name,
        type: e.isDirectory() ? 'dir' : 'file',
        size: e.isFile() ? fs.statSync(path.join(dirPath, e.name)).size : undefined,
      })),
    };
  }

  grepFiles(pattern, searchPath, maxResults = 50) {
    const regex = new RegExp(pattern, 'i');
    const results = [];
    function walk(dir) {
      if (results.length >= maxResults) return;
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const e of entries) {
          if (results.length >= maxResults) break;
          const full = path.join(dir, e.name);
          if (e.isDirectory() && !e.name.startsWith('.')) walk(full);
          else if (e.isFile()) {
            try {
              const content = fs.readFileSync(full, 'utf-8');
              content.split('\n').forEach((line, i) => {
                if (regex.test(line) && results.length < maxResults) {
                  results.push({ file: full, line: i + 1, content: line.trim() });
                }
              });
            } catch { /* skip */ }
          }
        }
      } catch { /* skip */ }
    }
    walk(searchPath);
    return { pattern, results, total: results.length };
  }
}

class ShellTools {
  execCommand(command, timeout = 30000) {
    const output = execSync(command, {
      timeout,
      encoding: 'utf-8',
      shell: 'cmd.exe',
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
    });
    return { command, exitCode: 0, stdout: output, stderr: '' };
  }
}

class CodeTools {
  execJs(code) {
    const tmpFile = path.join(process.cwd(), `_cw_tmp_${Date.now()}.js`);
    try {
      fs.writeFileSync(tmpFile, code, 'utf-8');
      const output = execSync(`node "${tmpFile}"`, { encoding: 'utf-8', timeout: 15000, windowsHide: true });
      return { stdout: output, stderr: '' };
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  }

  execPython(code) {
    const tmpFile = path.join(process.cwd(), `_cw_tmp_${Date.now()}.py`);
    try {
      fs.writeFileSync(tmpFile, code, 'utf-8');
      const output = execSync(`python "${tmpFile}"`, { encoding: 'utf-8', timeout: 15000, windowsHide: true });
      return { stdout: output, stderr: '' };
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  }
}

class WebTools {
  fetchUrl(targetUrl, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const mod = targetUrl.startsWith('https') ? require('https') : require('http');
      const req = mod.get(targetUrl, { timeout, headers: { 'User-Agent': 'CodeWhale-Desktop/0.1' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return this.fetchUrl(res.headers.location, timeout).then(resolve).catch(reject);
        }
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf-8');
          if (res.statusCode >= 400) reject(new Error(`HTTP ${res.statusCode}`));
          else resolve(body);
        });
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('请求超时')); });
    });
  }

  async webSearch(query, maxResults = 5) {
    const html = await this.fetchUrl(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, 10000
    );
    const results = [];
    const linkRe = /<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
    const snippetRe = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
    const links = [], titles = [], snippets = [];
    let m;
    while ((m = linkRe.exec(html)) && links.length < maxResults) {
      links.push(m[1].replace(/&amp;/g,'&'));
      titles.push(m[2].replace(/<[^>]*>/g,'').trim());
    }
    while ((m = snippetRe.exec(html)) && snippets.length < maxResults) {
      snippets.push(m[1].replace(/<[^>]*>/g,'').trim());
    }
    for (let i = 0; i < Math.min(links.length, maxResults); i++) {
      results.push({ title: titles[i]||'', url: links[i]||'', snippet: snippets[i]||'' });
    }
    return { query, results };
  }
}

// ==================== 工具注册表 ====================

class ToolRegistry {
  constructor() {
    this.fileTools = new FileTools();
    this.shellTools = new ShellTools();
    this.codeTools = new CodeTools();
    this.webTools = new WebTools();
    this.permissions = { shell: false, network: false, code: false, fileWrite: true };
  }

  getDefinitions() { return TOOL_DEFINITIONS; }

  async execute(name, args) {
    const start = Date.now();
    try {
      let result;
      switch (name) {
        case 'read_file': result = this.fileTools.readFile(args.path, args.start_line, args.max_lines); break;
        case 'write_file': result = this.fileTools.writeFile(args.path, args.content); break;
        case 'list_dir': result = this.fileTools.listDir(args.path || '.'); break;
        case 'grep_files': result = this.fileTools.grepFiles(args.pattern, args.path || '.', args.max_results); break;
        case 'exec_shell': result = this.shellTools.execCommand(args.command, args.timeout_ms); break;
        case 'js_execution': result = this.codeTools.execJs(args.code); break;
        case 'python_execution': result = this.codeTools.execPython(args.code); break;
        case 'fetch_url': result = await this.webTools.fetchUrl(args.url, args.timeout_ms); break;
        case 'web_search': result = await this.webTools.webSearch(args.query, args.max_results); break;
        default: throw new Error(`未知工具: ${name}`);
      }
      return { success: true, data: result, duration: Date.now() - start };
    } catch (err) {
      return { success: false, error: err.message, duration: Date.now() - start };
    }
  }

  checkPermission(name) {
    const def = TOOL_DEFINITIONS.find(d => d.name === name);
    if (!def) return false;
    if (def.readOnly) return true;
    if (def.danger && name === 'exec_shell') return this.permissions.shell;
    if (def.danger && (name === 'js_execution' || name === 'python_execution')) return this.permissions.code;
    if (name === 'web_search' || name === 'fetch_url') return this.permissions.network;
    return this.permissions.fileWrite;
  }
}

module.exports = { ToolRegistry, TOOL_DEFINITIONS };
