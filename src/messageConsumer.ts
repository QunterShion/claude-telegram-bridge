/**
 * Telegram Message Consumer Service
 *
 * Runs in the background, continuously monitoring Telegram messages
 * and exposing them via HTTP API for Claude Code to consume.
 *
 * Usage:
 *   HTTPS_PROXY=http://127.0.0.1:7892 node dist/messageConsumer.js <bot-token> [--port 8080]
 */

import * as http from 'http';
import { MessageMonitor } from './telegram/messageMonitor';
import { TelegramMessage } from './mcp/types';

const args = process.argv.slice(2);
const token = args.find(a => !a.startsWith('--')) || process.env.TELEGRAM_BOT_TOKEN || '';
const port = parseInt(args.find(a => a.startsWith('--port='))?.split('=')[1] || '8080');

if (!token) {
    console.error('Usage: node dist/messageConsumer.js <bot-token> [--port 8080]');
    process.exit(1);
}

class MessageConsumer {
    private monitor: MessageMonitor;
    private server: http.Server;
    private consumers: Set<http.ServerResponse> = new Set();
    private chatIds: Map<string, string> = new Map();

    constructor() {
        this.monitor = new MessageMonitor(token);
        this.server = http.createServer((req, res) => this.handleRequest(req, res));
    }

    async start(): Promise<void> {
        // Setup message handler
        this.monitor.onMessage((msg) => {
            console.log(`[Consumer] New message from ${msg.from}: ${msg.text.substring(0, 30)}...`);

            if (!this.chatIds.has(msg.chatId)) {
                this.chatIds.set(msg.chatId, msg.from);
            }

            // Notify all consumers (SSE)
            this.notifyConsumers({
                type: 'message',
                data: msg
            });
        });

        await this.monitor.start();

        await new Promise<void>((resolve) => {
            this.server.listen(port, () => {
                console.log(`[Consumer] HTTP server running on http://localhost:${port}`);
                resolve();
            });
        });

        console.log('[Consumer] Telegram Message Consumer started');
    }

    private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
        const url = new URL(req.url || '/', `http://localhost:${port}`);

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }

        // GET / - Status check
        if (url.pathname === '/' && req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                status: 'running',
                chats: Array.from(this.chatIds.entries()).map(([id, name]) => ({ id, name })),
                queueSize: this.monitor.getMessageQueue().size()
            }));
            return;
        }

        // GET /messages - Get and consume all pending messages
        if (url.pathname === '/messages' && req.method === 'GET') {
            const queue = this.monitor.getMessageQueue();
            const messages: TelegramMessage[] = [];

            while (queue.size() > 0) {
                const msg = queue.peek();
                if (msg) {
                    messages.push(msg);
                    queue.acknowledge(msg.id);
                }
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ messages }));
            return;
        }

        // GET /messages/peek - Peek without consuming
        if (url.pathname === '/messages/peek' && req.method === 'GET') {
            const queue = this.monitor.getMessageQueue();
            const msg = queue.peek();

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                has_message: !!msg,
                message: msg || null
            }));
            return;
        }

        // GET /chats - List all chats
        if (url.pathname === '/chats' && req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                chats: this.monitor.getChatIds().map(id => ({
                    id,
                    name: this.chatIds.get(id) || 'Unknown'
                }))
            }));
            return;
        }

        // POST /send - Send message
        if (url.pathname === '/send' && req.method === 'POST') {
            let body = '';
            req.on('data', (chunk: string) => { body += chunk; });
            req.on('end', async () => {
                try {
                    const { chat_id, text } = JSON.parse(body);
                    await this.monitor.sendMessage(chat_id, text);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true }));
                } catch (error) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: String(error) }));
                }
            });
            return;
        }

        // GET /stream - SSE stream for real-time messages
        if (url.pathname === '/stream' && req.method === 'GET') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive'
            });

            this.consumers.add(res);
            console.log(`[Consumer] New SSE consumer (total: ${this.consumers.size})`);

            // Send heartbeat
            const heartbeat = setInterval(() => {
                res.write('event: heartbeat\ndata: {}\n\n');
            }, 30000);

            req.on('close', () => {
                clearInterval(heartbeat);
                this.consumers.delete(res);
                console.log(`[Consumer] SSE consumer disconnected (total: ${this.consumers.size})`);
            });
            return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not found' }));
    }

    private notifyConsumers(event: { type: string; data: unknown }): void {
        const message = `event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
        for (const res of this.consumers) {
            try {
                res.write(message);
            } catch {
                this.consumers.delete(res);
            }
        }
    }

    stop(): void {
        console.log('[Consumer] Stopping...');
        this.monitor.stop();
        this.server.close();
    }
}

const consumer = new MessageConsumer();

process.on('SIGINT', () => {
    consumer.stop();
    process.exit(0);
});

process.on('SIGTERM', () => {
    consumer.stop();
    process.exit(0);
});

consumer.start().catch((error) => {
    console.error('[Consumer] Failed to start:', error);
    process.exit(1);
});
