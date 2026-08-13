"""选择排序可视化（V2，套 A 类骨架 + 公共件重做）。

由 algorithm-manim-builder 从 `manim/scenes/skeletons/array_sort_skeleton.py`
复制改造。旧版 `selection_sort_scene.py` 保留不删。

镜头：开场 → 数组建模 → 逐轮扫描（minIndex 更新）→ 交换与已排序区扩大 →
完成 → 代码映射。
"""
from pathlib import Path
import sys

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
    POINTER_BLUE,
    POINTER_PINK,
    SWAP_FILL,
)
from scene_shell import EXPLANATION_Y, make_final_caption, show_intro, shrink_title_to_top  # noqa: E402
from stage_bars import make_bottom_status, make_sorted_label, make_status_note, make_stage_title  # noqa: E402
from code_panel import show_code_panel  # noqa: E402

# 选择排序特有的“当前最小值候选”高亮
MIN_FILL = "#2563eb"
MIN_STROKE = "#93c5fd"


class SelectionSortVisualizationV2(Scene):
    """选择排序：每轮在未排序区找最小值，与当前位置交换。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        # ---------- 开场 ----------
        title, subtitle = show_intro(
            self,
            "选择排序 Selection Sort",
            "每一轮选择未排序区的最小值，放到当前最左侧",
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

        # ---------- 数据建模 ----------
        values = [6, 3, 5, 1, 4]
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

        status = make_bottom_status("每一轮：在未排序区找最小值")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.6)

        # ---------- 指针：i（轮起始）、j（扫描）、min（当前最小值） ----------
        i_pointer = make_pointer("i", POINTER_BLUE)
        j_pointer = make_pointer("j", POINTER_PINK)
        min_pointer = make_pointer("min", "#a78bfa")
        pointers = VGroup(i_pointer, j_pointer, min_pointer)
        place_pointer(i_pointer, slot_positions[0])
        place_pointer(j_pointer, slot_positions[1])
        i_pointer.shift(DOWN * 0.3)
        j_pointer.shift(DOWN * 0.3)
        min_pointer.move_to(pointer_position(slot_positions[0]) + DOWN * 0.52)

        comparison_text = Text("", font=FONT, font_size=32, color=WHITE)
        comparison_text.move_to(EXPLANATION_Y)
        self.play(FadeIn(pointers), run_time=0.45)

        sorted_label = None
        n = len(values)
        for i in range(n - 1):
            # 阶段标题
            pass_label = make_stage_title(f"第 {i + 1} 轮：确定位置 {i}")
            self.play(Transform(caption, pass_label), run_time=0.45)

            # 先假设 a[i] 最小
            min_index = i
            self.play(
                i_pointer.animate.move_to(pointer_position(slot_positions[i]) + DOWN * 0.3),
                min_pointer.animate.move_to(pointer_position(slot_positions[i]) + DOWN * 0.52),
                color_cell(cells[min_index], MIN_FILL, MIN_STROKE),
                run_time=0.55,
            )
            assume_text = Text(
                f"先假设 a[{i}] = {values[i]} 最小",
                font=FONT,
                font_size=32,
                color=WHITE,
            )
            assume_text.move_to(EXPLANATION_Y)
            self.play(Transform(comparison_text, assume_text), run_time=0.5)

            # j 向右扫描，min 遇到更小值就更新
            for j in range(i + 1, n):
                self.play(
                    j_pointer.animate.move_to(pointer_position(slot_positions[j]) + DOWN * 0.3),
                    run_time=0.35,
                )
                left_value = values[j]
                min_value = values[min_index]
                better = left_value < min_value
                relation = "<" if better else ">="
                action = "更新 minIndex" if better else "保持不变"
                next_comparison = Text(
                    f"a[{j}]={left_value} {relation} {min_value}，{action}",
                    font=FONT,
                    font_size=32,
                    color=WHITE,
                )
                next_comparison.move_to(EXPLANATION_Y)
                self.play(
                    color_cell(cells[j], COMPARE_FILL, "#fde68a"),
                    Transform(comparison_text, next_comparison),
                    run_time=0.55,
                )
                self.wait(0.3)

                if better:
                    old_min_index = min_index
                    min_index = j
                    self.play(
                        reset_cell(cells[old_min_index]),
                        color_cell(cells[min_index], MIN_FILL, MIN_STROKE),
                        min_pointer.animate.move_to(pointer_position(slot_positions[min_index]) + DOWN * 0.52),
                        run_time=0.45,
                    )
                else:
                    self.play(reset_cell(cells[j]), run_time=0.22)

            # 扫描完成：把最小值交换到位置 i（或无需交换）
            if min_index != i:
                swap_text = Text(
                    f"把最小值 {values[min_index]} 交换到位置 {i}",
                    font=FONT,
                    font_size=32,
                    color=WHITE,
                )
                swap_text.move_to(EXPLANATION_Y)
                self.play(
                    Transform(comparison_text, swap_text),
                    color_cell(cells[i], SWAP_FILL, "#fed7aa"),
                    color_cell(cells[min_index], SWAP_FILL, "#fed7aa"),
                    run_time=0.3,
                )
                self.play(
                    cells[i].animate(path_arc=-PI / 2).move_to(slot_positions[min_index]),
                    cells[min_index].animate(path_arc=PI / 2).move_to(slot_positions[i]),
                    run_time=0.7,
                )
                cells[i], cells[min_index] = cells[min_index], cells[i]
                values[i], values[min_index] = values[min_index], values[i]
            else:
                keep_text = Text("最小值已经在当前位置，无需交换", font=FONT, font_size=32, color=WHITE)
                keep_text.move_to(EXPLANATION_Y)
                self.play(Transform(comparison_text, keep_text), run_time=0.5)

            # 阶段结论：已排序区扩大一格
            self.play(mark_sorted(cells[i]), run_time=0.45)
            sorted_region = VGroup(*cells[: i + 1])
            new_sorted_label = make_sorted_label(sorted_region)
            if sorted_label is None:
                sorted_label = new_sorted_label
                self.play(FadeIn(sorted_label, shift=DOWN * 0.1), run_time=0.35)
            else:
                self.play(Transform(sorted_label, new_sorted_label), run_time=0.35)
            summary = make_bottom_status("已排序区向右扩大一格")
            self.play(Transform(status, summary), run_time=0.4)
            self.wait(0.3)

        # ---------- 完成 ----------
        self.play(mark_sorted(cells[-1]), run_time=0.4)
        final_caption = make_final_caption("排序完成：[1, 3, 4, 5, 6]")
        final_caption.next_to(VGroup(*cells), UP, buff=0.5)
        self.play(
            Transform(caption, final_caption),
            FadeOut(pointers),
            FadeOut(indices),
            FadeOut(comparison_text),
            FadeOut(status),
            FadeOut(sorted_label),
            run_time=0.8,
        )
        self.wait(0.7)

        # ---------- 代码映射 ----------
        code_lines = [
            "for (int i = 0; i < n - 1; ++i) {",
            "    int minIndex = i;",
            "    for (int j = i + 1; j < n; ++j) {",
            "        if (a[j] < a[minIndex]) {",
            "            minIndex = j;",
            "        }",
            "    }",
            "    swap(a[i], a[minIndex]);",
            "}",
        ]
        complexity_lines = [
            "时间复杂度：始终 O(n²)",
            "空间复杂度：O(1)",
            "特点：交换次数少，但不稳定",
        ]
        show_code_panel(self, code_lines, complexity_lines, VGroup(*cells, caption))
