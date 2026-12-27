// The mutastic gate for opencode: `mutastic gate open` when a session's first prompt arrives, and
// `mutastic gate check` when the session goes idle. opencode can't hold an agent's stop, so a check
// that isn't done sends the cards back as the next prompt; mutastic counts those, and after a few
// lets the agent stop and says what's left. As in the Claude Code plugin, it stays out of the way
// where the gate doesn't apply (not a git repository, not a project mutastic reads, no mutastic)
// and never holds the agent when mutastic can't run: a gate that can't check holds nothing.
// mutastic decides what it reads, so a build it learns to read is gated with no change here.
//
// Install: opencode plugin opencode-mutastic (add -g for every project).
import { spawn } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// Where a missing mutastic is worth a word: a project it plainly reads. Elsewhere, nothing.
const BUILDS = ["pom.xml", "build.gradle", "build.gradle.kts", "settings.gradle", "settings.gradle.kts", "Cargo.toml", "Package.swift"]
const XCODE = /\.(xcodeproj|xcworkspace)$/
const INSTALL = "curl -fsSL https://mutastic.io/install.sh | sh"

/** What a command printed and how it exited; exit -1 when it couldn't start. */
function run(command, args, cwd, input = "") {
  return new Promise((resolve) => {
    let out = ""
    let err = ""
    const child = spawn(command, args, { cwd, stdio: ["pipe", "pipe", "pipe"] })
    child.stdout.on("data", (chunk) => (out += chunk))
    child.stderr.on("data", (chunk) => (err += chunk))
    child.on("error", () => resolve({ exit: -1, out: "", err: "" }))
    child.on("close", (exit) => resolve({ exit: exit ?? -1, out: out.trim(), err }))
    child.stdin.end(input)
  })
}

/** Whether mutastic said this isn't a project it reads: a mutastic from before the gate passed
 * quietly there exits 2 and says the directory "isn't a ... build". */
const notOurs = (answer) => answer.exit === 2 && /isn't a .* build/.test(answer.err)

export const MutasticGate = async ({ client, worktree }) => {
  const project = worktree
  const mutastic = process.env.MUTASTIC || "mutastic"
  // The sessions the gate opened, with what the agent's told of it; and those that just stopped on
  // an error or an abort, whose idle isn't the agent saying it's done.
  const gated = new Map()
  const stopped = new Set()

  const inGit = async () => (await run("git", ["rev-parse", "--verify", "-q", "HEAD"], project)).exit === 0
  const plainlyABuild = () => {
    try {
      return readdirSync(project).some((name) => BUILDS.includes(name) || XCODE.test(name))
    } catch {
      return false
    }
  }

  /** The gate's answer as a Claude Code hook gives it, which says the session it's for. */
  const gate = (action, sessionID) =>
    run(mutastic, ["gate", action, project, "--hook=claude"], project, JSON.stringify({ session_id: sessionID }))

  const tell = (message, variant = "info") =>
    client.tui.showToast({ body: { message, variant } }).catch(() => {})

  // A skill's text, from the copy packed with the plugin. opencode reads skills from its own
  // directories, not reliably from a plugin's, so the mutastic skill comes in the system prompt,
  // only where a task is gated, and the backlog skill as the /mutastic-backlog command.
  const skillText = (name) => {
    try {
      const file = join(dirname(fileURLToPath(import.meta.url)), "skills", name, "SKILL.md")
      return readFileSync(file, "utf8").replace(/^---[\s\S]*?---\s*/, "")
    } catch {
      return ""
    }
  }
  const skill = skillText("mutastic")
  const backlog = skillText("backlog")

  const isSubtask = async (id) => {
    const session = await client.session.get({ path: { id } }).catch(() => null)
    return Boolean(session?.data?.parentID)
  }

  return {
    // /mutastic-backlog: work through the project's missed mutants, one `mutastic next` at a time.
    // A command of that name in the person's own config stays theirs.
    config: async (config) => {
      if (!backlog) return
      config.command ??= {}
      config.command["mutastic-backlog"] ??= {
        description: "Work through the project's missed mutants one mutastic next at a time, tests only, until the budget runs out",
        template: `${backlog.trimEnd()}\n\nThe budget and module, if given: $ARGUMENTS`,
      }
    },
    // Where the task starts, once a session, told to the agent in its next system prompt.
    "chat.message": async ({ sessionID }) => {
      stopped.delete(sessionID)
      if (!(await inGit())) return
      const opened = await gate("open", sessionID)
      if (opened.exit === 0) {
        // Empty once the session's open: keep what it said the first time. Empty with nothing kept
        // is mutastic reading no build here, so nothing's gated.
        const note = opened.out || gated.get(sessionID)
        if (note) gated.set(sessionID, note)
      } else if (opened.exit === -1) {
        if (plainlyABuild()) {
          await tell(`mutastic isn't installed, so this task isn't gated. To install it: ${INSTALL}`, "warning")
        }
      } else if (notOurs(opened)) {
        return
      } else {
        await tell(`This mutastic has no gate, so this task isn't gated: update it with ${INSTALL}`, "warning")
      }
    },
    "experimental.chat.system.transform": async ({ sessionID }, output) => {
      if (!sessionID || !gated.has(sessionID)) return
      const note = gated.get(sessionID)
      if (note) output.system.push(note)
      if (skill) output.system.push(skill)
    },
    event: async ({ event }) => {
      if (event.type === "session.error" && event.properties.sessionID) {
        stopped.add(event.properties.sessionID)
        return
      }
      if (event.type !== "session.idle") return
      const id = event.properties.sessionID
      if (stopped.delete(id) || !gated.has(id) || (await isSubtask(id))) return
      const checked = await gate("check", id)
      if (checked.exit !== 0 || !checked.out) {
        if (checked.exit !== 0) {
          await tell(`mutastic couldn't check the gate here (exit ${checked.exit}), so nothing was checked. Run mutastic gate check to see why.`, "warning")
        }
        return
      }
      const answer = JSON.parse(checked.out)
      if (answer.decision === "block") {
        await client.session.promptAsync({ path: { id }, body: { parts: [{ type: "text", text: answer.reason }] } })
      } else if (answer.systemMessage) {
        const passed = answer.systemMessage.includes("gate: passed")
        await tell(answer.systemMessage, passed ? "success" : "warning")
      }
    },
  }
}
