/**
 * Telegram Message type
 */
export interface TelegramMessage {
    /** Telegram Chat ID */
    chatId: string;
    /** Message content */
    text: string;
    /** Sender username or first name */
    from: string;
    /** Unix timestamp in milliseconds */
    timestamp: number;
    /** Unique message ID for deduplication */
    id: string;
}

/**
 * MCP Tool call arguments for send_telegram_message
 */
export interface SendMessageArgs {
    chat_id: string;
    text: string;
}

/**
 * Response when getting pending message
 */
export interface PendingMessageResponse {
    has_message: boolean;
    message?: TelegramMessage;
}

/**
 * Response for listing chats
 */
export interface ListChatsResponse {
    chats: string[];
}

/**
 * MCP Tool definition
 */
export interface MCPTool {
    name: string;
    description: string;
    inputSchema: {
        type: 'object';
        properties: Record<string, unknown>;
        required?: string[];
    };
}
