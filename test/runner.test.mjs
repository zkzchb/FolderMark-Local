import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { FolderMarkRunner } from "../src/foldermark-runner.mjs";

const logger = { error() {}, warn() {}, info() {} };

test("内容生成通过环境变量把外部目录交给 FolderMark", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "foldermark-local-runner-"));
  const foldermark = path.join(root, "FolderMark");
  const content = path.join(root, "Raw");
  const target = path.join(root, "release");
  await mkdir(path.join(foldermark, "scripts"), { recursive: true });
  await mkdir(content, { recursive: true });
  await writeFile(
    path.join(foldermark, "scripts", "build-content.mjs"),
    `import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
const root = process.env.FOLDERMARK_PUBLIC_ROOT;
await mkdir(path.join(root, "_content"), { recursive: true });
await writeFile(path.join(root, "_content", "env.json"), JSON.stringify({ markdown: process.env.FOLDERMARK_MARKDOWN_ROOT }));
`,
  );

  const config = {
    foldermark: { path: foldermark, orderLedgerPath: null },
    content: { path: content },
  };
  const runner = new FolderMarkRunner(config, logger);
  try {
    await runner.buildContent(target);
    const generated = JSON.parse(
      await readFile(path.join(target, "_content", "env.json"), "utf8"),
    );
    assert.equal(generated.markdown, content);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("前端构建可以通过 npm 启动并生成 dist/index.html", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "foldermark-local-frontend-"));
  const foldermark = path.join(root, "FolderMark");
  const content = path.join(root, "Raw");
  await mkdir(path.join(foldermark, "scripts"), { recursive: true });
  await mkdir(content, { recursive: true });
  await writeFile(
    path.join(foldermark, "package.json"),
    JSON.stringify({
      private: true,
      scripts: { build: "node scripts/fake-frontend.mjs" },
    }),
  );
  await writeFile(
    path.join(foldermark, "scripts", "build-content.mjs"),
    "\n",
  );
  await writeFile(
    path.join(foldermark, "scripts", "fake-frontend.mjs"),
    `import { mkdir, writeFile } from "node:fs/promises";
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", "<h1>ok</h1>");
`,
  );

  const config = {
    foldermark: { path: foldermark, orderLedgerPath: null },
    content: { path: content },
  };
  const runner = new FolderMarkRunner(config, logger);
  try {
    await runner.buildFrontend();
    assert.equal(await runner.hasFrontend(), true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
