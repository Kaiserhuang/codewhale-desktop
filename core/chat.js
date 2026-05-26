/**
 * CodeWhale Desktop — 对话管理
 * 管理对话历史、系统提示词、工具调度逻辑
 */

const SYSTEM_PROMPT = `你是一个运行在 Windows 桌面上的 AI 代理助手，名叫 CodeWhale。
你的任务是帮助用户完成文件操作、代码执行、网络请求等各种任务。

## 可用工具

### 文件操作
- **read_file**: 读取文件内容。参数: path（文件路径）, start_line（起始行, 默认1）, max_lines（最大行数, 默认200）
- **write_file**: 写入/创建文件。参数: path（文件路径）, content（内容）
- **list_dir**: 列出目录内容。参数: path（目录路径, 默认当前目录）
- **grep_files**: 在文件中搜索文本。参数: pattern（搜索模式）, path（搜索路径）, max_results（最大结果数, 默认50）

### 命令执行
- **exec_shell**: 执行 Shell 命令（Windows cmd）。参数: command（命令）, timeout_ms（超时毫秒, 默认30000）
- **js_execution**: 执行 JavaScript 代码。参数: code（JS代码）
- **python_execution**: 执行 Python 代码。参数: code（Python代码）

### 网络
- **fetch_url**: 获取 URL 内容。参数: url（URL地址）, timeout_ms（超时毫秒, 默认15000）
- **web_search**: 网络搜索。参数: query（搜索词）, max_results（结果数, 默认5）

## 工具调用规则
当需要调用工具时，在回复中直接包含如下 JSON 格式：
\`\`\`tool
{"tool": "工具名", "args": {"参数1": "值1"}}
\`\`\`

注意：
1. 一次只调用一个工具，等待结果后再决定下一步
2. 调用工具后不要自行编造结果，等待工具执行结果
3. 如果用户意图不明确，先询问澄清

## 回复风格
- 使用中文回复
- 保持简洁专业
- 给出具体、可操作的信息
- 对于文件内容，只摘要关键信息`;

class ChatManager {
  constructor(toolRegistry) {
    this.toolRegistry = toolRegistry;
    this.reset();
  }

  reset() {
    this.messages = [
      { role: 'system', content: SYSTEM_PROMPT },
    ];
  }

  addUserMessage(content) {
    this.messages.push({ role: 'user', content });
  }

  addAssistantMessage(content) {
    this.messages.push({ role: 'assistant', content });
  }

  addToolResult(toolName, result) {
    const resultStr = typeof result === 'object'
      ? JSON.stringify(result, null, 2)
      : String(result);
    this.messages.push({
      role: 'tool',
      tool_call_id: `call_${toolName}_${Date.now()}`,
      content: resultStr.slice(0, 8000), // 截断过长结果
    });
  }

  getMessages() {
    return this.messages;
  }

  getHistory() {
    return this.messages.filter(m => m.role !== 'system');
  }

  /**
   * 解析 AI 回复中的工具调用
   * 格式: ```tool\n{"tool": "name", "args": {...}}\n```
   */
  parseToolCall(content) {
    // 匹配 ```tool ... ``` 代码块
    const blockMatch = content.match(/```tool\s*\n?([\s\S]*?)```/);
    if (blockMatch) {
      try {
        const parsed = JSON.parse(blockMatch[1].trim());
        if (parsed.tool) return parsed;
      } catch {}
    }

    // 回退: 匹配裸 JSON 对象包含 tool 字段
    const jsonMatch = content.match(/\{[\s\S]*?"tool"[\s\S]*?"args"[\s\S]*?\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.tool) return parsed;
      } catch {}
    }

    return null;
  }

  /**
   * 执行工具调用
   */
  async executeToolCall(toolCall) {
    const { tool, args } = toolCall;
    const defs = this.toolRegistry.getDefinitions();
    const def = defs.find(d => d.name === tool);
    if (!def) {
      return { success: false, error: `未知工具: ${tool}` };
    }
    return await this.toolRegistry.execute(tool, args || {});
  }
}

module.exports = { ChatManager, SYSTEM_PROMPT };
