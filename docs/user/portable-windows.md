# Portable m4code for Windows

Use the **m4code-portable** x64 ZIP on a Windows machine where your organization permits Electron. Electron renders the app and its built-in browser. The portable edition does not download or launch a separate headless browser.

## Before opening a project

1. Extract the entire ZIP into a private, writable local folder outside source control and cloud sync.
2. Have IT block outbound network access for the m4code executable, keeping local loopback available. m4code uses the same executable for the desktop and its server. Update any rule that uses the old executable name or path before launching `m4code.exe`.
3. Install and sign in to your approved [provider CLI](./install.md#providers) separately. Restrict its network access to the approved model endpoint. Keep provider credentials out of the application ZIP.
4. Start `m4code.exe` and enable your provider in **Settings → Providers**. All built-in providers are allowed by default unless your administrator [restricts them](./managed-policy.md#providers). For OpenCode, select the approved executable and leave its server URL empty. For [Monolith](./providers-monolith.md), select the approved CLI bundle and check its data folder and permissions.
5. Test with a disposable project first. Check the Windows network logs during startup, a prompt, an attempted browser action, and shutdown. Confirm that m4code has no external traffic and that only approved software contacts the model endpoint.

## Browser access

To open HTTP and HTTPS links from chat and the terminal in your default Windows browser, choose **Settings → Browser → Open links in → Your default browser**. You can also hold **Ctrl** while clicking a link. Your Windows browser has its own network access rules.

Open **Browser** in a thread’s right panel to preview a local development server. The built-in browser allows HTTP and HTTPS pages on `localhost`, `127.0.0.1`, and `[::1]`. External sites and resources, cookie imports, remote preview tunnels and separate headless rendering are disabled.

**Settings → Browser → Agent browser access** controls whether agents that support browser tools can use the browser. It defaults to off for a fresh portable profile unless an administrator sets a different policy. Check project overrides, then start a new agent session for changes to take effect. You can still open tabs yourself with agent access off. This setting does not restrict network access for provider CLIs or commands they run.

## What stays in the folder

The app creates a `data` folder next to the executable. It contains m4code's settings, chats, database, logs, caches, and Electron profile. Keep it private. Exit the app before moving the folder or replacing the application files. A missing `data` folder starts a fresh profile. Some saved secrets depend on your Windows account.

Projects stay where you put them. Provider CLIs and other programs keep their own configuration and storage. Windows can also keep records outside the application folder.

## Network restrictions

The portable edition turns off m4code product analytics, feedback uploads, diagnostic tracing, updates, sharing, and remote connections. Its Node and Electron network controls allow local communication. Git processes started by the app inherit a file-only protocol restriction.

Features that require m4code itself to contact an external service, such as downloading a provider runtime, remain unavailable. Provider CLIs run separately and can send prompts and project context to their configured model endpoints. When using the Monolith CLI bundle, apply the network restrictions to Node.js. m4code does not enforce the provider's destination, inspect plugins, or isolate commands started by an agent or terminal. Local services can also forward data. Use managed network and application controls for those boundaries.

To update, obtain a reviewed portable ZIP and keep your existing `data` folder. A standard m4code release uses different storage and network defaults.
