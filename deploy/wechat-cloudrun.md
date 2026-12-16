# 微信云托管部署

本项目默认使用微信云托管运行 Go + Gin 服务，MySQL 持久化照片与祝福，Redis 缓存来信内容。容器本身不保存正式数据，重建和扩容不会丢失照片。

## 已准备的文件

- 根目录 `Dockerfile`：云托管默认构建文件，仅包含 Go 服务，不需要在容器中运行 Node。
- `output/deploy/winter-letter-cloudrun.zip`：可上传到控制台的轻量源码包，不含 `.deps`、`node_modules`、密码、用户照片。
- `deploy/cloudrun.env.example`：云托管环境变量名称及示例。
- `frontend/.env.example`：小程序与环境、服务的连接配置。

## 环境配置

1. 在已有的微信云托管环境中创建服务，建议名为 `winter-letter`。上传部署包，构建目录为根目录，Dockerfile 路径为 `Dockerfile`，监听端口为 `8080`。
2. 使用同地域、可通过云托管私网访问的 MySQL 和 Redis。MySQL 使用单独的 `winter_letter` 数据库；应用首次启动会创建 `winter_trees`、`winter_photos`、`winter_audio` 三张表。
3. 在控制台设置 `deploy/cloudrun.env.example` 所列变量。实际数据库和 Redis 密码只填写到控制台，不放入前端。
4. 就绪探针使用 HTTP `GET /api/readyz`；存活检查可使用 `GET /api/healthz`。
5. 从控制台支持的最小服务规格开始，最大实例数先设为 1。流量增加后再调整。MySQL 与 Redis 使用已有实例也可以。

应用的 Go 内存软限制设置为 80 MiB，这不是云平台规格或计费承诺。没有安装本机 Docker，也没有创建或购买云端资源。

## 小程序连接

把 `frontend/.env.example` 复制为 `frontend/.env.local`，填写：

```dotenv
VITE_CLOUD_ENV=真实环境ID
VITE_CLOUD_SERVICE=winter-letter
```

将 `frontend/src/manifest.json` 的 `mp-weixin.appid` 和根目录 `project.config.json` 的 `appid` 改为真实的小程序 AppID。

执行 `tools/build.ps1` 后，在微信开发者工具中导入项目根目录。当前 `project.config.json` 已指向框架编译后的 `frontend/dist/build/mp-weixin/`。

准备云端小程序时，在 `frontend/` 运行 `npm.cmd run build:weixin:cloud`。此命令先检查环境 ID、服务名和两处 AppID 是否一致，配置缺失会停止构建。普通 `build:weixin` 保留给本地模拟器预览；未配置后端的真机不会再尝试访问手机自己的 `127.0.0.1`。

小程序调用方式是 `new wx.cloud.Cloud({ resourceEnv })`、`init()`、`callContainer()`，并设置 `X-WX-SERVICE`。照片与自选音乐使用二进制请求上传和读取，因此可以通过 SDK 完成访问。默认云端镜像只提供 API；分享使用微信小程序卡片。如果另外部署了 H5 站点，可再配置 `VITE_PUBLIC_SHARE_URL`。

## 本地预览与验证

娱乐功能无需增加云端组件。接礼物分数、翻牌纪录和下雪偏好只保存在设备本地；默契题答案不上传。两首原创 WAV 音乐随小程序/H5 静态文件发布；用户自选音乐最大 8 MB，仅在确认分享后保存到 MySQL。收件页尝试自动播放，若设备阻止则保留首页播放入口。云端部署前需验证 `winter_audio` 表、云托管传输大小限制和真机音频播放；目前尚未完成此项云端联调。

执行 `tools/build.ps1`，再执行 `tools/start-local.ps1`，浏览器打开 `http://127.0.0.1:8080`。

本机尚未运行 MySQL 和 Redis，本地预览明确使用项目内文件存储；正式环境设置 `APP_ENV=production` 后，没有 MySQL 配置会直接拒绝启动，不会悄悄切换存储。

独立的 MySQL + Redis 实例联调可使用：

```powershell
. .\tools\local-env.ps1
# MYSQL_TEST_DSN、REDIS_TEST_ADDR、REDIS_TEST_PASSWORD 指向专用测试环境。
Set-Location backend
go test -tags='integration,nomsgpack' ./...
```

环境信息尚未填写时，只验证本地程序、编译和接口；云托管发布与真实 MySQL、Redis 连接测试需要在环境信息就绪后完成。

## 官方参考

- [微信云托管介绍](https://developers.weixin.qq.com/miniprogram/dev/wxcloudrun/src/basic/intro.html)
- [Cloud.callContainer](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/reference-sdk-api/container/Cloud.callContainer.html)
