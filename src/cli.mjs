#!/usr/bin/env node

import path from "node:path";

import { FolderMarkLocalApp } from "./app.mjs";
import { loadConfig, accessUrlFor, validateConfigPaths } from "./config.mjs";
import { Logger } from "./logger.mjs";

function usage() {
  return `FolderMark Local

用法：
  node src/cli.mjs start [--config <path>]
  node src/cli.mjs check [--config <path>]

默认配置：./foldermark-local.json`;
}

function parseArguments(argv) {
  let command = "start";
  let configPath = path.resolve("foldermark-local.json");
  const args = [...argv];

  if (args[0] && !args[0].startsWith("-")) {
    command = args.shift();
  }
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--config" || argument === "-c") {
      const value = args[index + 1];
      if (!value) {
        throw new Error(`${argument} 后缺少配置文件路径。`);
      }
      configPath = path.resolve(value);
      index += 1;
    } else if (argument === "--help" || argument === "-h") {
      return { command: "help", configPath };
    } else {
      throw new Error(`未知参数：${argument}`);
    }
  }
  return { command, configPath };
}

async function main() {
  const { command, configPath } = parseArguments(process.argv.slice(2));
  if (command === "help") {
    console.log(usage());
    return;
  }
  if (!["start", "check"].includes(command)) {
    throw new Error(`未知命令：${command}\n\n${usage()}`);
  }

  const config = await loadConfig(configPath);
  const logger = new Logger(config.logging);

  if (command === "check") {
    await validateConfigPaths(config);
    logger.info("配置检查通过。");
    logger.info(`FolderMark：${config.foldermark.path}`);
    logger.info(`内容目录：${config.content.path}`);
    logger.info(`访问地址：${accessUrlFor(config)}`);
    return;
  }

  const app = new FolderMarkLocalApp(config, logger);
  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info(`收到 ${signal}，准备停止。`);
    await app.stop();
  };

  process.once("SIGINT", () => {
    shutdown("SIGINT").catch((error) => {
      logger.error(error);
      process.exitCode = 1;
    });
  });
  process.once("SIGTERM", () => {
    shutdown("SIGTERM").catch((error) => {
      logger.error(error);
      process.exitCode = 1;
    });
  });

  await app.start();
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
