# 江城手记

《我的家乡·湖北武汉》期末考核网站。以武汉旅行手账为主题，从两江三镇、景点、过早和江岸日常介绍武汉。采用原生 HTML、CSS 和 JavaScript，六个页面均为独立入口。页面资源随项目保存在本地。

## 页面与入口

| 页面 | 文件 | 主要功能 |
| --- | --- | --- |
| 首页 | [index.html](index.html) | 武汉简介、长江大桥实景、三个专题入口 |
| 旅人通行证 | [login.html](login.html) | 公开凭据、密码显隐、必填与错误反馈、签发、同标签页刷新恢复、退出 |
| 寻景 | [scenery.html](scenery.html) | 五处景点，分类叠加关键词，游览笔记，空状态和一键恢复 |
| 过早 | [food.html](food.html) | 热干面、三鲜豆皮、油饼包烧麦，图片和标题可展开食记 |
| 拾忆 | [culture.html](culture.html) | 两江三镇、桥梁时间线、武汉市井生活、资料与图片许可 |
| 江城小导游 | [guide.html](guide.html) | Dify 聊天嵌入、官方新窗口入口、复制提问 |

## 本地打开和构建

使用支持 `sessionStorage` 的现代浏览器，课堂演示可用 Chrome。保持目录结构完整，直接双击 `index.html` 即可，也可以分别打开其他 HTML 文件。电脑断网时仍可使用前五页。文化页指向原始资料的外部链接需要联网。

第六页的 Dify 聊天区需要通过下方的本地 HTTP 预览访问。双击 HTML 打开时，Dify 会限制嵌入，仍可点击「在新窗口打开导游」。

依赖安装和生产构建均不适用，现有 HTML、CSS、JS 和素材就是成品。若要用 HTTP 预览，可在本目录中使用已安装的 Python 3：

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

再打开 [本机预览](http://127.0.0.1:8000/index.html)。按 Ctrl+C 结束预览。

## 目录结构

```text
江城手记/
├─ index.html
├─ login.html
├─ scenery.html
├─ food.html
├─ culture.html
├─ guide.html
├─ css/
│  └─ site.css
├─ js/
│  ├─ login.js
│  ├─ scenery.js
│  └─ guide.js
├─ config/
│  └─ guide-config.js
├─ assets/
│  └─ images/（7 张实景照片、4 个本地 SVG）
└─ README.md
```

## 演示登录

- 账号 `wuhan-demo`
- 密码 `jiangcheng2026`

演示登录，非真实身份认证。会话状态仅存一个签发标记在 `sessionStorage`，退出后清除。页面不会将输入的密码写入浏览器存储。所有专题均可直接访问。

## 历史与文化资料

- 武汉市地方志工作办公室，[武汉市情](https://dfz.wuhan.gov.cn/sqgk/whsq/)。
- 武汉市人民政府转载中国新闻网，[武汉长江大桥建成通车65周年](https://www.wuhan.gov.cn/sy/kwh/202210/t20221016_2059302.shtml)。
- 中共湖北省委外事工作委员会办公室，[用英语介绍湖北（2）](https://www.fohb.gov.cn/info/2024-07/20240710210900_5260.html)。
- 武汉市人民政府，[武汉过早文化专题](https://www.wuhan.gov.cn/ztzl/25zt/whgzwh/index.shtml)。
- 武汉市人民政府，[中华路码头长90米新趸船试运营](https://www.wuhan.gov.cn/sy/whyw/202309/t20230912_2262183.shtml)。

## 图片与插画

照片保存为来源站点提供的缩略图，网站只按容器裁切显示。保留原作者和相应许可信息。

| 本地图片 | 题材 | 作者 | 来源 | 许可 |
| --- | --- | --- | --- | --- |
| `bridge.jpg` | 武汉长江大桥 | Yumeto | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:20231125_Wuhan_Yangtze_River_Bridge_seen_from_the_Yellow_Crane_Tower.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `tower.jpg` | 黄鹤楼 | Gary Todd | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Yellow_Crane_Tower%2C_Wuhan_(10160289433).jpg) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `lake.jpg` | 武汉东湖景区 | Fxqf | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Wuhan_East_Lake_01.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `bund.jpg` | 汉口江滩 | Chen Huang | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:%E6%B1%89%E5%8F%A3%E6%B1%9F%E6%BB%A9_-_Hankou_River_Beach_Park_-_2016.04_-_panoramio.jpg) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `street.jpg` | 江汉路步行街 | 螺钉 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:%E6%B1%9F%E6%B1%89%E8%B7%AF%E6%AD%A5%E8%A1%8C%E8%A1%97.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `noodles.jpg` | 热干面 | Syouziiye | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Hot_dry_noodles.jpg) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `doupi.jpeg` | 豆皮与米酒 | ZhengZhou | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Doupi_breakfast_in_Wuhan.jpeg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

`rivers.svg`（两江三镇）、`shaomai.svg`（油饼包烧麦）、`seal.svg`（站点标识）、`paper.svg`（纸纹）是本项目原创 SVG，用于本项目展示。地理图为示意图，早餐插画也在页面中标注。

## 江城小导游接入

第六页已接入 Dify。正式地址集中保存在 [config/guide-config.js](config/guide-config.js) 的 `difyShareUrl`，页面 iframe 和新窗口入口共用这个地址。[打开 Dify 导游](https://udify.app/chatbot/HqRie3RnySg9F3gR)

聊天区域由 [js/guide.js](js/guide.js) 加载到 [guide.html](guide.html) 的「导游服务」面板。网络断开、嵌入超时或聊天区提示无法访问时，可联网后使用「在新窗口打开导游」。分享权限和聊天服务由 Dify 管理。

## 三分钟答辩

| 时间 | 操作 |
| --- | --- |
| 0:00–0:30 | 打开首页，指认首图中的武汉长江大桥，点「翻开手记」看三条阅读入口。 |
| 0:30–1:00 | 到「寻景」选「自然风光」，搜索「骑行」，展开东湖绿道的游览笔记，随后清除条件。 |
| 1:00–1:30 | 到「过早」点击热干面图片，展示食材和吃法，再点击标题收起。 |
| 1:30–2:00 | 到「拾忆」查看两江三镇示意图，跳到大桥时间线，再指向资料与素材来源。 |
| 2:00–2:30 | 到「旅人通行证」用公开凭据登录，刷新当前标签页，再退出。 |
| 2:30–3:00 | 到「江城小导游」展示 Dify 聊天区，复制一条例题，指认新窗口入口并说明前五页可离线使用。 |
