# Kling · Activepieces

<img src="https://cdn.acedata.cloud/qpbbbb.jpg" alt="Kling" width="72">

使用你自己的 Ace Data Cloud 账号创建Kling任务，并用同一任务 ID 查询结果。

## 安装

在允许安装自定义 Piece 的自托管 Activepieces 实例中，打开 **Platform Admin → Catalogue → Pieces → Install Piece → NPM Registry**，输入 `@acedatacloud/piece-kling` 和已发布版本（本次目标为 `0.1.2`）。在流程中搜索 **Kling**。

在 [Ace Data Cloud 应用管理](https://platform.acedata.cloud/console/applications?utm_source=activepieces&utm_medium=referral&utm_campaign=evergreen) 登录。若**通用应用**卡片尚无 Key，先选择**创建 API Key**；然后点击卡片上 **API KEY** 旁的复制按钮，将密钥粘贴到 Piece 的连接设置中。通用应用余额不足时，点击该卡片上的**充值**。

## 使用

导入 `examples/kling-quickstart.json` 得到手动触发、创建任务和按 ID 查询三个步骤。初始连接为空，运行前须选择自己的连接。创建动作按[当前价格](https://platform.acedata.cloud/models?utm_source=activepieces&utm_medium=referral&utm_campaign=evergreen)计费，返回 `task_id`。任务仍在处理时，可稍后仅重新运行查询步骤。成功后使用 `media_urls` 获取媒体。

待完成的预览不会出现在 `result` 或 `media_urls`；已结束但没有最终媒体 URL 的任务会报告失败，请检查原任务和 trace。
