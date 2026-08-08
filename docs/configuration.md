# 配置参考

FolderMark Local 默认读取当前目录下的：

```text
foldermark-local.json
```

也可以显式指定：

```bash
node src/cli.mjs start --config D:/Config/foldermark-local.json
```

所有相对路径都以配置文件所在目录为基准解析。

## 完整示例

```json
{
  "server": {
    "host": "10.147.20.5",
    "port": 8080,
    "domain": "raw.home"
  },
  "foldermark": {
    "path": "D:/Apps/FolderMark"
  },
  "content": {
    "mode": "directory",
    "path": "D:/Documents/RawMarkdown"
  },
  "watch": {
    "debounceMs": 1000,
    "stabilityMs": 500
  },
  "runtime": {
    "path": ".foldermark-local",
    "keepReleases": 2
  },
  "logging": {
    "file": ".foldermark-local/foldermark-local.log",
    "maxBytes": 5242880
  }
}
```

## 字段一览

| 字段 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `server.host` | 否 | `127.0.0.1` | HTTP 实际绑定的 IP/主机。 |
| `server.port` | 否 | `8080` | HTTP 端口，1–65535。 |
| `server.domain` | 否 | 空 | 用于显示访问地址的域名，不负责 DNS。 |
| `foldermark.path` | 是 | 无 | FolderMark 安装目录。 |
| `foldermark.orderLedgerPath` | 否 | FolderMark 默认值 | 可选的重复 ID 顺序账本。 |
| `content.mode` | 否 | `foldermark` | `foldermark` 或 `directory`。 |
| `content.path` | `directory` 模式必填 | 无 | 外部内容目录。 |
| `watch.debounceMs` | 否 | `1000` | 连续变化合并窗口，毫秒。 |
| `watch.stabilityMs` | 否 | `500` | 等待文件写入稳定的时间，毫秒。 |
| `runtime.path` | 否 | `.foldermark-local` | Local 自己的运行时目录。 |
| `runtime.keepReleases` | 否 | `2` | 保留最近内容快照数量，1–10。 |
| `logging.file` | 否 | `.foldermark-local/foldermark-local.log` | 日志文件；`null` 可禁用。 |
| `logging.maxBytes` | 否 | `5242880` | 启动时触发日志轮转的大小。 |

## `server.host`

这是操作系统实际监听的地址。

只允许本机：

```json
"host": "127.0.0.1"
```

只允许通过 ZeroTier 网卡访问：

```json
"host": "10.147.20.5"
```

监听全部 IPv4 网卡：

```json
"host": "0.0.0.0"
```

除非明确需要，不建议为了方便使用 `0.0.0.0`，因为这会同时向其他网络接口开放端口。

## `server.domain`

例如：

```json
{
  "server": {
    "host": "10.147.20.5",
    "port": 8080,
    "domain": "raw.home"
  }
}
```

服务仍然绑定 `10.147.20.5:8080`，Local 只会把访问地址显示为：

```text
http://raw.home:8080
```

以下工作不属于 FolderMark Local：

- 把 `raw.home` 解析到 `10.147.20.5`；
- 修改 Windows hosts；
- 配置 ZeroTier DNS；
- 签发 HTTPS 证书。

`domain` 中不要写：

```text
http://
https://
:8080
/path
```

## `foldermark.path`

必须指向 FolderMark 项目根目录，并至少包含：

```text
FolderMark/
├── package.json
├── scripts/
│   └── build-content.mjs
└── node_modules/
```

Local 启动时会验证这些内容。

FolderMark 必须先安装依赖：

```bash
cd FolderMark
npm ci
```

## `content.mode = foldermark`

配置：

```json
{
  "foldermark": {
    "path": "/opt/FolderMark"
  },
  "content": {
    "mode": "foldermark"
  }
}
```

等价于监听：

```text
/opt/FolderMark/markdown
```

此时 `content.path` 会被忽略。

## `content.mode = directory`

配置：

```json
{
  "foldermark": {
    "path": "/opt/FolderMark"
  },
  "content": {
    "mode": "directory",
    "path": "/srv/raw-markdown"
  }
}
```

Local 会监听：

```text
/srv/raw-markdown
```

并在每次内容生成时设置：

```text
FOLDERMARK_MARKDOWN_ROOT=/srv/raw-markdown
```

不会建立副本，也不会把内容同步到 FolderMark 的 `markdown/`。

## `foldermark.orderLedgerPath`

这是高级配置，对应 FolderMark 的：

```text
FOLDERMARK_ORDER_LEDGER_PATH
```

大多数 Local 部署不需要填写。

FolderMark 遇到重复 ID 时需要稳定排序。如果没有适用的账本，FolderMark 本身会按现有回退逻辑处理。

## Watcher 配置

### `stabilityMs`

一些软件保存文件时会：

1. 创建临时文件；
2. 分多次写入；
3. 重命名覆盖原文件。

`stabilityMs` 用来等文件停止变化后再通知 Local。

默认：

```json
"stabilityMs": 500
```

### `debounceMs`

Watcher 可能在一次保存中收到多次事件。`debounceMs` 把相近事件合并为一次 FolderMark 内容生成。

默认：

```json
"debounceMs": 1000
```

WebMark 一次只写少量文档时，默认值通常无需调整。

## Runtime 配置

`runtime.path` 中保存的是 Local 的运行状态，不是 Markdown 原始资料。

可以安全删除，但删除后 Local 会失去“上一次成功内容快照”的回退能力，并在下次启动重新生成。

默认不应提交到 Git。

`keepReleases: 2` 表示保留最近两个成功内容版本。若内容目录含大量本地附件，多个 release 会占用额外磁盘空间，可以改为：

```json
"keepReleases": 1
```

## 日志配置

默认：

```json
{
  "logging": {
    "file": ".foldermark-local/foldermark-local.log",
    "maxBytes": 5242880
  }
}
```

达到 `maxBytes` 后，Local 会在下一次启动时轮转当前日志。

完全关闭文件日志：

```json
{
  "logging": {
    "file": null
  }
}
```

## 多个 FolderMark 站点

当前一个 FolderMark Local 进程对应一个站点。

如果一台机器需要运行多个站点，使用多份配置并启动多个进程即可：

```text
site-a.json → 10.0.0.5:8080
site-b.json → 10.0.0.5:8081
```

不要让两个实例使用相同端口和相同 runtime 目录。
