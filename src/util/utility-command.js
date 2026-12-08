const discord = require("discord.js");

const configuration = require("../config.js");

const env = require("./env-util.js");
const Utility = require("./utility.js");
const BotState = require("./bot-state.js");
const DiscordUtility = require("./utility-discord.js");

/**
 * Utilities related to the current command.
 * Instances of this utility are made for each command run.
 */
class CommandUtility {
    /**
     * @param {*} command The command that this utility is attached to.
     * @param {discord.Message} message The message that this utility is attached to.
     */
    constructor(command, message) {
        /**
         * The command that this utility is attached to.
         * @type {*}
         */
        this.command = command;

        /**
         * The message that this utility is attached to.
         * @type {discord.Message}
         */
        this.message = message;

        /**
         * The Discord client for convenience
         * @type {discord.Client}
         */
        this.client = BotState.client;
    }

    /**
     * The current prefix of the bot.
     * @type {string}
     */
    get prefix() {
        return BotState.request("prefix");
    }

    getPermissionLevel(message = this.message) {
        return DiscordUtility.getPermissionLevel(message);
    }
    isFromExclusive(message = this.message) {
        return DiscordUtility.isFromExclusive(message);
    }
    isFromEventManager(message = this.message) {
        return DiscordUtility.isFromEventManager(message);
    }

    /** @param {import("discord.js").Message} message  */
    makeMessageLink(message = this.message) {
        return DiscordUtility.makeMessageLink(message);
    }
    /** @param {import("discord.js").TextChannel} channel  */
    makeChannelLink(channel = this.message.channel) {
        return DiscordUtility.makeChannelLink(channel);
    }

    /**
     * Try as hard as possible to grab the user's avatar. The URL returned may not match the format specified.
     * Dynamic avatars (animated avatars) are only returned if specified, and we can confidently grab one.
     * @param {import("discord.js").ImageURLOptions} options 
     */
    avatarURL(options) {
        return DiscordUtility.avatarURL(this.message.member || this.message.author, options);
    }

    /**
     * Get the message that this message is replying to
     * @param {import("discord.js").Message} message
     * @returns {Promise<import("discord.js").Message?>}
     */
    async getReply(message = this.message) {
        return await DiscordUtility.getReply(message);
    }
    /**
     * Gets the input image for a command and converts it to PNG if necessary.
     * @param {number} [amount=1] The amoount of images to fetch. Note that more images *can* be added to the command, they will just be ignored if this isnt increased.
     * @param {boolean?} allowGif `true` = keep gifs as gifs, `false` or default = convert gifs to png. If true, then only supporters can use `.gif` files. `false` by default
     * @param {boolean?} allowBlocking Replies to the message if input is invalid or failed. If this is used, then imageBuffer === false  means the message was replied to with an error. `true` by default
     * @returns {Promise<Buffer[]>} at least 1 image buffer
     */
    async getInputImagesForCommand(amount = 1, allowGif = false, allowBlocking = true) {
        return await DiscordUtility.getInputImagesForCommand(this.message, amount, allowGif, allowBlocking);
    }

    /**
     * jg: Request approva in a channel to do thing
     * @param {import("discord.js").Message} replyMessage a message the bot sent to ask for approval
     * @param {import("discord.js").Message} incomingMessage a message the bot received (the command message probably)
     * @param {string} requestDetails Any deails about the request
     * @param {(string | Buffer<ArrayBufferLike>)[]?} files Any files attached to the request for review
     * @returns {Promise<boolean>}
     */
    requestApproval(replyMessage, incomingMessage, requestDetails, files) {
        // TODO: Maybe this could be cleaner to use this.message and such now in modern penguinbot code
        if (this.state.isInPersonalMode)
            return new Promise((resolve) => resolve(incomingMessage.guildId === "1104194940172521524"
                || incomingMessage.guildId === "746156168560508950"
                || incomingMessage.guildId === "882334041318232075"
                || incomingMessage.guildId === "1471008862294376591"));

        return new Promise(async (resolve) => {
            const requestChannel = await this.client.channels.cache.get(configuration.channels.aiRequests);
            if (!requestChannel) throw new Error("Couldnt find the logging channel?");

            const messageLink = this.makeMessageLink(incomingMessage);
            const rows = [
                new discord.MessageActionRow().addComponents([
                    new discord.MessageButton({
                        customId: 'accept',
                        style: 'PRIMARY',
                        label: "Allow",
                    }),
                    new discord.MessageButton({
                        customId: 'deny',
                        style: 'DANGER',
                        label: "Deny",
                    }),
                ]),
            ];

            const middleSection = `**<@${incomingMessage.author.id}>:** ${requestDetails}`;
            const requestMessage = await requestChannel.send({
                content: `# Request: ${messageLink} ⌛`
                    + `\n` + middleSection
                    + `\n` + `<@462098932571308033>`,
                components: rows,
                files
            });

            let completedInteraction = false;
            const col = requestMessage.createMessageComponentCollector({
                filter: i => i.user.id === "462098932571308033",
                time: 10 * 60 * 1000
            });
            col.on('collect', async (i) => {
                if (i.customId === "accept") {
                    completedInteraction = true;
                    resolve(true);

                    i.update({
                        content: `# Request: ${messageLink} ✅ APPROVED`
                            + `\n` + middleSection
                    });
                } else {
                    // let them know
                    await replyMessage.edit("Your request was denied."
                        + "\n" + "-# haha L");

                    completedInteraction = true;
                    resolve(false);

                    i.update({
                        content: `# Request: ${messageLink} ❌ DENIED`
                            + `\n` + middleSection
                    });
                }
            })
            col.on('end', async () => {
                if (completedInteraction) return;

                // let them know
                await replyMessage.edit("Your request was Taking Too Long. So i killed it"
                    + "\n" + "-# haha L");
                resolve(false);

                requestMessage.edit({
                    content: `# Request: ${messageLink} ❌ took too damn long`
                        + `\n` + middleSection
                });
            });
        });
    }

    /**
     * Check if this message is sent by someone who can interact with the specified user
     * @param {string|discord.User} userOrId 
     * @returns {boolean}
     */
    canInteract(userOrId) {
        // NOTE: This is the inverse of interactionsBlocked so return true if userOrId is meaningless
        if (!userOrId)
            return true;

        // get the actual ID to target
        const id = typeof userOrId !== 'string' ? userOrId.id : userOrId;
        if (!id || typeof id !== 'string')
            return true;

        // users can interact with themselves regardless
        if (id === this.message.author.id)
            return true;

        // otherwise, check if they have interactions blocked
        return !Utility.interactionsBlocked(id); 
    }

    // command rejecting
    /** @private */
    async _commandBlockReject(reason) {
        if (typeof this.command.reject === "function")
            await this.command.reject(this.message, reason, this);
        return true;
    }
    /** @private */
    _inclusiveAllowsUser(userId, userRoles, requiredRoles) {
        const containsUser = requiredRoles.includes(userId);
        if (containsUser) return true;
        for (const userRole of userRoles) {
            if (requiredRoles.includes(userRole)) return true;
        }
        return false;
    }
    /**
     * Generic "cannot use this command" handler for use by text + slash commands. Returns true on blocked message.
     * Runs command.reject on block if available, otherwise runs message.reply
     * @returns {Promise<boolean>} Whether or not the command was blocked.
     */
    async handleCommandBlock() {
        // NOTE: This is structured for higher priority checks first
        // if user's permission is less than required permission
        const permission = this.command.attributes.permission || 0;
        const userPermission = this.getPermissionLevel();
        if (userPermission < permission) {
            // if permission inclusive allows them to use the command anyway, then dont return blocked
            const allowedAnyway = this.command.attributes.permissionInclusive
                && this._inclusiveAllowsUser(this.message.author.id, this.message.member.roles.cache.map(role => role.id), this.command.attributes.permissionInclusive);
            if (!allowedAnyway)
                return await this._commandBlockReject(`You need a permission level of ${permission} to run this command, yours is currently ${userPermission}.`);
        }
        // if the command is for specific roles
        const insideMainServer = (this.message.guild && (configuration.servers.production.includes(this.message.guildId)
            || (configuration.servers.testing.includes(this.message.guildId))));
        if (this.command.attributes.exclusive === true && !BotState.state.isInPersonalMode
            || this.command.attributes.eventManagers === true) {
            // supporters; if the user is outside of our target server, then they need to be explicitly defined in exclusiveUsers
            const shouldAllowNonSupporter = (insideMainServer && this.isFromExclusive())
                || (this.command.attributes.exclusiveInclusive && this._inclusiveAllowsUser(this.message.author.id, this.message.member.roles.cache.map(role => role.id), this.command.attributes.exclusiveInclusive));
            const shouldAllowNonEventManager = (insideMainServer && this.isFromEventManager());
            if (this.command.attributes.exclusive === true && !BotState.state.isInPersonalMode && (!shouldAllowNonSupporter))
                return await this._commandBlockReject("Only supporters & server boosters can run this command.");
            if (this.command.attributes.eventManagers === true && (!shouldAllowNonEventManager))
                return await this._commandBlockReject("Only event managers can run this command.");
        }
        // jg: ai chat perm
        if (this.command.attributes.jgAiChatCommand === true && !BotState.state.isInPersonalMode) {
            let canBeUsed = configuration.permissions.trustedAiChatUsers.includes(this.message.author.id);
            if (!canBeUsed)
                return await this._commandBlockReject("Only trustedAiChatUsers can run this command.");
        }
        // jg: ai cover perm
        if (this.command.attributes.jgAiCoverCommand === true && !BotState.state.isInPersonalMode) {
            const ethicalCoverUser = configuration.permissions.ethicalCoverUsers.includes(this.message.author.id);
            const hasEthicalCoverRole = this.message.member.roles.cache.some(role => configuration.permissions.ethicalCoverRoles.includes(role.id));

            let canBeUsed = ethicalCoverUser || hasEthicalCoverRole;
            if (!canBeUsed)
                return await this._commandBlockReject("Only ethicalCoverUsers can run this command.");
        }
        // jg: ollama capability
        if (this.command.attributes.jgollamaConfigsInvolved) {
            let canBeUsed = env.getBool("OLLAMA_ENABLED");
            for (const aiModel of this.command.attributes.jgollamaConfigsInvolved) {
                if (configuration.funkyCapabilities.ollamaConfigs[aiModel] !== true) {
                    canBeUsed = false;
                    break;
                }
            }
            if (!canBeUsed)
                return await this._commandBlockReject("This command uses **local AI models** not available or enabled on this system at this moment.");
        }
        // if the command is locked to certain channels
        // TODO: This shouldnt matter for most slash commands. The only problem is that slash commands should always be ephemeral replies if done outside of the channel
        if (this.command.attributes.lockedToChannels
            || this.command.attributes.lockedToHelp
            || this.command.attributes.lockedToCommands
            || this.command.attributes.spaceOwner) {
            // NOTE: Users above perm 3 can bypass commands specifically locked to #commands
            // NOTE: insideUnlockedChannel is only really compatible with lockedToChannels and may be more/less restrictive than expected on other gates
            const insideUnlockedChannel = this.command.attributes.unlockedChannels
                && (this.command.attributes.unlockedChannels.includes(this.message.channel.id)
                    || this.command.attributes.unlockedChannels.includes(this.message.channel.parentId));

            const hasPermissionBypass = this.command.attributes.lockedToCommands && userPermission >= 3;
            const allowedToBypass = insideUnlockedChannel || hasPermissionBypass;

            // #spaces commands
            if (this.command.attributes.spaceOwner) {
                const insideSpacesChannel = insideMainServer && this.message.channel.parentId === configuration.channels.spaces;
                const spaceIsOwnedByUser = insideSpacesChannel && this.message.channel.ownerId === this.message.author.id;
                if (!spaceIsOwnedByUser && !allowedToBypass)
                    return await this._commandBlockReject(`This command can only be used in <#${configuration.channels.spaces}> that you have created.`);
            }

            const isHelpChannel = this.message.channel.parentId === configuration.channels.help;
            const isCommandsChannel = this.message.channel.id === configuration.channels.commands
                || this.message.channel.parentId === configuration.channels.commands
                || this.message.channel.id === configuration.channels.commandsDev
                || this.message.channel.parentId === configuration.channels.commandsDev
                || configuration.permissions.lockedToCommands.includes(this.message.channel.id);
            const isBeingRanOutsideOfSpecificChannels = this.command.attributes.lockedToChannels
                && !this.command.attributes.lockedToChannels.includes(this.message.channel.id);
            if (!allowedToBypass) {
                if (isBeingRanOutsideOfSpecificChannels && !BotState.state.isInPersonalMode)
                    return await this._commandBlockReject(`This command can only be used in certain channels. See \`${BotState.request("prefix")}help ${this.command.name}\` for info.`);
                if (this.command.attributes.lockedToHelp && (!isHelpChannel) && !BotState.state.isInPersonalMode)
                    return await this._commandBlockReject(`This command can only be used in <#${configuration.channels.help}>.`);
                // NOTE: We dont care about restricting commands channels for servers other than our server
                if (this.command.attributes.lockedToCommands && (insideMainServer && !isCommandsChannel) && !BotState.state.isInPersonalMode)
                    return await this._commandBlockReject(`This command can only be used in the commands channel.`);
            }
        }

        // all checks passed so we're allowed to use this command
        return false;
    }
}

module.exports = CommandUtility;
