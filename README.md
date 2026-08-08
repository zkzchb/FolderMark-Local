# FolderMark Local

FolderMark Local 是 [FolderMark](https://github.com/zkzchb/FolderMark) 的本地与自托管运行伴侣。

FolderMark 本身继续保持纯静态站点生成器的定位；FolderMark Local 则为 Windows、Ubuntu、VPS、家庭服务器等长期运行环境补上三个能力：

- 监听 Markdown 文件夹；
- Markdown 变化后自动调用 FolderMark 重新生成内容；
- 提供支持 FolderMark 路由的轻量 HTTP Server。

它不实现另一套 Markdown 解析器，不提供编辑器、数据库、账号系统或管理后台。所有 Front Matter、路由、索引和渲染规则仍由 FolderMark 决定。

## 为什么单独做 FolderMark Local

FolderMark 原来的云端工作方式非常适合 GitHub + Cloudflare：

```text
Markdown
   ↓ Git push
GitHub / CI
   ↓ npm run build
FolderMark 静态站点
   ↓
Cloudflare Workers Static Assets
```

但是本地或 VPS 中已经存在一个持续变化的 Markdown 文件夹时，再为每篇文档执行 Git commit、push 和云端部署并不自然。

FolderMark Local 提供另一条运行路径：

```text
Markdown 文件夹
      ↓
FolderMark Local Watcher
      ↓
FolderMark 内容生成器
      ↓
FolderMark Local HTTP Server
      ↓
浏览器 / 局域网 / ZeroTier
```

因此两种模式可以长期并存：

| 场景 | 内容触发 | 内容生成 | HTTP |
| --- | --- | --- | --- |
| GitHub / Cloudflare | Git push / CI | FolderMark `npm run build` | Cloudflare |
| Windows / Ubuntu / VPS | 文件系统变化 | FolderMark Local 调用 FolderMark | FolderMark Local |

## 设计原则

### FolderMark 仍是唯一解析器

FolderMark Local 不解析 Markdown，也不理解 `id`、`cleanup`、`saved`、`time` 等 Front Matter 字段。

它只调用 FolderMark 现有的 `scripts/build-content.mjs`。因此 FolderMark 将来修改内容规范时，Local 不需要维护第二套规则。

### 内容可以完全位于 FolderMark 之外

FolderMark 已支持：

```text
FOLDERMARK_MARKDOWN_ROOT
FOLDERMARK_PUBLIC_ROOT
```

FolderMark Local 使用这两个原生接口，因此可以直接把任意目录交给 FolderMark 处理，不需要把 Markdown 复制到 `FolderMark/markdown/`。

### Markdown 更新不重复构建前端

启动 FolderMark Local 时会执行一次完整的 FolderMark 前端构建，确保 `dist/` 与当前 FolderMark 代码一致。

之后 Markdown 变化只执行内容生成：

```text
Markdown changed
      ↓
scripts/build-content.mjs
      ↓
新的内容快照
      ↓
原子切换
```

不会每次重新执行 Vite 前端构建。

### 构建失败不打断旧站点

每次内容更新先生成到新的运行时快照。只有 FolderMark 成功完成解析后，新快照才会成为当前版本。

如果某次生成失败：

- HTTP Server 不退出；
- 上一次成功内容继续可访问；
- 日志记录失败原因；
- 下一次文件变化会继续尝试更新。

## 系统要求

- Node.js 22.12.0 或更高版本；
- npm；
- 一份可正常构建的 FolderMark；
- FolderMark 已执行 `npm ci` 或 `npm install`。

当前版本以 Windows 与 Ubuntu 为主要支持平台。GitHub Actions 会同时在 `windows-latest` 和 `ubuntu-latest` 上运行自动测试。

## 快速开始

假设 FolderMark 与 FolderMark Local 放在同一级目录：

```text
Apps/
├── FolderMark/
└── FolderMark-Local/
```

### 1. 安装 FolderMark

```bash
git clone https://github.com/zkzchb/FolderMark.git
cd FolderMark
npm ci
```

### 2. 安装 FolderMark Local

```bash
git clone https://github.com/zkzchb/FolderMark-Local.git
cd FolderMark-Local
npm ci
```

### 3. 创建配置

把：

```text
foldermark-local.example.json
```

复制为：

```text
foldermark-local.json
```

`foldermark-local.json` 已加入 `.gitignore`，适合保存每台机器自己的路径和监听地址。

### 4. 检查配置

```bash
npm run check
```

检查内容包括：

- JSON 是否有效；
- FolderMark 安装目录是否存在；
- FolderMark 内容构建脚本是否存在；
- FolderMark 是否已经安装依赖；
- Markdown 监听目录是否存在；
- 端口、模式等配置是否合法。

### 5. 启动

```bash
npm start
```

启动成功后会显示类似：

```text
FolderMark Local 已启动：http://127.0.0.1:8080
监听内容目录：...
FolderMark：...
```

随后直接修改或新增 Markdown 即可，不需要手工运行 `npm run build`。

## 配置文件

完整示例：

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

Windows JSON 路径推荐使用 `/`，例如：

```text
D:/Apps/FolderMark
```

这样不需要把 `\` 写成 `\\`。

所有相对路径都相对于 `foldermark-local.json` 所在目录解析，而不是相对于启动命令时的工作目录。

字段详解见 [docs/configuration.md](./docs/configuration.md)。

## 两种内容目录模式

### 模式一：使用 FolderMark 自带 `markdown/`

```json
{
  "foldermark": {
    "path": "D:/Apps/FolderMark"
  },
  "content": {
    "mode": "foldermark"
  }
}
```

实际监听：

```text
D:/Apps/FolderMark/markdown/
```

这种方式适合原本已经把内容与 FolderMark 放在一起的部署。

### 模式二：直接监听任意文件夹

```json
{
  "foldermark": {
    "path": "D:/Apps/FolderMark"
  },
  "content": {
    "mode": "directory",
    "path": "D:/Documents/RawMarkdown"
  }
}
```

FolderMark Local 直接监听：

```text
D:/Documents/RawMarkdown/
```

Markdown 不会复制进 FolderMark 项目。FolderMark Local 会把这个路径通过 `FOLDERMARK_MARKDOWN_ROOT` 交给 FolderMark。

对于 WebMark → Raw Markdown → FolderMark 的工作流，推荐使用 `directory` 模式，使内容与程序彻底分离。

## HTTP Server

FolderMark Local 自带 HTTP Server，因此本地模式不要求安装 Caddy、nginx、IIS 或 Everything HTTP Server。

它提供 FolderMark 所需的几个基础能力：

- 静态 HTML / CSS / JavaScript；
- `/_content/` 内容 JSON；
- `/_files/` 本地附件；
- FolderMark SPA 路由 fallback；
- `GET` 与 `HEAD`；
- HTTP Range，用于较大的音频、视频和附件；
- 内容使用 `no-cache`，避免 Raw 更新后浏览器长期读取旧版本。

### 监听 ZeroTier IP

例如 Windows 主机的 ZeroTier IP 是：

```text
10.147.20.5
```

可以配置：

```json
{
  "server": {
    "host": "10.147.20.5",
    "port": 8080,
    "domain": ""
  }
}
```

其他 ZeroTier 设备访问：

```text
http://10.147.20.5:8080
```

与监听 `0.0.0.0` 相比，直接绑定 ZeroTier IP 可以避免同时向普通 LAN 网卡开放服务。

### 域名

如果已有内部 DNS、hosts 文件、ZeroTier DNS 或其他名称解析方式：

```json
{
  "server": {
    "host": "10.147.20.5",
    "port": 8080,
    "domain": "raw.home"
  }
}
```

FolderMark Local 会把：

```text
http://raw.home:8080
```

作为显示/访问地址。

`domain` 不负责 DNS 解析，也不会修改 hosts 文件。HTTP Server 实际监听的位置始终由 `host` 决定。

## 文件监听与自动更新

Watcher 监听整个内容目录，而不仅是 `.md`：FolderMark 支持 Markdown 旁边的本地图片和附件，因此资源文件的新增、修改、重命名与删除也必须触发更新。

监听事件包括：

- 新建文件；
- 修改文件；
- 删除文件；
- 新建目录；
- 删除目录。

为了兼容编辑器的临时文件、覆盖写入以及 WebMark 一次保存产生的多个文件系统事件，FolderMark Local 有两层合并：

1. `stabilityMs` 等待文件写入稳定；
2. `debounceMs` 把短时间连续事件合并为一次内容生成。

如果构建过程中又发生变化，不会并行运行两个 FolderMark 构建；当前任务完成后会再合并执行一次。

## 内容快照

FolderMark Local 不让 HTTP Server 直接读取一个正在生成的 `_content/`。

运行时目录类似：

```text
.foldermark-local/
├── foldermark-local.log
├── state.json
└── releases/
    ├── release-.../
    │   ├── _content/
    │   └── _files/
    └── release-.../
```

每次更新：

1. 创建一个新 release；
2. FolderMark 向新 release 生成内容；
3. 生成成功后切换 `state.json`；
4. HTTP Server 开始使用新 release；
5. 清理更旧的 release。

因此用户不会在生成一半时读到缺文件的站点。

## 后台常驻

第一次确认：

```bash
npm start
```

运行正常后，可以交给操作系统负责长期常驻。

### Windows

项目提供 Task Scheduler 安装脚本：

```powershell
powershell -ExecutionPolicy Bypass -File .\service\windows\install-task.ps1
```

默认在当前 Windows 用户登录后自动启动，并立即启动一次。卸载：

```powershell
powershell -ExecutionPolicy Bypass -File .\service\windows\uninstall-task.ps1
```

完整步骤、ZeroTier 和 Windows Firewall 注意事项见 [docs/windows.md](./docs/windows.md)。

### Ubuntu

项目提供 systemd unit 模板：

```text
service/ubuntu/foldermark-local.service.example
```

配置后可以：

```bash
sudo systemctl enable --now foldermark-local
```

完整步骤见 [docs/ubuntu.md](./docs/ubuntu.md)。

## 命令

| 命令 | 作用 |
| --- | --- |
| `npm start` | 使用 `./foldermark-local.json` 启动服务。 |
| `npm run check` | 只检查配置和路径，不启动服务。 |
| `npm test` | 运行自动测试。 |

使用其他配置文件：

```bash
node src/cli.mjs start --config /path/to/foldermark-local.json
node src/cli.mjs check --config /path/to/foldermark-local.json
```

## 日志

默认日志：

```text
.foldermark-local/foldermark-local.log
```

达到默认 5 MiB 后，在下一次启动时轮转为：

```text
foldermark-local.log.1
```

前台运行时日志同时写入控制台。

如不需要文件日志：

```json
{
  "logging": {
    "file": null
  }
}
```

## 更新 FolderMark

FolderMark 是实际的页面与内容解析器。更新 FolderMark 后，应重启 FolderMark Local：

```bash
cd FolderMark
git pull
npm ci
```

然后重启 Local。Local 启动时会重新执行一次 FolderMark 完整前端构建，因此新的 JS/CSS/解析规则会一起生效。

仅仅更新 Markdown 不需要重启。

## 安全边界

FolderMark Local 的目标是可信本地网络、自有 VPS、ZeroTier 等自托管环境。当前版本：

- 只提供 HTTP，不直接提供 HTTPS；
- 没有用户名/密码认证；
- 没有访问权限系统；
- 没有公网暴露所需的限流、防爆破或 WAF；
- 会按 FolderMark 规则提供内容目录中的本地附件。

因此不要直接把它裸露到不可信公网。

如需要公网服务，应在前面使用成熟反向代理、TLS 和访问控制；或者继续使用 FolderMark 的 Cloudflare 静态部署方式。

如果只通过 ZeroTier 使用，推荐直接让 `server.host` 绑定 ZeroTier IP。

## 项目边界

FolderMark Local 不计划实现：

- Markdown 编辑器；
- CMS 后台；
- 数据库；
- 用户与权限系统；
- 搜索引擎；
- 第二套 FolderMark 渲染器；
- DNS 管理；
- TLS 证书管理。

保持这些边界可以让它长期只是 FolderMark 的一个很薄的本地运行层。

## 更多文档

- [配置参考](./docs/configuration.md)
- [Windows 部署](./docs/windows.md)
- [Ubuntu / VPS 部署](./docs/ubuntu.md)
- [架构与运行机制](./docs/architecture.md)
- [故障排查](./docs/troubleshooting.md)

## 测试

```bash
npm ci
npm test
```

测试覆盖：

- 配置解析与两种内容模式；
- FolderMark 外部目录传递；
- SPA 路由 fallback；
- 当前内容快照；
- HTTP Range；
- Watcher；
- debounce；
- release 恢复。

GitHub Actions 同时在 Windows 与 Ubuntu runner 上执行测试。

## License

[MIT](./LICENSE)
