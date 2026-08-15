"""飞书开放平台集成层：client（token/请求）、bitable（多维表格）、writer（串行写队列）。

对外入口：
- feishu.client.client          —— 统一 API 客户端（token 缓存 + 重试）
- feishu.bitable.sync_task      —— 生产任务表 upsert（融合面①）
- feishu.bitable.export_problems—— 题库导出（融合面②）
- feishu.bitable.append_learning_records —— 学习记录写入（融合面③）
- feishu.writer.enqueue         —— 串行写队列（所有写操作经它投递）
"""
