import { access, readFile, stat } from "node:fs/promises";
import path from "node:path";

const CONTENT_MODES = new Set(["foldermark", "directory"]);

function ensureObject(value, name) {
  if (value === undefined) {
    return {};
  }
  if (!value || Array.isArray(value) || typeof value !== "object") {
    throw new Error(`${name} 必须是 JSON 对象。`);
  }
  return value;
}

function resolveFrom(baseDirectory, value) {
  if (!value || typeof value !== "string") {
    return null;
  }
  return path.resolve(baseDirectory, value.trim());
}

function integerInRange(value, fallback, min, max, name) {
  const resolved = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(resolved) || resolved < min || resolved > max) {
    throw new Error(`${name} 必须是 ${min}–${max} 之间的整数。`);
  }
  return resolved;
}

function normalizeDomain(value) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const domain = String(value).trim();
  if (domain.includes("://") || /[:/?#]/.test(domain)) {
    throw new Error(
      "server.domain 只填写域名或主机名，不要包含协议、端口或路径。",
    );
  }
  return domain;
}

function formatHostForUrl(host) {
  if (host.includes(":") && !host.startsWith("[")) {
    return `[${host}]`;
  }
  return host;
}

export function accessUrlFor(config) {
  let host = config.server.domain || config.server.host;
  if (host === "0.0.0.0" || host === "::") {
    host = "localhost";
  }
  const authority = formatHostForUrl(host);
  return `http://${authority}${config.server.port === 80 ? "" : `:${config.server.port}`}`;
}

export async function loadConfig(configPath) {
  const absoluteConfigPath = path.resolve(configPath);
  const configDirectory = path.dirname(absoluteConfigPath);
  let raw;

  try {
    raw = JSON.parse(await readFile(absoluteConfigPath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(
        `找不到配置文件：${absoluteConfigPath}\n请复制 foldermark-local.example.json 后再修改。`,
      );
    }
    if (error instanceof SyntaxError) {
      throw new Error(`配置文件不是有效 JSON：${error.message}`);
    }
    throw error;
  }

  const server = ensureObject(raw.server, "server");
  const foldermark = ensureObject(raw.foldermark, "foldermark");
  const content = ensureObject(raw.content, "content");
  const watch = ensureObject(raw.watch, "watch");
  const runtime = ensureObject(raw.runtime, "runtime");
  const logging = ensureObject(raw.logging, "logging");

  const foldermarkPath = resolveFrom(configDirectory, foldermark.path);
  if (!foldermarkPath) {
    throw new Error("foldermark.path 必须指向 FolderMark 安装目录。");
  }

  const contentMode = content.mode ?? "foldermark";
  if (!CONTENT_MODES.has(contentMode)) {
    throw new Error('content.mode 只能是 "foldermark" 或 "directory"。');
  }

  let contentPath;
  if (contentMode === "foldermark") {
    contentPath = path.join(foldermarkPath, "markdown");
  } else {
    contentPath = resolveFrom(configDirectory, content.path);
    if (!contentPath) {
      throw new Error('content.mode 为 "directory" 时必须填写 content.path。');
    }
  }

  const host = String(server.host ?? "127.0.0.1").trim();
  if (!host) {
    throw new Error("server.host 不能为空。");
  }

  const runtimePath =
    resolveFrom(configDirectory, runtime.path ?? ".foldermark-local") ??
    path.join(configDirectory, ".foldermark-local");
  const logFile =
    logging.file === null || logging.file === false
      ? null
      : resolveFrom(
          configDirectory,
          logging.file ?? ".foldermark-local/foldermark-local.log",
        );

  return {
    configPath: absoluteConfigPath,
    configDirectory,
    server: {
      host,
      port: integerInRange(server.port, 8080, 1, 65535, "server.port"),
      domain: normalizeDomain(server.domain),
    },
    foldermark: {
      path: foldermarkPath,
      orderLedgerPath: resolveFrom(configDirectory, foldermark.orderLedgerPath),
    },
    content: {
      mode: contentMode,
      path: contentPath,
    },
    watch: {
      debounceMs: integerInRange(
        watch.debounceMs,
        1000,
        100,
        60000,
        "watch.debounceMs",
      ),
      stabilityMs: integerInRange(
        watch.stabilityMs,
        500,
        100,
        60000,
        "watch.stabilityMs",
      ),
    },
    runtime: {
      path: runtimePath,
      keepReleases: integerInRange(
        runtime.keepReleases,
        2,
        1,
        10,
        "runtime.keepReleases",
      ),
    },
    logging: {
      file: logFile,
      maxBytes: integerInRange(
        logging.maxBytes,
        5 * 1024 * 1024,
        64 * 1024,
        1024 * 1024 * 1024,
        "logging.maxBytes",
      ),
    },
  };
}

async function assertFile(target, label) {
  try {
    const info = await stat(target);
    if (!info.isFile()) {
      throw new Error("not a file");
    }
  } catch {
    throw new Error(`${label} 不存在：${target}`);
  }
}

async function assertDirectory(target, label) {
  try {
    const info = await stat(target);
    if (!info.isDirectory()) {
      throw new Error("not a directory");
    }
  } catch {
    throw new Error(`${label} 不存在或不是目录：${target}`);
  }
}

export async function validateConfigPaths(config) {
  await assertDirectory(config.foldermark.path, "FolderMark 安装目录");
  await assertFile(
    path.join(config.foldermark.path, "package.json"),
    "FolderMark package.json",
  );
  await assertFile(
    path.join(config.foldermark.path, "scripts", "build-content.mjs"),
    "FolderMark 内容构建脚本",
  );
  await assertDirectory(config.content.path, "Markdown 内容目录");

  try {
    await access(path.join(config.foldermark.path, "node_modules"));
  } catch {
    throw new Error(
      `FolderMark 尚未安装依赖：${config.foldermark.path}\n请先在该目录执行 npm ci。`,
    );
  }
}
