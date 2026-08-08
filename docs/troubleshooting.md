# 故障排查

优先执行：

```bash
npm run check
```

然后查看：

```text
.foldermark-local/foldermark-local.log
```

## 找不到配置文件

错误类似：

```text
找不到配置文件：.../foldermark-local.json
```

从示例复制：

```text
foldermark-local.example.json
```

或者显式指定：

```bash
node src/cli.mjs start --config /path/to/config.json
```

## FolderMark 尚未安装依赖

进入 FolderMark，而不是 FolderMark Local：

```bash
cd /path/to/FolderMark
npm ci
```

然后：

```bash
cd /path/to/FolderMark-Local
npm run check
```

## `EADDRINUSE`

配置端口已经被其他程序占用。

修改：

```json
{
  "server": {
    "port": 8081
  }
}
```

或者找到占用原端口的程序。

## `EADDRNOTAVAIL`

`server.host` 配置的 IP 当前不存在于本机网卡。

ZeroTier 场景首先确认：

- ZeroTier 服务已经启动；
- 本机已经加入正确网络；
- IP 没有变化；
- 配置文件中的地址没有写错。

Windows Task Scheduler 和 Ubuntu systemd 都可以在启动失败后重试，适合处理开机时 ZeroTier 网卡稍晚就绪的情况。

## 本机能访问，其他 ZeroTier 设备不能访问

依次检查：

1. `server.host` 是否真的是 ZeroTier IP，而不是 `127.0.0.1`；
2. 另一台设备能否 ping/访问该 ZeroTier 节点；
3. Windows Firewall / UFW 是否阻止端口；
4. 端口是否与 URL 一致。

## 域名打不开，但 IP 可以

`server.domain` 不创建 DNS 记录。

如果：

```text
http://10.147.20.5:8080
```

可以访问，而：

```text
http://raw.home:8080
```

不能访问，检查 DNS、hosts 或 ZeroTier 的名称解析配置。

## Markdown 修改后没有更新

查看日志是否出现：

```text
开始生成内容（change: ...）
```

如果没有：

- 检查 `content.mode`；
- 检查 `content.path`；
- 确认实际修改的文件确实位于监听目录中；
- 重启 Local 后再次测试。

如果有事件但随后显示 FolderMark 生成失败，则按日志中的 FolderMark 错误修复 Markdown 或依赖问题。

失败期间旧站点继续提供上一个成功版本，这是预期行为。

## 修改 FolderMark 的 JS/CSS 后网站没有变化

Watcher 只监控内容目录，不监控 FolderMark 程序代码。

修改或更新 FolderMark 本体后重启 FolderMark Local。Local 启动时会执行：

```text
npm run build
```

重新生成前端。

## 深链接刷新后 404

FolderMark Local 内置 SPA fallback，正常情况下：

```text
/soft/tool-1
```

直接打开和刷新都应该工作。

如果只有 `/` 能打开而深链接 404，请确认当前访问的确实是 FolderMark Local 端口，而不是另一个简单 HTTP Server。

## Windows 后台任务没有运行

打开“任务计划程序”，找到：

```text
FolderMark Local
```

检查：

- 最近运行结果；
- Node.js 是否仍位于安装任务时的绝对路径；
- FolderMark Local 项目是否移动过；
- 配置文件是否移动过。

如果移动了 Node、项目或配置，先卸载任务再重新安装：

```powershell
powershell -ExecutionPolicy Bypass -File .\service\windows\uninstall-task.ps1
powershell -ExecutionPolicy Bypass -File .\service\windows\install-task.ps1
```

## Ubuntu systemd 启动失败

```bash
systemctl status foldermark-local
journalctl -u foldermark-local -n 100 --no-pager
```

常见原因：

- `ExecStart` 中 Node 路径错误；
- systemd 用户无权读取 Raw Markdown；
- systemd 用户无权写 FolderMark `dist/` / `public/`；
- runtime/log 目录没有写权限；
- ZeroTier IP 尚未存在；
- 端口被占用。

## Runtime 目录损坏

可以停止 Local 后删除配置中的 `runtime.path`。

下次启动会重新生成当前内容。

注意：删除 runtime 会同时删除 Local 的旧内容快照和默认放在其中的日志，但不会删除原始 Markdown。
