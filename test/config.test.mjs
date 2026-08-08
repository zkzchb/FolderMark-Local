import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { afterEach } from "node:test";

import { accessUrlFor, loadConfig, validateConfigPaths } from "../src/config.mjs";

const temporaryRoots = [];

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) =>
      rm(root, { recursive: true, force: true }),
    ),
  );
});

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "foldermark-local-config-"));
  temporaryRoots.push(root);
  const foldermark = path.join(root, "FolderMark");
  await mkdir(path.join(foldermark, "scripts"), { recursive: true });
  await mkdir(path.join(foldermark, "markdown"), { recursive: true });
  await mkdir(path.join(foldermark, "node_modules"), { recursive: true });
  await writeFile(path.join(foldermark, "package.json"), "{}\n");
  await writeFile(path.join(foldermark, "scripts", "build-content.mjs"), "\n");
  return { root, foldermark };
}

test("foldermark 模式自动使用 FolderMark/markdown", async () => {
  const { root, foldermark } = await fixture();
  const configPath = path.join(root, "foldermark-local.json");
  await writeFile(
    configPath,
    JSON.stringify({
      server: { host: "10.10.10.5", port: 8090, domain: "raw.home" },
      foldermark: { path: "./FolderMark" },
      content: { mode: "foldermark" },
    }),
  );

  const config = await loadConfig(configPath);
  assert.equal(config.foldermark.path, foldermark);
  assert.equal(config.content.path, path.join(foldermark, "markdown"));
  assert.equal(accessUrlFor(config), "http://raw.home:8090");
  await validateConfigPaths(config);
});

test("directory 模式允许监听 FolderMark 之外的目录", async () => {
  const { root } = await fixture();
  const content = path.join(root, "Raw Markdown");
  await mkdir(content);
  const configPath = path.join(root, "foldermark-local.json");
  await writeFile(
    configPath,
    JSON.stringify({
      foldermark: { path: "./FolderMark" },
      content: { mode: "directory", path: "./Raw Markdown" },
    }),
  );

  const config = await loadConfig(configPath);
  assert.equal(config.content.path, content);
  assert.equal(config.server.host, "127.0.0.1");
  assert.equal(config.server.port, 8080);
  await validateConfigPaths(config);
});

test("domain 不能混入协议或端口", async () => {
  const { root } = await fixture();
  const configPath = path.join(root, "foldermark-local.json");
  await writeFile(
    configPath,
    JSON.stringify({
      server: { domain: "http://raw.home:8080" },
      foldermark: { path: "./FolderMark" },
    }),
  );

  await assert.rejects(() => loadConfig(configPath), /server\.domain/);
});
