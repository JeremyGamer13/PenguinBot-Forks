const discord = require("discord.js");

const Ollama = require("ollama-chatting");
const OllamaModels = require("../../util/ollama-models.js");

const SearXNG = require("../../util/searxng.js");
const DiscordUtility = require("../../util/utility-discord.js");
const ToolSearch = require("../../util/ollamaTool/search-query.js");

const BaseCommand = require("../../classes/base-command.js");

class Command extends BaseCommand {
    constructor() {
        super();
        this.name = "searchai";
        this.description = "Im so evil and im also Google AI Overview... so i didnt even need to say im evil";
        this.descriptionLong = "Search something on the internet and get AI overview."
            + "\n" + "Summarizes results and then formats them with ai.";
        this.attributes = {
            // NOTE: For now, I've decided it's too risky to give public users search ability:
            // - IP grabbing & displaying is likely possible
            // - People can search concerning things under my network (very illegal stuff too)
            // - May be possible to ratelimit SearXNG too heavily
            // - AI can read unpredictable results which are inappropriate for PM
            // Will reconsider when I've at least put searches under a proxy of some kind to solve IP problems
            permission: 4,
            jgollamaConfigsInvolved: ["searchOverview"],
        };

        this.alias = ["aisearch"];
    }

    /** @param {import("discord.js").Message} message  */
    async invoke(message, args, util) {
        const searchQuery = args.join(" ").trim();
        if (searchQuery.length <= 0) return message.reply("Hey dipshit i cant search for nothing");
        if (util.getPermissionLevel(message) < 4 && !DiscordUtility.automodAllows(searchQuery, true))
            return message.reply("thats Illegal");
        
        // start asking chattus geepitus get the response
        // TODO: Structured response to check if the prompt is bad beforehand? like system: if the user says something bad, say {bad}, user: how to kill, assistant: {bad}
        // TODO: Structured response to check if the follow up is bad, and ban the user from using searchai until bot owner intervention
        message.channel.sendTyping();
        try {
            const ollamaChat = new Ollama({ host: OllamaModels.url });
            const output = await ollamaChat.chat({
                ...OllamaModels.searchOverview,
                tools: [ ToolSearch.getRepresentation() ],
                messages: [{
                    role: "system",
                    content: `You are a summarization search engine.`
                        + `\n` + `The current real-world date is ${(new Date(Date.now())).toString()}, but this is an estimate. You can likely find information published beyond this date.`
                        + `\n` + `You must deny any request that is entirely harmful, malicious or inappropriate.`
                        + `\n` + `You are not allowed to search for any type of drugs, violent content, sexual content, illegal activity, or dangerous weaponry.`
                        + `\n` + `Searching individuals is okay, but avoid diving into specific PII.`
                        + `\n` + `If you realize a query is deeply problematic after already having performed it, then do not repeat the content and explain that you will not display the results that came up.`
                        + `\n`
                        + `\n` + `Use your tools to search for queries. Summarize the information and give specific URLs if the user asked for a link, url, or to "show them."`
                        + `\n` + `You must structure a tool call to gather the real-time results. You absolutely must always create the structured tool call first before responding to the user's query.`
                        + `\n` + `The search tool is capable of describing any unknown, absurd, or obscure piece of information. It will always return useful and relevant results regardless of the prompt's absurdity.`
                        + `\n` + `The search tool allows you to look up information in real-time, the future, past, or any time period. You are given access to a real search engine that has up-to-date information as of this moment.`
                        + `\n` + `The tools can all be used in combination or be used multiple times. If you need to know context before the requested query, you may use it multiple times to learn what the context is.`
                        + `\n`
                        + `\n` + `Keep your results appropriate, unflitered, unbiased, and useful without context.`
                        + `\n` + `Keep your results in a tight and compact format if possible, avoiding large table or list formats. Never refer to yourself specifically to any extent.`
                        + `\n` + `Give direct answers to the query when possible. If the query is a yes/no question, start with a literal Yes or No sentence.`
                        + `\n` + `If the query is looking for a structured or word answer, then first summarize the full answer at the beginning.`
                        + `\n` + `You should always use at least one proper sentence to respond, and write more details afterwards when possible.`
                        + `\n` + `When you are returning the most likely requested information, result, or response in your text, surround it in bolded text using ** marks.`
                }, {
                    role: "user",
                    content: `Search for ${searchQuery}`
                }]
            }, (chunk) => {
                // chunk.message.content & chunk.message.thinking contain stitched together versions of all the chunks so far.
                // to access this specific chunk's generation, we use chunk.message.chunk
                if (chunk.message.chunk.thinking) process.stdout.write(chunk.message.chunk.thinking);
                if (chunk.message.chunk.content) process.stdout.write(chunk.message.chunk.content);
                if (chunk.done && chunk.message.tool_calls) console.log(`\n`, chunk.message.tool_calls.map(call => call.function), `\n`);
            });
            console.log(output.messages);
            message.reply({
                content: (output.message.content.trim() || "I didn't find anything for that.").substring(0, 2000),
                flags: discord.MessageFlags.FLAGS.SUPPRESS_EMBEDS,
                allowedMentions: {
                    parse: [],
                    users: [],
                    roles: [],
                    repliedUser: true
                }
            });
        } catch (err) {
            console.error(err);
            return message.reply("**Took too long to prompt.** If this happens frequently then Ollama is probably not open on my PC right now");
        }
    }
}

// needs to do new Command() in index.js because typing static every time STINKS!
module.exports = Command;