// Mobile phone UI (design 2026-12-10-mobile-phone-ui-design, PR-1): layout-agnostic source pins.
// Metrics differ between darwin and CI (wider CJK fallback fonts on Linux), so nothing here depends on
// font metrics: the CSS intent is pinned by reading the rule blocks of styles.css. The runtime side
// (computed colours, contrast, gutter widths under a phone context) is tests/scenarios/mobile-phone.test.ts.
// Assertions pin intent, not spelling: equivalent values (100vh/100dvh, 0/0px, split or shared drawer
// rules, `max-width` or range media syntax) are accepted.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const WEB = join(import.meta.dirname, "../../app/web-next");
const rawCss = readFileSync(join(WEB, "app/styles.css"), "utf8");
// Comments are blanked (not removed) so every offset below still indexes the same text.
const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, (m) => " ".repeat(m.length));

interface CssNode {
  /** Selector or at-rule header, whitespace-collapsed. */
  prelude: string;
  /** Offset of the first character of the prelude (start of the whole rule). */
  start: number;
  /** Offsets of the text between the braces. */
  bodyStart: number;
  bodyEnd: number;
  /** Offset just past the closing brace. */
  end: number;
  children: CssNode[];
  parent: CssNode | null;
}

/** Minimal brace-balanced CSS parser over comment-blanked text; quoted strings are skipped. */
function parseCss(text: string): CssNode {
  const root: CssNode = { prelude: "", start: 0, bodyStart: 0, bodyEnd: text.length, end: text.length, children: [], parent: null };
  let current = root;
  let preludeStart = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      const close = text.indexOf(ch, i + 1);
      if (close === -1) break;
      i = close;
    } else if (ch === "{") {
      const raw = text.slice(preludeStart, i);
      const lead = raw.length - raw.trimStart().length;
      const node: CssNode = {
        prelude: raw.replace(/\s+/g, " ").trim(),
        start: preludeStart + lead,
        bodyStart: i + 1,
        bodyEnd: -1,
        end: -1,
        children: [],
        parent: current,
      };
      current.children.push(node);
      current = node;
      preludeStart = i + 1;
    } else if (ch === "}") {
      if (current === root) throw new Error(`unbalanced "}" at offset ${i}`);
      current.bodyEnd = i;
      current.end = i + 1;
      current = current.parent ?? root;
      preludeStart = i + 1;
    } else if (ch === ";") {
      preludeStart = i + 1;
    }
  }
  if (current !== root) throw new Error("unbalanced CSS: unclosed block");
  return root;
}

function walk(node: CssNode, visit: (n: CssNode) => void): void {
  for (const child of node.children) {
    visit(child);
    walk(child, visit);
  }
}

function ancestors(node: CssNode): CssNode[] {
  const out: CssNode[] = [];
  for (let n = node.parent; n && n.prelude !== ""; n = n.parent) out.push(n);
  return out;
}

const tree = parseCss(css);
const all: CssNode[] = [];
walk(tree, (n) => all.push(n));

/** Own declarations of a node as property -> value (later declarations win); nested rules are cut out by span. */
function declarations(node: CssNode): Map<string, string> {
  let body = css.slice(node.bodyStart, node.bodyEnd);
  for (const child of [...node.children].sort((a, b) => b.start - a.start)) {
    body = body.slice(0, child.start - node.bodyStart) + body.slice(child.end - node.bodyStart);
  }
  const out = new Map<string, string>();
  for (const part of body.split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).replace(/!important/i, "").replace(/\s+/g, " ").trim();
    if (prop) out.set(prop, value);
  }
  return out;
}

const hasWidthQuery = (prelude: string, px: number): boolean =>
  prelude.startsWith("@media") &&
  new RegExp(`\\(\\s*max-width\\s*:\\s*${px}px\\s*\\)|\\(\\s*width\\s*<=\\s*${px}px\\s*\\)`).test(prelude);

const inMedia = (node: CssNode, px: number): boolean => ancestors(node).some((a) => hasWidthQuery(a.prelude, px));
const selectorList = (node: CssNode): string[] => node.prelude.split(",").map((s) => s.trim());

const ZERO = /^0(px)?(\s+0(px)?)?$/;
const ZERO_SINGLE = /^0(px)?$/;

/** Resolve `var(--x)` through a plain custom-property definition in styles.css, when one exists. */
function resolveVar(value: string): string {
  const m = value.match(/^var\(\s*(--[\w-]+)\s*\)$/);
  if (!m) return value;
  const def = css.match(new RegExp(`${m[1]}\\s*:\\s*([^;]+);`));
  return def ? def[1].trim() : value;
}

const DRAWER = {
  open: '.app-shell[data-sidebar-state="open"] .app-sidebar',
  closed: '.app-shell[data-sidebar-state="closed"] .app-sidebar',
};

/**
 * The effective drawer declarations for one state: every rule inside the 880px block whose selector list
 * contains that state's selector, folded in source order. Works for one shared open+closed rule and for
 * two split rules alike.
 */
function drawerDeclarations(state: "open" | "closed"): Map<string, string> {
  const rules = all.filter((n) => inMedia(n, 880) && selectorList(n).includes(DRAWER[state]));
  expect(rules.length).toBeGreaterThan(0);
  const merged = new Map<string, string>();
  for (const rule of rules) for (const [k, v] of declarations(rule)) merged.set(k, v);
  return merged;
}

function drawerBackground(state: "open" | "closed"): string | undefined {
  const d = drawerDeclarations(state);
  return d.get("background-color") ?? d.get("background");
}

const OPAQUE_SURFACES = ["var(--surface)", "var(--surface-elevated)"];

describe("mobile phone CSS (PR-1, M-01): opaque drawer", () => {
  for (const state of ["open", "closed"] as const) {
    test(`${state} drawer background is an opaque surface token`, () => {
      const bg = drawerBackground(state);
      expect(bg).toBeDefined();
      expect(OPAQUE_SURFACES).toContain(bg!);
    });

    test(`${state} drawer background is not the desktop tint, a translucent colour or transparent`, () => {
      const bg = drawerBackground(state) ?? "";
      expect(bg).not.toContain("--sidebar-bg");
      expect(bg).not.toMatch(/rgba?\(|hsla?\(|transparent|color-mix/i);
    });

    test(`${state} drawer drops the backdrop blur`, () => {
      expect(drawerDeclarations(state).get("backdrop-filter")).toBe("none");
    });

    test(`${state} drawer lets top/bottom size the panel (height: auto)`, () => {
      const d = drawerDeclarations(state);
      expect(d.get("height")).toBe("auto");
      expect(d.get("top")).toMatch(ZERO_SINGLE);
      expect(d.get("bottom")).toMatch(ZERO_SINGLE);
    });
  }

  test("the drawer rules stay inside the 880px media block and keep the fixed overlay position", () => {
    expect(drawerDeclarations("open").get("position")).toBe("fixed");
    expect(drawerDeclarations("closed").get("position")).toBe("fixed");
  });

  test("the desktop .app-sidebar rule still uses the --sidebar-bg tint and a viewport-height panel", () => {
    const desktop = all.filter((n) => n.prelude === ".app-sidebar" && !ancestors(n).some((a) => a.prelude.startsWith("@media")));
    expect(desktop.length).toBeGreaterThan(0);
    const merged = new Map<string, string>();
    for (const rule of desktop) for (const [k, v] of declarations(rule)) merged.set(k, v);
    expect(merged.get("background") ?? merged.get("background-color")).toBe("var(--sidebar-bg)");
    expect(merged.get("height")).toMatch(/^100d?vh$/);
  });
});

describe("mobile phone CSS (PR-1, M-02 / M-08): content gutter", () => {
  const gutterBlocks = all.filter(
    (n) => hasWidthQuery(n.prelude, 640) && n.children.some((c) => selectorList(c).includes(".app-content main")),
  );

  function gutterRule(): Map<string, string> {
    const merged = new Map<string, string>();
    for (const block of gutterBlocks) {
      for (const rule of block.children.filter((c) => selectorList(c).includes(".app-content main"))) {
        for (const [k, v] of declarations(rule)) merged.set(k, v);
      }
    }
    return merged;
  }

  test("exactly one 640px gutter block exists and it is unlayered", () => {
    expect(gutterBlocks.length).toBe(1);
    // Unlayered rules beat every @layer, including the Tailwind p-6 utility on some project pages.
    expect(ancestors(gutterBlocks[0]).filter((a) => a.prelude.startsWith("@layer"))).toEqual([]);
  });

  test("the unlayered gutter block comes after the closing of @layer components", () => {
    const components = all.filter((n) => n.prelude === "@layer components");
    expect(components.length).toBeGreaterThan(0);
    const gutterStart = gutterBlocks[0].start;
    expect(components.some((layer) => layer.end <= gutterStart)).toBe(true);
    // no @layer components block may re-open after it and carry a competing side-padding rule for main
    for (const layer of components.filter((l) => l.start > gutterStart)) {
      const competing = all.filter(
        (n) => n.start >= layer.start && n.end <= layer.end && selectorList(n).includes(".app-content main") && declarations(n).has("padding-inline"),
      );
      expect(competing).toEqual([]);
    }
  });

  test("the gutter rule gives .app-content main zero side padding", () => {
    const d = gutterRule();
    const inline = d.get("padding-inline");
    if (inline !== undefined) {
      expect(inline).toMatch(ZERO);
    } else {
      expect(d.get("padding-left")).toMatch(ZERO_SINGLE);
      expect(d.get("padding-right")).toMatch(ZERO_SINGLE);
    }
  });

  test("the gutter override does not reach into iPad portrait (no wider-breakpoint side-padding override)", () => {
    const wider = all.filter((n) => selectorList(n).includes(".app-content main") && (inMedia(n, 880) || inMedia(n, 768)));
    for (const rule of wider) {
      const d = declarations(rule);
      for (const prop of ["padding-inline", "padding-left", "padding-right"]) expect(d.has(prop)).toBe(false);
    }
  });

  test("the base main rule keeps its 2.5rem side padding for 641px and wider", () => {
    const base = all.find((n) => n.prelude === "main" && ancestors(n).some((a) => a.prelude === "@layer base"));
    expect(base).toBeDefined();
    const padding = declarations(base!).get("padding");
    expect(padding).toBeDefined();
    const t = padding!.split(" ");
    // CSS shorthand: 1 value = all sides, 2 = block/inline, 3 = top/inline/bottom, 4 = top/right/bottom/left
    const inlineStart = t.length === 4 ? t[3] : t.length >= 2 ? t[1] : t[0];
    const inlineEnd = t.length >= 2 ? t[1] : t[0];
    expect(resolveVar(inlineStart)).toBe("2.5rem");
    expect(resolveVar(inlineEnd)).toBe("2.5rem");
  });
});

describe("mobile phone CSS: pinch zoom stays available (WCAG 1.4.4)", () => {
  function sourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === ".next") continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
      else if (/\.(ts|tsx)$/.test(name)) out.push(path);
    }
    return out;
  }
  const FORBIDDEN = /maximumScale|userScalable|maximum-scale|user-scalable/;

  test("the root layout carries no zoom restriction", () => {
    expect(readFileSync(join(WEB, "app/layout.tsx"), "utf8")).not.toMatch(FORBIDDEN);
  });

  test("no app, component or lib source declares maximumScale / userScalable", () => {
    const offenders = ["app", "components", "lib"]
      .flatMap((d) => sourceFiles(join(WEB, d)))
      .filter((f) => FORBIDDEN.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  test("any `viewport` export is free of zoom restrictions", () => {
    const withViewport = ["app", "components", "lib"]
      .flatMap((d) => sourceFiles(join(WEB, d)))
      .filter((f) => /export\s+(const|function)\s+(viewport|generateViewport)\b/.test(readFileSync(f, "utf8")));
    for (const f of withViewport) expect(readFileSync(f, "utf8")).not.toMatch(FORBIDDEN);
  });
});
