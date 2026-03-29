import TelegramBot from 'node-telegram-bot-api';
import { EventEmitter } from 'events';
import { MessageQueue } from './messageQueue';
import { TelegramMessage } from '../mcp/types';

/**
 * Telegram Bot client with message queue integration
 */
export class TelegramBotClient extends EventEmitter {
    private bot: TelegramBot | null = null;
    private messageQueue: MessageQueue;
    private token: string;
    private isRunning: boolean = false;
    private chatIds: Map<string, string> = new Map(); // chatId -> username

    constructor(token: string) {
        super();
        this.token = token;
        this.messageQueue = new MessageQueue();
    }

    /**
     * Start the bot and begin polling
     */
    async start(): Promise<void> {
        if (this.isRunning) {
            console.log('[TelegramBot] Bot is already running');
            return;
        }

        try {
            this.bot = new TelegramBot(this.token, { polling: true });
            this.setupListeners();
            this.isRunning = true;
            console.log('[TelegramBot] Bot started successfully');
        } catch (error) {
            console.error('[TelegramBot] Failed to start:', error);
            throw error;
        }
    }

    /**
     * Stop the bot
     */
    stop(): void {
        if (this.bot && this.isRunning) {
            this.bot.stopPolling();
            this.isRunning = false;
            console.log('[TelegramBot] Bot stopped');
        }
    }

    /**
     * Restart the bot
     */
    async restart(): Promise<void> {
        this.stop();
        // Wait a bit before restarting
        await new Promise(resolve => setTimeout(resolve, 1000));
        await this.start();
    }

    /**
     * Setup message listeners
     */
    private setupListeners(): void {
        if (!this.bot) return;

        // Handle regular messages
        this.bot.on('message', (msg) => {
            this.handleMessage(msg);
        });

        // Handle callback queries (button clicks)
        this.bot.on('callback_query', (query) => {
            console.log('[TelegramBot] Callback query:', query.data);
            this.emit('callbackQuery', query);
        });

        // Handle polling errors
        this.bot.on('polling_error', (error) => {
            console.error('[TelegramBot] Polling error:', error.message);
            this.emit('error', error);
        });
    }

    /**
     * Handle incoming message
     */
    private handleMessage(msg: TelegramBot.Message): void {
        // Ignore messages without text or from groups/channels
        if (!msg.text || msg.chat.type === 'channel' || msg.chat.type === 'supergroup') {
            return;
        }

        // Ignore command messages (those starting with /)
        if (msg.text.startsWith('/')) {
            // Handle /start command
            if (msg.text === '/start') {
                this.handleStartCommand(msg);
            }
            return;
        }

        const chatId = msg.chat.id.toString();
        const username = msg.from?.username || msg.from?.first_name || 'Unknown';

        // Auto-record chat ID
        if (!this.chatIds.has(chatId)) {
            this.chatIds.set(chatId, username);
            console.log(`[TelegramBot] New chat registered: ${chatId} (${username})`);
        }

        // Create message object
        const telegramMsg: TelegramMessage = {
            chatId,
            text: msg.text,
            from: username,
            timestamp: msg.date * 1000,
            id: `${chatId}-${msg.message_id}`
        };

        // Add to queue
        this.messageQueue.push(telegramMsg);

        // Emit event
        this.emit('message', telegramMsg);
        console.log(`[TelegramBot] New message from ${username}: ${msg.text.substring(0, 50)}...`);
    }

    /**
     * Handle /start command
     */
    private handleStartCommand(msg: TelegramBot.Message): void {
        const chatId = msg.chat.id.toString();
        const welcomeMessage = `
*Welcome to Claude Telegram Bridge!*

I am your Claude Code assistant, now accessible via Telegram.

*Available Commands:*
• Just send me any message and I'll help you with your coding tasks
• I can read files, write code, run commands, and more

*Current Status:*
• Chat ID: \`${chatId}\`
• Bot is online and ready

Just send me your request and I'll process it!
        `.trim();

        this.sendMessage(chatId, welcomeMessage);
    }

    /**
     * Send a message to a specific chat
     */
    async sendMessage(chatId: string, text: string): Promise<void> {
        if (!this.bot) {
            throw new Error('Bot is not initialized');
        }

        // Telegram message limit is 4096 characters
        const chunks = this.splitMessage(text, 4000);

        for (const chunk of chunks) {
            try {
                await this.bot.sendMessage(chatId, chunk, {
                    parse_mode: 'Markdown',
                    reply_to_message_id: undefined
                });
            } catch (error) {
                console.error(`[TelegramBot] Failed to send message to ${chatId}:`, error);
                throw error;
            }
        }
    }

    /**
     * Split long messages into chunks
     */
    private splitMessage(text: string, maxLength: number): string[] {
        const chunks: string[] = [];

        // If message is short enough, return as-is
        if (text.length <= maxLength) {
            return [text];
        }

        // Split by lines first to preserve formatting
        const lines = text.split('\n');
        let currentChunk = '';

        for (const line of lines) {
            if (currentChunk.length + line.length + 1 <= maxLength) {
                currentChunk += (currentChunk ? '\n' : '') + line;
            } else {
                if (currentChunk) {
                    chunks.push(currentChunk);
                }
                // If single line is too long, split it
                if (line.length > maxLength) {
                    for (let i = 0; i < line.length; i += maxLength) {
                        chunks.push(line.substring(i, i + maxLength));
                    }
                    currentChunk = '';
                } else {
                    currentChunk = line;
                }
            }
        }

        if (currentChunk) {
            chunks.push(currentChunk);
        }

        return chunks;
    }

    /**
     * Get the message queue
     */
    getMessageQueue(): MessageQueue {
        return this.messageQueue;
    }

    /**
     * Get all registered chat IDs
     */
    getChatIds(): string[] {
        // Combine from both sources
        const allChatIds = new Set([
            ...Array.from(this.chatIds.keys()),
            ...this.messageQueue.getChatIds()
        ]);
        return Array.from(allChatIds);
    }

    /**
     * Get chat info
     */
    getChatInfo(chatId: string): { chatId: string; username: string } | null {
        const username = this.chatIds.get(chatId);
        if (username) {
            return { chatId, username };
        }
        return this.messageQueue.getChatInfo(chatId);
    }

    /**
     * Check if bot is running
     */
    getStatus(): boolean {
        return this.isRunning;
    }
}
