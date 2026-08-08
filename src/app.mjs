import { accessUrlFor, validateConfigPaths } from "./config.mjs";
import { FolderMarkRunner } from "./foldermark-runner.mjs";
import { ReleaseManager } from "./releases.mjs";
import { StaticServer } from "./server.mjs";
import { ContentWatcher, DebouncedJobQueue } from "./watcher.mjs";

export class FolderMarkLocalApp {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.runner = new FolderMarkRunner(config, logger);
    this.releases = new ReleaseManager(config, logger);
    this.server = null;
    this.watcher = null;
    this.queue = null;
    this.stopped = false;
  }

  async #generateContent(reason) {
    const staging = await this.releases.createStaging();
    this.logger.info(`开始生成内容${reason ? `（${reason}）` : ""}。`);
    try {
      await this.runner.buildContent(staging);
      await this.releases.activate(staging);
      this.logger.info("新内容已原子切换为当前版本。");
    } catch (error) {
      await this.releases.discard(staging);
      throw error;
    }
  }

  async start() {
    await validateConfigPaths(this.config);
    await this.releases.init();

    try {
      await this.runner.buildFrontend();
    } catch (error) {
      if (!(await this.runner.hasFrontend())) {
        throw error;
      }
      this.logger.warn(
        `FolderMark 前端重新构建失败，继续使用已有 dist：${error.message}`,
      );
    }

    try {
      await this.#generateContent("启动同步");
    } catch (error) {
      if (!this.releases.current) {
        throw error;
      }
      this.logger.warn(
        `启动时内容生成失败，继续提供上一次成功版本：${error.message}`,
      );
    }

    this.server = new StaticServer({
      host: this.config.server.host,
      port: this.config.server.port,
      frontendRoot: this.runner.frontendRoot,
      getContentRoot: () => this.releases.current,
      logger: this.logger,
    });
    await this.server.start();

    this.queue = new DebouncedJobQueue({
      delayMs: this.config.watch.debounceMs,
      logger: this.logger,
      job: async (reason) => {
        try {
          await this.#generateContent(reason);
        } catch (error) {
          this.logger.error(
            `内容更新失败；网站继续提供上一次成功版本。${error.stack || error.message}`,
          );
        }
      },
    });
    this.watcher = new ContentWatcher({
      root: this.config.content.path,
      stabilityMs: this.config.watch.stabilityMs,
      logger: this.logger,
      onChange: (reason) => this.queue.request(reason),
    });
    await this.watcher.start();

    this.logger.info(`FolderMark Local 已启动：${accessUrlFor(this.config)}`);
    this.logger.info(`监听内容目录：${this.config.content.path}`);
    this.logger.info(`FolderMark：${this.config.foldermark.path}`);
    if (this.config.server.domain) {
      this.logger.info(
        `配置域名：${this.config.server.domain}（DNS/hosts 解析由外部环境负责）`,
      );
    }
  }

  async stop() {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    this.queue?.stop();
    await this.watcher?.stop().catch((error) => {
      this.logger.warn(`停止文件监听器失败：${error.message}`);
    });
    await this.server?.stop().catch((error) => {
      this.logger.warn(`停止 HTTP Server 失败：${error.message}`);
    });
    this.logger.info("FolderMark Local 已停止。");
  }
}
