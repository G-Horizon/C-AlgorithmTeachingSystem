"""镜头标题、底部状态条、已排序区域标签等“阶段标注”公共件。

从冒泡 / 选择排序的逐轮阶段标注提炼。这些对象承担“让学生知道现在处于
哪个阶段、当前结论是什么”的职责，所有场景共用同一套位置与配色，
避免每支视频的手势都不一样。

用法（配合骨架模板）：
    from stage_bars import make_stage_title, make_bottom_status, make_sorted_label
    stage_title = make_stage_title("第 1 轮")
    status = make_bottom_status("从左到右扫描：比较相邻元素")
    label = make_sorted_label(sorted_region)
"""
from manim import DOWN, LEFT, Text, UP, WHITE, VGroup

from theme import FONT, MUTED


def make_stage_title(text, color="#bae6fd", font_size=30):
    """左侧镜头标题（“第 N 轮” / “第一阶段”），固定到左上角。"""
    label = Text(text, font=FONT, font_size=font_size, color=color)
    label.to_edge(LEFT, buff=0.7).to_edge(UP, buff=1.1)
    return label


def make_bottom_status(text, font_size=28, color=WHITE):
    """底部状态总结，固定到画面底部安全距离。"""
    label = Text(text, font=FONT, font_size=font_size, color=color)
    label.to_edge(DOWN, buff=0.38)
    return label


def make_sorted_label(sorted_region, text="已排序区域", font_size=24, color="#86efac"):
    """已排序 / 已确定区域上方的标签，随区域扩展移动。"""
    label = Text(text, font=FONT, font_size=font_size, color=color)
    label.next_to(sorted_region, UP, buff=0.18)
    return label


def make_status_note(text, font_size=28, color=MUTED):
    """顶部一次性说明（如“初始数组”），用于数据出现前。"""
    return Text(text, font=FONT, font_size=font_size, color=color)
