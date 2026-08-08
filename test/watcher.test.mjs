import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { ContentWatcher, DebouncedJobQueue } from "../src/watcher.mjs";

const logger = { error() {}, warn() {}, info() {} };

test("文件变化会被监听器捕获", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "foldermark-local-watch-"));
  let resolveEvent;
  const event = new Promise((resolve) => {
    resolveEvent = resolve;
  });
  const watcher = new ContentWatcher({
    root,
    stabilityMs: 100,
    logger,
    onChange: resolveEvent,
  });
  try {
    await watcher.start();
    await writeFile(path.join(root, "new.md"), "# new\n");
    const reason = await Promise.race([
      event,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("watch timeout")), 5000),
      ),
    ]);
    assert.match(reason, /new\.md/);
  } finally {
    await watcher.stop();
    await rm(root, { recursive: true, force: true });
  }
});

test("连续变化经过 debounce 后只运行一次", async () => {
  let runs = 0;
  const queue = new DebouncedJobQueue({
    delayMs: 100,
    logger,
    job: async () => {
      runs += 1;
    },
  });
  queue.request("one");
  queue.request("two");
  queue.request("three");
  await new Promise((resolve) => setTimeout(resolve, 300));
  queue.stop();
  assert.equal(runs, 1);
});
