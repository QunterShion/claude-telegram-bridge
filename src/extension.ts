import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { TelegramBotClient } from './telegram/bot';
import { TelegramMCPServer } from './mcp/server';
import { spawn, ChildProcess } from 'child_process';

// Global state
let bot: TelegramBotClient | null = null;
let mcpProcess: ChildProcess | null = null;
let mcpServer: TelegramMCPServer | null = null;
let statusBarItem: vscode.StatusBarItem | null = null;
let outputChannel: vscode.OutputChannel | null = null;

/**
 * Extension activation
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
    outputChannel = vscode.window.createOutputChannel('Claude Telegram Bridge');
    outputChannel.appendLine('[Extension] Claude Telegram Bridge activating...');

    // Create status bar item
    statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Left,
        100
    );
    statusBarItem.text = '$(radioactive) Telegram: Initializing...';
    statusBarItem.show();

    // Read configuration
    const config = vscode.workspace.getConfiguration('claudeTelegram');
    const botToken = config.get<string>('botToken');

    if (!botToken) {
        const message = 'Please configure your Telegram Bot Token to use Claude Telegram Bridge.';
        outputChannel.appendLine(`[Extension] Warning: ${message}`);
        vscode.window.showWarningMessage(message);

        // Show configuration prompt
        const action = await vscode.window.showInformationMessage(
            'Claude Telegram Bridge requires configuration',
            'Open Settings',
            'Ignore'
        );

        if (action === 'Open Settings') {
            await vscode.commands.executeCommand(
                'workbench.action.openSettings',
                'claudeTelegram.botToken'
            );
        }

        statusBarItem.text = '$(error) Telegram: Not Configured';
        return;
    }

    try {
        // Initialize Telegram Bot
        await initializeBot(botToken);
        await initializeMCPServer();

        // Register commands
        registerCommands(context);

        statusBarItem.text = '$(check) Telegram: Connected';
        statusBarItem.tooltip = 'Claude Telegram Bridge is running';

        const successMessage = 'Claude Telegram Bridge started successfully!';
        outputChannel.appendLine(`[Extension] ${successMessage}`);
        vscode.window.showInformationMessage(successMessage);

    } catch (error) {
        const errorMessage = `Failed to start: ${error instanceof Error ? error.message : String(error)}`;
        outputChannel.appendLine(`[Extension] Error: ${errorMessage}`);
        statusBarItem.text = '$(error) Telegram: Error';
        statusBarItem.tooltip = errorMessage;
        vscode.window.showErrorMessage(errorMessage);
    }
}

/**
 * Initialize the Telegram Bot
 */
async function initializeBot(token: string): Promise<void> {
    outputChannel?.appendLine('[Extension] Initializing Telegram Bot...');

    bot = new TelegramBotClient(token);

    // Listen for messages
    bot.on('message', (msg) => {
        outputChannel?.appendLine(`[Bot] Message from ${msg.from}: ${msg.text.substring(0, 50)}...`);
    });

    // Listen for errors
    bot.on('error', (error) => {
        outputChannel?.appendLine(`[Bot] Error: ${error.message}`);
    });

    await bot.start();
    outputChannel?.appendLine('[Extension] Telegram Bot initialized');
}

/**
 * Initialize the MCP Server
 */
async function initializeMCPServer(): Promise<void> {
    if (!bot) {
        throw new Error('Bot not initialized');
    }

    outputChannel?.appendLine('[Extension] Initializing MCP Server...');

    // Create MCP Server instance
    mcpServer = new TelegramMCPServer(bot);

    // Get extension path
    const extensionPath = getExtensionPath();
    const mcpScriptPath = path.join(extensionPath, 'dist', 'mcp', 'server.js');

    // Check if MCP script exists
    if (!fs.existsSync(mcpScriptPath)) {
        outputChannel?.appendLine('[Extension] MCP script not found, using inline execution');
        // For development, we'll skip the separate MCP process
        // The MCP server can be started separately for testing
        return;
    }

    // For now, we'll just document the MCP Server connection info
    outputChannel?.appendLine('[Extension] MCP Server ready');
    outputChannel?.appendLine('[Extension] To connect from Claude Code, add this to your settings.json:');
    outputChannel?.appendLine(`
{
  "mcpServers": {
    "telegram-bridge": {
      "command": "node",
      "args": ["${mcpScriptPath.replace(/\\/g, '\\\\')}"]
    }
  }
}
    `.trim());

    // Show message to user about MCP configuration
    const docUri = vscode.Uri.parse('command:workbench.action.openSettings?["mcpServers"]');
    vscode.window.showInformationMessage(
        'MCP Server ready! Add telegram-bridge to your Claude Code MCP settings to use Telegram tools.',
        'Open Settings',
        'Copy Config'
    ).then(async (action) => {
        if (action === 'Open Settings') {
            await vscode.commands.executeCommand('workbench.action.openSettings', 'mcpServers');
        } else if (action === 'Copy Config') {
            const config = JSON.stringify({
                mcpServers: {
                    'telegram-bridge': {
                        command: 'node',
                        args: [mcpScriptPath]
                    }
                }
            }, null, 2);
            await vscode.env.clipboard.writeText(config);
            vscode.window.showInformationMessage('MCP config copied to clipboard!');
        }
    });
}

/**
 * Register VSCode commands
 */
function registerCommands(context: vscode.ExtensionContext): void {
    // Send message command
    const sendMessageCmd = vscode.commands.registerCommand(
        'claudeTelegram.sendMessage',
        async (chatId?: string, message?: string) => {
            if (!bot) {
                vscode.window.showErrorMessage('Bot not initialized');
                return;
            }

            // If no arguments provided, prompt for them
            if (!chatId || !message) {
                const chatIdInput = await vscode.window.showInputBox({
                    prompt: 'Enter Chat ID',
                    placeHolder: '123456789'
                });

                if (!chatIdInput) return;

                const messageInput = await vscode.window.showInputBox({
                    prompt: 'Enter message',
                    placeHolder: 'Hello from Claude Telegram Bridge!'
                });

                if (!messageInput) return;

                chatId = chatIdInput;
                message = messageInput;
            }

            try {
                await bot.sendMessage(chatId, message);
                vscode.window.showInformationMessage('Message sent!');
            } catch (error) {
                vscode.window.showErrorMessage(`Failed to send: ${error}`);
            }
        }
    );

    // Restart bot command
    const restartBotCmd = vscode.commands.registerCommand(
        'claudeTelegram.restartBot',
        async () => {
            if (!bot) {
                vscode.window.showErrorMessage('Bot not initialized');
                return;
            }

            try {
                await bot.restart();
                vscode.window.showInformationMessage('Bot restarted!');
            } catch (error) {
                vscode.window.showErrorMessage(`Failed to restart: ${error}`);
            }
        }
    );

    // List chats command
    const listChatsCmd = vscode.commands.registerCommand(
        'claudeTelegram.listChats',
        async () => {
            if (!bot) {
                vscode.window.showErrorMessage('Bot not initialized');
                return;
            }

            const chats = bot.getChatIds();
            if (chats.length === 0) {
                vscode.window.showInformationMessage('No chats registered yet');
                return;
            }

            const message = chats.map(c => {
                const info = bot!.getChatInfo(c);
                return `${c} (${info?.username || 'Unknown'})`;
            }).join('\n');

            await vscode.env.clipboard.writeText(message);
            vscode.window.showInformationMessage(`Found ${chats.length} chats, copied to clipboard!`);
        }
    );

    // Show logs command
    const showLogsCmd = vscode.commands.registerCommand(
        'claudeTelegram.showLogs',
        () => {
            outputChannel?.show();
        }
    );

    context.subscriptions.push(sendMessageCmd, restartBotCmd, listChatsCmd, showLogsCmd);
}

/**
 * Get the extension path
 */
function getExtensionPath(): string {
    // In development, this will be the workspace root
    // In production, this will be the extension's installation path
    const ext = vscode.extensions.getExtension('claude-telegram-bridge');
    return ext?.extensionPath || __dirname;
}

/**
 * Extension deactivation
 */
export function deactivate(): void {
    outputChannel?.appendLine('[Extension] Deactivating...');

    // Stop MCP process
    if (mcpProcess) {
        mcpProcess.kill();
        mcpProcess = null;
    }

    // Stop bot
    if (bot) {
        bot.stop();
        bot = null;
    }

    // Dispose status bar
    if (statusBarItem) {
        statusBarItem.dispose();
        statusBarItem = null;
    }

    // Dispose output channel
    if (outputChannel) {
        outputChannel.dispose();
        outputChannel = null;
    }

    mcpServer = null;
}
