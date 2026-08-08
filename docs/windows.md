# Windows 部署

本文说明如何让 FolderMark Local 在 Windows 上长期后台运行。

## 推荐目录

例如：

```text
D:/Apps/
├── FolderMark/
└── FolderMark-Local/

D:/Documents/RawMarkdown/
```

程序与 Raw 内容分开。

## 1. 安装 Node.js

要求：

```text
Node.js >= 22.12.0
```

PowerShell 检查：

```powershell
node --version
npm --version
```

## 2. 准备 FolderMark

```powershell
cd D:\Apps\FolderMark
npm ci
npm test
npm run build
```

先确认 FolderMark 本身可以正常构建。

## 3. 准备 FolderMark Local

```powershell
cd D:\Apps\FolderMark-Local
npm ci
Copy-Item .\foldermark-local.example.json .\foldermark-local.json
```

推荐在 JSON 中使用 `/` 路径：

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

## 4. 配置 ZeroTier

先找到 Windows 主机的 ZeroTier IP，例如：

```text
10.147.20.5
```

然后：

```json
{
  "server": {
    "host": "10.147.20.5",
    "port": 8080,
    "domain": ""
  }
}
```

这样 Node HTTP Server 只绑定 ZeroTier 地址，而不是所有网卡。

## 5. 检查配置

```powershell
cd D:\Apps\FolderMark-Local
npm run check
```

通过后启动：

```powershell
npm start
```

从同一台机器测试：

```text
http://10.147.20.5:8080
```

再从另一台加入同一 ZeroTier 网络的设备测试。

## 6. Windows Firewall

如果本机能打开，但其他 ZeroTier 设备无法访问，检查 Windows Defender Firewall。

可以通过 Windows 图形界面允许 Node.js 的入站连接，也可以使用管理员 PowerShell 创建一个仅针对目标 IP/端口的规则。例如：

```powershell
New-NetFirewallRule `
  -DisplayName "FolderMark Local" `
  -Direction Inbound `
  -Action Allow `
  -Protocol TCP `
  -LocalAddress 10.147.20.5 `
  -LocalPort 8080
```

请把地址和端口改成实际配置。

如果需要进一步限制来源，可以再配置 `-RemoteAddress` 为自己的 ZeroTier 网段。

## 7. 自动后台启动

项目提供：

```text
service/windows/install-task.ps1
```

它会把 FolderMark Local 注册到 Windows Task Scheduler：

- 当前用户登录时自动启动；
- 任务异常退出时最多自动重启 3 次；
- 不设置运行时长上限；
- 安装完成后立即启动一次。

在 FolderMark Local 根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\service\windows\install-task.ps1
```

如果配置文件不在默认位置：

```powershell
powershell -ExecutionPolicy Bypass -File .\service\windows\install-task.ps1 `
  -Config "D:\Config\foldermark-local.json"
```

任务名默认：

```text
FolderMark Local
```

可以在 Windows 的“任务计划程序”中直接查看状态。

### 为什么默认使用“登录时”而不是 LocalSystem 开机服务

FolderMark、Node.js 和 Raw Markdown 通常位于用户目录或由用户安装的软件目录。让任务以当前用户运行可以保持权限模型简单，避免把内容处理进程提升到 `SYSTEM`。

对于个人 Windows 工作站，登录自启动通常就是最合适的模式。

如果机器必须在无人登录时提供服务，可以在 Task Scheduler 中将任务调整为“无论用户是否登录都运行”，并按照 Windows 的要求保存该账户凭据；或者采用专门的 Windows Service 管理器。FolderMark Local 本身不保存 Windows 凭据。

## 8. 卸载自启动任务

```powershell
powershell -ExecutionPolicy Bypass -File .\service\windows\uninstall-task.ps1
```

这只删除 Task Scheduler 任务，不删除 FolderMark、配置、Markdown 或 Local runtime。

## 9. 查看日志

默认：

```text
D:/Apps/FolderMark-Local/.foldermark-local/foldermark-local.log
```

后台运行时首先看这个日志。

## 更新

更新 FolderMark：

```powershell
cd D:\Apps\FolderMark
git pull
npm ci
```

更新 FolderMark Local：

```powershell
cd D:\Apps\FolderMark-Local
git pull
npm ci
```

随后在 Task Scheduler 中结束并重新运行 `FolderMark Local`，或者重新登录 Windows。

## ZeroTier 启动时序

如果 `server.host` 配置为 ZeroTier IP，但 Local 启动时 ZeroTier 网卡尚未就绪，Node 会报类似：

```text
EADDRNOTAVAIL
```

Task Scheduler 已配置失败重启。通常 ZeroTier 服务就绪后下一次重启即可成功。

不建议为了绕过这个问题直接改成 `0.0.0.0`，除非你明确希望向其他网卡开放服务。
