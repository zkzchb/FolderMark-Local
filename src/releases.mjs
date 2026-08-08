import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

export class ReleaseManager {
  constructor(config, logger) {
    this.logger = logger;
    this.runtimeRoot = config.runtime.path;
    this.keepReleases = config.runtime.keepReleases;
    this.releasesRoot = path.join(this.runtimeRoot, "releases");
    this.statePath = path.join(this.runtimeRoot, "state.json");
    this.current = null;
  }

  async init() {
    await mkdir(this.releasesRoot, { recursive: true });
    try {
      const state = JSON.parse(await readFile(this.statePath, "utf8"));
      if (
        typeof state.release === "string" &&
        state.release.startsWith("release-") &&
        !/[\\/]/.test(state.release)
      ) {
        const candidate = path.join(this.releasesRoot, state.release);
        const entries = await readdir(candidate);
        if (entries.length > 0) {
          this.current = candidate;
        }
      }
    } catch {
      this.current = null;
    }
  }

  async createStaging() {
    const name = `release-${Date.now()}-${randomBytes(3).toString("hex")}`;
    const target = path.join(this.releasesRoot, name);
    await mkdir(target, { recursive: true });
    return target;
  }

  async discard(target) {
    if (!target || target === this.current) {
      return;
    }
    await rm(target, { recursive: true, force: true }).catch(() => {});
  }

  async activate(target) {
    const release = path.basename(target);
    const temporaryState = `${this.statePath}.tmp`;
    await writeFile(
      temporaryState,
      `${JSON.stringify({ release, activatedAt: new Date().toISOString() }, null, 2)}\n`,
      "utf8",
    );
    try {
      await rename(temporaryState, this.statePath);
    } catch {
      await rm(this.statePath, { force: true });
      await rename(temporaryState, this.statePath);
    }
    this.current = target;
    await this.cleanup();
  }

  async cleanup() {
    let entries;
    try {
      entries = (await readdir(this.releasesRoot, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && entry.name.startsWith("release-"))
        .map((entry) => entry.name)
        .sort()
        .reverse();
    } catch {
      return;
    }

    const currentName = this.current ? path.basename(this.current) : null;
    const keep = new Set(entries.slice(0, this.keepReleases));
    if (currentName) {
      keep.add(currentName);
    }

    for (const name of entries) {
      if (keep.has(name)) {
        continue;
      }
      await rm(path.join(this.releasesRoot, name), {
        recursive: true,
        force: true,
      }).catch((error) => {
        this.logger.warn(`清理旧内容快照失败 ${name}：${error.message}`);
      });
    }
  }
}
