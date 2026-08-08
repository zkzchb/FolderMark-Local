import { createReadStream } from "node:fs";
import { lstat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const MIME_TYPES = new Map([
  [".avif", "image/avif"],
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".m4a", "audio/mp4"],
  [".md", "text/markdown; charset=utf-8"],
  [".mp3", "audio/mpeg"],
  [".mp4", "video/mp4"],
  [".pdf", "application/pdf"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".webm", "video/webm"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
  [".xml", "application/xml; charset=utf-8"],
  [".zip", "application/zip"],
]);

function resolveInside(root, urlPath) {
  const relative = urlPath.replace(/^[\\/]+/, "").replace(/[\\/]+/g, path.sep);
  const target = path.resolve(root, relative);
  const normalizedRoot = path.resolve(root);
  if (target === normalizedRoot || target.startsWith(`${normalizedRoot}${path.sep}`)) {
    return target;
  }
  return null;
}

async function fileInfo(target) {
  if (!target) {
    return null;
  }
  try {
    const info = await lstat(target);
    return info.isFile() ? info : null;
  } catch {
    return null;
  }
}

function parseRange(header, size) {
  if (!header || !header.startsWith("bytes=")) {
    return null;
  }
  const match = header.slice(6).match(/^(\d*)-(\d*)$/);
  if (!match) {
    return { invalid: true };
  }
  let start = match[1] ? Number(match[1]) : null;
  let end = match[2] ? Number(match[2]) : null;

  if (start === null && end === null) {
    return { invalid: true };
  }
  if (start === null) {
    const suffix = end;
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      return { invalid: true };
    }
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    end = end === null ? size - 1 : end;
  }
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end < start ||
    start >= size
  ) {
    return { invalid: true };
  }
  return { start, end: Math.min(end, size - 1) };
}

function contentTypeFor(target) {
  return MIME_TYPES.get(path.extname(target).toLowerCase()) ?? "application/octet-stream";
}

async function sendFile(request, response, target, info) {
  const range = parseRange(request.headers.range, info.size);
  const headers = {
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-cache",
    "Content-Type": contentTypeFor(target),
    "X-Content-Type-Options": "nosniff",
  };

  if (range?.invalid) {
    response.writeHead(416, {
      ...headers,
      "Content-Range": `bytes */${info.size}`,
    });
    response.end();
    return;
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? info.size - 1;
  const status = range ? 206 : 200;
  headers["Content-Length"] = String(Math.max(0, end - start + 1));
  if (range) {
    headers["Content-Range"] = `bytes ${start}-${end}/${info.size}`;
  }
  response.writeHead(status, headers);
  if (request.method === "HEAD" || info.size === 0) {
    response.end();
    return;
  }

  const stream = createReadStream(target, { start, end });
  stream.on("error", () => {
    if (!response.headersSent) {
      response.writeHead(500);
    }
    response.end();
  });
  stream.pipe(response);
}

function isContentPath(pathname) {
  return (
    pathname === "/_content" ||
    pathname.startsWith("/_content/") ||
    pathname === "/_files" ||
    pathname.startsWith("/_files/")
  );
}

export class StaticServer {
  constructor({ host, port, frontendRoot, getContentRoot, logger }) {
    this.host = host;
    this.port = port;
    this.frontendRoot = frontendRoot;
    this.getContentRoot = getContentRoot;
    this.logger = logger;
    this.server = null;
  }

  async #handle(request, response) {
    if (!request.url || !["GET", "HEAD"].includes(request.method)) {
      response.writeHead(request.url ? 405 : 400, { Allow: "GET, HEAD" });
      response.end();
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
      response.writeHead(400);
      response.end("Bad Request");
      return;
    }

    if (pathname.includes("\0")) {
      response.writeHead(400);
      response.end("Bad Request");
      return;
    }

    if (isContentPath(pathname)) {
      const contentRoot = this.getContentRoot();
      const target = contentRoot ? resolveInside(contentRoot, pathname) : null;
      const info = await fileInfo(target);
      if (!info) {
        response.writeHead(404, { "Cache-Control": "no-cache" });
        response.end("Not Found");
        return;
      }
      await sendFile(request, response, target, info);
      return;
    }

    const directTarget = resolveInside(this.frontendRoot, pathname);
    const directInfo = await fileInfo(directTarget);
    if (directInfo) {
      await sendFile(request, response, directTarget, directInfo);
      return;
    }

    const indexTarget = path.join(this.frontendRoot, "index.html");
    const indexInfo = await fileInfo(indexTarget);
    if (!indexInfo) {
      response.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("FolderMark frontend is unavailable.");
      return;
    }
    await sendFile(request, response, indexTarget, indexInfo);
  }

  async start() {
    if (this.server) {
      return;
    }
    this.server = http.createServer((request, response) => {
      this.#handle(request, response).catch((error) => {
        this.logger.error(`HTTP 请求处理失败：${error.stack || error.message}`);
        if (!response.headersSent) {
          response.writeHead(500);
        }
        response.end();
      });
    });

    await new Promise((resolve, reject) => {
      const onError = (error) => {
        this.server?.off("listening", onListening);
        reject(error);
      };
      const onListening = () => {
        this.server?.off("error", onError);
        resolve();
      };
      this.server.once("error", onError);
      this.server.once("listening", onListening);
      this.server.listen(this.port, this.host);
    });
  }

  async stop() {
    if (!this.server) {
      return;
    }
    const server = this.server;
    this.server = null;
    await new Promise((resolve) => server.close(() => resolve()));
  }
}
