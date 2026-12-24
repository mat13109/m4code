import { IssueTrackerKind } from "@t3tools/contracts/issue";

export const PLANE_KIND = IssueTrackerKind.make("plane");
export const WORKSPACE_SLUG = /^[a-z0-9_-]+$/i;

// Keys repeat even between workspaces on one installation. Include both in the issue identity.
export function planeWorkspace(origin: string, slug: string) {
  const workspace = `${origin}/${slug}`;
  return { host: workspace.toLowerCase(), workspace };
}

export function parsePlaneKey(value: string) {
  const key = value.toUpperCase();
  const scope = /^([A-Z0-9_][A-Z0-9_-]*)-[1-9]\d*$/.exec(key)?.[1];
  return scope ? { scope, key } : null;
}

export function parsePlaneIssueUrl(url: URL) {
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password)
    return null;
  const [, slug, resource, key, ...tail] = url.pathname.split("/");
  if (!slug || !WORKSPACE_SLUG.test(slug) || resource !== "browse" || !key || tail.some(Boolean))
    return null;
  const parsed = parsePlaneKey(key);
  return parsed ? { ...planeWorkspace(url.origin, slug), ...parsed } : null;
}
