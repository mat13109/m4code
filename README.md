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

Extract the entire x64 ZIP to a writable private folder. Launch `m4code.exe`. The app keeps settings, chats, logs, caches and its Electron profile in `data` beside the executable. Close the app before moving the folder. When upgrading, keep the existing `data` directory.

The portable build runs OpenCode or Monolith locally, restricts the app to loopback, and disables telemetry, updates, sharing and remote connections. The embedded browser can preview loopback pages. Agent browser access defaults to off and can be changed in **Settings → Browser**. OpenCode, Monolith, terminal commands, and other child programs have their own network access. Configure your approved provider and enforce the network rules described in the [Windows portable guide](./docs/user/portable-windows.md) before opening a project.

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
