"""堆排序可视化（C02-14）。

主对象：树形排布的数组格（完全二叉树视图），每格下方保留下标，
父-子以半透明连线标注。套 A 类数组排序骨架的节奏（比较→交换→
标记已排序→代码映射），叠加"数组 = 完全二叉树"的树形辅助视图。

镜头：开场 → 闪回选择排序 → 数据建模（横排变树形）→ 建堆（自底向上
向下调整）→ 排序取根（交换 + 缩堆 + 重调）→ 完成 → 代码映射 → 易错。
"""
from pathlib import Path
import sys

import numpy as np

from manim import *

COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from array_widgets import (  # noqa: E402
    color_cell,
    make_array_cell,
    make_indices,
    make_pointer,
    mark_sorted,
    place_pointer,
    pointer_position,
    reset_cell,
)
from theme import (  # noqa: E402
    BACKGROUND,
    COMPARE_FILL,
    FONT,
    LARGEST_FILL,
    LARGEST_STROKE,
    MUTED,
    POINTER_BLUE,
    POINTER_PINK,
    SWAP_FILL,
)
from scene_shell import (  # noqa: E402
    EXPLANATION_Y,
    fade_out_many,
    make_final_caption,
    show_intro,
    shrink_title_to_top,
)
from stage_bars import (  # noqa: E402
    make_bottom_status,
    make_status_note,
    make_stage_title,
)
from code_panel import show_code_panel  # noqa: E402

# ---------------------------------------------------------------------------
# 树形几何：7 节点满 3 层完全二叉树的格心坐标
# ---------------------------------------------------------------------------
_LEAF_DX = 1.35
_LEVEL_Y = {0: 0.9, 1: -0.1, 2: -0.1, 3: -1.1, 4: -1.1, 5: -1.1, 6: -1.1}
# 完全二叉树的父-子下标对：0→1,2；1→3,4；2→5,6
_CHILD_PAIRS = [(0, 1), (0, 2), (1, 3), (1, 4), (2, 5), (2, 6)]
# 较大孩子候选格色（区别于比较黄 / 交换橙，登记于 theme 与风格规范）
# 树形布局下指针离格心的垂直距离（比下标 0.86 更低，独立层级）
POINTER_DROP = 1.45


def heap_tree_positions():
    """返回 7 个下标的树形格心坐标（根在上、叶子在下）。"""
    leaf_x = [-1.5 * _LEAF_DX, -0.5 * _LEAF_DX, 0.5 * _LEAF_DX, 1.5 * _LEAF_DX]
    parent_x = [-_LEAF_DX, _LEAF_DX]
    xs = [0.0, parent_x[0], parent_x[1], leaf_x[0], leaf_x[1], leaf_x[2], leaf_x[3]]
    return [np.array([xs[i], _LEVEL_Y[i], 0.0]) for i in range(7)]


def make_heap_edges(tree_positions):
    """父-子连线，画在格子之间的背景层，半透明灰不参与动态高亮。"""
    edges = VGroup()
    for p, c in _CHILD_PAIRS:
        parent_bottom = tree_positions[p] + DOWN * 0.5
        child_top = tree_positions[c] + UP * 0.5
        edge = Line(parent_bottom, child_top, stroke_width=3, color="#475569", stroke_opacity=0.7)
        edge.set_z_index(-5)
        edges.add(edge)
    return edges


def explain(text, size=30, color=WHITE):
    """解释文案对象，固定落在主对象上方的文案带。"""
    obj = Text(text, font=FONT, font_size=size, color=color)
    obj.move_to(EXPLANATION_Y)
    return obj


class HeapSortVisualization(Scene):
    """堆排序：先把数组看成堆，堆顶最大，取根后重新调整。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        # ---------- 开场 ----------
        title, subtitle = show_intro(
            self,
            "堆排序 Heap Sort",
            "把数组看成堆，堆顶就是最大值",
        )
        shrink_title_to_top(self, VGroup(title, subtitle))
        title_group = VGroup(title, subtitle)

        # ---------- 闪回选择排序 ----------
        self.show_selection_flashback()

        # ---------- 数据建模 ----------
        # 一句话规则已传达，淡出副标题避免与左上镜头标题/主标题抢空间
        self.play(FadeOut(subtitle), run_time=0.4)

        values = [4, 10, 3, 5, 1, 8, 6]
        cells = [make_array_cell(v) for v in values]
        array_group = VGroup(*cells).arrange(RIGHT, buff=0.22).move_to(ORIGIN)
        slot_positions = [c.get_center() for c in cells]
        caption = make_status_note("初始数组")
        caption.next_to(array_group, UP, buff=0.45)
        indices = make_indices(slot_positions)
        self.play(
            FadeIn(caption, shift=DOWN * 0.2),
            LaggedStart(*[FadeIn(cell, shift=UP * 0.25) for cell in cells], lag_ratio=0.12),
            FadeIn(indices),
            run_time=1.2,
        )
        self.wait(0.5)

        # caption 先移到左上成为镜头标题，再变形为树形（避免 caption 压住根格）
        stage_title = make_stage_title("数据建模：数组 = 完全二叉树")
        self.play(Transform(caption, stage_title), run_time=0.45)

        tree_positions = heap_tree_positions()
        self.play(
            *[cells[i].animate.move_to(tree_positions[i]) for i in range(7)],
            *[indices[i].animate.move_to(tree_positions[i] + DOWN * 0.86) for i in range(7)],
            run_time=1.2,
        )
        edges = make_heap_edges(tree_positions)
        self.play(FadeIn(edges), run_time=0.6)
        status = make_bottom_status("每个父节点连着两个孩子，父 ≥ 孩子就是堆")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.6)
        self.wait(0.5)

        # ---------- 建堆 ----------
        n = 7
        build_title = make_stage_title("建堆：自底向上调整")
        self.play(Transform(caption, build_title), run_time=0.45)
        build_status = make_bottom_status("从最后一个非叶节点开始向下调整")
        self.play(Transform(status, build_status), run_time=0.4)

        i_pointer = make_pointer("i", POINTER_BLUE)
        place_pointer(i_pointer, tree_positions[0])
        i_pointer.shift(DOWN * (POINTER_DROP - 1.15))
        comparison_text = explain("")
        self.play(FadeIn(comparison_text), FadeIn(i_pointer), run_time=0.45)

        for i in range(n // 2 - 1, -1, -1):
            self.sift_down(i, n, cells, tree_positions, values, i_pointer, comparison_text)

        done_text = explain("建堆完成！堆顶 10 是最大值，整棵树是大根堆", color="#bbf7d0")
        self.play(Transform(comparison_text, done_text), run_time=0.6)
        self.wait(0.6)

        # ---------- 排序取根 ----------
        take_status = make_bottom_status("取根：堆顶最大，与末尾交换")
        self.play(Transform(status, take_status), run_time=0.4)
        for sz in range(n, 1, -1):
            stage = make_stage_title(f"第 {n - sz + 1} 次取根：堆顶最大")
            self.play(Transform(caption, stage), run_time=0.45)

            last = sz - 1
            swap_note = explain(f"堆顶 {values[0]} 与末尾 {values[last]} 交换")
            self.play(Transform(comparison_text, swap_note), run_time=0.45)
            self.play(
                color_cell(cells[0], SWAP_FILL, "#fed7aa"),
                color_cell(cells[last], SWAP_FILL, "#fed7aa"),
                run_time=0.3,
            )
            self.play(
                cells[0].animate(path_arc=-PI / 2).move_to(tree_positions[last]),
                cells[last].animate(path_arc=PI / 2).move_to(tree_positions[0]),
                run_time=0.7,
            )
            cells[0], cells[last] = cells[last], cells[0]
            values[0], values[last] = values[last], values[0]

            # 末尾固定到已排序区（绿色），底部状态提示已排定数量
            self.play(mark_sorted(cells[last]), reset_cell(cells[0]), run_time=0.45)
            sorted_note = make_bottom_status(f"已排定 {n - sz + 1} 个最大元素（绿色区）")
            self.play(Transform(status, sorted_note), run_time=0.4)

            # 对根重新向下调整，恢复大根堆
            self.sift_down(0, sz - 1, cells, tree_positions, values, i_pointer, comparison_text)

        # ---------- 完成 ----------
        self.play(mark_sorted(cells[0]), run_time=0.4)
        final_caption = make_final_caption("排序完成：[1, 3, 4, 5, 6, 8, 10]")
        final_caption.next_to(VGroup(*cells), UP, buff=0.5)
        self.play(Transform(caption, final_caption), run_time=0.8)
        fade_out_many(self, i_pointer, indices, comparison_text, status)
        fade_out_many(self, edges)
        self.wait(0.7)

        # ---------- 代码映射 ----------
        code_lines = [
            "void heapify(int i, int n) {",
            "    int largest = i, l = 2*i+1, r = 2*i+2;",
            "    if (l < n && a[l] > a[largest]) largest = l;",
            "    if (r < n && a[r] > a[largest]) largest = r;",
            "    if (largest != i) {",
            "        swap(a[i], a[largest]);",
            "        heapify(largest, n);",
            "    }",
            "}",
            "for (int i = n/2-1; i >= 0; --i) heapify(i, n);",
        ]
        complexity_lines = [
            "复杂度：平均 / 最坏 O(n log n)",
            "空间复杂度：O(1) 原地排序",
            "特点：不稳定",
        ]
        _, code_group = show_code_panel(
            self,
            code_lines,
            complexity_lines,
            VGroup(*cells, caption),
            code_size=20,
            left_scale=0.7,
            left_buff=0.7,
            right_buff=0.4,
            code_buff=0.14,
            complexity_anchor="right",
            complexity_buff=0.5,
        )

        # ---------- 易错 ----------
        self.show_warnings(title_group, cells, caption, code_group)

    # ------------------------------------------------------------------
    # 镜头：闪回选择排序
    # ------------------------------------------------------------------
    def show_selection_flashback(self):
        flash_vals = [6, 3, 5, 1, 4]
        cells = [make_array_cell(v) for v in flash_vals]
        group = VGroup(*cells).arrange(RIGHT, buff=0.22).move_to(ORIGIN)
        positions = [c.get_center() for c in cells]
        caption = make_status_note("选择排序：每轮扫描整个数组找最小值")
        caption.next_to(group, UP, buff=0.45)
        indices = make_indices(positions)
        min_pointer = make_pointer("minIndex", POINTER_BLUE)
        place_pointer(min_pointer, positions[0])
        min_pointer.shift(DOWN * 0.3)
        j_pointer = make_pointer("j", POINTER_PINK)
        place_pointer(j_pointer, positions[1])
        j_pointer.shift(DOWN * 0.82)

        self.play(
            FadeIn(caption, shift=DOWN * 0.2),
            LaggedStart(*[FadeIn(c, shift=UP * 0.25) for c in cells], lag_ratio=0.12),
            FadeIn(indices),
            FadeIn(min_pointer),
            FadeIn(j_pointer),
            run_time=1.0,
        )
        self.wait(0.4)

        min_index = 0
        for j in range(1, len(flash_vals)):
            self.play(
                j_pointer.animate.move_to(pointer_position(positions[j]) + DOWN * 0.82),
                run_time=0.3,
            )
            better = flash_vals[j] < flash_vals[min_index]
            note = explain(
                f"a[{j}]={flash_vals[j]} {'<' if better else '>='} a[{min_index}]={flash_vals[min_index]}，"
                f"{'更新 minIndex' if better else '不变'}"
            )
            self.play(
                color_cell(cells[j], COMPARE_FILL, "#fde68a"),
                FadeIn(note, shift=UP * 0.1),
                run_time=0.5,
            )
            self.wait(0.25)
            if better:
                self.play(
                    reset_cell(cells[min_index]),
                    color_cell(cells[j], "#2563eb", "#93c5fd"),
                    min_pointer.animate.move_to(pointer_position(positions[j]) + DOWN * 0.3),
                    run_time=0.35,
                )
                min_index = j
            else:
                self.play(reset_cell(cells[j]), run_time=0.2)
            self.play(FadeOut(note), run_time=0.15)

        question = Text("每轮都扫一遍找最值，能更快吗？", font=FONT, font_size=34, color=WHITE)
        question.move_to(EXPLANATION_Y)
        self.play(FadeIn(question, shift=UP * 0.1), run_time=0.5)
        self.wait(1.4)
        self.play(FadeOut(VGroup(group, indices, min_pointer, j_pointer, question, caption)), run_time=0.6)

    # ------------------------------------------------------------------
    # 镜头：向下调整（建堆 / 排序共用）
    # ------------------------------------------------------------------
    def sift_down(self, i, heap_size, cells, tree_positions, values, i_pointer, comparison_text):
        """从节点 i 向下调整，保持大根堆性质。heap_size 是当前堆大小。

        动画逐步展示：父与两个孩子一起比较高亮 → 找到较大孩子 largest
        （较大孩子格改蓝紫高亮）→ 交换并继续下沉，或提示无需交换。
        """
        n = heap_size
        while True:
            left, right = 2 * i + 1, 2 * i + 2
            children = [c for c in (left, right) if c < n]
            largest = i

            # 父指针到位，父与存在的孩子一起比较高亮
            self.play(i_pointer.animate.move_to(tree_positions[i] + DOWN * POINTER_DROP), run_time=0.35)
            if not children:
                break
            self.play(
                color_cell(cells[i], COMPARE_FILL, "#fde68a"),
                *[color_cell(cells[c], COMPARE_FILL, "#fde68a") for c in children],
                run_time=0.4,
            )

            # 找较大孩子
            for c in children:
                if values[c] > values[largest]:
                    largest = c

            # 比较结论文案
            compare_str = f"比较 a[{i}]={values[i]}"
            for c in children:
                compare_str += f"、a[{c}]={values[c]}"
            if largest == i:
                conclusion = f"，{values[i]} 最大不换"
            else:
                conclusion = f"，{values[largest]} 更大"
            note = explain(f"{compare_str}{conclusion}")
            self.play(Transform(comparison_text, note), run_time=0.5)
            self.wait(0.3)

            # 较大孩子格改蓝紫高亮，其余孩子复位
            for c in children:
                if c == largest:
                    self.play(color_cell(cells[c], LARGEST_FILL, LARGEST_STROKE), run_time=0.3)
                else:
                    self.play(reset_cell(cells[c]), run_time=0.2)

            if largest == i:
                done = explain(f"a[{i}]={values[i]} 已是最大，无需交换")
                self.play(Transform(comparison_text, done), reset_cell(cells[i]), run_time=0.5)
                self.wait(0.25)
                break

            # 交换父与较大孩子，继续下沉
            swap_note = explain(f"交换 a[{i}]={values[i]} 与 a[{largest}]={values[largest]}")
            self.play(
                Transform(comparison_text, swap_note),
                color_cell(cells[i], SWAP_FILL, "#fed7aa"),
                color_cell(cells[largest], SWAP_FILL, "#fed7aa"),
                run_time=0.3,
            )
            self.play(
                cells[i].animate(path_arc=-PI / 2).move_to(tree_positions[largest]),
                cells[largest].animate(path_arc=PI / 2).move_to(tree_positions[i]),
                run_time=0.7,
            )
            cells[i], cells[largest] = cells[largest], cells[i]
            values[i], values[largest] = values[largest], values[i]
            self.play(reset_cell(cells[i]), reset_cell(cells[largest]), run_time=0.2)
            i = largest

    # ------------------------------------------------------------------
    # 镜头：易错提醒（先清屏，再全屏展示卡片）
    # ------------------------------------------------------------------
    def show_warnings(self, title_group, cells, caption, code_group):
        self.play(
            FadeOut(VGroup(*cells, caption)),
            FadeOut(title_group),
            FadeOut(code_group),
            run_time=0.6,
        )
        warnings = [
            "易错① 建堆从最后非叶节点开始，不从根开始",
            "易错② 和较大的孩子交换，不随便换一个",
            "易错③ 取根后堆变小，最大值固定末尾",
        ]
        warn_title = Text("三个易错点", font=FONT, font_size=34, weight="BOLD", color="#fca5a5")
        warn_title.to_edge(UP, buff=1.0)
        warn_lines = VGroup(
            *[Text(w, font=FONT, font_size=28, color=WHITE) for w in warnings]
        )
        warn_lines.arrange(DOWN, aligned_edge=LEFT, buff=0.45)
        warn_lines.next_to(warn_title, DOWN, buff=0.55)
        self.play(FadeIn(warn_title, shift=UP * 0.2), run_time=0.5)
        for line in warn_lines:
            self.play(FadeIn(line, shift=LEFT * 0.2), run_time=0.45)
            self.wait(0.9)
        self.wait(1.6)
