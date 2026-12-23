# 斗图工坊

在浏览器里选图、改字、导出 PNG 或 GIF。内置 500 个模板，包含 200 个熊猫头、50 个动图，两个分类有重叠。支持本地上传、拖放和粘贴图片。图片在浏览器内处理，收藏和作品保存在当前浏览器中。

![斗图工坊界面](界面预览.png)

## 快速启动

安装 Docker 和 Compose 后，在仓库目录执行以下命令。

```sh
docker compose up -d --build --wait
```

打开 [本机的斗图工坊](http://127.0.0.1:8003/)。默认只允许本机访问。局域网使用时，在同目录的 `.env` 中将 `DOUTU_BIND` 设为服务器的局域网地址。可用 `DOUTU_PORT` 调整主机端口。站点没有账号验证，请按需限制访问范围。

## 使用发布镜像

[Docker Hub 上的斗图工坊](https://hub.docker.com/r/jianqiao0313/doutu) 提供 `linux/amd64` 镜像，内置页面、模板和 Nginx 配置。可在不克隆仓库的情况下直接试用。

```sh
docker run --rm -p 127.0.0.1:8003:8080 jianqiao0313/doutu:0fadc92
```

用 Compose 部署时，在 `compose.yaml` 同目录的 `.env` 中设置镜像。以下示例锁定 [0fadc92](https://github.com/jianqiao0313/doutu/commit/0fadc92c0b2bcc0c4449037b88c0629161f88e8b) 对应的镜像摘要。如需跟随最新发布，可改用 `jianqiao0313/doutu:latest` 并在更新时重新拉取。

```dotenv
DOUTU_IMAGE=jianqiao0313/doutu@sha256:c0d145f28b5cd19d7203f26521a8ffbfc19977aa2f4b7543da7eb37d17a043c2
```

然后启动并检查服务。

```sh
docker compose pull web
docker compose up -d --no-build --wait
docker compose ps
```

切换版本前请记录当前镜像摘要。回退时恢复原来的 `DOUTU_IMAGE` 值，再执行上述命令。

## 制作表情

- 试搜「新增」查看本次收录的 300 个模板。用空格组合关键词，如「熊猫头 动图」。
- 点选模板，在右侧输入台词，拖动文字调整位置。手机上点返回箭头可以重新选图。
- 静态图最多支持 4 条文字。动图可按帧数均分为最多 6 段字幕，点输入框暂停到对应片段。
- 下载会保存完整图片或动画。复制动图只复制当前帧。内网 HTTP 环境下也可在预览图上右键或长按复制。
- 作品最多保留 24 个。更换设备、浏览器或站点地址不会自动同步作品和收藏。

## 开发与离线使用

使用 Node.js 24，无需安装 npm 依赖。

```sh
node tests/gif.mjs
node src/build.mjs
```

构建后双击 `斗图工坊.html` 即可离线使用。静态站点输出到 `web/`。两者从同一份源码生成，均不提交到仓库。扩充模板时请将新记录追加到 `src/catalog.json` 末尾，保持已有收藏编号稳定，并同步更新构建数量检查和来源清单。

## 素材来源

第三方图片的来源见[素材来源清单](素材来源.md)，镜像内亦有副本 `/usr/share/doc/doutu/sources.md`。素材权利归原权利人所有，转载或商用前请另行核实授权。
