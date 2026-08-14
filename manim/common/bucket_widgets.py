"""桶容器公共件：桶排序的"容器桶"（区间标签 + 桶内空槽格）。

从计数排序 C02-06 的"桶"扩展：计数桶每桶一格记出现次数；桶排序的桶是
容器，桶内可容纳多个元素（同值域区间）。桶 = 区间标签（上）+ 3 个空槽格（下）。

状态语义：
  * 空槽格 —— 桶容量占位（低透明底 + 淡描边，不显示数字）。
  * 元素格 —— 进桶后的数字格（make_bucket_cell 产物）。
  * 已排好 —— 由调用方用 array_widgets.mark_sorted / color_cell 着色，本件不重复实现。

用法（配合 A 数组/排序骨架 + 顶层导入约定）：
    from bucket_widgets import make_bucket, make_bucket_cell, bucket_slot_center
    bkt = make_bucket("0-19")
    bkt.group.move_to(...)                    # 摆放整个桶
    cell = make_bucket_cell(42, scale=0.55)
    cell.move_to(array_position)              # 起始在数组格
    cell.animate.move_to(bucket_slot_center(bkt, slot_index))  # 飞入桶
"""
from dataclasses import dataclass

from manim import DOWN, LEFT, RIGHT, RoundedRectangle, Text, Transform, VGroup

from theme import CELL_FILL, CELL_STROKE, FONT, MUTED

BUCKET_MAX_ITEMS = 3

# 桶容器语义色（与计数排序 C02-06 的"桶"一致：青底青边，已在风格规范 §1 登记）
BUCKET_FILL = "#0f766e"
BUCKET_STROKE = "#5eead4"


@dataclass
class Bucket:
    """一个容器桶：区间标签 + 空槽格。slots[i] 是第 i 槽（VGroup: box+number）。"""

    group: VGroup
    label: Text
    slots: VGroup
    cell_scale: float


def make_bucket_cell(value=" ", scale=1.0, font_size=36):
    """桶内元素格。value 为显示的数字；" "（空格）表示空槽占位。"""
    box = RoundedRectangle(
        width=1.08,
        height=1.08,
        corner_radius=0.1,
        stroke_width=2.5,
        stroke_color=CELL_STROKE,
        fill_color=CELL_FILL,
        fill_opacity=1,
    )
    number = Text(str(value), font=FONT, weight="BOLD", font_size=font_size, color="#e2e8f0")
    number.move_to(box.get_center())
    return VGroup(box, number).scale(scale)


def update_bucket_cell(cell, value, font_size=36):
    """把桶内元素格的数字替换为 value（返回 Transform 动画对象）。"""
    number = Text(str(value), font=FONT, weight="BOLD", font_size=font_size, color="#e2e8f0")
    number.move_to(cell[0].get_center())
    return Transform(cell[1], number)


def make_bucket(label_text, cell_scale=0.55, item_buff=0.09, max_items=BUCKET_MAX_ITEMS):
    """创建容器桶：区间标签（上）+ 3 个空槽格（下，青色占位）。

    空槽格用青底青边（BUCKET_FILL / BUCKET_STROKE）区分"桶"语义，
    与计数排序 C02-06 的桶同色系；元素进桶后由调用方用 bucket_cells
    的实心格替换/覆盖。
    """
    label = Text(label_text, font=FONT, font_size=24, color=MUTED)
    slots = VGroup()
    for _ in range(max_items):
        slot = make_bucket_cell(" ", scale=cell_scale)
        slot[0].set_fill(BUCKET_FILL, opacity=0.40).set_stroke(BUCKET_STROKE, width=2, opacity=0.8)
        slots.add(slot)
    slots.arrange(RIGHT, buff=item_buff)
    # label 与槽带间距 0.42：给桶内插入排序的"上提取出"动画留足空间，
    # 元素上提 0.3 后顶部不与区间标签接触
    group = VGroup(label, slots).arrange(DOWN, aligned_edge=LEFT, buff=0.42)
    return Bucket(group=group, label=label, slots=slots, cell_scale=cell_scale)


def bucket_slot_center(bucket, index):
    """桶内第 index 槽的中心（slots 非空，几何可靠）。"""
    return bucket.slots[index].get_center()
