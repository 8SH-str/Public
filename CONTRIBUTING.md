# 参与开发 · Contributing

请以 `clipdeck` 分支为基础，提交合并请求时也选择 `clipdeck` 作为目标。其他分支是独立项目。不要提交用户素材、登录状态、真实账号、带令牌的链接或浏览器配置文件。

Base changes and pull requests on the **clipdeck** branch. Do not attach private media, cookies, account details, browser profiles or token-bearing URLs. Reproduce issues with synthetic files and mock forms.

## 项目结构

| 文件 | 用途 |
| --- | --- |
| index.html · app.css · app.js | 视频库、编辑器、日历和台账 |
| model.js | 标签、文案同步、筛选和链接校验 |
| library.js | IndexedDB 事务、版本冲突保护、预览解码 |
| transfer.js · manifest.json · background.js | 按需站点权限、分块交接、工具栏入口 |
| pack.js | UTF-8 ZIP32 与 CSV 导出 |
| tools/scenes.html · tools/scenes.js | Canvas 绘制与录制三段原创无声样片 |
| tools/standalone.cjs | 内联资源，生成单文件网页版 |

## Tests

Use Node.js 22+ for the dependency-free suite. Open `tests/library.html` directly in Chromium for the IndexedDB and codec checks. The page uses a generated video and removes its temporary record.

```sh
node --test tests/*.test.cjs
node tools/standalone.cjs
```

The optional workflow test runs on a loopback server with a fresh browser profile. It blocks external requests. Install Playwright Core locally for this test only, then specify the path to a compatible Chromium executable. Example for Windows PowerShell:

```powershell
npm.cmd install --no-save --package-lock=false playwright-core@1.57.0
$env:CHROME_PATH = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
node tests/workflow.cjs
```

Verify a video import, cover change, independent platform fields, reload, ZIP contents, calendar entry, ledger CSV and deletion. For a new adapter include tests for denied access, unexpected paths, multiple candidate tabs, existing drafts and interrupted transfers. Keep the final publish action manual. Never send test clips to a live account.

## 示例生成

在 Chromium 中打开 `tools/scenes.html`，点击场景按钮，录制完成后保存 JPG 与 WebM。若浏览器限制多个下载，请允许本地测试页面下载这两个文件。生成器使用 MediaRecorder，实际帧率依设备而定。仓库样片经容器重封装写入时长，无音轨。测试与开发不需要重新生成样片。

报告问题时请说明操作系统、浏览器版本、版本号、期望与实际结果、可复现步骤。对投稿页问题，请提供已脱敏的控件类型及页面路径。
