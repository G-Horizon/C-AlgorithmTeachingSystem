"""多维表格（Bitable）同步模块：生产任务表 / 题库表 / 学习记录表。

所有写操作应通过 writer.enqueue() 串行投递（飞书同一表不支持并发写）。
未配置 / 无权限时静默降级：返回 {ok: False}，绝不阻塞主流程、绝不抛到上层。
"""
from __future__ import annotations

import secrets
import time

from .client import client, _env_local_value, write_env_local

# ---------- 生产任务表字段定义（对齐现有 agent runs.json 数据） ----------
TASK_STATUS_OPTIONS = ["待生产", "追问中", "生成中", "渲染中", "待审", "完成"]
TASK_MODE_OPTIONS = ["教研提需", "习题求解", "视频生成"]

TASK_FIELDS = [
    {"field_name": "任务标题", "type": 1},  # 多行文本
    {"field_name": "模式", "type": 3, "property": {"options": [{"name": m} for m in TASK_MODE_OPTIONS]}},
    {"field_name": "状态", "type": 3, "property": {"options": [{"name": s} for s in TASK_STATUS_OPTIONS]}},
    {"field_name": "hex_id", "type": 1},
    {"field_name": "场景名", "type": 1},
    {"field_name": "产物链接", "type": 15},  # 超链接
    {"field_name": "负责人", "type": 1},  # 用文本存 username（避免人员字段 contact 权限）
    {"field_name": "创建时间", "type": 5},  # 日期
    {"field_name": "备注", "type": 1},
]

MODE_LABELS = {"elicit": "教研提需", "solve": "习题求解", "video": "视频生成"}


def mode_label(mode: str) -> str:
    return MODE_LABELS.get(mode, mode)


def _app_token() -> str:
    return _env_local_value("FEISHU_BITABLE_APP_TOKEN")


def _task_table_id() -> str:
    return _env_local_value("FEISHU_BITABLE_TASK_TABLE_ID")


def _field_text(v) -> str:
    """宽松提取字段值文本（单选/人员/URL 可能是 dict 或 list）。"""
    if isinstance(v, list):
        v = v[0] if v else ""
    if isinstance(v, dict):
        return str(v.get("text", v.get("name", v.get("link", ""))))
    return str(v) if v is not None else ""


def _field_link(v) -> str:
    if isinstance(v, dict):
        return str(v.get("link", v.get("text", "")))
    if isinstance(v, list):
        return _field_link(v[0]) if v else ""
    return str(v) if v else ""


# ---------- 生产任务表 ----------

# 建表失败缓存：权限不足/网络错误时 5 分钟内不再重复尝试建 Base（避免每次写都撞墙）
_boot_failed = {"flag": False, "ts": 0.0}


def ensure_task_table(force: bool = False) -> tuple[str, str] | None:
    """确保生产任务表存在并返回 (app_token, table_id)。

    - 已在 .env.local 配置 → 直接返回；
    - 未配置 → 用 API 自动创建 Base「算法教学-生产任务」+ 建字段，并把 app_token/table_id 写回 .env.local。
    创建 Base 需 base:app:create 权限，写记录需 bitable:app。
    """
    global _boot_failed
    if not client.enabled:
        return None
    if _boot_failed["flag"] and time.time() - _boot_failed["ts"] < 300:
        return None
    app_token, table_id = _app_token(), _task_table_id()
    if app_token and table_id and not force:
        return app_token, table_id
    try:
        resp = client.request("POST", "/open-apis/bitable/v1/apps", json={"name": "算法教学-生产任务"})
        data = resp.get("data") or {}
        app_token = data.get("app_token", "")
        table_id = data.get("default_table_id", "")
        if not app_token or not table_id:
            _boot_failed = {"flag": True, "ts": time.time()}
            return None
        _ensure_task_fields(app_token, table_id)
        write_env_local("FEISHU_BITABLE_APP_TOKEN", app_token)
        write_env_local("FEISHU_BITABLE_TASK_TABLE_ID", table_id)
        return app_token, table_id
    except Exception:
        _boot_failed = {"flag": True, "ts": time.time()}
        return None


def _ensure_task_fields(app_token: str, table_id: str) -> None:
    resp = client.request("GET", f"/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/fields")
    existing = {f.get("field_name") for f in (resp.get("data") or {}).get("items", [])}
    for f in TASK_FIELDS:
        if f["field_name"] in existing:
            continue
        try:
            client.request(
                "POST", f"/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/fields",
                json={"field_name": f["field_name"], "type": f["type"], "property": f.get("property")},
            )
        except Exception:
            continue  # 单字段失败不阻断（可能是权限/字段类型差异）


def _search_by_hex(app_token: str, table_id: str, hex_id: str) -> str | None:
    resp = client.request(
        "POST", f"/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records/search",
        json={"filter": {"conjunction": "and", "conditions": [
            {"field_name": "hex_id", "operator": "is", "value": [hex_id]}
        ]}},
    )
    items = (resp.get("data") or {}).get("items", [])
    return items[0].get("record_id") if items else None


def sync_task(hex_id: str, mode: str, title: str, stage: str, username: str,
              scene_name: str | None = None, output_url: str | None = None,
              remark: str | None = None) -> dict:
    """生产任务表 upsert 一条记录（hex_id 为唯一键）。由 writer 串行队列调用。"""
    if not client.enabled:
        return {"ok": False, "reason": "not_enabled"}
    r = ensure_task_table()
    if not r:
        return {"ok": False, "reason": "no_table"}
    app_token, table_id = r
    record_id = _search_by_hex(app_token, table_id, hex_id)
    fields = {
        "任务标题": title,
        "模式": mode_label(mode),
        "状态": stage if stage in TASK_STATUS_OPTIONS else "生成中",
        "hex_id": hex_id,
        "负责人": username,
    }
    if scene_name:
        fields["场景名"] = scene_name
    if output_url:
        fields["产物链接"] = {"link": output_url, "text": output_url}
    if remark:
        fields["备注"] = remark
    if record_id:
        client.request(
            "PUT", f"/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records/{record_id}",
            json={"fields": fields},
        )
    else:
        client.request(
            "POST", f"/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records",
            json={"fields": fields},
        )
    return {"ok": True, "record_id": record_id}


def add_requirement(title: str, mode: str, detail: str, username: str,
                    hex_id: str | None = None) -> dict:
    """妙搭教研提需（IP-04）：写一条「待生产」生产任务。

    - hex_id 为空时自动生成：毫秒时间戳 hex + 随机 4 字节 hex；用 _search_by_hex 查重，
      与已有记录冲突则重新生成（最多 5 次）。
    - hex_id 已存在（同一需求重复提交）→ 走 sync_task 的 upsert（PUT 更新回「待生产」）。
    - 未配置飞书 / 表不存在时返回 {"ok": False, "reason": ...}，不抛错、不阻塞。
    """
    if not client.enabled:
        return {"ok": False, "reason": "not_enabled"}
    r = ensure_task_table()
    if not r:
        return {"ok": False, "reason": "no_table"}
    app_token, table_id = r
    if not hex_id:
        for _ in range(5):
            candidate = f"{int(time.time() * 1000):08x}" + secrets.token_hex(4)
            if not _search_by_hex(app_token, table_id, candidate):
                hex_id = candidate
                break
        else:
            return {"ok": False, "reason": "hex_conflict"}
    result = sync_task(hex_id, mode, title, "待生产", username, remark=detail)
    if result.get("ok"):
        result["hex_id"] = hex_id
    return result


def list_tasks(limit: int = 100) -> dict:
    """读取生产任务表记录（供 /generate 看板）。未配置时空回落。"""
    if not client.enabled:
        return {"enabled": False, "tasks": []}
    r = ensure_task_table()
    if not r:
        return {"enabled": True, "tasks": []}
    app_token, table_id = r
    resp = client.request(
        "GET", f"/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records",
        params={"page_size": limit},
    )
    tasks = []
    for it in (resp.get("data") or {}).get("items", []):
        f = it.get("fields", {})
        tasks.append({
            "record_id": it.get("record_id"),
            "hex_id": _field_text(f.get("hex_id")),
            "title": _field_text(f.get("任务标题")),
            "mode": _field_text(f.get("模式")),
            "status": _field_text(f.get("状态")),
            "owner": _field_text(f.get("负责人")),
            "url": _field_link(f.get("产物链接")),
            "remark": _field_text(f.get("备注")),
        })
    return {"enabled": True, "tasks": tasks}


def apply_external_change(record: dict) -> dict:
    """反向同步：飞书表格记录变更 → 本地。由事件订阅（lark-oapi 长连接）调用。

    目前最小实现：仅回读 hex_id 与状态，交由 agent 层更新 runs.json。
    """
    hex_id = _field_text(record.get("hex_id"))
    status = _field_text(record.get("状态"))
    if not hex_id:
        return {"ok": False, "reason": "no_hex_id"}
    return {"ok": True, "hex_id": hex_id, "status": status}


# ---------- 通用表操作（题库/学习记录复用） ----------

def _find_or_create_table(app_token: str, table_name: str, fields: list[dict]) -> str | None:
    """在 Base 里找指定表名的 table_id；没有则创建。"""
    resp = client.request("GET", f"/open-apis/bitable/v1/apps/{app_token}/tables", params={"page_size": 100})
    for t in (resp.get("data") or {}).get("items", []):
        if t.get("name") == table_name:
            return t.get("table_id")
    resp = client.request(
        "POST", f"/open-apis/bitable/v1/apps/{app_token}/tables",
        json={"table": {"name": table_name, "fields": fields}},
    )
    return (resp.get("data") or {}).get("table_id")


def batch_create_records(app_token: str, table_id: str, records: list[dict], batch_size: int = 500) -> dict:
    """批量写入记录（≤500 条/批，规避 1000 上限）。records: [{"fields": {...}}]"""
    total = 0
    for i in range(0, len(records), batch_size):
        chunk = records[i:i + batch_size]
        resp = client.request(
            "POST", f"/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records/batch_create",
            json={"records": chunk},
        )
        if resp.get("code") == 0:
            total += len((resp.get("data") or {}).get("records", []))
    return {"ok": total > 0, "created": total}


# ---------- 融合面② 题库表 ----------

PROBLEM_FIELDS = [
    {"field_name": "题目ID", "type": 1},
    {"field_name": "标题", "type": 1},
    {"field_name": "难度", "type": 3, "property": {"options": [{"name": d} for d in ["入门", "基础", "进阶"]]}},
    {"field_name": "标签", "type": 1},
    {"field_name": "题干", "type": 1},
    {"field_name": "输入格式", "type": 1},
    {"field_name": "输出格式", "type": 1},
    {"field_name": "数据范围", "type": 1},
    {"field_name": "样例输入", "type": 1},
    {"field_name": "样例输出", "type": 1},
]


def export_problems(problems: list[dict]) -> dict:
    """把题库批量写入飞书「题库」表（复用生产任务 Base）。problems 为题目 dict 列表。"""
    if not client.enabled:
        return {"ok": False, "reason": "not_enabled"}
    base = ensure_task_table()
    if not base:
        return {"ok": False, "reason": "no_base"}
    app_token, _ = base
    table_id = _find_or_create_table(app_token, "题库", PROBLEM_FIELDS)
    if not table_id:
        return {"ok": False, "reason": "no_table"}
    records = []
    for p in problems:
        samples = p.get("samples") or []
        records.append({"fields": {
            "题目ID": p.get("id", ""),
            "标题": p.get("title", ""),
            "难度": p.get("difficulty", ""),
            "标签": ", ".join(p.get("tags", [])),
            "题干": p.get("statement", ""),
            "输入格式": p.get("input_format", ""),
            "输出格式": p.get("output_format", ""),
            "数据范围": p.get("constraints", ""),
            "样例输入": samples[0].get("input", "") if samples else "",
            "样例输出": samples[0].get("output", "") if samples else "",
        }})
    return batch_create_records(app_token, table_id, records)


# ---------- 融合面③ 学习记录表 ----------

LEARNING_FIELDS = [
    {"field_name": "学生", "type": 1},
    {"field_name": "题目ID", "type": 1},
    {"field_name": "题目", "type": 1},
    {"field_name": "结果", "type": 3, "property": {"options": [{"name": s} for s in ["Accepted", "Wrong Answer", "其他"]]}},
    {"field_name": "用时ms", "type": 2},  # 数字
    {"field_name": "提交时间", "type": 5},
]


def append_learning_records(records: list[dict]) -> dict:
    """把学习记录写入「学习记录」表（同一 Base）。records: [{"student","problem_id","problem","result","run_time_ms","submitted_at"}]"""
    if not client.enabled:
        return {"ok": False, "reason": "not_enabled"}
    base = ensure_task_table()
    if not base:
        return {"ok": False, "reason": "no_base"}
    app_token, _ = base
    table_id = _find_or_create_table(app_token, "学习记录", LEARNING_FIELDS)
    if not table_id:
        return {"ok": False, "reason": "no_table"}
    payload = []
    for r in records:
        fields = {
            "学生": r.get("student", ""),
            "题目ID": r.get("problem_id", ""),
            "题目": r.get("problem", ""),
            "结果": r.get("result", "其他"),
        }
        if r.get("run_time_ms") is not None:
            fields["用时ms"] = int(r["run_time_ms"])
        if r.get("submitted_at"):
            fields["提交时间"] = int(time.time() * 1000)  # 简化：写入时刻
        payload.append({"fields": fields})
    return batch_create_records(app_token, table_id, payload)
