import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { IssueActor, IssueState } from "@t3tools/contracts/issue";
import {
  IssueTrackerError,
  type IssueTarget,
  type StandaloneIssueTrackerApi,
  type TrackerIssueSummary,
} from "@t3tools/source-control-core/server/IssueTracker";

import { parsePlaneIssueUrl, parsePlaneKey, PLANE_KIND } from "../shared/issueUrl.ts";
import { fromPlaneHtml, toPlaneHtml } from "./content.ts";
import * as PlaneApi from "./PlaneApi.ts";

const iso = (value: string) =>
  Option.match(DateTime.make(value), {
    onSome: DateTime.formatIso,
    onNone: () => value,
  });
const same = (left: string, right: string) =>
  left.trim().toLowerCase() === right.trim().toLowerCase();

function actor(user: PlaneApi.User): IssueActor {
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return {
    login: user.display_name?.trim() || name || user.id,
    name: name || null,
    avatarUrl: user.avatar_url || user.avatar || null,
  };
}

function state(value: PlaneApi.State): IssueState {
  return value.group === "completed" || value.group === "cancelled"
    ? { name: value.name, category: "closed", closeReason: value.group }
    : { name: value.name, category: "open" };
}

function reference(site: PlaneApi.Site, scope: string, sequence: number) {
  const key = `${scope.toUpperCase()}-${sequence}`;
  return { key, displayKey: key, url: `${site.workspace}/browse/${key}/` };
}

function summary(site: PlaneApi.Site, scope: string, item: PlaneApi.WorkItem): TrackerIssueSummary {
  return {
    ...reference(site, scope, item.sequence_id),
    title: item.name,
    author: item.created_by ? actor(item.created_by) : null,
    createdAt: iso(item.created_at),
    updatedAt: iso(item.updated_at),
    closedAt: item.completed_at ? iso(item.completed_at) : null,
    state: state(item.state),
    assignees: item.assignees.map(actor),
    labels: item.labels.map((label) => ({ name: label.name, color: label.color ?? null })),
    commentCount: item.comment_count ?? 0,
  };
}

type ListInput = Parameters<StandaloneIssueTrackerApi["listIssues"]>[0];

function matches(item: PlaneApi.WorkItem, input: ListInput) {
  if (input.state !== "all" && input.state !== state(item.state).category) return false;
  if (input.involvement === "assigned" && !item.assignees.some((user) => user.id === input.viewer))
    return false;
  if (input.involvement === "authored" && item.created_by?.id !== input.viewer) return false;
  const assignee = input.assignee;
  if (assignee && !item.assignees.some((user) => same(actor(user).login, assignee))) return false;
  if (input.labels?.some((name) => !item.labels.some((label) => same(label.name, name))))
    return false;
  const query = input.query?.trim().toLowerCase();
  return (
    !query ||
    item.name.toLowerCase().includes(query) ||
    `${input.scope}-${item.sequence_id}`.toLowerCase().includes(query) ||
    query === `#${item.sequence_id}`
  );
}

function resolveIds<T extends { readonly id: string }>(
  names: ReadonlyArray<string>,
  available: ReadonlyArray<T>,
  nameOf: (value: T) => string,
  kind: string,
) {
  return Effect.forEach(names, (name) => {
    const found = available.filter((entry) => entry.id === name || same(nameOf(entry), name));
    if (found.length === 1) return Effect.succeed(found[0]!.id);
    return Effect.fail(
      new IssueTrackerError({
        tracker: PLANE_KIND,
        operation: "resolveIds",
        reason: "failed",
        detail: `Select a unique ${kind} from this Plane project.`,
      }),
    );
  });
}

export const make = Effect.gen(function* () {
  const plane = yield* PlaneApi.make;
  const itemFor = Effect.fn("PlaneIssueTracker.itemFor")(function* (
    site: PlaneApi.Site,
    { scope, key }: IssueTarget,
  ) {
    const parsed = parsePlaneKey(key);
    if (!parsed || !same(parsed.scope, scope))
      return yield* new IssueTrackerError({
        tracker: PLANE_KIND,
        operation: "item",
        reason: "not-found",
        detail: "The work item key must belong to this Plane project.",
      });
    return yield* plane.item(site, parsed.key);
  });

  const conversation = Effect.fn("PlaneIssueTracker.conversation")(function* (
    site: PlaneApi.Site,
    item: { readonly project: string; readonly id: string },
    cursor?: string,
  ) {
    const page = yield* plane.comments(site, item.project, item.id, cursor);
    return {
      comments: page.items.map((row) => ({
        id: row.id,
        author: row.actor ? actor(row.actor) : null,
        body: fromPlaneHtml(row.comment_html).body,
        createdAt: iso(row.created_at),
        url: null,
        ...(row.access === "INTERNAL" ? { internal: true } : {}),
      })),
      nextCursor: page.nextCursor,
      total: page.total ?? page.items.length,
    };
  });

  const metadata = Effect.fn("PlaneIssueTracker.metadata")(function* (
    site: PlaneApi.Site,
    project: string,
    input: {
      readonly labels?: readonly string[] | undefined;
      readonly assignees?: readonly string[] | undefined;
    },
  ) {
    const labels = input.labels?.length
      ? yield* resolveIds(
          input.labels,
          yield* plane.labels(site, project),
          (label) => label.name,
          "label",
        )
      : input.labels;
    const assignees = input.assignees?.length
      ? yield* resolveIds(
          input.assignees,
          yield* plane.members(site, project),
          (user) => actor(user).login,
          "assignee",
        )
      : input.assignees;
    return { labels, assignees };
  });

  const api: StandaloneIssueTrackerApi = {
    kind: PLANE_KIND,
    standalone: {
      tracker: PLANE_KIND,
      displayName: "Plane",
      host: PLANE_KIND,
      scopeNoun: "project",
      credential: {
        label: "Personal API key",
        helpUrl: "https://developers.plane.so/api-reference/introduction#generating-an-api-key",
        fields: [
          { key: "site", label: "Instance URL", placeholder: "https://plane.example.com" },
          { key: "workspace", label: "Workspace slug", placeholder: "my-team" },
        ],
      },
    },
    capabilities: {
      create: true,
      edit: true,
      comment: true,
      labels: true,
      assignees: true,
      search: true,
      reactions: false,
      templates: false,
      linkedPullRequests: false,
      events: false,
      internalComments: true,
    },
    parseIssueUrl: parsePlaneIssueUrl,
    accountHost: plane.stored.pipe(
      Effect.map((site) => site.host),
      Effect.orElseSucceed(() => PLANE_KIND),
    ),
    probeCredential: Effect.fn("PlaneIssueTracker.probeCredential")(function* (credential) {
      const site = yield* plane.toSite(credential);
      const [viewer, projects] = yield* Effect.all([plane.viewer(site), plane.projects(site)], {
        concurrency: 2,
      });
      return {
        account: actor(viewer).login,
        host: site.host,
        workspace: site.workspace,
        scopes: projects.map((project) => ({ key: project.identifier, name: project.name })),
      };
    }),
    getViewer: ({ host }) =>
      plane.forHost(host).pipe(
        Effect.flatMap(plane.viewer),
        Effect.map((user) => user.id),
      ),
    listIssues: Effect.fn("PlaneIssueTracker.listIssues")(function* (input) {
      if (input.involvement === "mentioned") return { items: [], nextCursor: null };
      const site = yield* plane.forHost(input.host);
      const exact = parsePlaneKey(input.query?.trim() ?? "");
      if (exact && same(exact.scope, input.scope)) {
        const item = yield* plane.item(site, exact.key).pipe(
          Effect.catchIf(
            (error) => error.reason === "not-found",
            () => Effect.succeed(null),
          ),
        );
        return {
          items: item && matches(item, input) ? [summary(site, input.scope, item)] : [],
          nextCursor: null,
        };
      }
      const project = yield* plane.projectId(site, input.scope);
      // The v1 list endpoint orders and pages before we can filter. Bound scans of sparse views.
      let cursor = input.cursor;
      for (let i = 0; ; i++) {
        const page = yield* plane.list(site, project, input.sort, input.limit, cursor);
        const items = page.items
          .filter((item) => matches(item, input))
          .map((item) => summary(site, input.scope, item));
        if (items.length || !page.nextCursor || i === 2)
          return { items, nextCursor: page.nextCursor };
        cursor = page.nextCursor;
      }
    }),
    getIssueLink: Effect.fn("PlaneIssueTracker.getIssueLink")(function* (input) {
      const site = yield* plane.forHost(input.host);
      const item = yield* itemFor(site, input);
      return { ...reference(site, input.scope, item.sequence_id), title: item.name };
    }),
    getIssue: Effect.fn("PlaneIssueTracker.getIssue")(function* (input) {
      const site = yield* plane.forHost(input.host);
      const item = yield* itemFor(site, input);
      const [states, page, me] = yield* Effect.all(
        [
          plane.states(site, item.project),
          conversation(site, item).pipe(Effect.orElseSucceed(() => null)),
          plane.viewer(site).pipe(Effect.orElseSucceed(() => null)),
        ],
        { concurrency: 3 },
      );
      return {
        ...summary(site, input.scope, item),
        body: fromPlaneHtml(item.description_html).body,
        viewer: me ? actor(me).login : null,
        viewerPermissions: {
          edit: true,
          labels: true,
          assignees: true,
          comment: true,
          setState: true,
        },
        states: states.toSorted((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)).map(state),
        comments: page?.comments ?? [],
        commentsCursor: page?.nextCursor ?? null,
        commentCount: page?.total ?? item.comment_count ?? 0,
        ...(page === null ? { commentsUnavailable: true } : {}),
        events: [],
        linkedPullRequests: [],
      };
    }),
    getComments: Effect.fn("PlaneIssueTracker.getComments")(function* (input) {
      const site = yield* plane.forHost(input.host);
      return yield* conversation(site, yield* itemFor(site, input), input.cursor);
    }),
    listCandidates: Effect.fn("PlaneIssueTracker.listCandidates")(function* (input) {
      const site = yield* plane.forHost(input.host);
      const project = yield* plane.projectId(site, input.scope);
      const [labels, members] = yield* Effect.all(
        [plane.labels(site, project), plane.members(site, project)],
        { concurrency: 2 },
      );
      return {
        labels: labels.map((label) => ({
          name: label.name,
          color: label.color ?? null,
          description: label.description ?? null,
        })),
        assignees: members.map((user) => ({ id: user.id, ...actor(user) })),
        truncated: false,
      };
    }),
    create: Effect.fn("PlaneIssueTracker.create")(function* (input) {
      const site = yield* plane.forHost(input.host);
      const project = yield* plane.projectId(site, input.scope);
      const created = yield* plane.create(site, project, {
        name: input.title,
        description_html: toPlaneHtml(input.body),
        ...(yield* metadata(site, project, input)),
      });
      return reference(site, input.scope, created.sequence_id);
    }),
    comment: Effect.fn("PlaneIssueTracker.comment")(function* (input) {
      const site = yield* plane.forHost(input.host);
      const item = yield* itemFor(site, input);
      yield* plane.comment(site, item.project, item.id, {
        comment_html: toPlaneHtml(input.body),
        access: input.audience === "public" ? "EXTERNAL" : "INTERNAL",
      });
    }),
    update: Effect.fn("PlaneIssueTracker.update")(function* (input) {
      const site = yield* plane.forHost(input.host);
      const item = yield* itemFor(site, input);
      if (input.body !== undefined && !fromPlaneHtml(item.description_html).editable)
        return yield* new IssueTrackerError({
          tracker: PLANE_KIND,
          operation: "update",
          reason: "failed",
          detail:
            "This description contains rich content that Markdown cannot preserve. Edit it in Plane.",
        });
      yield* plane.update(site, item.project, item.id, {
        name: input.title,
        description_html: input.body === undefined ? undefined : toPlaneHtml(input.body),
        ...(yield* metadata(site, item.project, input)),
      });
    }),
    setState: Effect.fn("PlaneIssueTracker.setState")(function* (input) {
      const site = yield* plane.forHost(input.host);
      const item = yield* itemFor(site, input);
      const states = yield* plane.states(site, item.project);
      const matches = states.filter((entry) => same(entry.name, input.state));
      if (matches.length !== 1)
        return yield* new IssueTrackerError({
          tracker: PLANE_KIND,
          operation: "setState",
          reason: "failed",
          detail: "Choose a state from this Plane project's workflow.",
        });
      yield* plane.update(site, item.project, item.id, { state: matches[0]!.id });
    }),
  };
  return api;
});
