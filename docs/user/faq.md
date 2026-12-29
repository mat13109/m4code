# FAQ

These answers describe the standard build. For the portable edition, see [Portable m4code for Windows](./portable-windows.md).

## Is m4code a harness?

No. A harness turns an LLM into an agent (tools, execution loop, and results)—like Claude Code's Agent SDK or Codex App Server. m4code drives those harnesses through one fast interface; it does not work without at least one installed agent.

Bring your own: Claude Code, Codex, Grok Build, [GitHub Copilot](./providers-copilot.md), OpenCode, [Monolith](./providers-monolith.md), Google Antigravity, Kiro, Pi, Muse Code, fx, or any [ACP agent](./providers-acp.md). See [Provider setup](./install.md#providers). (Longer read: [What is a harness?](https://t3.gg/blog/post/what-is-a-harness))

## Why use m4code instead of Claude Code or the Codex app?

- **Bring your own subscription**: Use Claude, Codex, and every other agent you already have installed in one place.
- **Remote-first**: Run `t3 up` on any box and drive it from anywhere.
- **Native mobile app**: Approve steps, review PRs, and steer threads from iOS and Android.
- **Open source (MIT)**: Fork the source code under your own branding if you ever want something different.

## Can I use m4code with my Claude Code subscription?

Yes.

## How much does m4code cost?

Nothing. You pay your own model/agent providers.

## Can I fork or redistribute m4code?

Yes. m4code is an unofficial fork of [T3 Code](https://github.com/pingdotgg/t3code). The [MIT license](../../LICENSE) covers the source code. T3 Tools, Inc. retains its [original trademarks](../../TRADEMARK.md).

## Why is my Claude 5-hour limit draining so fast?

Since v0.1.7, Claude in m4code drains your 5-hour limit at the same rate as Claude Code directly (an earlier Anthropic Agent SDK discrepancy has been resolved). If you still see it, [update m4code](./updating.md) on the machine running your agents.

## How do I use m4code remotely?

Your agents run wherever the m4code server runs (desktop, server, or VPS). Run `t3 up --lan` and `t3 pair` on that machine to pair over LAN or Tailscale. See [Remote access](./remote-access.md).

## How do I use m4code on my phone?

Build the [mobile client](../../apps/mobile) from source. Mobile access requires a standard server with remote access enabled. The [Windows portable edition](./portable-windows.md) only accepts local connections.

## Will I get banned for using my subscription?

No. m4code stays within the TOS of Claude Code, Codex, Google Antigravity, Grok Build, and official ACP bindings.

## Can I add a bunch of accounts for one provider?

m4code intentionally does not include an automatic multi-account switcher to avoid risking provider TOS bans. Adding a separate work/personal account is supported ([Codex](./providers-codex.md#use-multiple-accounts), [Claude](./providers-claude.md#multiple-accounts-and-presets)). For larger pools managed externally (e.g. via [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI)), m4code can display pooled limits under Usage ([Connect a hub](./usage.md#connect-a-cliproxyapi-hub)).

## Can I use an API key or OpenRouter instead of a subscription?

Yes. Add another provider instance in **Settings → Providers** with its own environment variables and endpoint (your subscription setup stays untouched). See [OpenRouter for Claude](./providers-claude.md#openrouter-and-local-routers) and [Providers](./install.md#providers).

## Does m4code support local models?

No. m4code focuses on frontier coding agents.

## Does my code go to T3 servers?

No. Code and prompts go directly from your machine to your chosen provider.

By default, m4code sends usage events with hashed IDs, provider and model names, token counts and timings. A custom model name is replaced by a label. Connection diagnostics are also on. Choose **Off**, **Minimal** or **Full** in **Settings → General → Privacy & telemetry** in the web or desktop app, or set `T3CODE_TELEMETRY_ENABLED=false` or `DO_NOT_TRACK=1` on the host. The mobile app's own crash reports and connection traces have separate switches in **Settings → About m4code → Diagnostics**. See [Product usage data](./telemetry.md).

## Worktrees are eating my disk. How do I clean them up?

Enable automatic cleanup in **Settings → Worktrees → Cleanup**, or run **Delete now** in **Settings → Maintenance → Cleanup**. See [Storage cleanup](./project-settings.md#storage-cleanup).

## Is there voice input?

Yes—on-device speech on iOS, Android, and macOS 26+ desktop, or via a paired environment on web/desktop/mobile. See [Voice input](./voice-input.md).

## Does it work on Windows, Mac, and Linux?

Yes, all three (desktop app and CLI). Note: there is no standalone `t3` binary for Intel Macs (use the desktop app there), and Windows users can also run agents inside WSL. See [Install](./install.md).

## Why is my provider not showing up?

Usually the provider CLI is not installed, not signed in, or not on the `PATH` of the **server machine** (especially with version managers). Authenticate on the server machine first (e.g. `codex login` or `claude auth login`) and set **Command** in **Settings → Providers** if needed.
