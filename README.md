# 🏔️ 上饶出发 · 户外山水优惠雷达（A + B 零成本自用版）

专为居住在**江西上饶**、喜欢**自然风光与户外徒步**、想靠景区免票/优惠省钱出行打造的自动化工具。

**零第三方 Python 依赖、零服务器费用**：
- **方案 A（自动推送）**：托管到 GitHub Actions，每周二/四/六晚 20:00 自动全网扫一遍上饶周边高铁圈的自然景区免票/打折/消费券，有**新发现**直接推送到你微信 / 飞书 / 邮箱。
- **方案 B（网页看板）**：手机和电脑都能打开的清爽看板（本地一键刷新 + GitHub Pages 免费公网托管），带**上饶高铁耗时**、**景交车/索道避坑提示**、**想去清单/已打卡记录**。

---

## 一、5 秒钟本地运行（电脑上看 & 一键刷新）

不需要安装任何 `pip` 依赖，只要电脑有 Python 3 即可：

```bash
# 1. 启动本地网页看板（内置一键采集刷新按钮）
python3 server.py
```

浏览器打开：`http://127.0.0.1:8787`  
点击右上角 **「🔄 立即采集最新优惠」** 即可实时抓取最新资讯。

如果只想在命令行跑一次采集和推送预览：

```bash
# 仅采集并更新看板数据（不推送）
python3 run.py --no-push

# 采集并在终端预览推送文案（不真正发消息）
python3 run.py --dry-run
```

---

## 二、零成本部署到云端（方案 A 自动推送 + 手机随时看看板）

利用 **GitHub 免费额度**，不需要买任何服务器，电脑关机也照样定时推给你：

1. 在 GitHub 新建一个仓库（公开或私有均可，想免费开 GitHub Pages 建议选 Public），把本项目代码推送上去。
2. **开启手机/电脑在线看板（GitHub Pages）**：
   - 打开仓库 `Settings` -> `Pages`
   - `Source` 选 `Deploy from a branch`
   - `Branch` 选 `main`，目录选 `/docs`，点 `Save`
   - 等 1 分钟即可拿到专属网址：`https://你的用户名.github.io/仓库名/`（可以存到手机浏览器书签或桌面）。
3. **配置微信推送（推荐 PushPlus，30 秒搞定且免费）**：
   - 微信关注并登录 [PushPlus 官网](https://www.pushplus.plus/) 获取你的 `Token`。
   - 打开 GitHub 仓库 `Settings` -> `Secrets and variables` -> `Actions` -> `New repository secret`：
     - 名称填 `PUSHPLUS_TOKEN`，值填你的 Token。
     - （可选）名称填 `DASHBOARD_URL`，值填你刚才的 GitHub Pages 网址。
     - （可选）如果你有 DeepSeek / 硅基流动 / 智谱等免费或廉价 API Key，填上 `LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`，过滤和总结会更精准；**不填也能用内置规则引擎稳定运行**。
4. **立即手动试跑一次**：
   - 打开仓库顶部 `Actions` -> 左侧选 `Shangrao Outdoor Deals Radar` -> 点右上角 `Run workflow`。
   - 之后每周二、四、六晚上 8 点会自动跑一次，只推送**新发现**的优惠，不刷屏。

---

## 三、如何自定义你的监控偏好？

直接编辑 [`config.json`](config.json)：
- `search_queries`：增减你想盯的景区或关键词（例如加上某个你心仪的山脉或省份）。
- `custom_rss_feeds`：如果你用 RSSHub 订阅了特定文旅局/公众号，直接把 RSS 地址填进数组里。
- `exclude_keywords`：拉黑你不想看到的类型（已默认过滤游乐园、演唱会、事故辟谣等）。
- `radar/geo_db.py`：维护了上饶出发的高铁耗时表和常见名山的徒步/索道避坑提示，随时可补充你踩过的坑。

---

## 四、运行离线单元测试

```bash
python3 -m unittest discover -s tests -v
```
