import type { APIRoute } from "astro";

import { GITHUB_REPOSITORY_URL } from "../lib/site";

export const GET: APIRoute = () => {
  const body = `# m4code

> An unofficial fork of T3 Code maintained by mat13109. The portable Windows edition allows all built-in providers by default and keeps its data next to the executable.

- [Source code and build instructions](${GITHUB_REPOSITORY_URL})
- [Windows portable guide](${GITHUB_REPOSITORY_URL}/blob/main/docs/user/portable-windows.md)
- [Releases](${GITHUB_REPOSITORY_URL}/releases)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
