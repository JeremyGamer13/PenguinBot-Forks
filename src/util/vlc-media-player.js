const VLC = require("vlc-client");

const env = require("./env-util.js");
const tryCatch = require("./try-catch.js");

const vlcBlockedTerms = tryCatch(() => require("../resources/vlc-blocked-terms.json")) || [];

class VLCMediaPlayer {
    static client = !env.getBool("VLC_MEDIA_ENABLED") ? null : new VLC.Client({
        ip: env.get("VLC_MEDIA_IP"),
        port: env.getNumber("VLC_MEDIA_PORT"),
        password: env.get("VLC_MEDIA_PASSWORD"),
    });

    /**
     * Determines if a song URI is within the VLC_MEDIA_ALLOWED_FOLDER and is allowed to display on bot status.
     * @param {string} uri 
     * @returns {boolean}
     */
    static isAllowed(uri) {
        if (!uri) return false;
        if (!uri.startsWith(env.get("VLC_MEDIA_ALLOWED_FOLDER"))) return false;
        if (vlcBlockedTerms.find(term => ` ${uri.toLowerCase()} `.includes(term.toLowerCase()))) return false;
        return true;
    }
    /**
     * Determines if a song name is allowed to display on bot status.
     * @param {string} name 
     * @returns {boolean}
     */
    static isAllowedName(name) {
        if (!name) return false;
        if (vlcBlockedTerms.find(term => ` ${name.toLowerCase()} `.includes(term.toLowerCase()))) return false;
        return true;
    }
    /**
     * Cleans up a file name for display (very subjective cleanup)
     * @param {string} name 
     * @returns {string}
     */
    static cleanUpName(name) {
        if (!name) return "";
        return `${name}`
            .replace(/^(JP_Song|JP_SongMashup|Vocaloid Song \-|Vocaloid Song Mashup \-)\s+/, "")
            .replace(/\.[a-z0-9]+$/i, "")
            .replace(/\s*\[.*?\]\s*/g, "")
            .replace(/\s-(\s|)$/m, "")
            .trim();
    }
    /**
     * Styles up a file name for display in embeds & such
     * @param {string} name 
     * @param {boolean?} link whether or not to look for links
     * @returns {string}
     */
    static styleUpName(name, link = false) {
        if (!name) return "";
        const cleanedUp = this.cleanUpName(name);
        const markdownDisplayLooseClean = `${cleanedUp}`
            .normalize("NFKC")
            .replace(/\\/g, "\\\\")
            .replace(/\]\(/g, "\\]\\(")
            .replace(/[⁄∕⧸]/g, "/")
            .replace(/[：꞉]/g, ":")
            .replace(/＼/g, "\\");
        const markdownDisplayClean = `${markdownDisplayLooseClean}`
            .replace(/\_/g, "\\_")
            .replace(/\~/g, "\\~")
            .replace(/\`/g, "\\`")
            .replace(/\*/g, "\\*");

        // try to find youtube IDs encased like [dQw4w9WgXcQ]
        const potentialYouTubeIdMatch = name.match(/\[([a-zA-Z0-9_-]{11})\]/);
        const titleMentionMarkdown = potentialYouTubeIdMatch ? `[${markdownDisplayLooseClean}](<https://youtu.be/${potentialYouTubeIdMatch[1]}>)` : `${markdownDisplayClean}`;
        
        // match an emoji with the series/artist/genre/etc
        let chosenEmoji = "🎶";
        if (name.startsWith("AI - "))
            chosenEmoji = "🗑️";
        else if (name.startsWith("AMONG US "))
            chosenEmoji = "👁‍🗨";
        else if (name.startsWith("Animal Crossing "))
            chosenEmoji = "🐶";
        else if (name.startsWith("Baldi’s Basics "))
            chosenEmoji = "📏";
        else if (name.startsWith("BattleBlock Theater "))
            chosenEmoji = "🎭";
        else if (name.startsWith("Blocksworld "))
            chosenEmoji = "🧱";
        else if (name.startsWith("Castle Crashers "))
            chosenEmoji = "⚔️";
        else if (name.startsWith("CG5 ") || name.startsWith("FNF - ") || name.startsWith("PaRappa The Rapper "))
            chosenEmoji = "🎤";
        else if (name.startsWith("Daft Punk ") || name.startsWith("The Living Tombstone "))
            chosenEmoji = "🤖";
        else if (name.startsWith("Cult of the Lamb "))
            chosenEmoji = "🐑";
        else if (name.toLowerCase().startsWith("deltarune "))
            chosenEmoji = "♠️";
        else if (name.startsWith("Doki Doki Literature Club! "))
            chosenEmoji = "✒️";
        else if (name.startsWith("DOORS ") || name.startsWith("Hello Neighbor "))
            chosenEmoji = "🚪";
        else if (name.startsWith("Duck Life "))
            chosenEmoji = "🐤";
        else if (name.startsWith("Five Nights at Freddy's ") || name.startsWith("Five Nights at Freddys "))
            chosenEmoji = "🐻";
        else if (name.startsWith("Fortnite "))
            chosenEmoji = "🪂";
        else if (name.startsWith("Ironmouse "))
            chosenEmoji = "🦇";
        else if (name.startsWith("JP_Song ") || name.startsWith("Vocaloid Song -"))
            chosenEmoji = "🎹";
        else if (name.startsWith("JP_SongMashup ") || name.startsWith("Vocaloid Song Mashup -"))
            chosenEmoji = "🌀";
        else if (name.startsWith("Kevin MacLeod "))
            chosenEmoji = "🎼";
        else if (name.startsWith("KSI "))
            chosenEmoji = "👑";
        else if (name.startsWith("Mario Paint "))
            chosenEmoji = "🎨";
        else if (name.startsWith("Minecraft "))
            chosenEmoji = "⛏️";
        else if (name.startsWith("Pac-Man Party "))
            chosenEmoji = "🕹️";
        else if (name.startsWith("PenguinMod "))
            chosenEmoji = "🐧";
        else if (name.startsWith("Phoenix Wright "))
            chosenEmoji = "⚖️";
        else if (name.startsWith("Portal "))
            chosenEmoji = "🔵";
        else if (name.startsWith("PvZ "))
            chosenEmoji = "🌻";
        else if (name.startsWith("ROBLOX "))
            chosenEmoji = "🟥";
        else if (name.startsWith("Scratchin' Melodii "))
            chosenEmoji = "💿";
        else if (name.startsWith("SiivaGunner "))
            chosenEmoji = "⁉️";
        else if (name.startsWith("Touhou Project "))
            chosenEmoji = "⛩️";
        else if (name.startsWith("Um Jammer Lammy "))
            chosenEmoji = "🎸";
        else if (name.startsWith("Undertale "))
            chosenEmoji = "❤️";
        else if (name.startsWith("WALLS "))
            chosenEmoji = "🔨";
        else if (name.startsWith("Will You Snail "))
            chosenEmoji = "🐌";
        else if (name.toLowerCase().includes("funk") || name.toLowerCase().includes("phonk") || name.toLowerCase().includes("bass boost"))
            chosenEmoji = "☠️";
        else if (name.toLowerCase().includes("ost") || name.toLowerCase().includes("soundtrack"))
            chosenEmoji = "🎧";
        else if (name.toLowerCase().includes(" song - "))
            chosenEmoji = "🎙️";
        else if (name.toLowerCase().includes("verity"))
            chosenEmoji = "🙂";

        // return the display
        return `${chosenEmoji} ${link ? titleMentionMarkdown : markdownDisplayClean}`
    }
}

module.exports = VLCMediaPlayer;
