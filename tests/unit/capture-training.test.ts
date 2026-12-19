// @version 1.0.0
// Capture pipeline parameterization: CLI args, configurable paths, locale-aware
// metadata and scenario seed/token resolution (no browser/DB required).
import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CAPTURE_LOCALE_INTL_TAG,
  buildCaptureMetadataDocument,
  localStorageManifest,
  matchesOnly,
  parseCaptureArgs,
  resolveCaptureMetadata,
  resolveCapturePaths,
  scenarioCaptureSeedPlan,
} from "../../scripts/co-newbiz/capture-training.ts";
import type { CaptureManifest } from "../../scripts/co-newbiz/capture-training.ts";

const sampleManifest: CaptureManifest = {
  generated_for: "docs/wiki/ko — sample",
  viewport: { width: 1440, height: 900 },
  captures: [
    {
      id: "common-01-login",
      file: "common-01-login.png",
      url: "/login",
      as: "anon",
      state: "ko state",
      page: "01-시작하기.md",
      caption: "로그인 화면",
      locales: {
        en: { caption: "Login screen", state: "en state", page: "01-getting-started.md" },
        ja: { caption: "ログイン画面" },
      },
    },
    {
      id: "s4-01-route-advisory",
      file: "s4-01-route-advisory.png",
      url: "/deals/{bfOpp}/s4",
      as: "analyst",
      state: "ko state",
      page: "23-공통-S4-진출방식-결정.md",
      caption: "S4 진출방식 자문",
    },
  ],
};

describe("capture-training helpers", () => {
  test("parseCaptureArgs defaults preserve legacy behavior", () => {
    const args = parseCaptureArgs([]);
    expect(args).toEqual({
      list: false,
      only: [],
      scenario: "legacy",
      locale: "ko",
      outDir: undefined,
      manifest: undefined,
      metadataOut: undefined,
    });
  });

  test("parseCaptureArgs reads scenario, locale, only, out-dir, manifest and metadata-out", () => {
    const args = parseCaptureArgs([
      "--scenario",
      "bf-practice-s4",
      "--locale",
      "ja",
      "--only",
      "s4,common",
      "--only",
      "gf-01",
      "--out-dir",
      "tmp/out",
      "--manifest",
      "tmp/manifest.json",
      "--metadata-out",
      "tmp/meta.json",
      "--list",
    ]);
    expect(args.list).toBe(true);
    expect(args.scenario).toBe("bf-practice-s4");
    expect(args.locale).toBe("ja");
    expect(args.only).toEqual(["s4", "common", "gf-01"]);
    expect(args.outDir).toBe("tmp/out");
    expect(args.manifest).toBe("tmp/manifest.json");
    expect(args.metadataOut).toBe("tmp/meta.json");
  });

  test("parseCaptureArgs rejects unsupported locales", () => {
    expect(() => parseCaptureArgs(["--locale", "fr"])).toThrow(/Unsupported --locale/);
  });

  test("resolveCapturePaths default is docs/wiki/ko with the legacy manifest", () => {
    const root = mkdtempSync(join(tmpdir(), "capture-paths-"));
    try {
      mkdirSync(join(root, "docs", "wiki", "ko"), { recursive: true });
      writeFileSync(join(root, "docs", "wiki", "ko", "capture-manifest.json"), "{}");
      const paths = resolveCapturePaths(root, parseCaptureArgs([]));
      expect(paths.locale).toBe("ko");
      expect(paths.intlTag).toBe("ko-KR");
      expect(paths.outDir).toBe(join(root, "docs", "wiki", "ko"));
      expect(paths.imagesDir).toBe(join(root, "docs", "wiki", "ko", "images"));
      expect(paths.manifestPath).toBe(join(root, "docs", "wiki", "ko", "capture-manifest.json"));
      expect(paths.manifestFallback).toBe(false);
      expect(paths.metadataOut).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("resolveCapturePaths honours out-dir/manifest/metadata-out and locale fallback", () => {
    const root = mkdtempSync(join(tmpdir(), "capture-paths-"));
    try {
      mkdirSync(join(root, "docs", "wiki", "ko"), { recursive: true });
      writeFileSync(join(root, "docs", "wiki", "ko", "capture-manifest.json"), "{}");
      const paths = resolveCapturePaths(
        root,
        parseCaptureArgs([
          "--scenario",
          "gf-s1-s12",
          "--locale",
          "ja",
          "--out-dir",
          "custom/ja",
          "--manifest",
          "custom/manifest.json",
          "--metadata-out",
          "custom/meta.json",
        ]),
      );
      expect(paths.outDir).toBe(join(root, "custom", "ja"));
      expect(paths.imagesDir).toBe(join(root, "custom", "ja", "images"));
      expect(paths.manifestPath).toBe(join(root, "custom", "manifest.json"));
      expect(paths.metadataOut).toBe(join(root, "custom", "meta.json"));
      expect(paths.intlTag).toBe("ja-JP");

      const fallback = resolveCapturePaths(root, parseCaptureArgs(["--locale", "en"]));
      expect(fallback.outDir).toBe(join(root, "docs", "wiki", "en"));
      expect(fallback.manifestPath).toBe(join(root, "docs", "wiki", "ko", "capture-manifest.json"));
      expect(fallback.manifestFallback).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("resolveCapturePaths prefers training/captures/<scenario>.manifest.json when present", () => {
    const root = mkdtempSync(join(tmpdir(), "capture-paths-"));
    try {
      mkdirSync(join(root, "training", "captures"), { recursive: true });
      writeFileSync(join(root, "training", "captures", "bf-practice-s4.manifest.json"), "{}");
      const paths = resolveCapturePaths(root, parseCaptureArgs(["--scenario", "bf-practice-s4", "--locale", "en"]));
      expect(paths.manifestPath).toBe(join(root, "training", "captures", "bf-practice-s4.manifest.json"));
      expect(paths.manifestFallback).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("locale-aware metadata resolution uses per-locale overrides and base fallback", () => {
    const entry = sampleManifest.captures[0]!;
    expect(resolveCaptureMetadata(entry, "ko")).toEqual({
      caption: "로그인 화면",
      state: "ko state",
      page: "01-시작하기.md",
    });
    expect(resolveCaptureMetadata(entry, "en")).toEqual({
      caption: "Login screen",
      state: "en state",
      page: "01-getting-started.md",
    });
    expect(resolveCaptureMetadata(entry, "ja")).toEqual({
      caption: "ログイン画面",
      state: "ko state",
      page: "01-시작하기.md",
    });
  });

  test("localStorageManifest localizes captions and buildCaptureMetadataDocument records locale", () => {
    const en = localStorageManifest(sampleManifest, "en");
    expect(en.locale).toBe(CAPTURE_LOCALE_INTL_TAG.en);
    expect(en.captures[0]!.caption).toBe("Login screen");
    expect(en.captures[1]!.caption).toBe("S4 진출방식 자문");

    const doc = buildCaptureMetadataDocument({
      scenario: "bf-s1-s12",
      locale: "ja",
      manifestPath: "/tmp/manifest.json",
      manifest: localStorageManifest(sampleManifest, "ja"),
    });
    expect(doc.locale).toBe("ja");
    expect(doc.intl_tag).toBe("ja-JP");
    expect(doc.captures[0]).toMatchObject({
      id: "common-01-login",
      caption: "ログイン画面",
      locale: "ja",
    });
    expect(doc.captures).toHaveLength(2);
  });

  test("matchesOnly filters by prefix", () => {
    expect(matchesOnly("s4-01-route-advisory", [])).toBe(true);
    expect(matchesOnly("s4-01-route-advisory", ["s4"])).toBe(true);
    expect(matchesOnly("s4-01-route-advisory", ["gf"])).toBe(false);
  });

  test("scenarioCaptureSeedPlan resolves showcase and practice prefixes/tokens", () => {
    const showcase = scenarioCaptureSeedPlan("bf-s1-s12");
    expect(showcase?.track).toBe("brownfield");
    expect(showcase?.tokens.bfOpp).toBe("demo-s1-s12-opportunity");
    expect(showcase?.tokens.bfTarget).toBe("demo-s1-s12-target-1");
    expect(showcase?.committeeDemo).toBe(true);

    const practice = scenarioCaptureSeedPlan("bf-practice-s4");
    expect(practice?.mode).toBe("practice");
    expect(practice?.checkpoint).toBe("S4");
    expect(practice?.idPrefix).toBe("trn-bf-p4");
    expect(practice?.tokens.bfOpp).toBe("trn-bf-p4-opportunity");
    expect(practice?.committeeDemo).toBe(false);

    const gfPractice = scenarioCaptureSeedPlan("gf-practice-s11");
    expect(gfPractice?.track).toBe("greenfield");
    expect(gfPractice?.tokens.gfProj).toBe("trn-gf-p11-project");
    expect(scenarioCaptureSeedPlan("nope")).toBeNull();
  });
});
