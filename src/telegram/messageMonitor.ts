import TelegramBot from 'node-telegram-bot-api';
import { TelegramMessage } from '../mcp/types';

/**
 * Simple MessageQueue for the monitor
 */
class SimpleMessageQueue {
    private queue: TelegramMessage[] = [];

    push(msg: TelegramMessage): void {
        this.queue.push(msg);
    }

    peek(): TelegramMessage | null {
        return this.queue[0] || null;
    }

    acknowledge(messageId: string): void {
        const index = this.queue.findIndex(m => m.id === messageId);
        if (index !== -1) {
            this.queue.splice(index, 1);
        }
    }

    getChatIds(): string[] {
        const chatIds = new Set<string>();
        for (const msg of this.queue) {
            chatIds.add(msg.chatId);
        }
        return Array.from(chatIds);
    }

    size(): number {
        return this.queue.length;
    }
}

/**
 * Telegram message monitor that continuously polls for new messages
 * and triggers callbacks when messages are received
 */
export class MessageMonitor {
    private bot: TelegramBot | null = null;
    private messageQueue: SimpleMessageQueue;
    private isRunning: boolean = false;
    private pollInterval: NodeJS.Timeout | null = null;
    private chatIds: Map<string, string> = new Map();
    private onMessageCallback: ((msg: TelegramMessage) => void) | null = null;
    private token: string;
    private proxyUrl: string | undefined;
    private lastUpdateId: number = 0;
    private readonly DEFAULT_TIMEOUT = 5;

    constructor(token: string) {
        this.token = token;
        this.messageQueue = new SimpleMessageQueue();
        this.proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy ||
                        process.env.HTTP_PROXY || process.env.http_proxy;
    }

    async start(): Promise<void> {
        if (this.isRunning) {
            console.log('[Monitor] Already running');
            return;
        }

        try {
            this.bot = new TelegramBot(this.token, { polling: false });
            this.isRunning = true;
            this.startPolling();
            console.log('[Monitor] Started successfully');
        } catch (error) {
            console.error('[Monitor] Failed to start:', error);
            this.isRunning = false;
            throw error;
        }
    }

    stop(): void {
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        this.isRunning = false;
        console.log('[Monitor] Stopped');
    }

    onMessage(callback: (msg: TelegramMessage) => void): void {
        this.onMessageCallback = callback;
    }

    getMessageQueue(): SimpleMessageQueue {
        return this.messageQueue;
    }

    getChatIds(): string[] {
        return Array.from(this.chatIds.keys());
    }

    getChatInfo(chatId: string): { chatId: string; username: string } | null {
        const username = this.chatIds.get(chatId);
        return username ? { chatId, username } : null;
    }

    async sendMessage(chatId: string, text: string): Promise<void> {
        if (!this.bot) {
            throw new Error('Bot not initialized');
        }

        const chunks = this.splitMessage(text, 4000);
        for (const chunk of chunks) {
            await this.bot.sendMessage(chatId, chunk, { parse_mode: 'Markdown' });
        }
    }

    private startPolling(): void {
        this.pollInterval = setInterval(() => {
            this.poll();
        }, 2000);
        this.poll();
    }

    private async poll(): Promise<void> {
        if (!this.bot || !this.isRunning) return;

        try {
            const updates = await this.bot.getUpdates({
                offset: this.lastUpdateId + 1,
                timeout: this.DEFAULT_TIMEOUT,
                limit: 10
            });

            for (const update of updates) {
                if (update.message?.text && !update.message.text.startsWith('/')) {
                    this.processMessage(update.message);
                }
                if (update.update_id >= this.lastUpdateId) {
                    this.lastUpdateId = update.update_id;
                }
            }
        } catch (error) {
            // Silently handle polling errors
        }
    }

    private processMessage(msg: TelegramBot.Message): void {
        const chatId = msg.chat.id.toString();
        const username = msg.from?.username || msg.from?.first_name || 'Unknown';

        if (!this.chatIds.has(chatId)) {
            this.chatIds.set(chatId, username);
            console.log(`[Monitor] New chat: ${chatId} (${username})`);
        }

        const telegramMsg: TelegramMessage = {
            chatId,
            text: msg.text || '',
            from: username,
            timestamp: msg.date * 1000,
            id: `${chatId}-${msg.message_id}`
        };

        this.messageQueue.push(telegramMsg);
        console.log(`[Monitor] Message from ${username}: ${msg.text?.substring(0, 50)}...`);

        if (this.onMessageCallback) {
            this.onMessageCallback(telegramMsg);
        }
    }

    private splitMessage(text: string, maxLength: number): string[] {
        if (text.length <= maxLength) return [text];

        const chunks: string[] = [];
        const lines = text.split('\n');
        let current = '';

        for (const line of lines) {
            if (current.length + line.length + 1 <= maxLength) {
                current += (current ? '\n' : '') + line;
            } else {
                if (current) chunks.push(current);
                if (line.length > maxLength) {
                    for (let i = 0; i < line.length; i += maxLength) {
                        chunks.push(line.substring(i, i + maxLength));
                    }
                    current = '';
                } else {
                    current = line;
                }
            }
        }

        if (current) chunks.push(current);
        return chunks;
    }

    getStatus(): boolean {
        return this.isRunning;
    }
}
