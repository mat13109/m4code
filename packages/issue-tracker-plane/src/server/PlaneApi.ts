import * as Cache from "effect/Cache";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import {
  IssueTrackerError,
  type IssueTrackerCredential,
} from "@t3tools/source-control-core/server/IssueTracker";
import * as IssueTrackerHost from "@t3tools/source-control-core/server/IssueTrackerHost";

import { planeWorkspace, PLANE_KIND, WORKSPACE_SLUG } from "../shared/issueUrl.ts";

const Id = Schema.String.check(Schema.isPattern(/^[a-z0-9_-]+$/i));
const Text = Schema.optional(Schema.NullOr(Schema.String));
const User = Schema.Struct({
  id: Id,
  display_name: Text,
  first_name: Text,
  last_name: Text,
  avatar_url: Text,
  avatar: Text,
});
export type User = typeof User.Type;
const Project = Schema.Struct({ id: Id, identifier: Id, name: Schema.NonEmptyString });
const State = Schema.Struct({
  id: Id,
  name: Schema.NonEmptyString,
  group: Schema.String,
  sequence: Schema.optional(Schema.Number),
});
export type State = typeof State.Type;
const Label = Schema.Struct({
  id: Id,
  name: Schema.NonEmptyString,
  color: Text,
  description: Text,
});
const WorkItem = Schema.Struct({
  id: Id,
  sequence_id: Schema.Int,
  name: Schema.NonEmptyString,
  description_html: Text,
  state: State,
  created_by: Schema.optional(Schema.NullOr(User)),
  created_at: Schema.String,
  updated_at: Schema.String,
  completed_at: Text,
  assignees: Schema.Array(User),
  labels: Schema.Array(Label),
  comment_count: Schema.optional(Schema.Number),
});
export type WorkItem = typeof WorkItem.Type;
const Comment = Schema.Struct({
  id: Id,
  comment_html: Text,
  actor: Schema.optional(Schema.NullOr(User)),
  created_at: Schema.String,
  access: Text,
});
const pageOf = <S extends Schema.Top>(row: S) =>
  Schema.Struct({
    results: Schema.Array(row),
    next_cursor: Text,
    next_page_results: Schema.Boolean,
    total_results: Schema.optional(Schema.Number),
  });

export interface Site {
  readonly origin: string;
  readonly workspace: string;
  readonly host: string;
  readonly slug: string;
  readonly token: Redacted.Redacted<string>;
}

const toSite = Effect.fn("PlaneApi.toSite")(function* (credential: IssueTrackerCredential) {
  const site = credential.fields["site"]?.trim() ?? "";
  const url = URL.parse(site.includes("://") ? site : `https://${site}`);
  const slug = credential.fields["workspace"]?.trim() ?? "";
  if (
    !url ||
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    return yield* new IssueTrackerError({
      tracker: PLANE_KIND,
      operation: "connect",
      reason: "unauthenticated",
      detail: "Enter the Plane instance URL, for example https://plane.example.com.",
    });
  }
  if (!WORKSPACE_SLUG.test(slug)) {
    return yield* new IssueTrackerError({
      tracker: PLANE_KIND,
      operation: "connect",
      reason: "unauthenticated",
      detail: "Enter the workspace slug from the Plane URL.",
    });
  }
  return {
    ...planeWorkspace(url.origin, slug),
    origin: url.origin,
    slug,
    token: Redacted.make(credential.token),
  };
});

const refusal = Effect.fn("PlaneApi.refusal")(function* (
  operation: string,
  response: HttpClientResponse.HttpClientResponse,
) {
  const status = response.status;
  const base = { tracker: PLANE_KIND, operation };
  if (status === 429) {
    const seconds = Number(response.headers["retry-after"]);
    const reset = Number(response.headers["x-ratelimit-reset"]);
    const retryAt =
      Number.isSafeInteger(seconds) && seconds >= 0
        ? (yield* Clock.currentTimeMillis) + seconds * 1000
        : reset * 1000;
    return yield* new IssueTrackerError({
      ...base,
      reason: "rate-limited",
      detail: "Plane's rate limit was reached.",
      ...(Number.isSafeInteger(retryAt) ? { retryAt } : {}),
    });
  }
  if (status === 401)
    return yield* new IssueTrackerError({
      ...base,
      reason: "unauthenticated",
      detail: "Plane rejected the API key.",
    });
  if (status === 404)
    return yield* new IssueTrackerError({
      ...base,
      reason: "not-found",
      detail: "Plane could not find this workspace, project or work item.",
    });
  return yield* new IssueTrackerError({
    ...base,
    reason: "failed",
    detail:
      status === 403
        ? "This Plane account does not have permission to do that."
        : status >= 300 && status < 400
          ? "Plane redirected the request. Enter the final instance URL."
          : `Plane returned HTTP ${status}.`,
  });
});

const expand = "state,created_by,labels,assignees";
const fields =
  "id,name,sequence_id,state,created_by,labels,assignees,created_at,updated_at,completed_at";
const projectPath = (id: string) => `projects/${id}/`;
const itemPath = (project: string, id: string) => `${projectPath(project)}work-items/${id}/`;

export const make = Effect.gen(function* () {
  const http = yield* HttpClient.HttpClient;
  const host = yield* IssueTrackerHost.IssueTrackerHost;
  const stored = host.credentials.get(PLANE_KIND).pipe(
    Effect.flatMap(
      Effect.fromOption(
        () =>
          new IssueTrackerError({
            tracker: PLANE_KIND,
            operation: "credentials",
            reason: "unauthenticated",
            detail: "Plane is not connected on this server.",
          }),
      ),
    ),
    Effect.flatMap(toSite),
  );

  const forHost = (expected: string) =>
    stored.pipe(
      Effect.filterOrFail(
        (site) => site.host === expected,
        () =>
          new IssueTrackerError({
            tracker: PLANE_KIND,
            operation: "credentials",
            reason: "not-found",
            detail: "This issue belongs to another Plane workspace.",
          }),
      ),
    );

  const request = Effect.fn("PlaneApi.request")(function* <S extends Schema.Top>(
    site: Site,
    operation: string,
    path: string,
    schema: S,
    options: {
      readonly method?: "POST" | "PATCH";
      readonly body?: unknown;
      readonly query?: Record<string, string | number | undefined>;
    } = {},
  ): Effect.fn.Return<S["Type"], IssueTrackerError, S["DecodingServices"]> {
    const resource = path === "users/me/" ? path : `workspaces/${site.slug}/${path}`;
    const base = HttpClientRequest.make(options.method ?? "GET")(
      `${site.origin}/api/v1/${resource}`,
      {
        headers: { "X-API-Key": Redacted.value(site.token) },
        urlParams: Object.entries(options.query ?? {}).flatMap(([key, value]) =>
          value === undefined ? [] : [[key, String(value)] as const],
        ),
      },
    ).pipe(HttpClientRequest.acceptJson);
    const req =
      options.body === undefined ? base : HttpClientRequest.bodyJsonUnsafe(base, options.body);
    const unreachable = (cause: unknown) =>
      new IssueTrackerError({
        tracker: PLANE_KIND,
        operation,
        reason: "failed",
        detail: "Plane could not be reached.",
        cause,
      });
    return yield* Effect.gen(function* () {
      // Fetch otherwise forwards X-API-Key to a redirect target, even on a different host.
      const response = yield* http
        .execute(req)
        .pipe(
          Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
          Effect.mapError(unreachable),
        );
      if (response.status < 200 || response.status >= 300)
        return yield* refusal(operation, response);
      const body = response.status === 204 ? Effect.undefined : response.json;
      return yield* body.pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(schema)),
        Effect.mapError(
          (cause) =>
            new IssueTrackerError({
              tracker: PLANE_KIND,
              operation,
              reason: "failed",
              detail: "Plane returned an unexpected response.",
              cause,
            }),
        ),
      );
    }).pipe(
      Effect.timeout("30 seconds"),
      Effect.mapError((error) => (Cause.isTimeoutError(error) ? unreachable(error) : error)),
    );
  });

  const page = Effect.fn("PlaneApi.page")(function* <S extends Schema.Top>(
    site: Site,
    operation: string,
    path: string,
    row: S,
    cursor?: string,
    query?: Record<string, string | number>,
  ) {
    const result = yield* request(site, operation, path, pageOf(row), {
      query: { per_page: 100, cursor, ...query },
    });
    const nextCursor = result.next_page_results ? result.next_cursor : null;
    if (result.next_page_results && (!nextCursor || nextCursor === cursor))
      return yield* new IssueTrackerError({
        tracker: PLANE_KIND,
        operation,
        reason: "failed",
        detail: "Plane returned an invalid page cursor.",
      });
    return { items: result.results, nextCursor: nextCursor ?? null, total: result.total_results };
  });

  const collect = Effect.fn("PlaneApi.collect")(function* <S extends Schema.Top>(
    site: Site,
    operation: string,
    path: string,
    row: S,
  ) {
    const items: S["Type"][] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 10; i++) {
      const result = yield* page(site, operation, path, row, cursor);
      items.push(...result.items);
      if (result.nextCursor === null) return items;
      cursor = result.nextCursor;
    }
    return yield* new IssueTrackerError({
      tracker: PLANE_KIND,
      operation,
      reason: "failed",
      detail: "Plane returned too many pages of project data.",
    });
  });

  const projects = (site: Site) => collect(site, "projects", "projects/", Project);
  // One list can read many bound projects. Share the identifier-to-UUID lookup per credential.
  const catalog = yield* Cache.makeWith(projects, {
    capacity: 32,
    timeToLive: (exit) => (Exit.isSuccess(exit) ? Duration.minutes(1) : Duration.zero),
  });
  const projectId = Effect.fn("PlaneApi.projectId")(function* (site: Site, scope: string) {
    const list = yield* Cache.get(catalog, site);
    const project = list.find((entry) => entry.identifier.toUpperCase() === scope.toUpperCase());
    if (!project)
      return yield* new IssueTrackerError({
        tracker: PLANE_KIND,
        operation: "projects",
        reason: "not-found",
        detail: "This Plane project is unavailable. Check the project linked in Settings.",
      });
    return project.id;
  });

  return {
    stored,
    forHost,
    toSite,
    projects,
    projectId,
    viewer: (site: Site) => request(site, "viewer", "users/me/", User),
    list: (site: Site, project: string, sort: string, limit: number, cursor?: string) =>
      page(site, "list", `${projectPath(project)}work-items/`, WorkItem, cursor, {
        per_page: Math.min(100, limit),
        order_by: `-${sort}_at`,
        expand,
        fields,
      }),
    item: (site: Site, key: string) =>
      request(
        site,
        "item",
        `work-items/${key}/`,
        Schema.Struct({ ...WorkItem.fields, project: Id }),
        {
          query: { expand, fields: `${fields},project,description_html` },
        },
      ),
    states: (site: Site, project: string) =>
      collect(site, "states", `${projectPath(project)}states/`, State),
    comments: (site: Site, project: string, id: string, cursor?: string) =>
      page(site, "comments", `${itemPath(project, id)}comments/`, Comment, cursor, {
        expand: "actor",
        order_by: "-created_at",
        per_page: 50,
      }),
    labels: (site: Site, project: string) =>
      collect(site, "labels", `${projectPath(project)}labels/`, Label),
    members: (site: Site, project: string) =>
      request(site, "members", `${projectPath(project)}project-members/`, Schema.Array(User)),
    create: (site: Site, project: string, body: unknown) =>
      request(
        site,
        "create",
        `${projectPath(project)}work-items/`,
        Schema.Struct({ sequence_id: Schema.Int }),
        { method: "POST", body },
      ),
    update: (site: Site, project: string, id: string, body: unknown) =>
      request(site, "update", itemPath(project, id), Schema.Unknown, {
        method: "PATCH",
        body,
      }).pipe(Effect.asVoid),
    comment: (site: Site, project: string, id: string, body: unknown) =>
      request(site, "comment", `${itemPath(project, id)}comments/`, Schema.Unknown, {
        method: "POST",
        body,
      }).pipe(Effect.asVoid),
  };
});
