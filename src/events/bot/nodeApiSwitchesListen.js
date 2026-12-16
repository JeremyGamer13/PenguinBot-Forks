const configuration = require("../../config.js");

const env = require("../../util/env-util.js");
const HostUtility = require("../../util/utility-host.js");
const fetchNodeApi = require("../../util/fetch-nodeapi.js");

const BaseBotEvent = require("../../classes/base-bot-event.js");

class BotEvent extends BaseBotEvent {
    constructor() {
        super();
        this.listener = "ready";
        this.once = true;

        /** @type {import("discord.js").TextChannel} */
        this.channel = null;
    }

    async invoke() {
        if (!env.getBool("JGNODEAPI_SWITCHES_LISTEN")) return;

        const mainChannel = await this.client.channels.fetch(configuration.channels.botTestingChannel);
        if (!mainChannel) throw new Error("No channel to log JGNODEAPI_SWITCHES_LISTEN in");

        console.log("JGNODEAPI_SWITCHES_LISTEN");

        this.channel = mainChannel;
        this.setupPolling();
    }

    lastIsCharging = false;
    lastIsLowBattery = false;
    lastIsCriticalBattery = false; // panic, assume shutdown will happen unexpectedly and close things down
    lastIsShuttingDownScheduled = false; // log that shutdown is occurring
    lastIsShuttingDownSoon = false; // close the mc server
    lastIsShuttingDownCritical = false; // JSB stop doing shit
    lastIsShuttingDownNow = false; // timer <= 0 (likely wont even get set before server closes)
    lastIsPrimaryNetwork = true;
    async evaluateJLaptopSwitches(switches) {
        // NOTE: MinecraftWatchdog also fetches switches from jg_node_api so itll handle shutdowns on its own timing
        // battery
        // NOTE: warn in this case because battery should always be above low or critical
        if (this.lastIsLowBattery !== switches.isLowBattery) {
            try {
                console.warn("WARNING: BATTERY IS LOWER THAN EXPECTED");
                if (switches.isLowBattery) {
                    await this.channel.send(`# <@${env.get("OWNER")}> BATTERY IS LOWER THAN EXPECTED`
                        + "\n" + `The automatic charging setup might be disconnected or device is being stressed heavily`);
                } else {
                    await this.channel.send(`Recovered from isLowBattery; likely heavy device stress`);
                }
            } catch (err) {
                console.error(`ALERT FAILED: ${switches.isLowBattery ? "BATTERY IS LOWER THAN EXPECTED" : "Recovered from isLowBattery; likely heavy device stress"}`, err);
            }
            this.lastIsLowBattery = switches.isLowBattery;
        }
        if (this.lastIsCriticalBattery !== switches.isCriticalBattery) {
            if (switches.isCriticalBattery) {
                console.warn("WARNING: BATTERY IS CRITICAL");

                const mustShutdown = env.getBool("JGNODEAPI_SWITCHES_LISTEN_JLAPTOP_SHUTDOWN_BATTERY");
                try {
                    await this.channel.send(`# <@${env.get("OWNER")}> BATTERY IS CRITICAL`
                        + "\n" + `- Battery critical ${mustShutdown ? "so we are force" : "but not"} shutting down (JGNODEAPI_SWITCHES_LISTEN_JLAPTOP_SHUTDOWN_BATTERY)`
                        + "\n" + `- Expecting MinecraftWatchdog to deny new server starts`
                        + "\n" + `- Expecting Minecraft server to shutdown semi-gracefully/improperly`);
                } catch (err) {
                    console.error(`ALERT FAILED: BATTERY IS CRITICAL`, err);
                }

                if (mustShutdown)
                    await HostUtility.shutdown();
            }
            this.lastIsCriticalBattery = switches.isCriticalBattery;
        }

        // automatic scheduled shutdown
        // NOTE: just log in this case because scheduled shutdowns are expected
        if (this.lastIsShuttingDownScheduled !== switches.isShuttingDownScheduled) {
            if (switches.isShuttingDownScheduled) {
                console.log("NOTICE: Automatic Shutdown is scheduled on device");
                try {
                    await this.channel.send(`# Automatic Shutdown is scheduled on device`
                        + "\n" + `- Expecting MinecraftWatchdog to deny new server starts`
                        + "\n" + `- Expecting Minecraft server to chat that server shutting down soon`);
                } catch (err) {
                    console.error(`ALERT FAILED: Automatic Shutdown is scheduled on device`, err);
                }
            }
            this.lastIsShuttingDownScheduled = switches.isShuttingDownScheduled;
        }
        if (this.lastIsShuttingDownSoon !== switches.isShuttingDownSoon) {
            if (switches.isShuttingDownSoon) {
                console.log("NOTICE: Shutdown is happening very soon");
                this.state.heavyExternalStuff = false;
                try {
                    await this.channel.send(`# Shutdown is happening very soon`
                        + "\n" + `- heavyExternalStuff = ${this.state.heavyExternalStuff}`
                        + "\n" + `- Expecting Minecraft server to shutdown gracefully`);
                } catch (err) {
                    console.error(`ALERT FAILED: Shutdown is happening very soon`, err);
                }
            }
            this.lastIsShuttingDownSoon = switches.isShuttingDownSoon;
        }
        if (this.lastIsShuttingDownCritical !== switches.isShuttingDownCritical) {
            if (switches.isShuttingDownCritical) {
                const mustShutdown = env.getBool("JGNODEAPI_SWITCHES_LISTEN_JLAPTOP_SHUTDOWN_SCHEDULED");
                console.log(`NOTICE: Shutdown critical ${mustShutdown ? "so we are force shutting down" : "; though bot will not exit"} (JGNODEAPI_SWITCHES_LISTEN_JLAPTOP_SHUTDOWN_SCHEDULED)`);
                
                try {
                    await this.channel.send(`# Shutdown critical ${mustShutdown ? "so we are force shutting down" : "; though bot will not exit"} (JGNODEAPI_SWITCHES_LISTEN_JLAPTOP_SHUTDOWN_SCHEDULED)`);
                } catch (err) {
                    console.error(`ALERT FAILED: Shutdown critical ${mustShutdown ? "so we are force shutting down" : "; though bot will not exit"} (JGNODEAPI_SWITCHES_LISTEN_JLAPTOP_SHUTDOWN_SCHEDULED)`, err);
                }

                if (mustShutdown)
                    await HostUtility.shutdown();
            }
            this.lastIsShuttingDownCritical = switches.isShuttingDownCritical;
        }

        // network
        if (this.lastIsPrimaryNetwork !== switches.isPrimaryNetwork) {
            // NOTE: We actually cant log to discord on lost primary network for obvious reasons
            if (!switches.isPrimaryNetwork) {
                console.warn("WARNING: Lost primary network? Stated by jg_node_api. Likely lost connection to discord gateway");
            } else {
                // TODO: This seems to not always log. I think there's some reconnect time that the bot is not accounting for.
                console.log("NOTICE: Reconnected to primary network (likely sudden network loss?)");
                try {
                    await this.channel.send(`Reconnected to primary network (likely sudden network loss?)`);
                } catch (err) {
                    console.error(`ALERT FAILED: Reconnected to primary network (likely sudden network loss?)`, err);
                }
            }
            this.lastIsPrimaryNetwork = switches.isPrimaryNetwork;
        }
    }

    async evaluateSwitches(switches) {
        if (env.getBool("JGNODEAPI_SWITCHES_LISTEN_JLAPTOP")) {
            await this.evaluateJLaptopSwitches(switches);
        }
    }
    setupPolling() {
        let pollingNodeApi = false;
        setInterval(async () => {
            if (pollingNodeApi) return;

            pollingNodeApi = true;
            try {
                const response = await fetchNodeApi("/api/switches");
                const switches = await response.json();
                await this.evaluateSwitches(switches);
            } catch (err) {
                console.warn("POLLING NODE API SWITCHES FAILED:", err);
            } finally {
                pollingNodeApi = false;
            }
        }, 5000);
    }
}

module.exports = BotEvent;