<p align="center">
  <img src="./assets/prod/m4-web-icon-192x192.png" width="96" height="96" alt="m4" />
</p>

<h1 align="center">m4code</h1>

<p align="center">A portable T3 Code with extra sauce</p>

**m4code is an unofficial fork of [T3 Code](https://github.com/pingdotgg/t3code) maintained by [mat13109](https://github.com/mat13109).** It is independent of T3 Tools, Inc. and has no affiliation with or endorsement from that company.

![m4code desktop showing project threads, a TypeScript trail search example, and three completed subagent tasks](./.github/readme/hero.webp)

## Differences from T3 Code

### Additions

- [DeepSeek Harness](./docs/user/providers-acp.md#deepseek-harness) and [Monolith](./docs/user/providers-monolith.md) are built-in providers. Both start disabled. Enable either in **Settings → Providers**. Monolith requires **Full access** and offers the selected model's [reasoning levels](./docs/user/providers-monolith.md#reasoning-effort) in the model picker.
- Connect [self-hosted Plane](./docs/user/source-control.md#issues) in **Settings → Source control & issues → Plane** to browse and edit issues or link them to threads.
- On web and desktop, use **Settings → Appearance** to put the [thread list](./docs/user/thread-sidebar.md#sidebar-layout-and-organization) on the left (default) or right and start with [thread details](./docs/user/thread-sidebar.md#usage-limits-subagents-and-thread-details) open (default) or closed. Each thread remembers when you show or hide its details.
- m4code has its own branding, icon, app ID and [release page](https://github.com/mat13109/m4code/releases). The [Windows portable edition](#windows-portable-edition) runs from an extracted ZIP.

### Changed defaults

| Setting                                                   | T3 Code                   | m4code                                         |
| --------------------------------------------------------- | ------------------------- | ---------------------------------------------- |
| Providers shown by default on web and desktop             | Codex and Claude          | OpenCode and Monolith                          |
| Interface and monospace fonts on web, desktop and mobile  | Vary by platform          | JetBrains Mono for both                        |
| [Agent feedback](./docs/user/telemetry.md#agent-feedback) | When I ask                | Off                                            |
| Agent browser access                                      | On                        | On in standard builds, off in Windows portable |
| `t3 up --yes` on a new machine                            | T3 Connect when available | Local access only                              |
| [Standard desktop profile](#to-a-standard-desktop-build)  | `t3code-v2`               | `m4code-v2`                                    |

Standard builds send [product usage data](./docs/user/telemetry.md#turning-telemetry-off) at the Minimal level by default. Agent feedback is a separate setting.

### Remote access and sharing

m4code removes T3 Connect sign-in, the hosted relay and the `t3 connect` command. Standard builds still support [direct connections](./docs/user/remote-access.md) over LAN, Tailscale and SSH. To pair a device over your LAN, run `t3 up --lan` followed by `t3 pair`.

- Guest links and offline webhook delivery are unavailable. [Webhook senders](./docs/user/project-settings.md#webhook-automations) and [outside agents](./docs/user/outside-agents.md) need a direct route to your server. Thread links returned to outside MCP clients use the server address the client connected to. Upstream uses the hosted app by default.
- Mobile clients no longer offer agent push notifications, Live Activities or the Agent Activity widget. They no longer upload crash reports or connection traces to the relay.
- m4code accepts older [managed policies](./docs/user/managed-policy.md#roll-out-a-policy) and ignores the retired boolean controls `limits.connect`, `settings.requireConnectDeviceApproval` and `settings.guestSharingEnabled`. Unknown restrictions still prevent startup. Run `t3 policy check policy.json` to validate a policy before migrating.

### Windows portable edition

The Windows x64 ZIP keeps settings, chats, logs, caches and the Electron profile in `data` beside `m4code.exe`. It doesn't install the `t3` command on your `PATH`.

- **The app and its server use loopback for their own connections.** Remote clients, sharing and linked environments are disabled. Git processes started by m4code can use only the `file` protocol.
- **All built-in providers are allowed by default** unless [managed policy](./docs/user/managed-policy.md#providers) restricts them. Install and sign in to your provider CLI separately. OpenCode uses its local CLI.
- **The embedded browser opens websites and local pages.** It uses your network to load pages and their resources. Cookie imports and remote preview tunnels stay disabled. You can enable agent access in **Settings → Browser**. Ctrl-click an HTTP or HTTPS link to open it in your default Windows browser.
- **Telemetry and automatic updates are disabled.** This includes product analytics, diagnostic exports, agent feedback and provider update checks.
- Other disabled features include hosted source control integrations, voice transcription, device control, custom frontends, the MCP gateway, webhook triggers and custom worktree layout commands.

Extract the entire ZIP to a private, writable folder. If you're [migrating from T3 Code](#migrate-from-t3-code), copy your data before launching `m4code.exe`. Close the app before moving the folder and keep `data` when upgrading.

Provider CLIs, terminal commands and your Windows browser have their own network access. Follow the [Windows portable guide](./docs/user/portable-windows.md) before opening a project.

## Migrate from T3 Code

Quit both apps and stop any T3 Code server running in the background. Back up your data first. Leave projects, scratch folders and Git worktrees at their original paths so existing threads can still find them.

### To portable m4code on Windows

Extract m4code into a fresh folder to avoid overwriting an existing profile.

**If you installed T3 Code on Windows**, create a `data` folder beside `m4code.exe` and copy these folders into it.

| What to keep                                 | Copy from                     | Destination beside `m4code.exe` |
| -------------------------------------------- | ----------------------------- | ------------------------------- |
| Chats, attachments, settings and keybindings | `%USERPROFILE%\.t3\userdata`  | `data\userdata`                 |
| Desktop profile, if present                  | `%APPDATA%\t3code-v2`         | `data\t3code-v2`                |
| Custom workflows, if used                    | `%USERPROFILE%\.t3\workflows` | `data\workflows`                |

If you set `T3CODE_HOME`, use that folder in place of `%USERPROFILE%\.t3`.

**If you used portable T3 Code**, copy its entire `data` folder into the folder containing `m4code.exe` instead.

In either case, keep the name `data\t3code-v2`. Portable m4code uses that profile when present and creates `data\m4code-v2` otherwise. Launch `m4code.exe`, check your threads and settings, then confirm your provider in **Settings → Providers**. Some saved credentials depend on your Windows account.

### To a standard desktop build

Standard m4code and T3 Code share `~/.t3/userdata` by default, so your chats and settings are already in place. To keep your desktop profile, copy `t3code-v2` to `m4code-v2` in the same directory before first launch. The default directory is `%APPDATA%` on Windows, `~/Library/Application Support` on macOS and `~/.config` on Linux.

## Build from source

Use the Node.js version pinned in [package.json](./package.json) and Vite+.

```sh
git clone https://github.com/mat13109/m4code.git
cd m4code
vp install
vp run dist:desktop:win:portable --output-dir release/portable
```

The archive is named `m4code-portable-<version>-x64.zip`. Only this target enables the portable restrictions. Other targets and the [general documentation](./docs/README.md) include features that are unavailable in this edition.

## License

The source is available under the [MIT license](./LICENSE). The original authors retain their copyright and [trademarks](./TRADEMARK.md).
