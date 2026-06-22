import { execFileSync } from "node:child_process"
import { log } from "./logger.ts"

/**
 * Claude Code CLI helpers for re-authentication.
 *
 * pi's built-in token handling trusts the local `expiresAt` timestamp, so a
 * token that was revoked or invalidated server-side — but is not yet "expired"
 * by the clock — sails through and the request silently 401s. When a silent
 * OAuth refresh can't recover (the refresh token itself is dead), the only way
 * back is a real browser login. These helpers drive the Claude Code CLI so the
 * standardized `/login` flow (and the 401 handler that reuses it) can actually
 * re-authenticate instead of replaying a stale token.
 */

export interface ClaudeAuthStatus {
    loggedIn?: boolean
    authMethod?: string
    apiProvider?: string
    email?: string
    orgName?: string
    subscriptionType?: string
}

/** Runs a command and returns stdout. Injectable so the flow stays testable. */
export type CommandRunner = (
    cmd: string,
    args: string[],
    timeoutMs: number,
) => string

const defaultRunner: CommandRunner = (cmd, args, timeoutMs) =>
    execFileSync(cmd, args, {
        timeout: timeoutMs,
        encoding: "utf-8",
        stdio: ["ignore", "pipe", "pipe"],
    })

/**
 * Query `claude auth status --json`. Returns the parsed status, or null when
 * the CLI is missing or errors. Used as a diagnostic / to pre-fill the email.
 */
export function getClaudeAuthStatus(
    run: CommandRunner = defaultRunner,
): ClaudeAuthStatus | null {
    try {
        const out = run("claude", ["auth", "status", "--json"], 5_000)
        const parsed = JSON.parse(out) as ClaudeAuthStatus
        log("claude_auth_status", {
            loggedIn: parsed.loggedIn,
            authMethod: parsed.authMethod,
        })
        return parsed
    } catch (err) {
        log("claude_auth_status_error", {
            error: err instanceof Error ? err.message : String(err),
        })
        return null
    }
}

/**
 * Launch the interactive Claude Code OAuth login (`claude auth login
 * --claudeai`). This opens the browser and blocks until the OAuth callback
 * completes or the timeout elapses. Returns true on success.
 */
export function runClaudeAuthLogin(
    email?: string,
    run: CommandRunner = defaultRunner,
): boolean {
    const args = ["auth", "login", "--claudeai"]
    if (email) args.push("--email", email)
    try {
        log("claude_auth_login_started", { hasEmail: !!email })
        // The browser OAuth round-trip is user-paced; allow a generous window.
        run("claude", args, 5 * 60 * 1000)
        log("claude_auth_login_success", {})
        return true
    } catch (err) {
        log("claude_auth_login_error", {
            error: err instanceof Error ? err.message : String(err),
        })
        return false
    }
}
