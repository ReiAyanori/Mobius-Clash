<p align="center">
  <img src="./docs/branding/mobius-clash.svg" alt="Möbius Clash" width="112" height="112" />
</p>

<h1 align="center">Möbius Clash</h1>

<p align="center">基于 Mihomo 的桌面代理客户端。</p>

## 界面预览

<p align="center">
  <img src="./docs/preview_light.png" alt="Möbius Clash 浅色控制台" width="900" />
  <img src="./docs/preview_dark.png" alt="Möbius Clash 深色控制台" width="900" />
</p>

> 以上为当前控制台前端实渲染预览，使用示例数据，不包含真实订阅或节点。

## 使用

导入自己的订阅或配置，选好节点，再按需要启用系统代理或 TUN。节点、规则、连接和日志由同一应用管理。本项目不提供节点或订阅服务。

查看 [本仓库 Releases](https://github.com/ReiAyanori/Mobius-Clash/releases) 获取已发布版本。若相应版本提供 Windows x64 免安装 ZIP，请解压整个目录后运行其中的 `mobius-clash.exe`。免安装版使用独立的应用标识与配置目录（`%APPDATA%\io.github.reiayanori.mobius-clash`），订阅与设置相互独立；如与其他代理客户端同时运行，需要避免端口与系统代理冲突。

## 主要功能

- 以莫比乌斯粒子环为控制台，支持点击连接、拖动切换模式：普通代理为 Meta 蓝色，TUN 为珊瑚橙色。
- 快速选择代理节点，打开节点列表自动测速，显示连接时长。
- 统一的设置中心：流量统计、代理、订阅、请求与工具，支持规则、日志和网络测试。
- 浅色 / 深色 / 跟随系统主题，自定义主题色、字体与 CSS，16 款品牌托盘图标。
- Windows 自绘标题栏与独立应用标识；保持 Mihomo 内核更新，不自动更新客户端。

## 源码

使用 Tauri 2、React、TypeScript 和 Rust。准备好项目依赖后，可用 `pnpm web:dev` 启动前端调试；原生打包还需对应平台的 Mihomo sidecar 和 Tauri 构建环境。

## 许可与致谢

本项目沿用 [GNU GPL v3](./LICENSE)。基于 [Clash Verge Rev](https://github.com/clash-verge-rev/clash-verge-rev)，其前身为 [Clash Verge](https://github.com/zzzgydi/clash-verge)。代理核心来自 [Mihomo](https://github.com/MetaCubeX/mihomo)。上游项目的版权及许可声明仍然适用。
