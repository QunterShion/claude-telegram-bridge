#!/bin/bash
#
# Telegram Message Consumer 启动脚本
# 用法: ./start-consumer.sh <bot-token> [port]
#

TOKEN="${1:-$TELEGRAM_BOT_TOKEN}"
PORT="${2:-8080}"

if [ -z "$TOKEN" ]; then
    echo "Usage: $0 <bot-token> [port]"
    echo "Or set TELEGRAM_BOT_TOKEN environment variable"
    exit 1
fi

# 设置代理（如果系统有配置）
export HTTPS_PROXY="${HTTPS_PROXY:-http://127.0.0.1:7892}"
export HTTP_PROXY="${HTTP_PROXY:-http://127.0.0.1:7892}"

cd "$(dirname "$0")"

echo "🚀 启动 Telegram 消息消费者..."
echo "   Token: ${TOKEN:0:20}..."
echo "   Port: $PORT"
echo ""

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
echo "  发送消息:    curl -X POST http://localhost:$PORT/send -d '{\"chat_id\":\"xxx\",\"text\":\"hello\"}'"
echo "  实时推送:    curl http://localhost:$PORT/stream"
echo ""
echo "日志: tail -f logs/consumer.log"
echo "停止: kill \$(cat .consumer.pid)"
