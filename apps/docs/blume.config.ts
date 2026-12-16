import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { defineConfig } from "blume";

const DOCS_ROOT = NodePath.resolve(import.meta.dirname, "../../docs/user");

// The sidebar follows the "Documentation index" section of README.md.
function sidebarFromReadme() {
  const readme = NodeFS.readFileSync(NodePath.join(DOCS_ROOT, "README.md"), "utf8");
  const groups: { label: string; items: string[] }[] = [];
  let inIndex = false;
  for (const rawLine of readme.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (/^##\s+Documentation index$/i.test(line)) {
      inIndex = true;
      continue;
    }
    if (!inIndex) continue;
    if (/^##\s/.test(line)) break;
    const heading = /^###\s+(.+)$/.exec(line);
    if (heading?.[1]) {
      groups.push({ label: heading[1], items: [] });
      continue;
    }
    const slug = /^-\s+\[[^\]]+\]\(\.\/([^)#]+)\.md/.exec(line)?.[1];
    if (slug) groups.at(-1)?.items.push(`/${slug}`);
  }
  return ["/", ...groups];
}

export default defineConfig({
  title: "m4code Docs",
  description:
    "How to install, use, and run m4code, the open-source control plane for coding agents.",
  logo: { image: "/logo.svg", text: "code", href: "https://github.com/mat13109/m4code" },
  github: { owner: "mat13109", repo: "m4code", dir: "apps/docs" },
  theme: { mode: "dark", toggle: false },
  content: { root: DOCS_ROOT },
  navigation: {
    sidebar: sidebarFromReadme(),
    actions: [{ href: "https://github.com/mat13109/m4code/releases", label: "Download" }],
    // The footer lists GitHub as a text link, like the marketing site.
    repo: false,
  },
  // Mirrors the the marketing site footer in apps/marketing/src/layouts/Layout.astro.
  footer: {
    copyright: `© ${new Date().getFullYear()} mat13109 · MIT licensed`,
    links: [
      { label: "GitHub", href: "https://github.com/mat13109/m4code" },
      { label: "Windows portable", href: "/portable-windows" },
      { label: "License", href: "https://github.com/mat13109/m4code/blob/main/LICENSE" },
    ],
  },
  ai: { openInChat: false },
  feedback: false,
  // apps/marketing serves the site-wide robots.txt.
  seo: { robots: false },
  // Served from apps/marketing's output under /docs.
  deployment: { site: process.env.M4CODE_SITE_URL ?? "http://localhost:4173", base: "/docs" },
});
