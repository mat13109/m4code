import { resolveSpawnCommand } from "@t3tools/shared/shell";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import { catalogPreload, printPreload } from "./bridge.ts";

export interface MonolithCli {
  readonly binaryPath: string;
  readonly env: NodeJS.ProcessEnv;
}

export const command = Effect.fn("Monolith.command")(function* (
  { binaryPath, env }: MonolithCli,
  turn?: {
    readonly cwd: string;
    readonly model: string;
    readonly text: string;
    readonly effort: string | undefined;
  },
) {
  const bundle = /\.mjs$/iu.test(binaryPath);
  const preload = turn ? printPreload : catalogPreload;
  const environment = {
    ...env,
    ...(!bundle && { NODE_OPTIONS: [env.NODE_OPTIONS, preload].filter(Boolean).join(" ") }),
    M4_MONOLITH_EFFORT: turn?.effort,
  };
  const args = turn
    ? ["-p", "-", ...(turn.model.toLowerCase() === "default" ? [] : [`--model=${turn.model}`])]
    : ["--version"];
  const launch = yield* resolveSpawnCommand(
    bundle ? "node" : binaryPath,
    bundle ? [preload, binaryPath, ...args] : args,
    { env: environment },
  );
  return ChildProcess.make(launch.command, launch.args, {
    env: environment,
    shell: launch.shell,
    forceKillAfter: "2 seconds",
    ...(turn
      ? {
          cwd: turn.cwd,
          stdin: Stream.make(new TextEncoder().encode(turn.text)),
          killSignal: "SIGINT" as const,
        }
      : { stdin: "ignore" as const }),
  });
});
