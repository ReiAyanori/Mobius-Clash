<p align="center">
  <img src="./docs/branding/mobius-clash.svg" alt="Möbius Clash" width="112" height="112" />
</p>

<h1 align="center">Möbius Clash</h1>

<p align="center">基于 Mihomo 的桌面代理客户端。</p>

## 使用

导入自己的订阅或配置，选好节点，再按需要启用系统代理或 TUN。节点、规则、连接和日志由同一应用管理。本项目不提供节点或订阅服务。

查看 [本仓库 Releases](https://github.com/ReiAyanori/Mobius-Clash/releases) 获取已发布版本。若相应版本提供 Windows x64 免安装 ZIP，请解压整个目录后运行其中的 `clash-verge.exe`。免安装版使用独立的应用标识与配置目录（`%APPDATA%\io.github.reiayanori.mobius-clash`），可与已安装的 Clash Verge 同时启动，订阅与设置相互独立。

## 开发方向

正在将常用操作集中到同一个控制台：连接状态和选点留在主界面，其余配置集中管理。莫比乌斯粒子环将用配色和流动方向区分普通代理与 TUN，并适配浅色和深色主题。新版界面和交互仍在开发，以 Releases 中的版本说明为准。

## 源码

使用 Tauri 2、React、TypeScript 和 Rust。准备好项目依赖后，可用 `pnpm web:dev` 启动前端调试；原生打包还需对应平台的 Mihomo sidecar 和 Tauri 构建环境。

## 许可与致谢

本项目沿用 [GNU GPL v3](./LICENSE)。基于 [Clash Verge Rev](https://github.com/clash-verge-rev/clash-verge-rev)，其前身为 [Clash Verge](https://github.com/zzzgydi/clash-verge)。代理核心来自 [Mihomo](https://github.com/MetaCubeX/mihomo)。上游项目的版权及许可声明仍然适用。
