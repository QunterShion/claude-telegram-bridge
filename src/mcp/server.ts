import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { TelegramBotClient } from '../telegram/bot';
import { SendMessageArgs, PendingMessageResponse } from './types';

/**
 * MCP Server for Telegram Bridge
 * Provides tools for Claude Code to interact with Telegram
 */
export class TelegramMCPServer {
    private server: Server;
    private bot: TelegramBotClient;

    constructor(bot: TelegramBotClient) {
        this.bot = bot;

        this.server = new Server(
            {
                name: 'telegram-bridge',
                version: '1.0.0',
            },
            {
                capabilities: {
                    tools: {},
                },
            }
        );

        this.setupHandlers();
    }

    /**
     * Setup MCP request handlers
     */
    private setupHandlers(): void {
        // List available tools
        this.server.setRequestHandler(ListToolsRequestSchema, async () => {
            return {
                tools: [
                    {
                        name: 'get_pending_telegram_message',
                        description: `Get the next pending Telegram message. Returns the message if any are waiting, or indicates no messages are pending.
Claude Code should call this periodically to check for new user requests via Telegram.
The message will be removed from the queue once retrieved.`,
                        inputSchema: {
                            type: 'object',
                            properties: {},
                        },
                    },
                    {
                        name: 'send_telegram_message',
                        description: `Send a message to a Telegram user. Use this to reply to user requests or send updates.
The chat_id can be obtained from the message received via get_pending_telegram_message.
Supports Markdown formatting.`,
                        inputSchema: {
                            type: 'object',
                            properties: {
                                chat_id: {
                                    type: 'string',
                                    description: 'The Telegram Chat ID to send the message to',
                                },
                                text: {
                                    type: 'string',
                                    description: 'The message content to send',
                                },
                            },
                            required: ['chat_id', 'text'],
                        },
                    },
                    {
                        name: 'list_telegram_chats',
                        description: `List all Telegram chats that have been registered with the bot.
These are users who have sent messages to the bot. Chat IDs are auto-recorded when messages are received.`,
                        inputSchema: {
                            type: 'object',
                            properties: {},
                        },
                    },
                ],
            };
        });

        // Handle tool calls
        this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
            const { name, arguments: args } = request.params;

            try {
                switch (name) {
                    case 'get_pending_telegram_message':
                        return this.handleGetPendingMessage();

                    case 'send_telegram_message':
                        return this.handleSendMessage(args as unknown as SendMessageArgs);

                    case 'list_telegram_chats':
                        return this.handleListChats();

                    default:
                        return {
                            content: [
                                {
                                    type: 'text',
                                    text: `Unknown tool: ${name}`,
                                },
                            ],
                            isError: true,
                        };
                }
            } catch (error) {
                console.error(`[MCPServer] Error handling ${name}:`, error);
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: ${error instanceof Error ? error.message : String(error)}`,
                        },
                    ],
                    isError: true,
                };
            }
        });
    }

    /**
     * Handle get_pending_telegram_message tool call
     */
    private handleGetPendingMessage() {
        const queue = this.bot.getMessageQueue();
        const msg = queue.peek();

        const response: PendingMessageResponse = msg
            ? { has_message: true, message: msg }
            : { has_message: false };

        // If there's a message, acknowledge it (remove from queue)
        if (msg) {
            queue.acknowledge(msg.id);
            console.log(`[MCPServer] Retrieved message: ${msg.id}`);
        }

        return {
            content: [
                {
                    type: 'text',
                    text: JSON.stringify(response),
                },
            ],
        };
    }

    /**
     * Handle send_telegram_message tool call
     */
    private async handleSendMessage(args: SendMessageArgs) {
        const { chat_id, text } = args;

        if (!chat_id) {
            return {
                content: [{ type: 'text', text: 'Error: chat_id is required' }],
                isError: true,
            };
        }

        if (!text) {
            return {
                content: [{ type: 'text', text: 'Error: text is required' }],
                isError: true,
            };
        }

        try {
            await this.bot.sendMessage(chat_id, text);
            console.log(`[MCPServer] Sent message to ${chat_id}`);
            return {
                content: [{ type: 'text', text: `Message sent successfully to ${chat_id}` }],
            };
        } catch (error) {
            console.error(`[MCPServer] Failed to send message:`, error);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Failed to send message: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
                isError: true,
            };
        }
    }

    /**
     * Handle list_telegram_chats tool call
     */
    private handleListChats() {
        const chatIds = this.bot.getChatIds();

        const response = {
            chats: chatIds,
            count: chatIds.length,
        };

        return {
            content: [
                {
                    type: 'text',
                    text: JSON.stringify(response),
                },
            ],
        };
    }

    /**
     * Start the MCP server
     */
    async start(): Promise<void> {
        const transport = new StdioServerTransport();
        await this.server.connect(transport);
        console.log('[MCPServer] Server started and connected');
    }

    /**
     * Get the underlying Server instance
     */
    getServer(): Server {
        return this.server;
    }
}
