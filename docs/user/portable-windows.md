# Portable T3 Code for Windows

Use the **T3-Code-Portable** x64 ZIP on a Windows machine where your organization permits Electron. This edition uses Electron to draw the app. It has no browsing panel, browser automation, HTML rendering tools, or headless browser download.

## Before opening a project

1. Extract the entire ZIP into a private, writable local folder outside source control and cloud sync.
2. Have IT block outbound network access for the T3 Code executable, keeping local loopback available. T3 Code uses the same executable for the desktop and its server. Update any path-based rule if the folder moves.
3. Use your organization's approved OpenCode installation and configuration. Restrict its network access separately to the approved model endpoint. Keep provider credentials out of the application ZIP.
4. Start the T3 Code executable. In **Settings → Providers**, enable OpenCode if necessary and select the approved executable if it isn't on your PATH. Leave its server URL empty. T3 Code starts a local OpenCode process.
5. Test with a disposable project first. Check the Windows network logs during startup, a prompt, an attempted browser action, and shutdown. Confirm that T3 Code has no external traffic and that only approved software contacts the model endpoint.

## What stays in the folder

The app creates a `data` folder next to the executable. It contains T3 Code's settings, chats, database, logs, caches, and Electron profile. Keep it private. Exit the app before moving the folder or replacing the application files. A missing `data` folder starts a fresh profile. Some saved secrets depend on your Windows account.

Projects stay where you put them. OpenCode and other programs keep their own configuration and storage. Windows can also keep records outside the application folder.

## Network restrictions

The portable edition turns off T3 product analytics, feedback uploads, diagnostic tracing, updates, sharing, and remote connections. Its Node and Electron network controls allow local communication. Git processes started by the app inherit a file-only protocol restriction.

OpenCode is the only supported agent. It receives prompts and project context and can send them to its configured provider. T3 Code does not enforce the provider's destination, inspect plugins, or isolate commands started by an agent or terminal. Local services can also forward data. Use managed network and application controls for those boundaries.

To update, obtain a reviewed portable ZIP and keep your existing `data` folder. A standard T3 Code release uses different storage and network defaults.
