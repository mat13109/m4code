import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as IssueTrackerHost from "@t3tools/source-control-core/server/IssueTrackerHost";

import * as Plane from "./driver.ts";

const site = "https://plane.example.test:8443";
const credential = { fields: { site, workspace: "acme" }, token: "stored" };
const target = { cwd: "/repo", host: `${site}/acme`, scope: "ENG", key: "ENG-7" };
const viewer = { id: "ada", display_name: "Ada" };
const project = { id: "p1", identifier: "ENG", name: "Engineering" };
const done = { id: "s1", name: "Shipped", group: "completed", sequence: 2 };
const todo = { id: "s2", name: "Next", group: "unstarted", sequence: 1 };
const bug = { id: "l1", name: "Bug", color: "#cc0000" };
const item = {
  id: "w7",
  project: project.id,
  sequence_id: 7,
  name: "Fix login",
  state: todo,
  created_at: "2026-01-02T03:04:05.123456Z",
  updated_at: "2026-01-02T03:04:05.123456Z",
  created_by: viewer,
  assignees: [viewer],
  labels: [bug],
  description_html: "<p>Fix <strong>this</strong> &amp; that.</p>",
};
const page = (results: readonly unknown[], next?: string) => ({
  results,
  total_results: results.length,
  next_page_results: next !== undefined,
  // Plane returns a cursor even when the last page has been read.
  next_cursor: next ?? "100:0:0",
});

const tracker = Plane.make.pipe(
  Effect.provide(FetchHttpClient.layer),
  Effect.provideService(IssueTrackerHost.IssueTrackerHost, {
    credentials: { get: () => Effect.succeedSome(credential) },
  }),
);

function fixture(respond: (url: URL, request: Request) => unknown) {
  const writes: Array<{ method: string; path: string; body: unknown }> = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (request.method !== "GET")
      writes.push({ method: request.method, path: url.pathname, body: await request.json() });
    const result = respond(url, request);
    return result instanceof Response ? result : Response.json(result);
  };
  return { writes, provide: Effect.provideService(FetchHttpClient.Fetch, fetch) };
}

describe("Plane issue tracker", () => {
  it.effect(
    "probes only the supplied instance, includes later projects and never forwards keys on redirects",
    () => {
      const seen: string[] = [];
      const { provide } = fixture((url, request) => {
        seen.push(`${request.redirect} ${request.headers.get("x-api-key")} ${url}`);
        if (url.pathname === "/api/v1/users/me/") return viewer;
        if (url.hostname === "redirect.test") return Response.redirect("https://elsewhere.test");
        return url.searchParams.has("cursor") ? page([project]) : page([], "100:1:0");
      });
      return Effect.gen(function* () {
        const plane = yield* tracker;
        const fresh = { token: "fresh", fields: { site: "other.test:9443/", workspace: "design" } };
        expect(yield* plane.probeCredential(fresh)).toEqual({
          host: "https://other.test:9443/design",
          workspace: "https://other.test:9443/design",
          account: "Ada",
          scopes: [{ key: "ENG", name: "Engineering" }],
        });
        expect(seen).toHaveLength(3);
        expect(
          seen.every((row) => row.startsWith("manual fresh https://other.test:9443/api/v1/")),
        ).toBe(true);
        expect(seen.some((row) => row.includes("/workspaces/design/projects/"))).toBe(true);
        yield* Effect.flip(
          plane.probeCredential({ ...fresh, fields: { ...fresh.fields, workspace: "../other" } }),
        );
        expect(seen).toHaveLength(3);
        expect(
          yield* Effect.flip(
            plane.probeCredential({
              ...fresh,
              fields: { ...fresh.fields, site: "https://redirect.test" },
            }),
          ),
        ).toMatchObject({ reason: "failed" });
        expect(seen.every((row) => row.startsWith("manual fresh "))).toBe(true);
      }).pipe(provide);
    },
  );

  it.effect(
    "filters expanded work items across pages and preserves the conversation cursor and workflow",
    () => {
      const base = "/api/v1/workspaces/acme/";
      const { provide } = fixture((url, request) => {
        if (url.origin !== site || request.headers.get("x-api-key") !== "stored")
          return new Response(null, { status: 401 });
        const cursor = url.searchParams.get("cursor");
        switch (url.pathname) {
          case "/api/v1/users/me/":
            return viewer;
          case base + "projects/":
            return page([project]);
          case base + "projects/p1/work-items/":
            if (
              url.searchParams.get("order_by") !== "-updated_at" ||
              !url.searchParams.get("expand")?.includes("assignees")
            )
              return new Response(null, { status: 400 });
            return cursor === "20:1:0"
              ? page([item, { ...item, assignees: [] }, { ...item, labels: [] }], "20:2:0")
              : page([{ ...item, state: { ...done, group: "cancelled" } }], "20:1:0");
          case base + "work-items/ENG-7/":
            return item;
          case base + "projects/p1/states/":
            return page([done, todo]);
          case base + "projects/p1/work-items/w7/comments/":
            return cursor === "50:1:0"
              ? page([])
              : page(
                  [
                    {
                      id: "c",
                      actor: viewer,
                      access: "INTERNAL",
                      created_at: item.created_at,
                      comment_html: "<p>Ready</p>",
                    },
                  ],
                  "50:1:0",
                );
          default:
            return new Response(null, { status: 404 });
        }
      });
      return Effect.gen(function* () {
        const plane = yield* tracker;
        const list = yield* plane.listIssues({
          ...target,
          involvement: "assigned",
          viewer: "ada",
          state: "open",
          sort: "updated",
          limit: 20,
          labels: ["Bug"],
          query: "login",
        });
        expect(list).toMatchObject({
          items: [
            {
              key: "ENG-7",
              url: site + "/acme/browse/ENG-7/",
              author: { login: "Ada" },
              labels: [{ name: "Bug" }],
            },
          ],
          nextCursor: "20:2:0",
        });
        const byKey = yield* plane.listIssues({
          ...target,
          involvement: "all",
          state: "open",
          sort: "updated",
          limit: 20,
          query: "eng-7",
        });
        expect(byKey).toMatchObject({ items: [{ key: "ENG-7" }], nextCursor: null });
        const detail = yield* plane.getIssue(target);
        expect(detail).toMatchObject({
          body: "Fix **this** & that.",
          states: [
            { category: "open", name: "Next" },
            { category: "closed", name: "Shipped" },
          ],
          comments: [{ author: { login: "Ada" }, internal: true, body: "Ready" }],
          commentsCursor: "50:1:0",
        });
        expect(
          yield* plane.getComments({ ...target, cursor: detail.commentsCursor! }),
        ).toMatchObject({ comments: [], nextCursor: null });
      }).pipe(provide);
    },
  );

  it.effect(
    "writes only the bound project's work item, resolves metadata and leaves rich descriptions intact",
    () => {
      const projectPath = "/api/v1/workspaces/acme/projects/p1/";
      const workPath = projectPath + "work-items/";
      const { provide, writes } = fixture((url, request) => {
        if (request.method !== "GET")
          return url.pathname === workPath
            ? { sequence_id: 9 }
            : new Response(null, { status: 204 });
        if (url.pathname.endsWith("/projects/")) return page([project]);
        if (url.pathname.endsWith("/project-members/")) return [viewer];
        if (url.pathname.endsWith("/labels/")) return page([bug]);
        if (url.pathname.endsWith("/states/")) return page([todo, done]);
        return { ...item, description_html: '<p><img src="/attachment"></p>' };
      });
      return Effect.gen(function* () {
        const plane = yield* tracker;
        yield* Effect.flip(
          plane.comment!({ ...target, host: site + "/other", body: "wrong workspace" }),
        );
        yield* Effect.flip(plane.comment!({ ...target, key: "OTHER-7", body: "wrong project" }));
        yield* Effect.flip(plane.setState!({ ...target, state: "Unknown" }));
        yield* Effect.flip(plane.update!({ ...target, body: "would erase an attachment" }));
        yield* Effect.flip(plane.update!({ ...target, assignees: ["unknown"] }));
        expect(writes).toEqual([]);
        const created = yield* plane.create!({
          ...target,
          title: "Investigate",
          body: "**First**",
          labels: ["Bug"],
          assignees: ["Ada"],
        });
        expect(created).toEqual({
          key: "ENG-9",
          displayKey: "ENG-9",
          url: site + "/acme/browse/ENG-9/",
        });
        yield* plane.update!({ ...target, title: "Fixed", assignees: [] });
        yield* plane.setState!({ ...target, state: "Shipped" });
        yield* plane.comment!({
          ...target,
          body: "Check <script>alert(1)</script> and [this](javascript:alert(1))",
        });
        expect(writes).toEqual([
          {
            method: "POST",
            path: workPath,
            body: {
              name: "Investigate",
              description_html: "<p><strong>First</strong></p>",
              labels: ["l1"],
              assignees: ["ada"],
            },
          },
          { method: "PATCH", path: workPath + "w7/", body: { name: "Fixed", assignees: [] } },
          { method: "PATCH", path: workPath + "w7/", body: { state: "s1" } },
          {
            method: "POST",
            path: workPath + "w7/comments/",
            body: {
              access: "INTERNAL",
              comment_html: expect.not.stringMatching(/<script>|javascript:/i),
            },
          },
        ]);
      }).pipe(provide);
    },
  );
});
