# Claude Code Telegram Bridge - MCP 配置

## MCP Server 连接配置

将以下配置添加到 `~/.claude/settings.json`：

```json
{
  "mcpServers": {
    "telegram-bridge": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/telegram-channel-connector/dist/mcpStandalone.js", "YOUR_BOT_TOKEN"]
    }
  }
}
```

## 获取 Bot Token

1. 在 Telegram 中搜索 `@BotFather`
2. 发送 `/newbot` 创建新 Bot
3. 按照提示设置 Bot 名称和用户名
4. 复制 BotFather 提供的 Token

## 可用 MCP 工具

连接成功后，Claude Code 可以使用以下工具：

### get_pending_telegram_message
获取待处理的 Telegram 消息。

```javascript
// Claude Code 调用示例
const result = await serverCALLTool("get_pending_telegram_message", {});
if (result.content[0].text.has_message) {
    const msg = JSON.parse(result.content[0].text).message;
    console.log(`收到消息: ${msg.text} from ${msg.from}`);
}
```

### send_telegram_message
发送消息给 Telegram 用户。

```javascript
await serverCALLTool("send_telegram_message", {
    chat_id: "123456789",
    text: "Hello from Claude Code!"
});
```

### list_telegram_chats
列出所有已配对的聊天。

```javascript
const result = await serverCALLTool("list_telegram_chats", {});
const chats = JSON.parse(result.content[0].text).chats;
```

## 自动处理 Telegram 消息

当 Claude Code 连接 MCP Server 后：

1. Telegram 用户发送消息
2. 消息自动存入队列
3. Claude Code 通过 `get_pending_telegram_message` 获取
4. 处理后通过 `send_telegram_message` 回复

## 测试

1. 在 VSCode 中启动 Claude Code
2. 使用 `/mcp` 命令添加 `telegram-bridge` MCP Server
3. 在 Telegram 中向 Bot 发送消息
4. Claude Code 应能收到并处理消息
