/**
 * MCP Server standalone entry point
 * This is used by Claude Code to connect via MCP
 *
 * Usage via MCP config:
 * {
 *   "mcpServers": {
 *     "telegram-bridge": {
 *       "command": "node",
 *       "args": ["/path/to/dist/mcpStandalone.js"]
 *     }
 *   }
 * }
 *
 * Or run directly:
 *   node dist/mcpStandalone.js <bot-token>
 */

import { TelegramBotClient } from './telegram/bot';
import { TelegramMCPServer } from './mcp/server';

// Get bot token from environment variable or command line argument
const token = process.env.TELEGRAM_BOT_TOKEN || process.argv[2];

if (!token) {
    console.error('Error: Bot token not provided');
    console.error('Set TELEGRAM_BOT_TOKEN environment variable or pass as argument');
    console.error('Usage: node dist/mcpStandalone.js <bot-token>');
    process.exit(1);
}

console.error('[MCP] Starting Telegram Bridge MCP Server...');

// Initialize bot
const bot = new TelegramBotClient(token);

// Initialize MCP Server
const mcp = new TelegramMCPServer(bot);

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.error('[MCP] Shutting down...');
    bot.stop();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.error('[MCP] Shutting down...');
    bot.stop();
    process.exit(0);
});

// Start everything
async function main() {
    try {
        // Start the Telegram bot
        await bot.start();
        console.error('[MCP] Telegram bot connected');

        // Start the MCP server (this blocks and communicates via stdio)
        await mcp.start();
    } catch (error) {
        console.error('[MCP] Failed to start:', error);
        process.exit(1);
    }
}

main();
