import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { ReleaseManager } from "../src/releases.mjs";

const logger = { error() {}, warn() {}, info() {} };

test("内容快照激活后可在重启时恢复", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "foldermark-local-release-"));
  const config = { runtime: { path: root, keepReleases: 2 } };
  try {
    const manager = new ReleaseManager(config, logger);
    await manager.init();
    const release = await manager.createStaging();
    await mkdir(path.join(release, "_content"), { recursive: true });
    await writeFile(path.join(release, "_content", "index.json"), "{}\n");
    await manager.activate(release);

    const state = JSON.parse(await readFile(path.join(root, "state.json"), "utf8"));
    assert.equal(state.release, path.basename(release));

    const restored = new ReleaseManager(config, logger);
    await restored.init();
    assert.equal(restored.current, release);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
