class ToolReact {
    /**
     * @returns {import("ollama-chatting").Tool}
     */
    static getRepresentation() {
        return {
            type: 'function',
            function: {
                name: 'react',
                description: 'React to the current user\'s message with an emoji. This attaches the specified emoji to their message.',
                callback: this.execute.bind(this),
                parameters: {
                    type: 'object',
                    required: ['emoji'],
                    properties: {
                        emoji: { type: 'string', description: 'The emoji to react with.' },
                    },
                },
            },
        }
    }

    /**
     * @param {import("ollama-chatting").ToolCall} call 
     */
    static async execute(call) {
        /** @type {import('discord.js').Message} */
        const message = call.tool_context.message;

        try {
            await message.react(call.function.arguments.emoji);
            return `Reacted with the specified emoji.`;
        } catch (err) {
            return `Error: ${err}`;
        }
    }
}

module.exports = ToolReact;
