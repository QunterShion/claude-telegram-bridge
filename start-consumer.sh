#!/bin/bash
#
# Telegram Message Consumer 启动脚本
# 用法: ./start-consumer.sh [port]
#
# 支持以下方式配置 Token:
# 1. 环境变量: TELEGRAM_BOT_TOKEN
# 2. .env 文件: 从项目根目录的 .env 读取
#

set -e

cd "$(dirname "$0")"

# 加载 .env 文件
if [ -f .env ]; then
    set -a
    source .env
    set +a
fi

# 从参数、环境变量或 .env 获取 Token
TOKEN="${TELEGRAM_BOT_TOKEN:-}"
PORT="${1:-${PORT:-8080}}"

if [ -z "$TOKEN" ]; then
    echo "❌ 错误: 未设置 Telegram Bot Token"
    echo ""
    echo "请通过以下方式之一设置:"
    echo "  1. 创建 .env 文件: cp .env.example .env"
    echo "  2. 设置环境变量: export TELEGRAM_BOT_TOKEN=your_token"
    echo ""
    echo "Usage: $0 [port]"
    exit 1
fi

# 设置代理（如果系统有配置）
export HTTPS_PROXY="${HTTPS_PROXY:-http://127.0.0.1:7892}"
export HTTP_PROXY="${HTTP_PROXY:-http://127.0.0.1:7892}"

echo "🚀 启动 Telegram 消息消费者..."
echo "   Token: ${TOKEN:0:20}..."
echo "   Port: $PORT"
echo ""

# 创建 logs 目录
mkdir -p logs

# 使用 nohup 后台运行
nohup node dist/messageConsumer.js "$TOKEN" --port="$PORT" > logs/consumer.log 2>&1 &

PID=$!
echo "进程 PID: $PID"
echo $PID > .consumer.pid

echo ""
echo "✅ 服务已启动！"
echo ""
echo "API 端点:"
echo "  状态检查:    curl http://localhost:$PORT/"
echo "  获取消息:    curl http://localhost:$PORT/messages"
echo "  查看消息:    curl http://localhost:$PORT/messages/peek"
echo "  发送消息:    curl -X POST http://localhost:$PORT/send -H 'Content-Type: application/json' -d '{\"chat_id\":\"xxx\",\"text\":\"hello\"}'"
echo "  实时推送:    curl http://localhost:$PORT/stream"
echo ""
echo "日志: tail -f logs/consumer.log"
echo "停止: kill \$(cat .consumer.pid)"
