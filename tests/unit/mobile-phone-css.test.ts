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

// ── PR-2 (design 4.3, DEC-20261210-02): topbar token, sticky stack, drawer utility group ────────────────

const sourceOf = (rel: string): string => readFileSync(join(WEB, rel), "utf8");
const REPO = join(WEB, "../..");

/** Rules (anywhere in the file) whose selector list contains `selector` and that declare `prop`. */
function rulesWith(selector: string, prop: string): CssNode[] {
  return all.filter((n) => selectorList(n).includes(selector) && declarations(n).has(prop));
}

describe("mobile phone CSS (PR-2, M-03): --topbar-h token", () => {
  test("--topbar-h is declared once in :root as 3.2rem", () => {
    const roots = all.filter((n) => n.prelude === ":root" && declarations(n).has("--topbar-h") && !ancestors(n).some((a) => a.prelude.startsWith("@media")));
    expect(roots.length).toBe(1);
    expect(declarations(roots[0]).get("--topbar-h")).toBe("3.2rem");
  });

  test("the 880px block overrides --topbar-h to 3.9rem, after the base declaration", () => {
    const base = all.find((n) => n.prelude === ":root" && !ancestors(n).some((a) => a.prelude.startsWith("@media")) && declarations(n).has("--topbar-h"))!;
    const overrides = all.filter((n) => n.prelude === ":root" && inMedia(n, 880) && declarations(n).has("--topbar-h"));
    expect(overrides.length).toBeGreaterThan(0);
    for (const o of overrides) {
      expect(declarations(o).get("--topbar-h")).toBe("3.9rem");
      // a later, unlayered declaration is what makes the override win over the base :root value
      expect(o.start).toBeGreaterThan(base.start);
      expect(ancestors(o).filter((a) => a.prelude.startsWith("@layer"))).toEqual([]);
    }
  });

  test(".topbar takes min-height from the token", () => {
    const rules = rulesWith(".topbar", "min-height").filter((n) => !ancestors(n).some((a) => a.prelude.startsWith("@media")));
    expect(rules.length).toBeGreaterThan(0);
    expect(declarations(rules[rules.length - 1]).get("min-height")).toBe("var(--topbar-h)");
  });

  test("the .topbar-actions nowrap rule at 880px comes after, and so beats, the older wrap rule", () => {
    const wrap = all.filter((n) => selectorList(n).includes(".topbar-actions") && declarations(n).get("flex-wrap") === "wrap" && !ancestors(n).some((a) => a.prelude.startsWith("@media")));
    const nowrap = all.filter((n) => selectorList(n).includes(".topbar-actions") && declarations(n).get("flex-wrap") === "nowrap" && inMedia(n, 880));
    expect(wrap.length).toBeGreaterThan(0);
    expect(nowrap.length).toBeGreaterThan(0);
    // equal specificity: the later rule wins, so every wrap rule must precede the nowrap rule
    for (const w of wrap) for (const n of nowrap) expect(n.start).toBeGreaterThan(w.start);
  });
});

describe("mobile phone CSS (PR-2, M-04 / F2): sticky offsets use the token", () => {
  const TOKEN_TOP = /^(var\(--topbar-h\)|calc\(var\(--topbar-h\)\s*[+-].+\))$/;
  const BANNED_LITERAL = /(^|[^\d.])(2\.7|3\.2|5\.2)rem/;

  test("no sticky rule uses 2.7rem, 3.2rem or 5.2rem as its top", () => {
    const offenders = all
      .filter((n) => /^sticky$/.test(declarations(n).get("position") ?? ""))
      .filter((n) => BANNED_LITERAL.test(declarations(n).get("top") ?? ""))
      .map((n) => n.prelude);
    expect(offenders).toEqual([]);
  });

  const LISTED = [".stage-stepper-wrap", ".sizing-step-rail", ".process-header", ".dry-run-summary-bar", ".glossary-detail", ".deal-layout > .stage-nav", ".wiki-toc"];
  for (const selector of LISTED) {
    test(`${selector} tucks under the topbar through the token`, () => {
      const rules = rulesWith(selector, "top");
      expect(rules.length).toBeGreaterThan(0);
      for (const r of rules) expect(declarations(r).get("top")).toMatch(TOKEN_TOP);
    });
  }

  test("html scroll-padding-top derives from the token", () => {
    const rules = all.filter((n) => n.prelude === "html" && declarations(n).has("scroll-padding-top"));
    expect(rules.length).toBeGreaterThan(0);
    expect(declarations(rules[0]).get("scroll-padding-top")).toMatch(TOKEN_TOP);
  });

  test("the compact stage stepper wrapper is static at 880px and below", () => {
    const rules = all.filter((n) => selectorList(n).includes(".stage-stepper-wrap") && inMedia(n, 880));
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.map((r) => declarations(r).get("position"))).toContain("static");
  });
});

describe("mobile phone CSS (PR-2): the drawer keeps its labels", () => {
  test("rules that hide topbar labels are scoped under .topbar", () => {
    const hiders = all.filter((n) => /^none$/.test(declarations(n).get("display") ?? ""));
    const LABEL = /(topbar-logout\s+span|topbar-user|theme-toggle-compact\s*>\s*span)/;
    const found: string[] = [];
    const unscoped: string[] = [];
    for (const rule of hiders) {
      for (const sel of selectorList(rule).filter((s) => LABEL.test(s))) {
        found.push(sel);
        if (!/^\.topbar\s/.test(sel)) unscoped.push(sel);
      }
    }
    expect(found.length).toBeGreaterThanOrEqual(3);
    expect(unscoped).toEqual([]);
  });

  test("a .sidebar-utility rule exists and its class name is not a button-looking name", () => {
    expect(rulesWith(".sidebar-utility", "display").length).toBeGreaterThan(0);
    expect(".sidebar-utility").not.toMatch(/(^|-)(btn|button)(-|$)/);
  });
});

describe("mobile phone CSS (PR-2): token parity across JSON, docs and styles.css", () => {
  // JSON key under primitive.size -> CSS custom property and the value styles.css must carry.
  // (design-lint joins group paths, so size.topbarH would become --size-topbarH; the names are mapped by hand.)
  const MAP: Array<{ jsonKey: string; cssName: string; value: string }> = [
    { jsonKey: "topbarH", cssName: "--topbar-h", value: "3.2rem" },
    { jsonKey: "topbarHPhone", cssName: "--topbar-h", value: "3.9rem" },
  ];
  const json = JSON.parse(readFileSync(join(WEB, "design/design-tokens.json"), "utf8")) as { primitive: { size: Record<string, string> } };

  for (const { jsonKey, cssName, value } of MAP) {
    test(`design-tokens.json primitive.size.${jsonKey} is ${value} and styles.css carries ${cssName}: ${value}`, () => {
      expect(json.primitive.size[jsonKey]).toBe(value);
      expect(css).toMatch(new RegExp(`${cssName}\\s*:\\s*${value.replace(".", "\\.")}`));
    });
  }

  for (const doc of ["docs/design-system/design-tokens.md", "docs/design-system/design-tokens_ko.md"]) {
    test(`${doc} documents --topbar-h and both keys`, () => {
      const text = readFileSync(join(REPO, doc), "utf8");
      expect(text).toContain("--topbar-h");
      expect(text).toContain("topbarH");
      expect(text).toContain("topbarHPhone");
    });
  }
});

describe("mobile phone CSS (PR-2): follow-up pins", () => {
  const BARE_VH_CALC = /^calc\(\s*100d?vh\s*-\s*[\d.]+rem\s*\)$/;
  const STICKY_SELECTORS = [".stage-stepper-wrap", ".sizing-step-rail", ".process-header", ".dry-run-summary-bar", ".glossary-detail", ".deal-layout > .stage-nav", ".wiki-toc"];

  test("no listed sticky rule caps its max-height with a bare 100vh - <literal>rem calc", () => {
    for (const selector of STICKY_SELECTORS) {
      for (const rule of rulesWith(selector, "max-height")) {
        const v = declarations(rule).get("max-height")!;
        expect(v, `${selector} max-height`).not.toMatch(BARE_VH_CALC);
      }
    }
  });

  test(".wiki-toc max-height is derived from the topbar token", () => {
    const rules = rulesWith(".wiki-toc", "max-height").filter((r) => declarations(r).get("position") === "sticky");
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(declarations(r).get("max-height")).toContain("var(--topbar-h)");
  });

  test("the html:has(.dry-run-summary-bar) scroll-padding-top adds to the token", () => {
    const rules = all.filter((n) => selectorList(n).includes("html:has(.dry-run-summary-bar)") && declarations(n).has("scroll-padding-top"));
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(declarations(r).get("scroll-padding-top")).toMatch(/^calc\(var\(--topbar-h\)\s*\+/);
  });

  test("the back-link shrink rules apply from 880px, not only at the phone breakpoint", () => {
    const shrink = all.filter((n) => selectorList(n).includes(".topbar .back-link") && inMedia(n, 880));
    expect(shrink.length).toBeGreaterThan(0);
    expect(shrink.map((r) => declarations(r).get("min-width"))).toContain("0");
    const label = all.filter((n) => selectorList(n).includes(".back-link-label") && inMedia(n, 880));
    expect(label.length).toBeGreaterThan(0);
    const d = new Map<string, string>();
    for (const r of label) for (const [k, v] of declarations(r)) d.set(k, v);
    expect(d.get("text-overflow")).toBe("ellipsis");
    expect(d.get("overflow")).toBe("hidden");
    expect(d.get("white-space")).toBe("nowrap");
  });
});

describe("mobile phone CSS (PR-2): AppShell source pins", () => {
  // The behavioural scenario assertions (mobile-phone.test.ts) are the contract; these pins only catch the
  // structural intent and tolerate harmless refactors (renames, generics, ternary vs && vs early return).
  const shell = sourceOf("components/AppShell.tsx");

  /** Body of `function name(...)`: skip the parameter list by paren balance, then cut the body by brace balance. */
  const body = (name: string): string => {
    const start = shell.indexOf(`function ${name}(`);
    expect(start).toBeGreaterThan(-1);
    let i = shell.indexOf("(", start);
    for (let depth = 0; i < shell.length; i++) {
      if (shell[i] === "(") depth++;
      else if (shell[i] === ")" && --depth === 0) break;
    }
    const open = shell.indexOf("{", i);
    let depth = 0;
    for (let j = open; j < shell.length; j++) {
      if (shell[j] === "{") depth++;
      else if (shell[j] === "}" && --depth === 0) return shell.slice(open, j + 1);
    }
    throw new Error(`unbalanced braces in ${name}`);
  };

  test("both breakpoints (880px and 640px) are matched with the design-token-exempt marker on their line", () => {
    for (const px of [880, 640]) {
      const line = shell.split("\n").find((l) => l.includes("matchMedia(") && new RegExp(`\\(\\s*max-width\\s*:\\s*${px}px\\s*\\)|\\(\\s*width\\s*<=\\s*${px}px\\s*\\)`).test(l));
      expect(line, `matchMedia for ${px}px`).toBeDefined();
      expect(line).toContain("design-token-exempt");
    }
  });

  test("both viewport flags live in one state declaration, not two independent states", () => {
    const decls = [...shell.matchAll(/\buseState\b[^;]*;/g)].map((m) => m[0]);
    expect(decls.some((d) => /\bisMobile\b/.test(d) && /\bisPhone\b/.test(d))).toBe(true);
    expect(shell).not.toMatch(/const \[\s*isMobile\s*,/);
    expect(shell).not.toMatch(/const \[\s*isPhone\s*,/);
  });

  test("the drawer logout is the useAuth logout, called from an onClick handler", () => {
    const util = body("SidebarUtility");
    expect(util).toMatch(/\{[^}]*\blogout\b[^}]*\}\s*=\s*useAuth\(\)/);
    expect(util).toMatch(/onClick=\{[^}]*\blogout\b/);
    expect(util).toContain("/password-change");
  });

  test("SidebarUtility adds no id attributes", () => {
    expect(body("SidebarUtility")).not.toMatch(/\bid=/);
  });

  test("the phone gate is a real conditional on isPhone (ternary, &&, or early return), not CSS", () => {
    expect(body("Topbar")).toMatch(/\bisPhone\b\s*(\?|&&)|!\s*isPhone\b|if\s*\(\s*!?\s*isPhone\b/);
    // every <SidebarUtility /> is rendered behind a conditional
    const uses = [...shell.matchAll(/<SidebarUtility\b/g)].map((m) => shell.slice(Math.max(0, m.index! - 80), m.index!));
    expect(uses.length).toBeGreaterThan(0);
    for (const before of uses) expect(before).toMatch(/(&&|\?)\s*$/);
    expect(shell).toMatch(/showUtility=\{[^}]*\bisPhone\b/);
  });
});

describe("mobile phone CSS (PR-2): tooling", () => {
  test("manual-capture hides the user id inside the drawer utility group too", () => {
    const text = readFileSync(join(REPO, "scripts/co-newbiz/manual-capture.ts"), "utf8");
    expect(text).toContain(".sidebar-utility .topbar-user");
  });
});
// Auth-surface guard (no change under app/api/auth, lib/auth.ts, lib/auth-client.tsx, middleware.ts, lib/navigation.ts):
// no existing unit test diffs against origin/main, so it is left to PM review rather than added as a git-dependent test.
