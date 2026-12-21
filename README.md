<p align="center">
  <img src="./assets/prod/m4-web-icon-192x192.png" width="96" height="96" alt="m4" />
</p>

<h1 align="center">m4code</h1>

<p align="center">A portable Windows desktop for working with OpenCode and Monolith.</p>

**m4code is an unofficial fork of [T3 Code](https://github.com/pingdotgg/t3code) maintained by [mat13109](https://github.com/mat13109).** It is independent of T3 Tools, Inc. and has no affiliation with or endorsement from that company.

## M4 sauce

- [x] Custom m4code branding and icon
- [x] Configurable thread list position (left by default, with a right option)
- [x] Configurable thread details panel visibility (open by default)

## Windows portable edition

- [x] Portable Windows build with a local `data` directory
- [x] Telemetry and analytics disabled
- [x] Automatic updates disabled
- [x] Local OpenCode and [Monolith](./docs/user/providers-monolith.md) providers
- [x] Loopback-only application networking
- [x] Remote connections and sharing disabled
- [x] Embedded browser with local-only previews
- [x] Agent browser access disabled by default
- [x] No separate Chromium download

Extract the entire x64 ZIP to a writable private folder. If you're [migrating from T3 Code](#migrate-from-t3-code), copy your data before launching `m4code.exe`. The app keeps settings, chats, logs, caches and its Electron profile in `data` beside the executable. Close the app before moving the folder. When upgrading, keep the existing `data` directory.

The portable build runs OpenCode or Monolith locally, restricts the app to loopback, and disables telemetry, updates, sharing and remote connections. The embedded browser can preview loopback pages. Agent browser access defaults to off and can be changed in **Settings → Browser**. OpenCode, Monolith, terminal commands, and other child programs have their own network access. Configure your approved provider and enforce the network rules described in the [Windows portable guide](./docs/user/portable-windows.md) before opening a project.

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
