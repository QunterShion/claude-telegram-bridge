import { TelegramMessage } from '../mcp/types';

/**
 * Message queue for storing and managing Telegram messages
 */
export class MessageQueue {
    private queue: TelegramMessage[] = [];
    private processedIds: Set<string> = new Set();
    private knownChatIds: Map<string, string> = new Map(); // chatId -> username

    /**
     * Add a new message to the queue
     */
    push(message: TelegramMessage): void {
        // Prevent duplicate messages
        if (this.processedIds.has(message.id)) {
            return;
        }
        this.queue.push(message);

        // Auto-register chat ID
        if (!this.knownChatIds.has(message.chatId)) {
            this.knownChatIds.set(message.chatId, message.from);
        }
    }

    /**
     * Get the next message without removing it
     */
    peek(): TelegramMessage | null {
        return this.queue[0] || null;
    }

    /**
     * Get and remove the next message
     */
    pop(): TelegramMessage | null {
        const msg = this.queue.shift();
        if (msg) {
            this.processedIds.add(msg.id);
        }
        return msg || null;
    }

    /**
     * Acknowledge (remove) a specific message by ID
     */
    acknowledge(messageId: string): boolean {
        this.processedIds.add(messageId);

        // Find and remove the message
        const index = this.queue.findIndex(m => m.id === messageId);
        if (index !== -1) {
            this.queue.splice(index, 1);
            return true;
        }
        return false;
    }

    /**
     * Check if there are pending messages
     */
    hasPending(): boolean {
        return this.queue.length > 0;
    }

    /**
     * Get count of pending messages
     */
    size(): number {
        return this.queue.length;
    }

    /**
     * Get all known chat IDs (auto-recorded from messages)
     */
    getChatIds(): string[] {
        return Array.from(this.knownChatIds.keys());
    }

    /**
     * Get chat info by ID
     */
    getChatInfo(chatId: string): { chatId: string; username: string } | null {
        const username = this.knownChatIds.get(chatId);
        if (username) {
            return { chatId, username };
        }
        return null;
    }

    /**
     * Clear all messages
     */
    clear(): void {
        this.queue = [];
    }

    /**
     * Get all messages (for debugging)
     */
    getAllMessages(): TelegramMessage[] {
        return [...this.queue];
    }
}
