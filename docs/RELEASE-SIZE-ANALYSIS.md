# Windows 内测包体积与 Live2D 扩展规划

测量日期：2026-11-16。对象为已交付的 `v0.2.0-beta.1`、源码提交 `bf641779d6f64d8c2dd4bb146ddb2a7630a1d914`。

ZIP：`Agentic-Galhub-0.2.0-beta.1-win-x64-bf641779.zip`，172,702,326 字节（164.70 MiB），SHA-256：`cf4e1a7f0f4ac63277837bf4bdac70628447c961e43636c4c2e1adf7f83c5dc4`。

统计直接读取最终 ZIP 每个文件的 `file_size` 与 `compress_size`，不是根据源文件目录估算。MiB = 1,048,576 字节；解压值为文件内容大小，不含 NTFS 分配单元开销。各组压缩值不含 ZIP 目录、文件头等元数据。

## Live2D 制作模块

| 内容 | 文件数 | 解压后 | ZIP 压缩内容 |
| --- | ---: | ---: | ---: |
| `web/vendor/anime25` 整体 | 27 | 11.143 MiB | 5.471 MiB |
| 其中摄像头 Face Mesh 追踪资源 | 8 | 10.075 MiB | 5.213 MiB |
| 其余编辑器、PSD 解析、播放器、适配与许可 | 19 | 1.068 MiB | 0.258 MiB |

整个 vendored 目录共 11,684,304 字节，ZIP 中共 5,736,711 字节，占当前下载包的 **3.32%**。摄像头追踪占该目录压缩体积约 **95.3%**。

本项目专用的 `server/live2d*.mjs`、`server/seethrough-workflow.mjs`、`web/live2d.mjs` 和 `web/live2d.css` 合计另外 28,182 字节，压缩后 10,778 字节。这里不把其他共享模块中的少量集成代码算作可直接删除的独立文件，也不把 WebGAL 的 795 字节 `live2dAssets` 文件归入制作扩展。

若完整移出 vendored 目录，按现有压缩内容计算，下载包约为 **159.23 MiB**，节省约 **5.47 MiB**；这是未重新构建的估值，最终值还会受到清单、ZIP 元数据和扩展入口的影响。仅移出摄像头追踪资源约节省 5.21 MiB，但需要处理设备功能和缺失资源提示，不能只删除文件。

See-through 的 ComfyUI、节点依赖和模型权重原本就不在这个发行 ZIP 中。它们的外部安装空间不能计入本包的可节省空间。用户自己的 PSD、工程和生成素材同样不在发行包中。

## 包体的主要来源

| 内容 | 解压后 | ZIP 压缩内容 |
| --- | ---: | ---: |
| FFmpeg / FFprobe 与共享库 | 159.83 MiB | 66.64 MiB |
| Node 与运行库 | 88.65 MiB | 33.14 MiB |
| 工作室内置字体 | 40.92 MiB | 25.54 MiB |
| WebGAL 运行时（含其字体） | 37.89 MiB | 21.41 MiB |
| Python 标准库 / Pillow | 30.22 MiB | 11.19 MiB |
| Live2D vendored 目录 | 11.14 MiB | 5.47 MiB |

以上各项用途不同。FFmpeg 支撑刚加入的音视频裁切，Node 支撑本地服务，Python/Pillow 支撑现有图像处理；移出 Live2D 不会同时消除这些共享依赖。当前更大的瘦身空间需要另行评估 FFmpeg 精简构建和字体复用，并验证裁切、字体覆盖、离线播放与导出。

## 后续发行方向：制作扩展默认不安装

本节实施卡已并入[开发总计划](DEVELOPMENT-PLAN.md#spec-size)。

## 原仓库独立使用路径

已有 Git 和 Python 的用户可按上游方式启动独立编辑器，目录可自行选择：

```powershell
git clone https://github.com/852wa/Anime2.5DRig.git 'D:\Tools\Anime2.5DRig'
git -C 'D:\Tools\Anime2.5DRig' checkout 7ddbd9943ea3152561b3dc8348fd752c850f3e95
python -m http.server 8000 --bind 127.0.0.1 --directory 'D:\Tools\Anime2.5DRig'
```

浏览器打开 `http://127.0.0.1:8000`，导入分层 PSD。此路径启动原项目独立编辑器，不会自动接入工作室工程保存或恢复本地适配。上游也提供[在线演示](https://852wa.github.io/Anime2.5DRig/)；外部安装目录、完整 Git 历史及上游示例 PSD 的大小不等于上述发行包统计。
