import { cronJobs } from "convex/server"
import { internal } from "./_generated/api"

const crons = cronJobs()
// Daily reminders: every hour, each subscriber whose local reminder hour it is.
crons.hourly("push reminders", { minuteUTC: 0 }, internal.pushNode.sendDue, {})
// Bounded batches drain historic audio and expire operational counters and metrics.
crons.hourly("privacy retention", { minuteUTC: 25 }, internal.privacy.retention, {})
export default crons
