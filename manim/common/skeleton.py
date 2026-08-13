"""骨架注册表与选择决策。

生产时（skeleton-match 步）按视频设计文档的“呈现层设计”段，用
`select_skeleton()` 选骨架。骨架库位于 `manim/scenes/skeletons/`。

- 拿不准时返回 2~3 个候选 kind，由调用方对照设计文档再定。
- 都不匹配时返回 `match=None`，表示“需新增骨架”，不允许强行套版。
- 规范是可替换的知识库：与骨架冲突时先改本文件 / 骨架库，不在单场景里凑合。
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SkeletonSpec:
    """一类骨架的元数据。kind 与骨架文件名一一对应。"""

    kind: str
    path: str
    primary_object: str
    state_colors: str
    code_shape: str
    coverage: str
    status: str


SKELETONS: dict[str, SkeletonSpec] = {
    "array_sort": SkeletonSpec(
        kind="array_sort",
        path="manim/scenes/skeletons/array_sort_skeleton.py",
        primary_object="数组格 + 下标 + 指针",
        state_colors="比较黄 / 交换橙 / 完成绿",
        code_shape="双重循环 / 逐位运算",
        coverage="排序全章、高精度加减乘除",
        status="完整",
    ),
    "table_dp": SkeletonSpec(
        kind="table_dp",
        path="manim/scenes/skeletons/table_dp_skeleton.py",
        primary_object="表格格 + 来源箭头 + 状态值",
        state_colors="已知绿 / 当前青 / 来源双色",
        code_shape="转移方程 / 初始化 + 递推",
        coverage="爬楼梯、杨辉三角、走方格、背包、LIS/LCS",
        status="完整",
    ),
    "tree_recursion": SkeletonSpec(
        kind="tree_recursion",
        path="manim/scenes/skeletons/tree_recursion_skeleton.py",
        primary_object="树节点 + 边 + 调用栈帧",
        state_colors="展开绿 / 当前青 / 重复计算同色",
        code_shape="递归函数",
        coverage="递归全章、分治、递归树",
        status="接口 + 示例（待真实课时提炼完整版）",
    ),
    "grid_search": SkeletonSpec(
        kind="grid_search",
        path="manim/scenes/skeletons/grid_search_skeleton.py",
        primary_object="网格格 + 方向箭头 + 队列",
        state_colors="已访问灰 / 当前蓝 / 路径绿",
        code_shape="DFS / BFS 模板",
        coverage="迷宫、走方格、BFS 层序",
        status="接口 + 示例（待真实课时提炼完整版）",
    ),
}

# 主对象关键词 → 骨架 kind（按优先级）
_KEYWORD_MAP: list[tuple[tuple[str, ...], str]] = [
    (("数组", "数列", "高精度", "数字串", "排序", "冒泡", "选择", "插入", "计数", "归并", "快速"), "array_sort"),
    (("表格", "二维表", "状态格", "递推", "填表", "dp", "背包", "lis", "lcs", "杨辉", "数塔"), "table_dp"),
    (("树", "递归树", "调用栈", "栈帧", "递归", "分治", "二分"), "tree_recursion"),
    (("网格", "迷宫", "搜索", "bfs", "dfs", "路径", "棋盘"), "grid_search"),
]


def select_skeleton(primary_object: str, candidates: list[str] | None = None) -> dict:
    """按主对象形态选择骨架。

    参数
    ----
    primary_object : str
        视频设计文档“呈现层设计”段的主对象形态描述。
    candidates : list[str] | None
        可选。调用方给定的 2~3 个候选 kind；None 时按关键词自动匹配。

    返回
    ----
    命中：`{"match": SkeletonSpec, "reason": str}`
    多候选：`{"candidates": [SkeletonSpec, ...], "reason": str}`
    无匹配：`{"match": None, "need_new": True, "reason": str}`
    """
    lowered = primary_object.lower()

    if candidates is not None:
        found = [SKELETONS[c] for c in candidates if c in SKELETONS]
        return {
            "candidates": found,
            "reason": f"调用方给定候选 {candidates}；对照设计文档的指针/状态色/代码形态再定。",
        }

    matches: list[str] = []
    for keywords, kind in _KEYWORD_MAP:
        if any(keyword in lowered for keyword in keywords):
            if kind not in matches:
                matches.append(kind)
        if len(matches) >= 3:
            break

    if not matches:
        return {
            "match": None,
            "need_new": True,
            "reason": f"主对象形态「{primary_object}」未命中任何骨架；需新增骨架，不强行套版。",
        }
    if len(matches) == 1:
        spec = SKELETONS[matches[0]]
        return {"match": spec, "reason": f"主对象形态「{primary_object}」匹配骨架 {spec.kind}。"}
    specs = [SKELETONS[k] for k in matches]
    return {
        "candidates": specs,
        "reason": f"主对象形态「{primary_object}」命中 {len(matches)} 个候选骨架，请对照设计文档再定。",
    }
