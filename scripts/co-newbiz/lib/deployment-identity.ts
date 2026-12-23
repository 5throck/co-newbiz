// @version 1.0.0
/**
 * deployment-identity.ts - which container, image, host port and scheduler slug this checkout deploys as
 * (design 2026-12-23-co-newbiz-variant-template-design §7). Derived from the compose files without calling
 * docker: a `container_name` / `image` set for service `web` (docker-compose.override.yml wins over
 * docker-compose.yml) is used as is; otherwise the names Docker Compose itself derives from the project name.
 * Never reads an env file; callers pass the environment (bun already loads the root .env).
 */
import { existsSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import * as yaml from "js-yaml";

const DEFAULT_HOST_PORT = 7749;
const DEFAULT_INSTANCE_SLUG = "co-newbiz";

type Env = Record<string, string | undefined>;

interface ComposeFile {
  name?: string;
  services?: { web?: { container_name?: string; image?: string } };
}

function load(root: string, file: string): ComposeFile {
  const path = join(root, file);
  return existsSync(path) ? ((yaml.load(readFileSync(path, "utf-8")) as ComposeFile) ?? {}) : {};
}

function compose(root: string, env: Env) {
  const base = load(root, "docker-compose.yml");
  const override = load(root, "docker-compose.override.yml");
  const rawName = env.COMPOSE_PROJECT_NAME || override.name || base.name || basename(resolve(root));
  // Compose's own normalization: lower case, [a-z0-9_-] only, must start with a letter or digit.
  const project = rawName
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/^[_-]+/, "");
  return { project, web: { ...base.services?.web, ...override.services?.web } };
}

export function webContainerName(root: string, env: Env = process.env): string {
  const { project, web } = compose(root, env);
  return web.container_name ?? `${project}-web-1`;
}

export function webImage(root: string, env: Env = process.env): string {
  const { project, web } = compose(root, env);
  return web.image ?? `${project}-web`;
}

/** Repository name of locally built generations, used to prune superseded ones. */
export function webLocalImageRepo(root: string, env: Env = process.env): string {
  const { project, web } = compose(root, env);
  return web.container_name ?? `${project}-web`;
}

export function hostPort(env: Env = process.env): number {
  const raw = env.CO_NEWBIZ_HOST_PORT;
  if (!raw) return DEFAULT_HOST_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`CO_NEWBIZ_HOST_PORT is not a valid port: ${raw}`);
  }
  return port;
}

/** Names OS scheduler entries and log directories, so two installations can share one host. */
export function instanceSlug(env: Env = process.env): string {
  const slug = env.CO_NEWBIZ_INSTANCE_SLUG || DEFAULT_INSTANCE_SLUG;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    throw new Error(`CO_NEWBIZ_INSTANCE_SLUG must be lower-case letters, digits and hyphens: ${slug}`);
  }
  return slug;
}
