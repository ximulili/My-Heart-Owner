# 迁移与恢复

旧站 localForage 实例 Heart，历史键 heart_messages。当前导出标识 _type 为 heart-full，version 为 1。名称虽有 full，文件没有 messages。不得报告聊天已迁移。

## 实际样本验收

|字段|数量与规则|
|---|---|
|cards|1016 条，1014 启用，2 停用。保留 id、groupId、text、disabled 和顺序|
|groups|20 组含空组，保留 id、name、color、disabled|
|stickersMine / stickersOther|5 / 52，双方分开|
|emojiCustom / pokeActions|0 / 17|
|statusPool / mottoPool|23 / 3|
|meStatus|保留 mood、weather、doing|

识别版本，校验字段、重复 ID、引用和媒体。预览计数与冲突，确认后事务写入新库 HeartV2。相同文件二次导入不得新增重复记录。冲突不自动覆盖。失败回滚，保留原文件。导出新版完整备份后，在空测试库恢复并核对文字、状态、数量、顺序和媒体可读性。

## 消息另行迁移

在旧站原浏览器同源环境单独提供只读导出工具，先验证能读取既有记录。站点源码不含浏览器本地历史。媒体拆为独立资源，消息按 ID 保存引用、时间、顺序、发送者、已读、引用及文本快照。按时间与顺序分页，每页 50 条。保留旧站直到逐项验收通过。
