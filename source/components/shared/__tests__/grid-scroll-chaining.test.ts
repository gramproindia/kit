import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The viewport contains horizontal overscroll only.
 *
 * `overflow: auto` makes the viewport a scroll container even when nothing
 * overflows, and Chromium applies `overscroll-behavior` to it anyway. With
 * `contain` on both axes, the wheel over an autoHeight grid (or a fixed-height
 * grid with too few rows to scroll) never reached the page: measured in Chrome,
 * the page did not move at all. Containing only x keeps a sideways trackpad
 * swipe from becoming the browser's back gesture, and lets vertical scrolling
 * chain to the page once the grid has nothing left to scroll.
 */

const css = readFileSync(join(__dirname, "..", "..", "data-grid", "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const viewportRule = /\.dg-viewport\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";

describe(".dg-viewport overscroll", () => {
  it("contains horizontal overscroll", () => {
    expect(viewportRule).toMatch(/overscroll-behavior-x:\s*contain/);
  });

  it("does not contain vertical overscroll, which blocks page scrolling", () => {
    expect(viewportRule).not.toMatch(/overscroll-behavior(-y|-block)?:\s*contain/);
  });
});
