import chokidar from "chokidar";

export class ContentWatcher {
  constructor({ root, stabilityMs, onChange, logger }) {
    this.root = root;
    this.stabilityMs = stabilityMs;
    this.onChange = onChange;
    this.logger = logger;
    this.watcher = null;
  }

  async start() {
    this.watcher = chokidar.watch(this.root, {
      ignoreInitial: true,
      persistent: true,
      awaitWriteFinish: {
        stabilityThreshold: this.stabilityMs,
        pollInterval: Math.min(100, this.stabilityMs),
      },
    });

    for (const event of ["add", "change", "unlink", "addDir", "unlinkDir"]) {
      this.watcher.on(event, (changedPath) => {
        this.onChange(`${event}: ${changedPath}`);
      });
    }
    this.watcher.on("error", (error) => {
      this.logger.error(`文件监听器错误：${error.stack || error.message}`);
    });
    await new Promise((resolve, reject) => {
      this.watcher.once("ready", resolve);
      this.watcher.once("error", reject);
    });
  }

  async stop() {
    if (this.watcher) {
      const watcher = this.watcher;
      this.watcher = null;
      await watcher.close();
    }
  }
}

export class DebouncedJobQueue {
  constructor({ delayMs, job, logger }) {
    this.delayMs = delayMs;
    this.job = job;
    this.logger = logger;
    this.timer = null;
    this.running = false;
    this.pending = false;
    this.reason = "";
    this.stopped = false;
  }

  request(reason) {
    if (this.stopped) {
      return;
    }
    this.pending = true;
    this.reason = reason;
    if (this.running) {
      return;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.#run().catch((error) => {
        this.logger.error(`自动更新任务异常：${error.stack || error.message}`);
      });
    }, this.delayMs);
  }

  async #run() {
    if (this.stopped || this.running || !this.pending) {
      return;
    }
    this.running = true;
    this.pending = false;
    const reason = this.reason;
    try {
      await this.job(reason);
    } finally {
      this.running = false;
      if (this.pending && !this.stopped) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          this.timer = null;
          this.#run().catch((error) => {
            this.logger.error(`自动更新任务异常：${error.stack || error.message}`);
          });
        }, this.delayMs);
      }
    }
  }

  stop() {
    this.stopped = true;
    this.pending = false;
    clearTimeout(this.timer);
    this.timer = null;
  }
}
