# Puffing Billy Ticket Monitor

一个本地运行的 Puffing Billy Railway 余票监测工具。它会按配置检查指定日期、指定成人票数量是否出现可订票信号，并通过 Gmail SMTP 或微信推送发送提醒。

默认配置用于监测：

- 人数：`2 * Adult`
- 日期：`2026-09-02`、`2026-09-03`、`2026-09-04`
- 频率：每 `15` 分钟

它只负责查询和通知，不会自动选票、下单、付款或提交购买。

## 功能

- 查询 Puffing Billy 订票页的目标日期可用状态
- 出现“从无票变为有票”的目标日期时立即发送通知
- 支持 Gmail 邮件通知，多个收件人用英文逗号分隔
- 保留 ServerChan / PushPlus 微信推送作为备用
- 提供本地可视化面板查看最近状态、历史记录和日志
- 提供 macOS launchd 后台运行脚本
- 提供 caffeinate 保持唤醒运行脚本

## 环境要求

- Node.js 18 或更新版本
- macOS 后台任务功能可选，仅在使用 `scripts/install-*.zsh` 时需要
- Gmail 通知需要 Google 账号开启 2-Step Verification，并创建 App Password

## 安装

```bash
git clone <your-repo-url>
cd puffing-billy-ticket-monitor
cp .env.example .env
```

编辑 `.env`，填入自己的配置。

Gmail 示例：

```env
PBR_EMAIL_HOST=smtp.gmail.com
PBR_EMAIL_PORT=465
PBR_EMAIL_USER=your-gmail-address@gmail.com
PBR_EMAIL_PASS=your-google-app-password
PBR_EMAIL_TO=first@example.com,second@example.com
```

微信推送备用配置：

```env
PBR_SERVERCHAN_SENDKEY=
PBR_PUSHPLUS_TOKEN=
```

`.env` 包含邮箱、密码、推送 token 等个人敏感信息，已经被 `.gitignore` 忽略，不要提交到 GitHub。

## 使用

运行一次检查：

```bash
npm run check
```

持续每 15 分钟检查：

```bash
npm run monitor
```

打开本地面板：

```bash
npm run open-dashboard
```

面板默认地址：

```text
http://127.0.0.1:4177
```

如果端口冲突，可以在 `.env` 里设置：

```env
PBR_DASHBOARD_PORT=4178
```

## macOS 后台运行

安装每 15 分钟运行一次的后台监测：

```bash
zsh scripts/install-launchd-monitor.zsh
```

停止并移除后台监测：

```bash
zsh scripts/uninstall-launchd-monitor.zsh
```

安装面板开机自启：

```bash
zsh scripts/install-dashboard-launchd.zsh
```

停止面板：

```bash
zsh scripts/stop-dashboard.zsh
```

停止并移除面板开机自启：

```bash
zsh scripts/uninstall-dashboard-launchd.zsh
```

如果本机有多个 Node.js，可以指定路径：

```bash
PBR_NODE_PATH=/path/to/node zsh scripts/install-launchd-monitor.zsh
```

## 保持电脑唤醒

如果希望电脑尽量保持唤醒并持续监测：

```bash
zsh scripts/install-awake-monitor.zsh
```

停止保持唤醒监测：

```bash
zsh scripts/uninstall-awake-monitor.zsh
```

注意：本机脚本无法在 Mac 真正睡眠期间运行。MacBook 合盖后通常会进入睡眠；更稳妥的方式是接电源并保持机器唤醒，或部署到始终在线的服务器。

## 运行数据

运行状态、日志和浏览器缓存会写入 `work/`。这个目录已经被 `.gitignore` 忽略，不会提交到仓库。

## 分享前检查

发布到 GitHub 前建议确认：

```bash
git status --short --ignored
git diff --cached --name-only
```

不应出现 `.env`、`work/`、真实邮箱密码、推送 token 或个人运行日志。
