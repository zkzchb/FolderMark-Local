# Ubuntu / VPS 部署

FolderMark Local 的核心代码与 Windows 相同。Ubuntu 上推荐交给 systemd 长期运行。

## 推荐目录

例如：

```text
/opt/FolderMark/
/opt/FolderMark-Local/
/srv/raw-markdown/
/etc/foldermark-local.json
```

运行 FolderMark Local 的 Linux 用户必须：

- 能读取 Raw Markdown；
- 能执行 Node.js 和 npm；
- 能读写 FolderMark 的 `public/` 与 `dist/`，因为启动时会重新构建前端；
- 能读写配置中的 `runtime.path` 和日志文件。

## 1. 检查 Node.js

```bash
node --version
npm --version
command -v node
```

要求 Node.js 22.12.0 或更高。

记录：

```bash
command -v node
```

输出的绝对路径，systemd 的 `ExecStart` 会用到。

如果 Node 通过 nvm 安装，systemd 不会自动加载交互式 shell 的 nvm 环境，因此必须在 unit 中使用实际 Node 可执行文件的绝对路径。

## 2. 准备 FolderMark

```bash
cd /opt/FolderMark
npm ci
npm test
npm run build
```

## 3. 准备 FolderMark Local

```bash
cd /opt/FolderMark-Local
npm ci
```

创建 `/etc/foldermark-local.json`：

```json
{
  "server": {
    "host": "10.147.20.6",
    "port": 8080,
    "domain": ""
  },
  "foldermark": {
    "path": "/opt/FolderMark"
  },
  "content": {
    "mode": "directory",
    "path": "/srv/raw-markdown"
  },
  "runtime": {
    "path": "/var/lib/foldermark-local",
    "keepReleases": 2
  },
  "logging": {
    "file": "/var/log/foldermark-local/foldermark-local.log",
    "maxBytes": 5242880
  }
}
```

确保运行用户对 runtime 与日志目录有写权限。

## 4. 前台验证

```bash
cd /opt/FolderMark-Local
node src/cli.mjs check --config /etc/foldermark-local.json
node src/cli.mjs start --config /etc/foldermark-local.json
```

确认浏览器可以访问后按 `Ctrl+C` 停止，再配置 systemd。

## 5. systemd

仓库提供模板：

```text
service/ubuntu/foldermark-local.service.example
```

复制：

```bash
sudo cp service/ubuntu/foldermark-local.service.example \
  /etc/systemd/system/foldermark-local.service
```

编辑其中三项：

```ini
User=YOUR_USER
WorkingDirectory=/opt/FolderMark-Local
ExecStart=/usr/bin/node /opt/FolderMark-Local/src/cli.mjs start --config /etc/foldermark-local.json
```

`ExecStart` 中的 Node 路径应使用：

```bash
command -v node
```

实际返回的绝对路径。

加载并启动：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now foldermark-local
```

查看状态：

```bash
systemctl status foldermark-local
```

实时查看 systemd 日志：

```bash
journalctl -u foldermark-local -f
```

重启：

```bash
sudo systemctl restart foldermark-local
```

停止：

```bash
sudo systemctl stop foldermark-local
```

禁止开机启动：

```bash
sudo systemctl disable foldermark-local
```

## ZeroTier

如果 Ubuntu 主机已经加入 ZeroTier，可以直接绑定 ZeroTier IP：

```json
{
  "server": {
    "host": "10.147.20.6",
    "port": 8080
  }
}
```

systemd 配置了：

```ini
Restart=on-failure
RestartSec=3
```

如果系统启动时 ZeroTier 地址暂时还没有出现，Local 因 `EADDRNOTAVAIL` 退出后，systemd 会自动重试。

## 防火墙

如果使用 UFW，需要根据实际网络策略允许对应端口。只绑定 ZeroTier IP 已经减少了监听面，但防火墙规则仍可能阻止连接。

不要无条件向公网开放 8080。

## 更新

```bash
cd /opt/FolderMark
git pull
npm ci

cd /opt/FolderMark-Local
git pull
npm ci

sudo systemctl restart foldermark-local
```

Markdown 日常变化不需要执行这些命令，也不需要重启 service。
