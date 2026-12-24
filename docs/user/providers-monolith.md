# Monolith

m4code runs the [Monolith CLI](https://github.com/loicdelaunay/Monolith) on the machine hosting your environment. Monolith manages your model connections, credentials and permissions.

## Set up

1. Install Node.js 24 on that machine and download the CLI `.mjs` file from [Monolith releases](https://github.com/loicdelaunay/Monolith/releases/latest). Make sure the server can find `node` on its `PATH`.
2. In Monolith, open **Settings → Providers**, configure a connection and choose a default model. Test the connection.
3. In m4code, open **Settings → Providers**, choose the environment and select **Monolith**. Set **Binary path** to the full path of the `.mjs` file, without a `node` prefix. If you already have a `monolith` command on the server's `PATH`, leave the default.
4. If the CLI uses a different profile, set **MONOLITH_DATA_DIR** to the folder containing your configured `monolith.sqlite`. Turn on **Monolith**.
5. In chat, select **Monolith** and **Default** to use Monolith's chosen model. To switch models from m4code, add custom model IDs in the provider settings. Use `connection/model`, for example `Local/qwen3`, with the connection name and model ID from Monolith.

Update the CLI manually when a new release is available. If the filename changes, update **Binary path** too.

## Reasoning effort

Open the model picker in chat and choose a level under **Reasoning**. Leave it unchanged to follow your Monolith profile. **Auto** lets the model decide. **Smart auto** lets Monolith choose a level for each prompt when the model offers at least two levels.

If **Reuse the last model used** is on in Monolith, new conversations also inherit the last reasoning level you chose, including choices made in m4code.

m4code reads the available levels for **Default** and your custom models from the Monolith profile on the server. It hides levels the provider has rejected. If **Reasoning** is missing, check the model's levels in **Settings → Providers → Models** in Monolith, then refresh the provider in m4code.

This works with the [3.0.0-alpha.53 CLI bundle](https://github.com/loicdelaunay/Monolith/releases/tag/v3.0.0-alpha.53). Its print mode has no effort flag, so m4code applies the choice in memory when it launches the CLI. The downloaded file stays unchanged. If a wrapper or another release prevents this, you can still chat without the reasoning selector.

## Permissions and conversation history

Monolith requires **Full access** in m4code. Review Monolith's permissions before sending a prompt. Actions allowed by its rules can run automatically. The CLI denies requests that need interactive approval and cancels follow-up questions. Organizations that require supervised sessions cannot use this provider.

The CLI streams text and supports **Stop**. Paste relevant text into chat because print mode accepts no attachments and does not automatically attach the project as a Monolith folder. m4code's agent tools, including browser controls, are unavailable through this CLI.

Monolith saves a separate conversation for each prompt in its data folder. For follow-ups, m4code includes up to 32 recent messages from the thread, subject to the context limit. Start a new thread for a separate conversation.
