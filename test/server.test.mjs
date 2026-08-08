import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { StaticServer } from "../src/server.mjs";

const logger = { error() {}, warn() {}, info() {} };

async function withServer(run) {
  const root = await mkdtemp(path.join(tmpdir(), "foldermark-local-server-"));
  const frontend = path.join(root, "dist");
  const content = path.join(root, "release");
  await mkdir(path.join(frontend, "assets"), { recursive: true });
  await mkdir(path.join(content, "_content"), { recursive: true });
  await mkdir(path.join(content, "_files"), { recursive: true });
  await writeFile(path.join(frontend, "index.html"), "<h1>FolderMark</h1>");
  await writeFile(path.join(frontend, "assets", "app.js"), "export default 1;");
  await writeFile(path.join(content, "_content", "note.json"), '{"ok":true}');
  await writeFile(path.join(content, "_files", "sample.txt"), "abcdef");

  const server = new StaticServer({
    host: "127.0.0.1",
    port: 0,
    frontendRoot: frontend,
    getContentRoot: () => content,
    logger,
  });
  await server.start();
  const address = server.server.address();
  const base = `http://127.0.0.1:${address.port}`;
  try {
    await run(base);
  } finally {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  }
}

test("静态资源直接提供，FolderMark 路由回退到 index.html", async () => {
  await withServer(async (base) => {
    const asset = await fetch(`${base}/assets/app.js`);
    assert.equal(asset.status, 200);
    assert.equal(await asset.text(), "export default 1;");

    const route = await fetch(`${base}/soft/tool-1`);
    assert.equal(route.status, 200);
    assert.match(await route.text(), /FolderMark/);
  });
});

test("内容 JSON 来自当前内容快照且缺失内容返回 404", async () => {
  await withServer(async (base) => {
    const content = await fetch(`${base}/_content/note.json`);
    assert.equal(content.status, 200);
    assert.deepEqual(await content.json(), { ok: true });

    const missing = await fetch(`${base}/_content/missing.json`);
    assert.equal(missing.status, 404);
  });
});

test("附件支持 HTTP Range 请求", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/_files/sample.txt`, {
      headers: { Range: "bytes=1-3" },
    });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-range"), "bytes 1-3/6");
    assert.equal(await response.text(), "bcd");
  });
});
