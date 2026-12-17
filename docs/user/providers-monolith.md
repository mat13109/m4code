# Monolith

m4code runs the [Monolith CLI](https://github.com/loicdelaunay/Monolith) on the machine hosting your environment. Monolith manages your model connections, credentials and permissions.

## Set up

1. Install Node.js 24 on that machine and download the CLI `.mjs` file from [Monolith releases](https://github.com/loicdelaunay/Monolith/releases/latest). Make sure the server can find `node` on its `PATH`.
2. In Monolith, open **Settings → Providers**, configure a connection and choose a default model. Test the connection.
3. In m4code, open **Settings → Providers**, choose the environment and select **Add provider → Monolith**. Set **Binary path** to the full path of the `.mjs` file, without a `node` prefix. If you already have a `monolith` command on the server's `PATH`, leave the default.
4. If the CLI uses a different profile, set **MONOLITH_DATA_DIR** to the folder containing your configured `monolith.sqlite`. Save the instance.
5. In chat, select **Monolith** and **Default** to use Monolith's chosen model. To switch models from m4code, add custom model IDs in the provider settings. Use `connection/model`, for example `Local/qwen3`, with the connection name and model ID from Monolith.

Update the CLI manually when a new release is available. If the filename changes, update **Binary path** too.

## Permissions and conversation history

Monolith requires **Full access** in m4code. Review Monolith's permissions before sending a prompt. Actions allowed by its rules can run automatically. The CLI denies requests that need interactive approval and cancels follow-up questions. Organizations that require supervised sessions cannot use this provider.

The CLI streams text and supports **Stop**. Paste relevant text into chat because print mode accepts no attachments and does not automatically attach the project as a Monolith folder. m4code's agent tools, including browser controls, are unavailable through this CLI.

Monolith saves a separate conversation for each prompt in its data folder. For follow-ups, m4code includes up to 32 recent messages from the thread, subject to the context limit. Start a new thread for a separate conversation.
