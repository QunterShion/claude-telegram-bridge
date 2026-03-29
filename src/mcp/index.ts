/**
 * MCP Server entry point
 * Run this as a standalone process to provide Telegram tools to Claude Code
 *
 * Usage:
 *   node dist/mcp/index.js <bot-token>
 */

import { TelegramBotClient } from '../telegram/bot';
import { TelegramMCPServer } from './server';

// Get bot token from command line argument
const token = process.argv[2];

if (!token) {
    console.error('Usage: node dist/mcp/index.js <bot-token>');
    process.exit(1);
}

console.log('[MCP Entry] Starting Telegram Bridge MCP Server...');

// Initialize bot
const bot = new TelegramBotClient(token);

// Initialize MCP Server
const mcp = new TelegramMCPServer(bot);

// Handle graceful shutdown
process.on('SIGINT', async () => {
    console.log('[MCP Entry] Shutting down...');
    bot.stop();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('[MCP Entry] Shutting down...');
    bot.stop();
    process.exit(0);
});

// Start everything
async function main() {
    try {
        // Start the Telegram bot
        await bot.start();
        console.log('[MCP Entry] Telegram bot connected');

        // Start the MCP server (this blocks)
        await mcp.start();
    } catch (error) {
        console.error('[MCP Entry] Failed to start:', error);
        process.exit(1);
    }
}

main();
