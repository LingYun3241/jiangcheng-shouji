# 江城手记 v1.3 本地 3D 验收

验收日期为 2026 年 12 月 11 日。功能分支为 `feat/jiangcheng-3d-finalization`。在项目目录直接打开 `index.html`，或用 README 中的本地 HTTP 命令预览。通行证与问询亭的 WebGL 对照入口分别为 `login.html?prototype=3d` 和 `guide.html?prototype=3d`。

## 接管与交付

已核对 v1.3 修订报告、图片资源清单、视觉主方案、接管前验收、非 3D 矩阵与项目内已有的额外 3D 清单。接管时 `main` 位于 `a4f75dc`，有 11 个跟踪文件改动、73 个未跟踪文件，暂存区为空。经负责人许可，非 3D 基线独立提交为 `e009323`，原始 ZIP 留在工作区。公共宿主与规格起始提交为 `b9be072`。

主控负责 WebGL2 宿主、首页、适配器、所有页面入口与最后整站验收。建筑专项负责黄鹤楼和长江大桥，食物专项负责热干面，候选专项负责卡片与问询亭。每个专项先只读审计、提交方案、由主控核准设计与文件范围，再实施与提交实测证据。模型接入范围见 [3D 任务清单](../../docs/江城手记_剩余3D建模任务清单.md)和[规格任务表](../../specs/3d-finalization/tasks.md)。

## 场景与截图

| 场景 | 实际渲染 | 降级或减少动态 |
| --- | --- | --- |
| 首页 M-01／M-06 纸船／M-07 | [1440](river-1440.jpg)、[1024](river-1024.jpg)、[768](river-768.jpg)、[390](river-390.jpg)、[345](river-345.jpg)、[滚动](river-scroll.jpg)、[夜间](river-night.jpg) | [SVG 降级](river-no-webgl.jpg)、[减少动态](river-reduced.jpg) |
| 黄鹤楼 M-02 | [桌面](landmarks/tower-desktop.png)、[手机](landmarks/tower-mobile.png) | [实景照片](landmarks/tower-no-webgl.png)、[减少动态](landmarks/tower-reduced-motion.png) |
| 长江大桥 M-03／C-03 | [开工](landmarks/bridge-desktop-stage-1.png)、[合龙](landmarks/bridge-desktop-stage-2.png)、[通车](landmarks/bridge-desktop-stage-3.png)、[手机](landmarks/bridge-mobile.png) | [SVG 梁架](landmarks/bridge-no-webgl.png)、[减少动态](landmarks/bridge-reduced-motion.png) |
| 过早 M-04／F-04 | [桌面](bowl/bowl-page-1440-dpr1.jpg)、[手机](bowl/bowl-page-390-dpr2.jpg)、[翻拌](bowl/bowl-mix-1440-dpr1.jpg) | [实景照片](bowl/bowl-fallback-original-photo-390-dpr2.jpg)、[减少动态](bowl/bowl-reduced-page-390-dpr2.jpg) |
| 通行证 M-05 | [默认 CSS 3D](q08/chrome-css-svg-default-login.png)、[WebGL 正面](q08/chrome-http-1440-pass-front.png)、[签发背面](q08/chrome-http-1440-pass-back.png)、[345px](q08-login-345.jpg) | [禁用 WebGL](q08/chrome-no-webgl-390-login.png)、[减少动态背面](q08/chrome-file-390-reduced-pass-back.png) |
| 问询亭 M-06 | [默认 SVG](q08/chrome-css-svg-default-guide.png)、[WebGL 中性灯](q08/chrome-http-1440-kiosk-unverified.png)、[受控失败](q08/chrome-http-1440-kiosk-failure.png)、[345px](q08-guide-345.jpg) | [禁用 WebGL](q08/chrome-no-webgl-390-guide.png)、[手机静态](q08/chrome-file-390-reduced-kiosk-unverified.png) |

首页五主题为 [黄鹤楼](river-theme-1.jpg)、[长江大桥](river-theme-2.jpg)、[东湖](river-theme-3.jpg)、[汉口江滩](river-theme-4.jpg)和[武汉过早](river-theme-5.jpg)。实看后微调了首页河口、桥影和纸船机位，给黄鹤楼台座及平板上的瓷碗补足留边，加密了碗面的面条层次，并把「拌一拌」移到画布下方。345px 页眉的标题与时段选择已错开，六个导航项完整可见。WebGL 丢失后仍可读原页面、相纸、照片、SVG 或文字。

## 自动化、业务及浏览器

| 命令或检查 | 结果 |
| --- | --- |
| `node --test tools/tests` | 148 项通过 |
| `node tools/check-data.mjs` | 16 条离线索引通过 |
| `node tools/check-budget.mjs` | 页面、轮播、媒体及代表访问预算通过。首页首屏 JS 58,041 B，延迟 3D 34,017 B，桌面五张轮播 684,289 B，代表访问 1,721,930 B |
| `node tools/check-3d-browser.cjs` | Chrome 158.0.8127.108 与 Edge 159.0.4402.55 的 62 组 HTTP 与文件协议测试通过，覆盖五档视口、DPR 1/2、DPR 3 请求钳制、减少动态、禁用 WebGL。Q-08 两个候选也覆盖五档视口。 [浏览器记录](browser.json) |
| 建筑专项 | Chrome 和 Edge 20 组通过，含鼠标拖转、键盘、筛选、笔记、三时间线阶段、滚轮接管和降级。 [原始结果](landmarks/landmarks.json) |
| 吃食专项 | 五档视口、懒挂载、拌面、拖转、静态及无 WebGL 通过，Edge 文件协议实测通过。 [Chrome](bowl/checks.json) · [Edge](bowl/edge-file.json) |
| Q-08 专项 | Chrome 8 组、Edge 4 组通过，含 A/B、登录焦点、状态灯、减少动态和降级。 [Chrome](q08/results.json) · [Edge](q08/edge-results.json) |
| 整站回归 | Chrome 89 项通过，覆盖导航、滚动、寻景、过早工序、时间线、演示登录、导游受控状态、站内检索、剪贴板及手动回退与署名。 [交互记录](regression/interaction.json) |
| N-01 九项轮播能力 | Chrome 与 Edge 各 18 项通过，含五主题图文、自动、按键、循环、位置、暂停、触控、无脚本和文件协议。 [Chrome](regression/n01-chrome.json) · [Edge](regression/n01-edge.json) |
| N-02 真实影像 | Chrome 158 与 Edge 158 各 20 项通过，含解码、播放、双向定位、全屏、错误恢复、无脚本原生键盘播放和离线文件协议。 [Chrome](regression/n02-chrome.json) · [Edge](regression/n02-edge.json) |

浏览器脚本使用本机已有 `playwright-core`，运行前在 PowerShell 设置 `$env:JIANGCHENG_PLAYWRIGHT_PATH`。工作区另存本轮 `node .cache/interaction-regression.cjs`、`node .cache/n01-regression.cjs [edge]` 和 `node .cache/n02-regression.cjs [edge]` 的取证探针。站点仍为经典脚本、零运行依赖与零构建。快速连续切页时，Chrome 原生跨页转场可能中止。当前版与 `e009323` 基线各复现一次，目的页全部成功到达。导游状态测试使用本地受控响应，未调用真实 Dify 问答。

从提交 `8ee1d8d` 独立导出并解包后，六页均在断网的 Chrome `file://` 环境初始化 WebGL2，通行证与问询亭使用候选入口。导出目录复跑 148 项测试、数据和体积校验均通过。Windows 换行计入体积时，首页首屏 JS 为 59,766 B，仍在 60,000 B 预算内。

## WebGL 生命周期与性能

- Chrome 使用 Intel UHD 的 ANGLE D3D11 渲染。首页持续运行时只有一个 WebGL2 上下文、一个程序、六张网格和 3,192 个顶点。Shader 链接后由实际绘制与截图验证。画布不接收指针事件，业务控件继续使用 DOM。
- 尺寸从 1440/DPR 2 的 2880 × 1800 重配为 1024/DPR 2，再重配为 DPR 1。离屏与模拟页面隐藏均停止绘制，重新可见恢复。真实 `WEBGL_lose_context` 检查中，丢失时 SVG 可见，恢复后六张网格全部重建。浏览器历史返回命中 bfcache，返回同一文档和原有上下文。重复挂载返回同一宿主，拒绝另一活动场景。销毁时删除六个 GPU 缓冲区与顶点数组、一个 Shader 程序及画布。减少动态时模型方向键不移动镜头，真实业务控件仍可用。 [原始结果](browser.json)
- 慢帧注入实测依次进入关闭后期、DPR 1.5、DPR 1 与静帧模式，最后停止持续绘制。后期默认关闭。五主题实际注波约 300ms，指针注波与镜头仲裁见 [联动记录](browser.json)。
- 1440/DPR 2、Chrome `file://` 跑满 600 秒。每分钟采样的渲染速率为 88.86–119.75 FPS，高于 45 FPS 目标。预热后强制 GC 的 JS 堆样本在 2.06–2.13 MB，末次约 2.10 MB，网格、顶点、程序与监听数量无持续增长。数据覆盖应用可计数的 GPU 资源。 [10 分钟样本](river-stability-10min.json)
- 4G 模拟的 1440/DPR 2 首页首屏 LCP，接管基线中位数 2.596 秒，调整前当前版 2.620 秒。按黄鹤楼照片在留白相纸内的实际显示宽度选择现有 720w 图片，并优先请求首图后，五次冷加载中位数为 0.980 秒。首图同源、画幅和署名继续保留。 [基线与调整前瀑布](desktop-lcp-before.json) · [调整后瀑布](desktop-lcp-final.json)
- 以 Chrome CDP 模拟下行 4 Mbps、上行 1 Mbps、RTT 150ms 和 DPR 2，在 1440×900 与 390×844 各冷启六页五次，共 60 次。12 个组合的 LCP 中位数为 564–2,192ms，CLS 中位数为 0–0.0309，均达到 2.5 秒和 0.05 的规格门槛。导游使用本地 iframe 夹具。 [网络和资源样本](local-4g.json)

稳定性可通过 `node tools/check-3d-browser.cjs --stability` 复跑。截图和结果存放在本报告目录。

## 独立门禁

| 门禁 | 当前状态 |
| --- | --- |
| R-01 | 大桥和热干面候选图仍待负责人签认，源照片及署名保留 |
| R-04 | 外部静态宿主验收待单独授权 |
| B14 | 最终域名、实际媒体与宿主 MIME／Range 待发布前复测 |
| 浏览器与设备 | 已验证本机 Chrome 和 Edge，含模拟触屏。Firefox、Android Chrome 真机、iOS Safari 真机和读屏未验证 |
| Dify | 本地状态机、离线和未验证状态已验证。真实提问和服务就绪信号未验证 |
| Q-08 | 可逆原型与截图已交付，最终选型待负责人签认。默认 CSS 3D 卡片和 SVG 亭继续使用。 [比较表](../../specs/3d-finalization/decisions.md) |
| Q-19 | 完整发布范围待签认，正式部署与线上改动待单独授权 |

本轮完整路径见 [Git 变更文件清单](CHANGES.txt)。功能分支的阶段提交可通过 `git log --oneline e009323..HEAD` 查询。接管前的原始资源 ZIP 保留为未跟踪文件。
