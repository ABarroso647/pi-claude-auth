import assert from "node:assert/strict"
import { test } from "node:test"
import {
    getClaudeAuthStatus,
    runClaudeAuthLogin,
    type CommandRunner,
} from "./reauth.ts"

test("getClaudeAuthStatus: parses `claude auth status --json`", () => {
    const calls: Array<{ cmd: string; args: string[] }> = []
    const run: CommandRunner = (cmd, args) => {
        calls.push({ cmd, args })
        return JSON.stringify({
            loggedIn: true,
            authMethod: "claude.ai",
            email: "a@b.com",
            subscriptionType: "team",
        })
    }
    const status = getClaudeAuthStatus(run)
    assert.equal(status?.loggedIn, true)
    assert.equal(status?.email, "a@b.com")
    assert.deepEqual(calls[0], {
        cmd: "claude",
        args: ["auth", "status", "--json"],
    })
})

test("getClaudeAuthStatus: returns null when the CLI errors", () => {
    const run: CommandRunner = () => {
        throw new Error("command not found: claude")
    }
    assert.equal(getClaudeAuthStatus(run), null)
})

test("getClaudeAuthStatus: returns null on non-JSON output", () => {
    const run: CommandRunner = () => "not json"
    assert.equal(getClaudeAuthStatus(run), null)
})

test("runClaudeAuthLogin: invokes `claude auth login --claudeai` and succeeds", () => {
    const calls: Array<{ cmd: string; args: string[]; timeoutMs: number }> = []
    const run: CommandRunner = (cmd, args, timeoutMs) => {
        calls.push({ cmd, args, timeoutMs })
        return ""
    }
    assert.equal(runClaudeAuthLogin(undefined, run), true)
    assert.equal(calls[0].cmd, "claude")
    assert.deepEqual(calls[0].args, ["auth", "login", "--claudeai"])
    assert.ok(calls[0].timeoutMs >= 60_000, "uses a generous timeout")
})

test("runClaudeAuthLogin: forwards --email when provided", () => {
    let captured: string[] = []
    const run: CommandRunner = (_cmd, args) => {
        captured = args
        return ""
    }
    runClaudeAuthLogin("user@example.com", run)
    assert.deepEqual(captured, [
        "auth",
        "login",
        "--claudeai",
        "--email",
        "user@example.com",
    ])
})

test("runClaudeAuthLogin: returns false when the login command fails", () => {
    const run: CommandRunner = () => {
        throw new Error("login cancelled")
    }
    assert.equal(runClaudeAuthLogin(undefined, run), false)
})
