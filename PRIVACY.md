# 隐私与权限 · Privacy

## 本地保存

ClipDeck 在浏览器 IndexedDB 中保存你导入的视频、封面、缩略图、文案、计划时间、状态和链接。隐藏示例的偏好存放在 localStorage。数据不另外加密。请使用受信任的浏览器配置，避免在共享电脑上导入私人素材。导出文件和剪贴板中的文本由你自行管理。

删除作品会在一次事务内删除该记录和关联素材，不会删除电脑上的原片、下载文件或第三方网站内容。备份后，可在浏览器设置中清理本地站点数据或移除扩展。

## 什么时候会离开设备

- 没有分析服务、广告、远程代码或云端素材库。普通编辑、预览和导出不需要访问第三方服务器。
- 打开创作中心或作品链接会让浏览器访问对应网站。登录、上传、草稿暂存和发布均受该网站规则约束。
- 点击扩展的发送按钮并确认后，视频文件（含文件名、类型、大小和修改时间）、标题和简介会尝试写入投稿页。网站可能立即开始上传并保存草稿。封面和标签留给你手动处理。ClipDeck 不读取账号密码或 Cookie，不模拟点击发布。
- 扩展需要 `scripting` 在你选择的投稿页执行填表代码。四个可选站点权限分别为 `member.bilibili.com`、`creator.douyin.com`、`creator.xiaohongshu.com` 和 `cp.kuaishou.com`。按需申请单个域名，授权可能保留，可在浏览器扩展详情中撤销。拒绝权限仍可本地编辑和导出。

## English

Files, thumbnails, copy, plans, status and links stay in IndexedDB. A localStorage flag remembers whether examples are hidden. Storage is not separately encrypted. Deleting a record removes its local copies only. Back up your originals before clearing site data or uninstalling.

Editing, preview and export require no external service. Opening links visits third-party websites. After you explicitly confirm a handoff, the selected site can receive the video file and its metadata, title and description. Upload and server-side draft creation may begin immediately. Cover and tags require manual handling. ClipDeck does not collect credentials, read cookies, track usage or click publish.

The extension uses scripting and optional host access to the four creator domains listed above. You can revoke each permission in your browser and continue using local features.
