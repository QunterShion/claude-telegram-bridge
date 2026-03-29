# Claude Telegram Channel Connector

> 为 Claude Code VSCode 插件添加 Telegram 远程控制功能

## 项目背景

目标：在不依赖 Claude Code CLI 的前提下，通过 VSCode 扩展 + MCP Server 实现 Telegram 与 Claude Code 的远程交互。

---

## 一、可行性方案调研

### 1.1 Claude Code 可用扩展机制

Claude Code 提供以下扩展机制：

| 机制 | 说明 | 是否可用 |
|------|------|---------|
| **MCP Server** | 通过 MCP (Model Context Protocol) 提供工具给 Claude Code 调用 | ✅ 可用 |
| **HTTP Hooks** | 特定事件触发时向 HTTP URL 发送 POST 请求 | ⚠️ 单向回调，无法主动查询 |
| **VSCode Commands** | 通过 `vscode.commands.executeCommand` 调用扩展命令 | ⚠️ 需 Claude Code 主动调用 |
| **文件系统** | 监控特定文件变化触发操作 | ⚠️ 实时性差 |
| **VSCode API** | 其他扩展可通过 `extensions.getExtension().exports` 访问 | ❌ 官方插件未暴露 API |

### 1.2 备选方案对比

| 方案 | 实现方式 | 优点 | 缺点 | 推荐度 |
|------|---------|------|------|--------|
| **MCP Server** | 扩展内置 MCP Server，Claude Code 连接后调用工具 | 原生支持、功能完整 | 需配置 Claude Code 连接 | ⭐⭐⭐⭐⭐ |
| HTTP Hooks | Claude Code 事件触发时回调 HTTP 服务 | 官方支持 | 单向、需额外轮询机制 | ⭐⭐⭐ |
| VSCode Commands | 通过 shell 调用 vscode 命令 | 简单直接 | Claude Code 需主动执行命令 | ⭐⭐⭐ |
| 文件系统 | 消息写入文件，Claude Code 读取 | 实现简单 | 实时性差、不优雅 | ⭐⭐ |

### 1.3 最终选择

**选择方案：MCP Server + 消息队列**

- Claude Code VSCode 插件原生支持 MCP
- 通过 MCP 工具实现双向通信
- 消息队列解决异步消息处理问题

---

## 二、技术方案设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        用户视角                                  │
│  Telegram App  ←──────→  Claude Code VSCode 插件                │
└─────────────────────────────────────────────────────────────────┘
                              ↑
                    MCP Protocol (Stdio)
                              ↑
┌─────────────────────────────────────────────────────────────────┐
│                    Claude Telegram Bridge                       │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  │
│  │  Telegram Bot   │  │   消息队列       │  │   MCP Server    │  │
│  │  (node-telegram │  │ (待处理消息)     │  │ (get_message,   │  │
│  │   -bot-api)    │  │                 │  │  send_message)  │  │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘  │
│         ↑                    ↑                    ↑             │
│         └────────────────────┼────────────────────┘             │
│                              ↓                                  │
│                    VSCode Extension Entry                       │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 数据流

```
Telegram 用户发送消息
        ↓
Telegram Bot 接收消息
        ↓
自动记录 Chat ID（首次消息）
        ↓
消息存入 MessageQueue
        ↓
Claude Code 调用 get_pending_telegram_message() 获取消息
        ↓
Claude Code 处理任务
        ↓
Claude Code 调用 send_telegram_message() 发送结果
        ↓
Telegram 用户收到回复
```

### 2.3 MCP 工具定义

| 工具名 | 参数 | 返回值 | 说明 |
|--------|------|--------|------|
| `get_pending_telegram_message` | 无 | `{has_message, message}` 或 `{has_message: false}` | 获取并确认待处理消息 |
| `send_telegram_message` | `chat_id: string`, `text: string` | `"消息已发送"` | 发送消息给 Telegram 用户 |
| `list_telegram_chats` | 无 | `{chats: [chatId1, chatId2, ...]}` | 列出所有已配对的聊天 |

### 2.4 消息格式

```typescript
interface TelegramMessage {
    chatId: string;      // Telegram Chat ID
    text: string;        // 消息内容
    from: string;        // 发送者用户名
    timestamp: number;   // 时间戳
    id: string;          // 唯一标识，防止重复处理
}
```

---

## 三、代码实现计划

### 3.1 项目结构

```
telegram-channel-connector/
├── CLAUDE.md                    # 本文档
├── README.md
├── .claude/
│   ├── rule/
│   │   └── requirements.md      # 需求定义
│   └── instructions.md          # Claude Code 运行时指令
├── package.json
├── tsconfig.json
├── src/
│   ├── extension.ts              # VSCode 扩展入口
│   ├── telegram/
│   │   ├── bot.ts                # Telegram Bot 封装
│   │   └── messageQueue.ts       # 消息队列
│   └── mcp/
│       ├── server.ts             # MCP Server 主逻辑
│       └── types.ts              # 类型定义
└── dist/                         # 编译输出
```

### 3.2 实现任务清单

#### Phase 1: 项目初始化

| 任务 | 文件 | 状态 |
|------|------|------|
| 创建 package.json | `package.json` | ⬜ |
| 创建 tsconfig.json | `tsconfig.json` | ⬜ |
| 安装依赖 | `node_modules/` | ⬜ |

**package.json 关键依赖：**
```json
{
  "dependencies": {
    "@modelcontextprotocol/sdk": "^0.5.0",
    "node-telegram-bot-api": "^0.64.0"
  },
  "devDependencies": {
    "@types/vscode": "^1.85.0",
    "@types/node": "^20.0.0",
    "typescript": "^5.3.0"
  }
}
```

#### Phase 2: 核心模块实现

| 任务 | 文件 | 依赖 | 状态 |
|------|------|------|------|
| 类型定义 | `src/mcp/types.ts` | - | ⬜ |
| 消息队列 | `src/telegram/messageQueue.ts` | types.ts | ⬜ |
| Telegram Bot | `src/telegram/bot.ts` | messageQueue.ts | ⬜ |
| MCP Server | `src/mcp/server.ts` | bot.ts | ⬜ |
| 扩展入口 | `src/extension.ts` | server.ts | ⬜ |

#### Phase 3: Claude Code 配置

| 任务 | 文件 | 状态 |
|------|------|------|
| MCP Server 配置 | `~/.claude/settings.json` | ⬜ |
| 运行指令 | `.claude/instructions.md` | ⬜ |

**MCP 配置示例：**
```json
{
  "mcpServers": {
    "telegram-bridge": {
      "command": "node",
      "args": ["/path/to/dist/mcp-server.js"]
    }
  }
}
```

#### Phase 4: 测试验证

| 任务 | 验证方式 | 状态 |
|------|---------|------|
| Telegram Bot 连接 | 发送测试消息 | ⬜ |
| MCP 工具调用 | Claude Code 调用工具 | ⬜ |
| 消息收发完整流程 | 端到端测试 | ⬜ |

---

## 四、使用说明

### 4.1 前置要求

1. 安装 Claude Code VSCode 插件
2. 安装 Node.js >= 18
3. 拥有 Telegram Bot Token（通过 @BotFather 创建）

### 4.2 安装步骤

```bash
# 1. 克隆/进入项目目录
cd telegram-channel-connector

# 2. 安装依赖
npm install

# 3. 编译 TypeScript
npm run compile

# 4. 配置 Claude Code MCP
# 编辑 ~/.claude/settings.json 添加 mcpServers 配置

# 5. 在 VSCode 中启动扩展调试
# 按 F5 或点击 "运行" -> "启动调试"
```

### 4.3 配置 Bot Token

在 VSCode 设置中添加：
```json
{
  "claudeTelegram": {
    "botToken": "your-bot-token-from-botfather"
  }
}
```

---

## 五、已验证结论

- ✅ Claude Code VSCode 插件支持 MCP Server 连接
- ✅ 可以通过 MCP 工具实现双向通信
- ✅ Telegram Bot API 可通过 node-telegram-bot-api 使用
- ✅ 无需安装 Claude Code CLI 即可实现功能
- ✅ Chat ID 可在首次收到消息时自动记录

---

## 六、参考资料

- [Claude Code 官方文档](https://docs.anthropic.com/en/docs/claude-code)
- [MCP SDK 文档](https://modelcontextprotocol.io)
- [Telegram Bot API](https://core.telegram.org/bots/api)
- [VSCode Extension API](https://code.visualstudio.com/api)
