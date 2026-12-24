import type {
  OrchestrationV2ProviderCapabilities,
  OrchestrationV2ProviderFailure,
  OrchestrationV2ProviderSession,
} from "@t3tools/contracts/orchestrationV2";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ProviderTurnId } from "@t3tools/contracts/baseSchemas";
import * as IdAllocator from "@t3tools/provider-core/server/IdAllocator";
import * as ProviderAdapter from "@t3tools/provider-core/server/ProviderAdapter";
import * as ProviderHost from "@t3tools/provider-core/server/ProviderHost";
import { makeProviderFailure } from "@t3tools/provider-core/server/failure";
import { turnScopedSelectionTransition } from "@t3tools/provider-core/server/selectionTransition";
import { collectStreamAsString } from "@t3tools/provider-core/server/snapshotProbe";
import { getModelSelectionStringOptionValue } from "@t3tools/shared/model";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { command, type MonolithCli } from "./cli.ts";
import { MONOLITH_DRIVER_KIND as driver } from "./settings.ts";

const capabilities = {
  sessions: {
    supportsMultipleProviderThreadsPerSession: false,
    supportsModelSwitchInSession: true,
    supportsProviderSwitchingViaHandoff: true,
    supportsRuntimeModeSwitchInSession: false,
    pendingRequestsSurviveRestart: false,
  },
  threads: {
    canCreateEmptyThread: true,
    canReadThreadSnapshot: false,
    canRollbackThread: false,
    canForkThread: false,
    canForkFromTurn: false,
    canForkFromSubagentThread: false,
    exposesNativeThreadId: false,
  },
  turns: {
    exposesNativeTurnId: false,
    emitsTurnStarted: true,
    emitsTurnCompleted: true,
    supportsInterrupt: true,
    supportsNativeResume: false,
    supportsActiveSteering: false,
    supportsSteeringByInterruptRestart: false,
    supportsQueuedMessages: true,
    terminalStatusQuality: "strong",
  },
  streaming: {
    streamsAssistantText: true,
    streamsReasoning: false,
    streamsToolOutput: false,
    streamsPlanText: false,
    emitsMessageCompleted: true,
  },
  tools: {
    exposesToolItemIds: false,
    emitsToolStarted: false,
    emitsToolCompleted: false,
    emitsToolOutput: false,
    supportsMcpTools: false,
    supportsDynamicToolCallbacks: false,
  },
  approvals: {
    supportsCommandApproval: false,
    supportsFileReadApproval: false,
    supportsFileChangeApproval: false,
    supportsApplyPatchApproval: false,
    approvalsHaveNativeRequestIds: false,
    approvalCallbacksAreLiveOnly: false,
    approvalsCanOriginateFromSubagents: false,
  },
  planning: {
    emitsPlanUpdated: false,
    emitsTodoList: false,
    emitsProposedPlan: false,
    supportsStructuredQuestions: false,
    planDeltasHaveItemIds: false,
  },
  subagents: {
    supportsSubagents: false,
    exposesSubagentThreadIds: false,
    emitsSubagentLifecycle: false,
    canWaitForSubagents: false,
    canCloseSubagents: false,
    canForkSubagentThread: false,
  },
  context: {
    acceptsSystemContext: false,
    acceptsDeveloperContext: false,
    acceptsSyntheticUserContext: true,
    canGenerateSummaries: false,
    canConsumeHandoffSummaries: true,
    supportsDeltaHandoff: true,
    supportsFullThreadHandoff: true,
    maxRecommendedHandoffChars: null,
  },
  checkpointing: {
    appCanCheckpointFilesystem: true,
    supportsNestedCheckpointScopes: false,
    providerCanRollbackConversation: false,
    providerRollbackReturnsSnapshot: false,
    providerCanReadConversationSnapshot: false,
  },
  identity: {
    nativeThreadIds: "none",
    nativeTurnIds: "none",
    nativeItemIds: "none",
    nativeRequestIds: "none",
  },
  runtimePolicy: { enforcement: "client-boundary" },
} satisfies OrchestrationV2ProviderCapabilities;

function validateTurn({ message, runtimePolicy }: ProviderAdapter.ProviderAdapterTurnInput) {
  if (message.attachments.length > 0) {
    return makeProviderFailure({
      class: "validation_error",
      message: "Monolith CLI accepts text only. Remove attachments and paste the relevant text.",
    });
  }
  if (
    runtimePolicy.runtimeMode !== "full-access" ||
    (runtimePolicy.maxRuntimeMode && runtimePolicy.maxRuntimeMode !== "full-access")
  ) {
    return makeProviderFailure({
      class: "permission_error",
      message:
        "Monolith requires Full access because the CLI uses its own permission rules. Choose another provider for supervised work.",
    });
  }
  return null;
}

function exitFailure(code: number, stderr: string): OrchestrationV2ProviderFailure {
  if (/\b429\b|rate limit|quota exceeded|limite de débit/iu.test(stderr)) {
    return makeProviderFailure({
      class: "usage_limit",
      message: "Monolith reached the model's usage limit.",
    });
  }
  if (/no (connection|provider|model)|aucun(e)? (connexion|fournisseur|modèle)/iu.test(stderr)) {
    return makeProviderFailure({
      class: "validation_error",
      message:
        "Select a connection and model in Monolith and check MONOLITH_DATA_DIR in provider settings.",
    });
  }
  return makeProviderFailure({
    class: "provider_error",
    message: `Monolith exited with code ${code}. Check the selected model and connection in Monolith.`,
  });
}

export const makeAdapter = Effect.fn("Monolith.makeAdapter")(function* (
  instanceId: ProviderInstanceId,
  cli: MonolithCli,
) {
  const { derive } = yield* IdAllocator.IdAllocatorV2;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const host = yield* ProviderHost.ProviderHost;

  return ProviderAdapter.ProviderAdapter.of({
    instanceId,
    driver,
    getCapabilities: Effect.fn("Monolith.getCapabilities")(() => Effect.succeed(capabilities)),
    planSelectionTransition: Effect.fn("Monolith.planSelectionTransition")(() =>
      Effect.succeed(turnScopedSelectionTransition()),
    ),
    openSession: Effect.fn("Monolith.openSession")(function* (input) {
      const { providerSessionId } = input;
      const scope = yield* Effect.scope;
      const events = yield* Effect.acquireRelease(
        Queue.unbounded<ProviderAdapter.ProviderAdapterEvent>(),
        Queue.shutdown,
      );
      const createdAt = yield* DateTime.now;
      let session: OrchestrationV2ProviderSession = {
        id: providerSessionId,
        driver,
        providerInstanceId: instanceId,
        status: "ready",
        cwd: input.runtimePolicy.cwd ?? host.paths.cwd,
        model: input.modelSelection.model,
        capabilities,
        createdAt,
        updatedAt: createdAt,
        lastError: null,
      };
      let active: { id: ProviderTurnId; fiber: Fiber.Fiber<void> } | undefined;

      const startTurn = Effect.fn("Monolith.startTurn")(function* (
        turn: ProviderAdapter.ProviderAdapterTurnInput,
      ) {
        const {
          threadId,
          runId,
          runOrdinal,
          rootNodeId,
          attemptId,
          providerThread,
          runtimePolicy,
          message,
        } = turn;
        if (active) {
          return yield* new ProviderAdapter.ProviderAdapterProtocolError({
            driver,
            detail: "Monolith is already running a turn",
            reason: "previous_turn_active",
          });
        }
        const startedAt = yield* DateTime.now;
        const model = turn.modelSelection.model;
        const providerThreadId = providerThread.id;
        const providerTurnId = derive.providerTurn({ driver, nativeTurnId: attemptId });
        const item = { driver, nativeItemId: `${attemptId}:reply` };
        const messageId = derive.messageFromProviderItem(item);
        const turnItemId = derive.turnItemFromProviderItem(item);
        const ordinal = turn.providerTurnOrdinal * 2;
        let text = "";

        const publish = (
          status: "running" | "completed" | "interrupted" | "failed",
          updatedAt: DateTime.Utc,
        ) => {
          const streaming = status === "running";
          const shared = { threadId, runId, nodeId: rootNodeId, text, streaming, updatedAt };
          return Queue.offerAll(events, [
            {
              type: "message.updated",
              driver,
              message: {
                ...shared,
                id: messageId,
                role: "assistant",
                attachments: [],
                createdBy: "agent",
                creationSource: "provider",
                createdAt: startedAt,
              },
            },
            {
              type: "turn_item.updated",
              driver,
              turnItem: {
                ...shared,
                id: turnItemId,
                type: "assistant_message",
                messageId,
                providerThreadId,
                providerTurnId,
                nativeItemRef: null,
                parentItemId: null,
                title: null,
                ordinal,
                status,
                startedAt,
                completedAt: streaming ? null : updatedAt,
              },
            },
          ]);
        };

        const failureBeforeLaunch = validateTurn(turn);
        const launch = failureBeforeLaunch
          ? null
          : yield* command(cli, {
              cwd: runtimePolicy.cwd ?? session.cwd,
              model,
              effort: getModelSelectionStringOptionValue(turn.modelSelection, "reasoningEffort"),
              text: message.text,
            });
        if (launch) yield* turn.onPromptOffer ?? Effect.void;

        const run = Effect.gen(function* () {
          if (!launch) return failureBeforeLaunch;
          const child = yield* spawner.spawn(launch);
          const [, stderr, code] = yield* Effect.all(
            [
              child.stdout.pipe(
                Stream.decodeText(),
                Stream.groupedWithin(32, "40 millis"),
                Stream.runForEach((chunks) => {
                  text += chunks.join("");
                  if (text === "\n") return Effect.void;
                  return Effect.flatMap(DateTime.now, (now) => publish("running", now));
                }),
              ),
              collectStreamAsString(child.stderr, { maxBytes: 16_384 }),
              child.exitCode,
            ],
            { concurrency: "unbounded" },
          );
          if (Number(code) !== 0) return exitFailure(Number(code), stderr);
          if (!text.trim()) {
            return makeProviderFailure({
              class: "provider_error",
              message: "Monolith returned no text.",
            });
          }
          return null;
        }).pipe(Effect.scoped);

        session = { ...session, model, status: "running", updatedAt: startedAt };
        yield* Queue.offerAll(events, [
          { type: "provider_session.updated", driver, providerSession: session },
          {
            type: "provider_turn.updated",
            driver,
            threadId,
            providerTurn: {
              id: providerTurnId,
              providerThreadId,
              nodeId: rootNodeId,
              runAttemptId: attemptId,
              nativeTurnRef: null,
              ordinal: turn.providerTurnOrdinal,
              status: "running",
              startedAt,
              completedAt: null,
            },
          },
        ]);
        const fiber = yield* run.pipe(
          Effect.interruptible,
          Effect.onExit((exit) =>
            Effect.gen(function* () {
              const completedAt = yield* DateTime.now;
              const interrupted = Exit.hasInterrupts(exit);
              const failure = Exit.isSuccess(exit)
                ? exit.value
                : interrupted
                  ? null
                  : makeProviderFailure({
                      class: "transport_error",
                      message:
                        "Could not run Monolith. Check the CLI and Node.js paths on the server.",
                    });
              const status = interrupted ? "interrupted" : "completed";
              // Print mode appends a newline after the last text delta.
              if (text.endsWith("\n")) text = text.slice(0, -1);
              if (text) yield* publish(failure ? "failed" : status, completedAt);
              session = { ...session, status: "ready", updatedAt: completedAt };
              active = undefined;
              yield* Queue.offer(events, {
                type: "provider_session.updated",
                driver,
                providerSession: session,
              });
              const terminal = {
                type: "turn.terminal",
                driver,
                providerThreadId,
                providerTurnId,
                runOrdinal,
                threadDisposition: "reusable",
              } as const;
              yield* Queue.offer(
                events,
                failure
                  ? { ...terminal, status: "failed", failure, failureItemOrdinal: ordinal + 1 }
                  : { ...terminal, status, failure: null },
              );
            }),
          ),
          Effect.ignore,
          // A Stop before the fiber starts must still install the terminal event handler.
          Effect.forkIn(scope, { uninterruptible: true }),
        );
        active = { id: providerTurnId, fiber };
      }, Effect.uninterruptible);

      const runtime: ProviderAdapter.ProviderAdapterSessionRuntime = {
        instanceId,
        driver,
        providerSessionId,
        get providerSession() {
          return session;
        },
        requiresPromptHistory: true,
        events: Stream.fromQueue(events),
        ensureThread: ({ existingProviderThread, threadId }) =>
          Effect.succeed({
            id: derive.providerThread({
              driver,
              providerInstanceId: instanceId,
              nativeThreadId: threadId,
            }),
            driver,
            providerInstanceId: instanceId,
            appThreadId: threadId,
            ownerNodeId: null,
            nativeThreadRef: null,
            nativeConversationHeadRef: null,
            firstRunOrdinal: null,
            lastRunOrdinal: null,
            handoffIds: [],
            forkedFrom: null,
            createdAt,
            ...existingProviderThread,
            providerSessionId,
            status: "idle" as const,
            updatedAt: createdAt,
          }),
        resumeThread: ({ providerThread }) =>
          Effect.succeed({ ...providerThread, providerSessionId }),
        startTurn,
        interruptTurn: ({ providerTurnId }) =>
          active?.id === providerTurnId ? Fiber.interrupt(active.fiber) : Effect.void,
        steerTurn: ({ providerThread }) =>
          Effect.fail(
            new ProviderAdapter.ProviderAdapterSteerRunUnsupportedError({
              driver,
              providerThreadId: providerThread.id,
            }),
          ),
        respondToRuntimeRequest: ({ requestId }) =>
          Effect.fail(
            new ProviderAdapter.ProviderAdapterRuntimeRequestResponseError({ driver, requestId }),
          ),
        readThreadSnapshot: ({ providerThread }) =>
          Effect.fail(
            new ProviderAdapter.ProviderAdapterReadThreadSnapshotError({
              driver,
              providerThreadId: providerThread.id,
            }),
          ),
        rollbackThread: ({ providerThread }) =>
          Effect.fail(
            new ProviderAdapter.ProviderAdapterRollbackThreadError({
              driver,
              providerThreadId: providerThread.id,
            }),
          ),
        forkThread: ({ sourceProviderThread }) =>
          Effect.fail(
            new ProviderAdapter.ProviderAdapterForkThreadError({
              driver,
              providerThreadId: sourceProviderThread.id,
            }),
          ),
      };
      return runtime;
    }),
  });
});
