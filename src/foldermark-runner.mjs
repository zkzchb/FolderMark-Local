import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";

function npmExecutable() {
  return "npm";
}

function appendTail(current, chunk, maxLength = 20000) {
  const next = `${current}${chunk}`;
  return next.length > maxLength ? next.slice(-maxLength) : next;
}

export class FolderMarkRunner {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.root = config.foldermark.path;
    this.frontendRoot = path.join(this.root, "dist");
    this.buildScript = path.join(this.root, "scripts", "build-content.mjs");
  }

  #baseEnvironment() {
    const environment = {
      ...process.env,
      FOLDERMARK_MARKDOWN_ROOT: this.config.content.path,
    };
    if (this.config.foldermark.orderLedgerPath) {
      environment.FOLDERMARK_ORDER_LEDGER_PATH =
        this.config.foldermark.orderLedgerPath;
    } else {
      delete environment.FOLDERMARK_ORDER_LEDGER_PATH;
    }
    return environment;
  }

  async #run(executable, args, environment, label, { shell = false } = {}) {
    this.logger.info(`${label}：${executable} ${args.join(" ")}`);
    let stderrTail = "";

    await new Promise((resolve, reject) => {
      const child = spawn(executable, args, {
        cwd: this.root,
        env: environment,
        shell,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });

      child.stdout.on("data", (chunk) => {
        const value = chunk.toString().trimEnd();
        if (value) {
          for (const line of value.split(/\r?\n/)) {
            this.logger.info(`[FolderMark] ${line}`);
          }
        }
      });
      child.stderr.on("data", (chunk) => {
        const value = chunk.toString();
        stderrTail = appendTail(stderrTail, value);
        const trimmed = value.trimEnd();
        if (trimmed) {
          for (const line of trimmed.split(/\r?\n/)) {
            this.logger.warn(`[FolderMark] ${line}`);
          }
        }
      });
      child.on("error", (error) => {
        reject(new Error(`${label}无法启动：${error.message}`));
      });
      child.on("close", (code, signal) => {
        if (code === 0) {
          resolve();
          return;
        }
        const detail = stderrTail.trim();
        reject(
          new Error(
            `${label}失败（exit=${code ?? "null"}${signal ? `, signal=${signal}` : ""}）${
              detail ? `\n${detail}` : ""
            }`,
          ),
        );
      });
    });
  }

  async buildFrontend() {
    const environment = this.#baseEnvironment();
    environment.FOLDERMARK_PUBLIC_ROOT = path.join(this.root, "public");
    await this.#run(
      npmExecutable(),
      ["run", "build"],
      environment,
      "FolderMark 前端构建",
      { shell: process.platform === "win32" },
    );
    await access(path.join(this.frontendRoot, "index.html"));
  }

  async hasFrontend() {
    try {
      await access(path.join(this.frontendRoot, "index.html"));
      return true;
    } catch {
      return false;
    }
  }

  async buildContent(targetPublicRoot) {
    const environment = this.#baseEnvironment();
    environment.FOLDERMARK_PUBLIC_ROOT = targetPublicRoot;
    await this.#run(
      process.execPath,
      [this.buildScript],
      environment,
      "FolderMark 内容生成",
    );
    await access(path.join(targetPublicRoot, "_content"));
  }
}
