# 架构与运行机制

## 项目关系

三个组件的职责互不重叠：

```text
WebMark / 编辑器 / 同步工具
            ↓ 写文件
      Raw Markdown
            ↓ 监听
     FolderMark Local
            ↓ 调用
        FolderMark
            ↓ 生成
     静态内容 + 前端
            ↓ 提供
 FolderMark Local HTTP
```

FolderMark Local 不要求内容一定来自 WebMark。任何能够写入普通文件夹的工具都可以作为上游。

## FolderMark 的职责

FolderMark 是唯一负责以下规则的组件：

- 扫描 Markdown；
- 解析 Front Matter；
- `id` 路由；
- `cleanup` 索引可见性；
- 日期和引用；
- Markdown → HTML；
- HTML 安全清洗；
- 文件夹索引；
- README 目录首页；
- 重复 ID；
- 本地附件映射。

Local 不复制这些逻辑。

## FolderMark Local 的职责

Local 只负责：

1. 读取和验证本机配置；
2. 监控内容文件夹；
3. 调用 FolderMark；
4. 管理成功内容快照；
5. 提供 HTTP 静态服务；
6. 支持 FolderMark 的 SPA fallback；
7. 输出运行日志。

## 启动流程

```text
读取配置
   ↓
检查 FolderMark / Markdown / node_modules
   ↓
恢复上一次成功内容快照（如有）
   ↓
npm run build（FolderMark 前端）
   ↓
生成一次最新内容快照
   ↓
启动 HTTP Server
   ↓
启动 Watcher
```

为什么启动时仍完整 `npm run build`？

因为 FolderMark 的程序代码、CSS、Vite 输出可能在两次 Local 启动之间发生过变化。启动时完整构建一次可以确保 Local 提供的前端与当前 FolderMark 安装版本一致。

## 日常内容更新流程

```text
文件变化
   ↓
awaitWriteFinish
   ↓
debounce
   ↓
创建 staging release
   ↓
node FolderMark/scripts/build-content.mjs
   ↓
成功？ ── 否 → 删除 staging → 继续提供旧版本
   │
   是
   ↓
激活新 release
   ↓
HTTP 读取新内容
   ↓
清理旧 release
```

这里不执行 Vite，因此 Markdown 每次更新不会重复编译不变的前端代码。

## 为什么使用内容快照

FolderMark 的内容生成器会重新生成 `_content/` 和 `_files/`。

如果 HTTP Server 直接读取一个正在被删除和重写的目录，生成期间可能短暂出现：

- JSON 404；
- 新索引搭配旧文章；
- 附件暂时缺失。

Local 因此为每次生成提供独立目录，成功后才切换当前指针。

这也提供了自然的失败回退能力。

## 前端与内容分离提供

HTTP Server 实际从两个位置读取：

```text
FolderMark/dist/
    └── index.html + Vite assets

.foldermark-local/releases/<current>/
    ├── _content/
    └── _files/
```

请求规则：

```text
/_content/* → 当前内容 release
/_files/*   → 当前内容 release
/assets/*   → FolderMark/dist
其他真实静态文件 → FolderMark/dist
其他路径 → FolderMark/dist/index.html
```

最后一条就是 FolderMark 的 SPA fallback。例如直接访问：

```text
/soft/tool-1
```

即使磁盘上不存在 `dist/soft/tool-1`，HTTP Server 仍返回 `index.html`，然后 FolderMark 前端根据 URL 加载正确 JSON。

这也是 Everything HTTP Server 不能直接无配置替代 Local HTTP 层的原因之一。

## 外部内容目录

FolderMark 已经原生支持环境变量：

```text
FOLDERMARK_MARKDOWN_ROOT
FOLDERMARK_PUBLIC_ROOT
FOLDERMARK_ORDER_LEDGER_PATH
```

Local 通过这些接口连接 FolderMark，而不是修改、复制或临时替换 FolderMark 自带 `markdown/`。

因此：

```text
FolderMark 程序目录 ≠ Markdown 内容目录
```

是正式支持的部署方式。

## 并发更新

Local 不并行运行多个内容生成器。

如果构建 A 尚未结束时又发生 B、C、D 三次变化：

```text
A 构建中
   ↓
B/C/D 标记 pending
   ↓
A 完成
   ↓
再次 debounce
   ↓
执行一次新的构建
```

这样避免多个 FolderMark 进程争用资源，也不会为了事件数量重复构建。

## 当前不是“单文件增量解析”

Local 的“内容专用更新”是指不重新运行 Vite；FolderMark 的 `build-content.mjs` 当前仍会扫描整个 Markdown 目录。

这是有意保持的边界：

- Local 不理解 FolderMark 内容依赖；
- FolderMark 保持唯一的内容生成逻辑；
- 如果未来 FolderMark 本身实现真正的增量内容构建，Local 可以直接受益。

## HTTP 边界

内置 HTTP Server 是可信自托管环境所需的最小静态服务器，不试图成为 Caddy/nginx 的替代品。

提供：

- GET / HEAD；
- MIME Type；
- Range；
- SPA fallback；
- 静态文件路径保护。

不提供：

- HTTPS/TLS；
- reverse proxy；
- Basic Auth；
- OAuth；
- WAF；
- 公网限流。

需要这些能力时，可以在 FolderMark Local 前使用成熟反向代理。
