import { LIBRARY_VERSION } from "../_components/generated/version";

/** The 2.0 docs are the site root. */
export const V2_BASE = "";

/** Where the previous major version now lives. */
export const LEGACY_BASE = "/1.x.x-legacy";

export const v2Config = {
  name: "GramproKit",
  /* Stamped from the library's package.json by scripts/generate-demos.mjs. */
  version: LIBRARY_VERSION,
  /*
   * The meta description, and the summary line of llms.txt. Kept near 160
   * characters so a search result shows all of it, and written in the words
   * people search with — "React component library", "copy" — rather than the
   * project's own coinages ("copy-in", "agent-native UI runtime"), which
   * nobody types into a search box.
   */
  description:
    "GramproKit (Grampro Kit) is an open-source component library for React and React Native (iOS and Android, beta) that you copy into your project: zero dependencies, plus an MCP server for AI coding agents.",
  legacyDocsHref: "/1.x.x-legacy/docs/getting-started",
  github: "https://github.com/gramproindia/kit",
  /** GBS SE Agent: a coding agent with skills for building with these components.
   * Its pages live on this site, under app/content/se-agent/. */
  seAgent: "/se-agent",
  /** The published plugin. Read by the install button and by the Markdown
   * conversion, so the two cannot disagree about where it lives. */
  figmaPlugin: "https://www.figma.com/community/plugin/1692828324805361551",
  /** The 2.0.0 design file. Link without Figma's ?t= session token. */
  figma: "https://www.figma.com/design/GTLm5L1yxSb7xWC8Ung3I6/Kit.gramproindia",
  bugReportHref:
    "https://github.com/gramproindia/kit/issues",
  /** Spike's Windows installer, linked from the footer. Update with each build. */
  spikeDownload: "https://kit-media-tutorial.imanandhu.in/Spike-Setup-0.1.0-b21.exe",
  /** Sidebar group order; groups not listed here are sorted after these. */
  groups: ["General", "Data", "Inputs", "Navigation", "Overlays", "Feedback", "Display"],
};
