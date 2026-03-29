# Telegram Channel Connector - 需求定义

## 项目目标

为 Claude Code VSCode 插件添加 Telegram 远程控制功能，允许用户通过 Telegram 消息远程控制 Claude Code。

## 约束条件

**不采用 Claude Code CLI 方式**
- ❌ 不安装独立的 Claude Code CLI (`claude` 命令行工具)
- ❌ 不通过执行 `claude -p` 或 `claude -i` 等命令与 Claude Code 交互
- ✅ 直接与 Claude Code VSCode 插件协作

## 架构原则

### 核心约束
1. **VSCode 扩展优先**：所有功能通过 VSCode 扩展实现
2. **MCP Server 桥接**：使用 MCP (Model Context Protocol) 让 Claude Code 扩展可以调用 Telegram 功能
3. **消息队列机制**：通过消息队列实现异步消息处理
4. **自动 Chat ID 记录**：首次收到 Telegram 消息时自动记录用户 Chat ID

### 技术选型
- **通信协议**：MCP (Model Context Protocol)
- **消息传递**：Stdio (标准输入/输出)
- **Telegram API**：node-telegram-bot-api

## 功能需求

### F1: Telegram Bot 连接
- 通过 Bot Token 连接 Telegram Bot
- 监听并接收用户消息
- 自动记录发送消息的 Chat ID

### F2: MCP Server 实现
提供以下 MCP 工具供 Claude Code 调用：
- `get_pending_telegram_message` - 获取待处理消息
- `send_telegram_message` - 发送消息给用户
- `list_telegram_chats` - 列出已配对的聊天

### F3: 消息队列
- 存储收到的 Telegram 消息
- 防止消息重复处理
- 支持消息确认机制

### F4: 与 Claude Code VSCode 插件协作
- Claude Code 通过 MCP 工具调用 Telegram 功能
- 不依赖独立的 Claude Code CLI

## 数据流

```
┌─────────────┐     ┌─────────────────────────┐     ┌─────────────────┐
│   Telegram   │────→│   MCP Server            │────→│  Claude Code     │
│   用户消息    │     │   (VSCode 扩展内)        │     │  (VSCode 插件)   │
└─────────────┘     └─────────────────────────┘     └─────────────────┘
                              ↑
                    MCP Protocol (stdio)
```

## 验收标准

1. ✅ Telegram 用户发送消息后，Claude Code 可以通过 MCP 工具获取
2. ✅ Claude Code 处理完成后，回复通过 Telegram 发送
3. ✅ 无需安装 Claude Code CLI
4. ✅ Chat ID 自动记录，无需手动配置

## 非功能需求

- **可靠性**：消息不丢失，处理结果正确返回
- **实时性**：消息延迟 < 5 秒
- **可扩展性**：支持多用户同时交互
