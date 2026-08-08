import {
  appendFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
} from "node:fs";
import path from "node:path";

export class Logger {
  constructor({ file = null, maxBytes = 5 * 1024 * 1024 } = {}) {
    this.file = file;
    this.maxBytes = maxBytes;
    this.fileFailed = false;

    if (this.file) {
      try {
        mkdirSync(path.dirname(this.file), { recursive: true });
        if (existsSync(this.file) && statSync(this.file).size >= this.maxBytes) {
          const backup = `${this.file}.1`;
          try {
            if (existsSync(backup)) {
              // renameSync cannot replace an existing target consistently on Windows.
              const stamp = new Date().toISOString().replace(/[:.]/g, "-");
              renameSync(backup, `${backup}.${stamp}`);
            }
          } catch {
            // Rotation must never prevent the service from starting.
          }
          renameSync(this.file, backup);
        }
      } catch (error) {
        this.fileFailed = true;
        console.warn(`无法初始化日志文件 ${this.file}: ${error.message}`);
      }
    }
  }

  #write(level, message) {
    const text = message instanceof Error ? message.stack || message.message : String(message);
    const line = `${new Date().toISOString()} [${level}] ${text}`;
    const output = level === "ERROR" ? console.error : level === "WARN" ? console.warn : console.log;
    output(line);

    if (this.file && !this.fileFailed) {
      try {
        appendFileSync(this.file, `${line}\n`, "utf8");
      } catch (error) {
        this.fileFailed = true;
        console.warn(`写入日志文件失败，后续仅输出到控制台：${error.message}`);
      }
    }
  }

  info(message) {
    this.#write("INFO", message);
  }

  warn(message) {
    this.#write("WARN", message);
  }

  error(message) {
    this.#write("ERROR", message);
  }
}
