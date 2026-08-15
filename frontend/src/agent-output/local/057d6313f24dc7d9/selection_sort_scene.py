from pathlib import Path
import sys

from manim import *  # noqa: E402

_here = Path(__file__).resolve()
_root = _here
while not (_root / "manim" / "common").is_dir() and _root != _root.parent:
    _root = _root.parent
_common = _root / "manim" / "common"
if str(_common) not in sys.path:
    sys.path.insert(0, str(_common))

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
    MUTED,
    POINTER_BLUE,
    POINTER_PINK,
    SWAP_FILL,
)
from scene_shell import EXPLANATION_Y, make_final_caption, show_intro, shrink_title_to_top  # noqa: E402
from stage_bars import make_bottom_status, make_sorted_label, make_status_note, make_stage_title  # noqa: E402
from code_panel import show_code_panel  # noqa: E402


MIN_FILL = "#2563eb"
MIN_STROKE = "#93c5fd"
MIN_POINTER_COLOR = "#a78bfa"


class SelectionSortVisualization(Scene):
    """选择排序教学视频：每轮在未排序区找最小值，放到已排序区右侧。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        self.values = [6, 3, 5, 1, 4]
        self.cells = [make_array_cell(v) for v in self.values]
        self.array_group = VGroup(*self.cells).arrange(RIGHT, buff=0.22).move_to(ORIGIN)
        self.slot_positions = [c.get_center() for c in self.cells]

        title, subtitle = self.show_intro()
        self.title_group = VGroup(title, subtitle)
        shrink_title_to_top(self, self.title_group)
        self.show_model()
        self.show_process()
        self.show_code_mapping()

    def show_intro(self):
        title, subtitle = show_intro(
            self,
            "选择排序 Selection Sort",
            "每轮选出最小值，放到最左边",
        )
        return title, subtitle

    def show_model(self):
        self.caption = make_status_note("初始数组")
        self.caption.next_to(self.array_group, UP, buff=0.45)
        self.indices = make_indices(self.slot_positions)

        self.play(
            FadeIn(self.caption, shift=DOWN * 0.2),
            LaggedStart(*[FadeIn(cell, shift=UP * 0.25) for cell in self.cells], lag_ratio=0.12),
            FadeIn(self.indices),
            run_time=1.2,
        )
        self.wait(0.5)

        self.status = make_bottom_status("每一轮：在未排序区找最小值，放到最左")
        self.play(FadeIn(self.status, shift=UP * 0.15), run_time=0.6)

        self.i_pointer = make_pointer("i", POINTER_BLUE)
        self.j_pointer = make_pointer("j", POINTER_PINK)
        self.min_pointer = make_pointer("min", MIN_POINTER_COLOR)
        self.pointers = VGroup(self.i_pointer, self.j_pointer, self.min_pointer)

        place_pointer(self.i_pointer, self.slot_positions[0])
        place_pointer(self.j_pointer, self.slot_positions[1])
        self.min_pointer.move_to(pointer_position(self.slot_positions[0]) + DOWN * 0.52)

        self.comparison_text = Text("", font=FONT, font_size=32, color=WHITE)
        self.comparison_text.move_to(EXPLANATION_Y)

        self.play(FadeIn(self.pointers), run_time=0.45)

    def show_process(self):
        self.sorted_label = None
        n = len(self.values)
        for i in range(n - 1):
            pass_label = make_stage_title(f"第 {i + 1} 轮")
            self.play(Transform(self.caption, pass_label), run_time=0.45)

            min_index = i
            self.play(
                self.i_pointer.animate.move_to(pointer_position(self.slot_positions[i])),
                self.min_pointer.animate.move_to(pointer_position(self.slot_positions[i]) + DOWN * 0.52),
                color_cell(self.cells[min_index], MIN_FILL, MIN_STROKE),
                run_time=0.55,
            )

            assume_text = Text(
                f"先假设 a[{i}] = {self.values[i]} 最小",
                font=FONT,
                font_size=32,
                color=WHITE,
            )
            assume_text.move_to(EXPLANATION_Y)
            self.play(Transform(self.comparison_text, assume_text), run_time=0.5)

            for j in range(i + 1, n):
                self.play(
                    self.j_pointer.animate.move_to(pointer_position(self.slot_positions[j])),
                    run_time=0.35,
                )

                left_value = self.values[j]
                min_value = self.values[min_index]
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
                    color_cell(self.cells[j], COMPARE_FILL, "#fde68a"),
                    Transform(self.comparison_text, next_comparison),
                    run_time=0.55,
                )
                self.wait(0.3)

                if better:
                    old_min_index = min_index
                    min_index = j
                    self.play(
                        reset_cell(self.cells[old_min_index]),
                        color_cell(self.cells[min_index], MIN_FILL, MIN_STROKE),
                        self.min_pointer.animate.move_to(pointer_position(self.slot_positions[min_index]) + DOWN * 0.52),
                        run_time=0.45,
                    )
                else:
                    self.play(reset_cell(self.cells[j]), run_time=0.22)

            if min_index != i:
                swap_text = Text(
                    f"把最小值 {self.values[min_index]} 交换到位置 {i}",
                    font=FONT,
                    font_size=32,
                    color=WHITE,
                )
                swap_text.move_to(EXPLANATION_Y)
                self.play(
                    Transform(self.comparison_text, swap_text),
                    color_cell(self.cells[i], SWAP_FILL, "#fed7aa"),
                    color_cell(self.cells[min_index], SWAP_FILL, "#fed7aa"),
                    run_time=0.3,
                )
                self.play(
                    self.cells[i].animate(path_arc=-PI / 2).move_to(self.slot_positions[min_index]),
                    self.cells[min_index].animate(path_arc=PI / 2).move_to(self.slot_positions[i]),
                    run_time=0.7,
                )
                self.cells[i], self.cells[min_index] = self.cells[min_index], self.cells[i]
                self.values[i], self.values[min_index] = self.values[min_index], self.values[i]
            else:
                keep_text = Text("最小值已经在当前位置，无需交换", font=FONT, font_size=32, color=WHITE)
                keep_text.move_to(EXPLANATION_Y)
                self.play(Transform(self.comparison_text, keep_text), run_time=0.5)

            self.play(mark_sorted(self.cells[i]), run_time=0.45)
            sorted_region = VGroup(*self.cells[: i + 1])
            new_sorted_label = make_sorted_label(sorted_region)
            if self.sorted_label is None:
                self.sorted_label = new_sorted_label
                self.play(FadeIn(self.sorted_label, shift=DOWN * 0.1), run_time=0.35)
            else:
                self.play(Transform(self.sorted_label, new_sorted_label), run_time=0.35)
            summary = make_bottom_status("已排序区向右扩大一格")
            self.play(Transform(self.status, summary), run_time=0.4)
            self.wait(0.3)

        self.play(mark_sorted(self.cells[-1]), run_time=0.4)
        final_caption = make_final_caption("排序完成：[1, 3, 4, 5, 6]")
        final_caption.next_to(VGroup(*self.cells), UP, buff=0.5)
        self.play(
            Transform(self.caption, final_caption),
            FadeOut(self.pointers),
            FadeOut(self.indices),
            FadeOut(self.comparison_text),
            FadeOut(self.status),
            FadeOut(self.sorted_label),
            run_time=0.8,
        )
        self.wait(0.7)

    def show_code_mapping(self):
        self.play(FadeOut(self.title_group), run_time=0.5)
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
        show_code_panel(self, code_lines, complexity_lines, VGroup(*self.cells, self.caption))
