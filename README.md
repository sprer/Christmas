# 照片圣诞树

用自己的照片和祝福装饰一棵会旋转、发光、飘雪的圣诞树，保存为圣诞卡，或者寄出一封可分享的冬日来信。

界面已调整为全中文的深绿树景与浅色编辑区，功能、操作流程与验收标准见 [功能说明](docs/功能说明.md)。

## 技术栈与文件位置

| 部分 | 实现 | 目录 |
| --- | --- | --- |
| 小程序与网页 | uni-app、Vue 3、Canvas 2D | `frontend/` |
| 后端 | Go、Gin | `backend/` |
| 正式数据 | MySQL，保存来信、照片和用户自选音乐 | 云端数据库 |
| 缓存 | Redis，缓存来信；不可用时回源 MySQL | 云端 Redis |
| 默认部署 | 微信云托管 Go 容器 | 根目录 `Dockerfile` |
| 前端依赖 | 项目内 npm 包 | `frontend/node_modules/` |
| Go 工具链与依赖、构建缓存、npm 缓存 | 项目内工具与缓存 | `.deps/` |
| 两张可上传的原创插画 | 960 × 1200 PNG | `output/上传图片/` |

没有把项目依赖安装到全局或 C 盘。前端仅构建 H5 和微信两个目标，生产容器只运行一个 Go 进程。环境、服务名和小程序 AppID 在拿到后再填写，密码只放云控制台。

## 页面功能

- 拖动旋转圣诞树，轻触照片查看大图。
- “玩一会儿”提供烟花、飘雪、随机祝福、翻翻乐、20 秒接礼物和同屏双人默契题；游戏成绩保存在本机。
- 两首项目原创音乐；也可试听本机音乐，确认分享后随来信上传，收件人可手动播放。
- 最多 6 张照片；首次选择替换示意插画。
- 金色、莓果、冰蓝三种灯光。
- 编辑收件人、60 字以内祝福，或者使用预设祝福。
- 导出 750 × 1200 PNG 圣诞卡。
- 确认“寄出这棵树”后才上传所选照片、祝福和自选音乐；生成有效期 30 天的来信，收件人可打开查看，也可以制作自己的树。
- 日常编辑保存在本机。正式环境照片、祝福和分享音乐都保存到 MySQL，云托管容器重建不丢图。

## 本地运行

本项目已安装本地 Go 工具链及 npm 依赖。

```powershell
cd E:\codex\WeChat-test
. .\tools\local-env.ps1
.\tools\build.ps1
.\tools\start-local.ps1
```

浏览器打开 [本地 Demo 检查页](http://127.0.0.1:8080/demo.html)，可切换 320、375、390、430 宽度的手机预览；也可以[单独打开应用](http://127.0.0.1:8080/)。本地预览使用项目内文件存储，可以验证上传、来信分享与读取；本机未安装 MySQL、Redis 或 Docker。生产模式必须配置 MySQL，不会自动改用文件存储。

检查时可从 `output/上传图片/` 选择两张原创插画，修改收件人与祝福、切换灯光，再导出圣诞卡。确认“寄出这棵树”会生成仅当前电脑可访问的本地来信链接。本地 Demo 不会连接云端数据库；目前先完成体验检查，通过后再部署。

重新安装前端依赖时，在 `frontend/` 中运行 `npm.cmd ci`，项目 `.npmrc` 会把缓存放在 `.deps/npm-cache/`。修改界面时，可运行 `npm.cmd run dev`，访问 `http://127.0.0.1:5173`，后端仍由本地 Go 服务提供。

微信开发者工具导入项目根目录即可，`project.config.json` 已指向 `frontend/dist/build/mp-weixin/`。当前游客 AppID 只用于本地查看；真机、云托管调用和发布需填写真实 AppID。

## 微信云托管

完整说明在 [deploy/wechat-cloudrun.md](deploy/wechat-cloudrun.md)。

运行 `python tools/package-cloud.py` 生成 `output/deploy/winter-letter-cloudrun.zip`，仅包含 Go 源码和部署文件，不含依赖目录、密码和用户数据。

小程序的 `frontend/.env.local` 配置：

```dotenv
VITE_CLOUD_ENV=真实环境ID
VITE_CLOUD_SERVICE=真实服务名
```

云控制台设置 `MYSQL_DSN`、`REDIS_ADDR`、`REDIS_PASSWORD`，服务端口 `8080`。默认镜像仅提供 API，分享使用微信小程序卡片。如果需要网页来信，可另外部署 H5，或使用同时打包 H5 的 `deploy/Dockerfile`。

`deploy/compose.yml` 是另外自建环境时的 MySQL + Redis 配置，不是微信云托管的上传入口。

## 验证

`tools/build.ps1` 运行前端小游戏测试、构建两个前端目标，运行 Go 接口测试并生成本地服务程序。小游戏测试覆盖完整配对、错误配对、快速连点保护与祝福避免重复；接口测试覆盖中文来信持久化、Redis 失败时读取、过期来信、图片格式/大小验证，以及云 SDK 二进制图片接口。

真实 MySQL 和 Redis 联调使用 `backend/storage_integration_test.go`，需提供专用测试环境变量并运行 `go test -tags='integration,nomsgpack' ./...`。微信云端联调在环境信息就绪后进行。
