"""把代码里的题库导出到飞书多维表格「题库」表（融合面② IP-03）。

用法（项目根目录）：
    python scripts/export_problems_to_bitable.py
    # 需先开通飞书 bitable:app + base:app:create 权限并发布版本
    # 首次运行会自动创建 Base「算法教学-生产任务」并在其中建「题库」表
"""
from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "backend"))


def main() -> None:
    from app.content.problems import PROBLEMS
    from app.feishu import bitable
    from app.feishu.client import client

    if not client.enabled:
        print("[失败] 飞书未配置（.env.local 缺 FEISHU_APP_ID/FEISHU_APP_SECRET）")
        return

    problems = [
        {
            "id": p.id,
            "title": p.title,
            "difficulty": p.difficulty,
            "tags": list(p.tags),
            "statement": p.statement,
            "input_format": p.input_format,
            "output_format": p.output_format,
            "constraints": p.constraints,
            "samples": [{"input": s.input, "output": s.output} for s in p.samples],
        }
        for p in PROBLEMS.values()
    ]
    print(f"共 {len(problems)} 题，开始导出…")
    result = bitable.export_problems(problems)
    if result.get("ok"):
        print(f"[成功] 已写入 {result.get('created', 0)} 题到飞书题库表")
    else:
        print(f"[未完成] {result}")
        print("提示：若提示权限不足，请到开发者后台开通 bitable:app + base:app:create 并发布版本。")


if __name__ == "__main__":
    main()
