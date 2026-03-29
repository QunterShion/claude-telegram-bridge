# Claude Telegram Bridge

通过 MCP (Model Context Protocol) 实现 Telegram 与 Claude Code 的远程会话交互。

## 功能概述

### 已实现功能

| 功能 | 说明 |
|------|------|
| **Telegram Bot 连接** | 通过 Bot Token 连接 Telegram Bot，接收用户消息 |
| **消息自动入队** | 收到的消息自动存入消息队列，防止重复处理 |
| **Chat ID 自动记录** | 首次收到消息时自动记录用户 Chat ID |
| **MCP 工具集** | 提供 `get_pending_telegram_message`、`send_telegram_message`、`list_telegram_chats` 三个工具 |
| **消息分片发送** | 自动分割长消息，符合 Telegram 4096 字符限制 |
| **Markdown 支持** | 支持 Markdown 格式消息发送 |
| **VSCode 扩展集成** | 可作为 VSCode 扩展运行，提供状态栏和命令面板 |

### 应用场景

```
┌─────────────────────────────────────────────────────────────────┐
│                         应用场景                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  📱 移动端控制                                                   │
│  ├─ 手机上通过 Telegram 向 Claude Code 发送指令                   │
│  ├─ 不需要打开电脑，直接在手机上操作                              │
│  └─ 例如：查看代码、提交 Git、运行测试                            │
│                                                                 │
│  🔔 异步任务通知                                                 │
│  ├─ Claude Code 完成长时间任务后主动推送通知                      │
│  ├─ CI/CD 构建结果推送                                           │
│  └─ 代码审查结果通知                                             │
│                                                                 │
│  🌐 远程协助                                                     │
│  ├─ 外出时通过手机远程指导 Claude Code 工作                      │
│  ├─ 同事可以通过 Telegram 与你的 Claude Code 交互                │
│  └─ 无需 VPN 或远程桌面                                          │
│                                                                 │
│  📊 多项目管理                                                   │
│  ├─ 通过同一个 Bot 控制多个项目的 Claude Code                    │
│  └─ 每个项目可以配置不同的 Chat ID 白名单                         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 工作原理

### 整体架构

```
┌─────────────┐     ┌─────────────────────────┐     ┌─────────────────┐
│   Telegram   │────→│   Telegram Bot API      │────→│   Message Queue  │
│   用户消息    │     │   (node-telegram-api)   │     │   (待处理消息)    │
└─────────────┘     └─────────────────────────┘     └─────────────────┘
                                                                ↓
┌─────────────┐     ┌─────────────────────────┐     ┌─────────────────┐
│   Telegram   │←────│   Claude Code           │←────│   MCP Server     │
│   用户收到    │     │   (MCP 工具调用)         │     │   (get/send)     │
└─────────────┘     └─────────────────────────┘     └─────────────────┘
```

### 消息交互流程

```
1. Telegram 用户发送消息
   │
   ▼
2. Bot 接收消息，自动记录 Chat ID
   │
   ▼
3. 消息存入 MessageQueue（消息队列）
   │
   ▼
4. Claude Code 调用 get_pending_telegram_message 获取消息
   │
   ▼
5. Claude Code 处理任务
   │
   ▼
6. Claude Code 调用 send_telegram_message 发送结果
   │
   ▼
7. Telegram 用户收到回复
   │
   ▼
8. (返回步骤 1，循环)
```

### MCP 工具说明

| 工具名 | 功能 | 返回格式 |
|--------|------|----------|
| `get_pending_telegram_message` | 获取待处理消息，消息会自动从队列移除 | `{has_message: true/false, message: {...}}` |
| `send_telegram_message` | 发送消息给指定用户 | `"Message sent successfully"` |
| `list_telegram_chats` | 列出所有已配对的 Chat ID | `{chats: [...], count: n}` |

---

## 安装配置

### 前置要求

- Node.js >= 18
- VSCode
- Claude Code VSCode 插件
- Telegram 账号
- Telegram Bot（通过 @BotFather 创建）

### Step 1: 创建 Telegram Bot

1. 在 Telegram 搜索 `@BotFather`
2. 发送 `/newbot`
3. 设置 Bot 名称（如 `Claude Assistant`）
4. 设置用户名（必须以 `bot` 结尾，如 `claude_assistant_bot`）
5. 复制 BotFather 返回的 **Token**，格式类似：`123456789:ABCdefGHIjklMNOpqrsTUVwxyz`

### Step 2: 安装项目

```bash
# 克隆或进入项目目录
cd telegram-channel-connector

# 安装依赖
npm install

# 编译 TypeScript
npm run compile
```

### Step 3: 配置 Claude Code MCP

编辑 `~/.claude/settings.json`（如果没有则创建）：

```json
{
  "mcpServers": {
    "telegram-bridge": {
      "command": "node",
      "args": [
        "/绝对路径/to/telegram-channel-connector/dist/mcpStandalone.js",
        "你的BotToken"
      ]
    }
  }
}
```

**获取绝对路径：**
```bash
pwd /Users/chanterxiao/CCProjects/Origin_Resume_Helper/telegram-channel-connector/dist/mcpStandalone.js
```

**完整配置示例：**
```json
{
  "mcpServers": {
    "telegram-bridge": {
      "command": "node",
      "args": [
        "/Users/chanterxiao/CCProjects/Origin_Resume_Helper/telegram-channel-connector/dist/mcpStandalone.js",
        "6123456789:AAFxxxxxxxxxxxxxxxxxxxxxx"
      ]
    }
  }
}
```

### Step 4: 启动 Claude Code

1. 重启 Claude Code（确保 MCP Server 加载）
2. 验证 MCP 连接：输入 `/mcp` 查看 telegram-bridge 是否已连接

---

## 使用方法

### 基本使用流程

#### 方式一：Claude Code 主动轮询

Claude Code 在处理完当前任务后，主动调用 `get_pending_telegram_message` 检查新消息：

```
你 (Telegram): "帮我创建一个 hello.js 文件"

Claude Code:
1. get_pending_telegram_message() → 获取到消息
2. 创建 hello.js 文件
3. send_telegram_message(chat_id, "已创建 hello.js ✓")

你 (Telegram): 收到回复 "已创建 hello.js ✓"
```

#### 方式二：通过 Claude Code 指令触发

在 Claude Code 会话中，你可以指示它定期检查 Telegram：

```
你 (VSCode): 请每隔几分钟检查一下 Telegram，看有没有新任务

Claude Code:
- 定期调用 get_pending_telegram_message()
- 如果有新消息，自动处理并回复
```

### 会话示例

#### 示例 1：代码查询

```
📱 Telegram:
/start
帮我查看 src/utils/index.ts 的内容

💬 Claude Code:
get_pending_telegram_message()
→ 消息: {chatId: "123", text: "帮我查看 src/utils/index.ts 的内容", from: "张三"}

send_telegram_message("123", "文件内容如下:\n\n\`\`\`javascript\n// src/utils/index.ts\nexport function hello() {\n  return 'Hello, World!';\n}\n\`\`\`")

📱 Telegram 收到:
文件内容如下:

// src/utils/index.ts
export function hello() {
  return 'Hello, World!';
}
```

#### 示例 2：代码生成

```
📱 Telegram:
写一个 Python 脚本来抓取网页标题

💬 Claude Code:
→ 获取消息
→ 创建 scraper.py
→ send_telegram_message("123", "已创建 scraper.py，主要功能:\n1. 使用 requests 获取页面\n2. 使用 BeautifulSoup 解析\n3. 输出所有 <title> 标签")

📱 Telegram 收到回复并开始工作
```

#### 示例 3：Git 操作

```
📱 Telegram:
把刚才的修改提交并推送到 GitHub

💬 Claude Code:
→ 执行 git add .
→ 执行 git commit -m "update scraper"
→ 执行 git push
→ send_telegram_message("123", "已提交并推送到 GitHub ✓")
```

---

## VSCode 扩展功能

如果以 VSCode 扩展方式运行，还提供以下功能：

### 状态栏指示器

- `$(check) Telegram: Connected` - Bot 已连接
- `$(error) Telegram: Error` - 连接错误
- `$(radioactive) Telegram: Initializing...` - 初始化中

### 命令面板

| 命令 | 功能 |
|------|------|
| `Claude Telegram: Send Message` | 手动发送消息 |
| `Claude Telegram: Restart Bot` | 重启 Bot |
| `Claude Telegram: List Chats` | 查看已配对的聊天 |
| `Claude Telegram: Show Logs` | 查看日志输出 |

### 配置项

```json
{
  "claudeTelegram.botToken": "你的Bot Token",
  "claudeTelegram.mcpServerPath": "MCP Server路径（可选）"
}
```

---

## 项目结构

```
telegram-channel-connector/
├── package.json                  # 项目配置
├── tsconfig.json                # TypeScript 配置
├── src/
│   ├── extension.ts             # VSCode 扩展入口
│   ├── mcpStandalone.ts         # 独立 MCP Server 入口
│   ├── telegram/
│   │   ├── bot.ts              # Telegram Bot 封装
│   │   └── messageQueue.ts    # 消息队列
│   └── mcp/
│       ├── server.ts           # MCP Server 实现
│       ├── index.ts            # MCP 入口
│       └── types.ts           # 类型定义
├── dist/                        # 编译输出
├── CLAUDE.md                    # 项目技术文档
└── .claude/
    ├── instructions.md         # Claude Code MCP 配置
    └── rule/
        └── requirements.md     # 需求定义
```

---

## 常见问题

### Q: MCP Server 连接失败？

检查：
1. Bot Token 是否正确
2. `settings.json` 路径是否使用绝对路径
3. Node.js 版本 >= 18

### Q: Telegram 收不到回复？

检查：
1. Bot Token 是否有发送消息权限
2. Chat ID 是否正确（数字格式，不是 @username）
3. 消息是否超过 4096 字符（会被自动分片）

### Q: 消息重复处理？

已实现消息确认机制，同一消息不会重复处理。

### Q: 如何查看调试日志？

1. VSCode 扩展模式：打开 Output Channel → Claude Telegram Bridge
2. 独立 MCP 模式：stderr 输出到终端

---

## 扩展思路

当前实现可进一步扩展：

- **多用户支持**：添加 Chat ID 白名单认证
- **命令解析**：识别 `/git`、`/file` 等命令前缀
- **上下文保持**：一个会话中连续对话
- **Webhook 支持**：使用 Webhook 替代轮询，降低资源占用
- **群组支持**：Bot 群组中 @bot 触发

---

## License

MIT
