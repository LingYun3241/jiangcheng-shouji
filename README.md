# 江城手记 · Wuhan Field Notes

[GitHub 仓库](https://github.com/LingYun3241/jiangcheng-shouji) · v1.3.1 · [公开站点](https://jiangcheng-shouji.amazingapple9.chatgpt.site)

《我的家乡·湖北武汉》期末考核网站。以武汉旅行手账为主题，从两江三镇、景点、过早、江岸日常和真实夜景影像介绍武汉。

项目采用原生 HTML、CSS 和经典 JavaScript，零必需运行时依赖、零构建。六个页面均为独立入口，前五页可离线使用，所有页面可直接双击打开。

## 页面与入口

| 页面 | 文件 | 主要功能 |
| --- | --- | --- |
| 首页 | [index.html](index.html) | 五主题相纸轮播、WebGL2 两江交汇与纸船、滚动镜头、时段切换 |
| 旅人通行证 | [login.html](login.html) | 公开演示凭据、字段级错误、CSS 3D 翻转、落章、刷新恢复与退出 |
| 寻景 | [scenery.html](scenery.html) | 离线示意地图、分类搜索、可旋转的黄鹤楼模型、五张 AI 景点图与笔记 |
| 过早 | [food.html](food.html) | 三道早点图鉴、工序与食记、独立热干面 3D 翻拌体验 |
| 拾忆 | [culture.html](culture.html) | 交互地图、桥梁建造时间轴、四则市井图记、AI 与纪实双片放映厅 |
| 江城小导游 | [guide.html](guide.html) | 诚实嵌入状态、问询亭、站内手记检索、复制提问、新窗口入口 |

## 本地打开

保持目录结构完整，直接双击 `index.html` 或其他 HTML 文件即可。电脑断网时仍可使用前五页。

江城小导游的在线聊天需要网络。跨域 iframe 加载结束不代表聊天服务可用，页面会显示“服务未验证”，并保留重试、新窗口和站内检索入口。

需要本地 HTTP 预览时，可使用已安装的 Python 3：

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

再打开 `http://127.0.0.1:8000/index.html`。本机 Python 静态服务不提供 HTTP Range，播放器会在用户拖动失败后按需下载同源 Blob，以恢复实际定位。

## 目录结构

```text
江城手记/
├─ index.html / scenery.html / food.html / culture.html / login.html / guide.html
├─ css/site.css
├─ js/
│  ├─ motion.js / paper-texture.js / time-of-day.js / status.js
│  ├─ carousel.js / scene-adapter.js / scroll-story.js / view-transition.js
│  ├─ scenery-map.js / scenery.js / steam.js / reading-progress.js
│  ├─ media-player.js / pass-flip.js / login.js
│  ├─ guide.js / notebook-search.js / data.js
│  ├─ model-host.js / model-gl.js / scene-river.js
│  └─ model-tower.js / model-bridge.js / model-bowl.js / model-pass.js / model-kiosk.js
├─ config/guide-config.js
├─ assets/
│  ├─ images/（实景照片、SVG、AI 创作示意及各页响应式图片）
│  ├─ images/generated/（响应式派生图）
│  ├─ illustrations/（原创 SVG 与派生图）
│  └─ media/（AI 短片、纪实 WebM 与 MP4、两片封面）
├─ specs/3d-finalization/
├─ reports/3d-finalization/
└─ tools/（校验和测试脚本）
```

`tools/` 只用于开发期校验，不进入运行时，也不是打开网站的前置条件。

## 演示登录

- 账号 `wuhan-demo`
- 密码 `jiangcheng2026`

演示登录，非真实身份认证。会话状态只保存 `sessionStorage` 中的 `jiangcheng-demo-pass=issued`，退出后清除。页面不会把密码写入浏览器存储。

## 时段系统

页眉提供“自动、晨、午、暮、夜”五个选项。自动模式按页面人格映射：过早为晨，寻景为暮，拾忆为夜，其余页面为午。用户手动选择优先，并保存在 `localStorage` 的 `jiangcheng-time-of-day` 中。

首页自动模式下，轮播主题在场景内指定水色和天光。自动换图保持当前镜头和纸船锚点，手动换图在滚动优先窗口外可改变机位。

## 3D 场景

- 首页点击「翻开手记」或滚动查看两江镜头变化。相纸照片和全部轮播操作保留在 HTML。
- 寻景、过早、拾忆的立体示意支持拖动，聚焦后可用方向键调整视角，按 Home 复位。长江大桥的三个日期与三维搭建阶段联动。
- 双击页面即可体验原生 WebGL2。未取得上下文、上下文丢失或禁用脚本时，相关信息仍可从 SVG、照片、时间线或食记读取。系统减少动态偏好下保留静态画面。
- Q-08 比较入口为本地 `login.html?prototype=3d` 和 `guide.html?prototype=svg`。默认入口使用真实 DOM/CSS 3D 通行证和 WebGL2 问询亭，热干面 WebGL2 示意在独立区域按需呈现。选型见 [技术决策](specs/3d-finalization/decisions.md)。

## 历史与文化资料

- 武汉市地方志工作办公室，[武汉市情](https://dfz.wuhan.gov.cn/sqgk/whsq/)。
- 武汉市人民政府转载中国新闻网，[武汉长江大桥建成通车65周年](https://www.wuhan.gov.cn/sy/kwh/202210/t20221016_2059302.shtml)。
- 中共湖北省委外事工作委员会办公室，[用英语介绍湖北（2）](https://www.fohb.gov.cn/info/2024-07/20240710210900_5260.html)。
- 武汉市人民政府，[武汉过早文化专题](https://www.wuhan.gov.cn/ztzl/25zt/whgzwh/index.shtml)。
- 武汉市人民政府，[中华路码头长90米新趸船试运营](https://www.wuhan.gov.cn/sy/whyw/202309/t20230912_2262183.shtml)。

## 图片、插画与影像许可

现有照片保存为来源站点提供的缩略图，页面按容器裁切显示。摄影者、来源和许可如下。

| 本地图片 | 题材 | 作者 | 来源 | 许可 |
| --- | --- | --- | --- | --- |
| `bridge.jpg` | 蛇山公园与远处大桥 | Yumeto | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:20231125_Wuhan_Yangtze_River_Bridge_seen_from_the_Yellow_Crane_Tower.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `tower.jpg` | 黄鹤楼 | Gary Todd | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Yellow_Crane_Tower%2C_Wuhan_(10160289433).jpg) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `lake.jpg` | 武汉东湖景区 | Fxqf | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Wuhan_East_Lake_01.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `bund.jpg` | 汉口江滩 | Chen Huang | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:%E6%B1%89%E5%8F%A3%E6%B1%9F%E6%BB%A9_-_Hankou_River_Beach_Park_-_2016.04_-_panoramio.jpg) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `street.jpg` | 江汉路步行街 | 螺钉 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:%E6%B1%9F%E6%B1%89%E8%B7%AF%E6%AD%A5%E8%A1%8C%E8%A1%97.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `noodles.jpg` | 热干面实景近照 | Syouziiye | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Hot_dry_noodles.jpg) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `doupi.jpeg` | 豆皮与米酒 | ZhengZhou | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Doupi_breakfast_in_Wuhan.jpeg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

两张较早的 AI 创作示意由项目负责人通过 ChatGPT 图像生成提供，保留文件及原用途记录。

| 文件 | 用途 | SHA-256 |
| --- | --- | --- |
| `assets/images/wuhan-yangtze-bridge-illustration.webp` | 原大桥景点卡 | `CC84F64413F78E16D47015D4101E75D98980712F7CB3483318453DCB9249506C` |
| `assets/images/wuhan-hot-dry-noodles-illustration.webp` | 原过早首卡 | `46337A7D4C1B70D83098A8A333D414948FE034888C04F9E90F8B9B62C985BF5C` |

首页轮播使用用户于 2026-12-11 提供的五张图片，已确认均为 AI 创作示意。`assets/images/carousel/` 保存按原比例缩放的 480、720 和 960 像素宽 WebP 派生图，导游主视觉同为负责人提供的 AI 创作。

寻景页的五张景点图由用户提供。原始 PNG 仅在开发机归档于 `assets/images/scenery/originals/`，页面使用 `assets/images/scenery/` 下的响应式 WebP 和 JPEG 兼容图。负责人确认新版图片和 AI 影片可公开展示及分发，无额外署名要求。尺寸、构图、哈希及原有素材记录见[图片资源审核](docs/江城手记_R-01图片资源审核记录.md)。

过早页使用热干面、三鲜豆皮、油饼包烧麦三张用户提供的 ChatGPT 创作示意。统一为 4:3，提供 480、720、960 像素宽 WebP 和 720 像素宽 JPEG 回退。原始 PNG 和独立 3D 外观参考仅在开发机归档于 `assets/images/food/originals/`，均不由页面加载。原热干面实景照片及署名继续在食记中展示。 [原图哈希及用途](docs/江城手记_R-01图片资源审核记录.md#fix-008-过早图鉴与模型参考)

拾忆页的六张 AI 创作示意使用响应式 AVIF、WebP 和 JPEG 回退。第七张仅作桥梁模型美术参考。[原稿校验与用途](docs/江城手记_R-01图片资源审核记录.md#fix-culture-01-拾忆) · [五档截图与验收记录](specs/3d-finalization/final-review.md#fix-culture-01-拾忆)

放映厅默认播放项目负责人提供的 MiniMax AI 生成影像《江城入夜》。网页文件为 `assets/media/wuhan-city-night.mp4`，H.264、1280×720、30 fps、16 秒、无音轨。封面为原片 5.8 秒的亮灯画面。按需播放，切换影片后需主动点击播放。无脚本时可用原生控件和影片链接。

真实影像为 Liuxingy 的《武昌与汉阳 武珞路、黄鹤楼、长江大桥与龟山电视塔延时摄影》，[Wikimedia Commons 作品页](https://commons.wikimedia.org/wiki/File:%E6%AD%A6%E6%98%8C%E4%B8%8E%E6%B1%89%E9%98%B3_%E6%AD%A6%E7%8F%9E%E8%B7%AF%E3%80%81%E9%BB%84%E9%B9%A4%E6%A5%BC%E3%80%81%E9%95%BF%E6%B1%9F%E5%A4%A7%E6%A1%A5%E4%B8%8E%E9%BE%9F%E5%B1%B1%E7%94%B5%E8%A7%86%E5%A1%94%E5%BB%B6%E6%97%B6%E6%91%84%E5%BD%B1.webm)，许可为 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。

| 文件 | 规格 | SHA-256 |
| --- | --- | --- |
| `assets/media/wuhan-timelapse-480p.webm` | Commons 480p VP9，854×480，约 6.98 秒，无音轨 | `C420C660725C423D843A6F0611AC25E942A6CEE19D5266D431EA973154FF2186` |
| `assets/media/wuhan-timelapse-480p.mp4` | 由上述 WebM 转码的 H.264 兼容源，无音轨 | `6D2C11FBA2F28AFFEC54CD6E22F6115FF4FA2CA5E5DC3C236991EC474C540732` |
| `assets/media/wuhan-timelapse-frame.jpg` | 从真实视频 3 秒处取得的封面帧 | `FFD4DA2D8190DC18D6D975B13896B966C829E876EEEBB8CECC297F45CDEDBD14` |

`rivers.svg`、`shaomai.svg`、`seal.svg`、`paper.svg` 及 `assets/illustrations/` 中的两江地图、桥桁架、市井生活、问询亭和纸船为本项目原创 SVG 或其派生图。地图为示意图，非比例、非导航地图，未使用精确坐标。

## 派生图来源链

以下派生图由本轮开发期工具生成，不在原始交付 ZIP 中。工具为现有 FFmpeg 6.1.1，仅用于开发期处理，不进入运行时。

| 输出文件 | 母图 | 处理参数 | SHA-256 |
| --- | --- | --- | --- |
| `assets/images/generated/tower-480w.jpg` | `assets/images/tower.jpg` | 等比缩放 480×720，JPEG 质量参数 4 | `3405CF590C2F1CE78C5E2BB780A4A59B795F24D1013ADFDD3DD1546FF731D8FA` |
| `assets/images/generated/tower-720w.jpg` | `assets/images/tower.jpg` | 等比缩放 720×1080，JPEG 质量参数 5 | `A071E37A3934A5EF302B6D0CD6329DC781948738B46BC8AD09766B243E438F1A` |
| `assets/images/generated/tower-960w.jpg` | `assets/images/tower.jpg` | 等比缩放 960×1440，JPEG 质量参数 5 | `340470BBACF65999C766273A9AF13E61B63146E749C77D13F2B99E9E381500B5` |
| `assets/images/generated/lake-480w.jpg` | `assets/images/lake.jpg` | 等比缩放 480×360，JPEG 质量参数 4 | `C490586DF3B29B696AD7EA0A58F8853513A5F4C61155C68066D3044380D0487D` |
| `assets/images/generated/lake-720w.jpg` | `assets/images/lake.jpg` | 等比缩放 720×540，JPEG 质量参数 4 | `189B08E4247BBC0067C6D10CA42281A5CABF348CBB6B4AA8AE0B171901A712DF` |
| `assets/images/generated/bund-480w.jpg` | `assets/images/bund.jpg` | 等比缩放 480×360，JPEG 质量参数 4 | `6B1F8EEC74E7B5CE9B86286BBEFDD60AB09755898FDCEF93A3E176278328FCAF` |
| `assets/images/generated/bund-720w.jpg` | `assets/images/bund.jpg` | 等比缩放 720×540，JPEG 质量参数 4 | `F5080402BFAB2357A266DD1F6CD54B92C17CF257C714996E6ABBA459E0545C90` |
| `assets/images/generated/wuhan-yangtze-bridge-illustration-720w.webp` | `assets/images/wuhan-yangtze-bridge-illustration.webp` | 等比缩放 720×540，WebP 质量参数 4 | `A8BAA21F99B1810B58AAC62769F54F30BB181BB7CB8B8BD97CA3FC436E902743` |
| `assets/images/generated/wuhan-hot-dry-noodles-illustration-720w.webp` | `assets/images/wuhan-hot-dry-noodles-illustration.webp` | 等比缩放 720×540，WebP 质量参数 4 | `0C6DF01180FE477C0DBEA9E5A2849C0C107779604A1A103BFB8BB2689A04BC41` |

派生图沿用母图的作者、来源和许可。现有实景照片的许可记录不变，AI 创作示意继续标注“AI 创作示意”。
## 江城小导游

Dify 地址集中在 [config/guide-config.js](config/guide-config.js)。页面只在配置为有效 HTTPS 地址且浏览器报告在线时创建 iframe。

- 加载中显示 12 秒单次截止。
- iframe `load` 只进入“加载结束／未验证”状态，不声称已连接。
- 重试、离线或离页会取消旧 iframe、计时器和监听。
- 站内手记检索始终可用，明确标注“站内检索，不是 AI 回答”。

## 开发期检查

```powershell
node --test tools/tests
node tools/check-data.mjs
node tools/check-budget.mjs
```

- `check-data.mjs` 校验 16 条站内索引对应的页面、唯一锚点和标题。
- `check-budget.mjs` 校验逐页首屏 JS、五张轮播资源、单个媒体和代表访问体积，延迟加载的 3D 脚本另计并纳入代表访问。
- 测试使用 Node 内置测试运行器，不需要安装依赖。
- `tools/check-3d-browser.cjs` 是可选的本地浏览器验收脚本。设置 `JIANGCHENG_PLAYWRIGHT_PATH` 指向本机已有的 `playwright-core` 后运行。Chrome 与 Edge 可分别通过 `JIANGCHENG_CHROME` 和 `JIANGCHENG_EDGE` 设置路径。

## 兼容性与发布

本地 Chrome 158、Edge 159 已验证 HTTP 与文件直开。公开演示登录仅用于本地交互。Dify 由第三方提供，文件协议、网络或安全策略可能限制嵌入。请勿提交个人隐私信息。Firefox、Android、iOS 真机及读屏未验证。

[最终验收报告](docs/江城手记目标模式开发验收报告.md) · [任务矩阵](docs/江城手记_非3D任务完成矩阵.md) · [3D 清单](docs/江城手记_剩余3D建模任务清单.md) · [视觉调整](specs/3d-finalization/final-review.md)

预算脚本分别统计页面脚本和按需模型。首屏停留自动触发的模型须结合浏览器瀑布复核。v1.3.0 签认的首页、导游及两项脚本偏差见验收报告，原预算保留。
