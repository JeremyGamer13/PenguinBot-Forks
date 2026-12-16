const env = require("../env-util");

class ToolTellRob {
    /**
     * @returns {import("ollama-chatting").Tool}
     */
    static getRepresentation() {
        return {
            type: 'function',
            function: {
                name: 'tell-rob',
                description: 'Tells Rob the Robot a literal English sentence or question.',
                callback: this.execute.bind(this),
                parameters: {
                    type: 'object',
                    required: ['text'],
                    properties: {
                        text: { type: 'string', description: 'The sentence or question to ask Rob.' },
                    },
                },
            },
        }
    }

    /**
     * @param {import("ollama-chatting").ToolCall} call 
     */
    static async execute(call) {
        /** @type {import('discord.js').TextChannel} */
        const channel = call.tool_context.channel;
        /** @type {number} The max amount of times that this tool shouldve been called */
        const amountMax = call.tool_context.tellRobAmountMax || Infinity;

        if (call.tool_context.tellRobAmountCalled >= amountMax)
            return `SYSTEM NOTICE: The hard limit of ${amountMax} Rob interactions has been reached. No more messages can be sent to Rob. End the conversation now; do not call this tool again.`;

        // send the msg
        const robId = env.get("ROB_INTEGRATION_USER_ID");
        const startTime = Date.now();
        console.log("Rob Integration: Talking to rob about", call.function.arguments);
        await channel.send({
            content: `<@${robId}> ${call.function.arguments.text}`.substring(0, 2000),
            allowedMentions: {
                users: [robId],
                roles: [],
                repliedUser: false
            }
        });
        
        try {
            const collected = await channel.awaitMessages({
                filter: m => m.author.id === robId,
                max: 5, // NOTE: Rob can respond in chunks like "yeah i think that", "thats um", "pretty cool"
                idle: 8 * 1000, // Finish after 8 seconds without another response
                time: 45 * 1000, // 45 seconds
            });
            if (!collected.size)
                throw new Error("No messages");

            const spentTimeStr = ((Date.now() - startTime) / 1000).toFixed(2);
            let robContent = `Rob thought for ${spentTimeStr} seconds, and said:`
                + " " + `"${collected.map(message => `${message.cleanContent || message.content}`.substring(0, 512)).join("\n")}"`;

            // NOTE: jsb should still try to naturally wrap up the convo on the outside
            // DISCLOSURE: the tool responses are generated wiith ayei, hoping to make the model a bit more understanding of what the error messages meant
            if (call.tool_context.tellRobAmountCalled === amountMax) {
                robContent += `\n\nSYSTEM NOTICE: This was your final permitted Rob interaction. Do not call the Rob tool again. End the conversation naturally now.`;
            } else if (call.tool_context.tellRobAmountCalled === amountMax - 1) {
                robContent += `\n\nSYSTEM NOTICE: You have 1 Rob interaction remaining after this one. Wrap up the conversation now.`;
            } else if (call.tool_context.tellRobAmountCalled === amountMax - 2) {
                robContent += `\n\nSYSTEM NOTICE: You will run out of Rob interactions in 2 calls after this one. Begin wrapping up the conversation now.`;
            }
            console.log("Rob Integration: ToolTellRob:", robContent);
            call.tool_context.tellRobAmountCalled = (call.tool_context.tellRobAmountCalled || 0) + 1;
            return robContent;
        } catch (err) {
            console.log("Rob Integration: Rob did not response", err);
            return "Rob is offline, disabled, or temporarily unavailable. He did not respond to your message."
                + " " + "Do not attempt to continue the conversation. Wrap up the topic and say goodbye."
                + " " + "End the conversation naturally now.";
        }
    }
}

module.exports = ToolTellRob;
