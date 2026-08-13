"""A 类骨架：数组/排序场景（完整可运行，从冒泡排序提炼）。

生产新排序/高精度视频时复制本文件，只替换标注“可替换”的区域，其余
镜头结构与公共件调用保持一致，保证与冒泡排序风格统一。

导入约定：本项目 `manim/common/` 与 manim 库的 `manim` 包同名，
公共件必须用顶层导入（`from scene_shell import ...`），
绝不要写 `from manim.common.scene_shell import ...`。

可替换点速查：
  * values                —— 练习数据
  * 指针定义              —— 标签 / 颜色 / 相对下标的 y 偏移
  * 轮次循环体            —— 比较 / 交换 / 更新的具体动作
  * code_lines            —— 学生可见 C++（3~10 行，保留缩进）
  * complexity_lines      —— 复杂度 / 结论 / 特点
  * title / subtitle / final_text —— 文案
镜头方法顺序 = 分镜顺序：开场 → 数组建模 → 过程 → 完成 → 代码映射。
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
    MUTED,
    POINTER_BLUE,
    POINTER_PINK,
    SWAP_FILL,
)
from scene_shell import EXPLANATION_Y, make_final_caption, show_intro, shrink_title_to_top  # noqa: E402
from stage_bars import make_bottom_status, make_sorted_label, make_status_note, make_stage_title  # noqa: E402
from code_panel import show_code_panel  # noqa: E402


class ArraySortSkeleton(Scene):
    """数组/排序场景骨架。镜头：开场 → 数组建模 → 逐轮扫描 → 完成 → 代码映射。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        # ============ 可替换：数据 ============
        values = [5, 1, 4, 2, 8]
        cells = [make_array_cell(v) for v in values]
        array_group = VGroup(*cells).arrange(RIGHT, buff=0.22).move_to(ORIGIN)
        slot_positions = [c.get_center() for c in cells]

        # ---------- 开场 ----------
        title, subtitle = show_intro(self, "数组排序 Array Sort", "相邻比较，必要时交换")
        shrink_title_to_top(self, VGroup(title, subtitle))

        # ---------- 数组建模 ----------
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

        status = make_bottom_status("从左到右扫描：比较相邻元素")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.6)

        # ============ 可替换：指针（标签 / 颜色 / 相对下标的 y 偏移） ============
        left_pointer = make_pointer("j", POINTER_BLUE)
        right_pointer = make_pointer("j+1", POINTER_PINK)
        pointers = VGroup(left_pointer, right_pointer)
        place_pointer(left_pointer, slot_positions[0])
        place_pointer(right_pointer, slot_positions[1])
        left_pointer.shift(DOWN * 0.3)
        right_pointer.shift(DOWN * 0.3)

        comparison_text = Text("", font=FONT, font_size=34, color=WHITE)
        comparison_text.move_to(EXPLANATION_Y)
        self.play(FadeIn(pointers), run_time=0.45)

        sorted_label = None
        n = len(values)
        for pass_index in range(n - 1):
            pass_label = make_stage_title(f"第 {pass_index + 1} 轮")
            self.play(Transform(caption, pass_label), run_time=0.45)

            upper = n - pass_index - 1
            for j in range(upper):
                # 节奏：约 1100ms / 核心步（与互动慢速档一致）
                compare_run_time = 0.55
                swap_run_time = 0.7
                wait_time = 0.35

                self.play(
                    left_pointer.animate.move_to(pointer_position(slot_positions[j]) + DOWN * 0.3),
                    right_pointer.animate.move_to(pointer_position(slot_positions[j + 1]) + DOWN * 0.3),
                    run_time=0.35,
                )

                left_value = values[j]
                right_value = values[j + 1]
                relation = ">" if left_value > right_value else "<="
                action = "交换" if left_value > right_value else "不交换"
                next_comparison = Text(
                    f"{left_value} {relation} {right_value}，{action}",
                    font=FONT,
                    font_size=34,
                    color=WHITE,
                )
                next_comparison.move_to(EXPLANATION_Y)
                self.play(
                    color_cell(cells[j], COMPARE_FILL, "#fde68a"),
                    color_cell(cells[j + 1], COMPARE_FILL, "#fde68a"),
                    Transform(comparison_text, next_comparison),
                    run_time=compare_run_time,
                )
                self.wait(wait_time)

                # ============ 可替换：交换动作 ============
                if left_value > right_value:
                    self.play(
                        color_cell(cells[j], SWAP_FILL, "#fed7aa"),
                        color_cell(cells[j + 1], SWAP_FILL, "#fed7aa"),
                        run_time=0.3,
                    )
                    self.play(
                        cells[j].animate(path_arc=-PI / 2).move_to(slot_positions[j + 1]),
                        cells[j + 1].animate(path_arc=PI / 2).move_to(slot_positions[j]),
                        run_time=swap_run_time,
                    )
                    cells[j], cells[j + 1] = cells[j + 1], cells[j]
                    values[j], values[j + 1] = values[j + 1], values[j]

                self.play(reset_cell(cells[j]), reset_cell(cells[j + 1]), run_time=0.2)

            # 阶段结论：标记已排序区并解释
            sorted_index = n - pass_index - 1
            self.play(mark_sorted(cells[sorted_index]), run_time=0.45)
            sorted_region = VGroup(*cells[sorted_index:])
            new_sorted_label = make_sorted_label(sorted_region)
            if sorted_label is None:
                sorted_label = new_sorted_label
                self.play(FadeIn(sorted_label, shift=DOWN * 0.1), run_time=0.35)
            else:
                self.play(Transform(sorted_label, new_sorted_label), run_time=0.35)
            summary = make_bottom_status("本轮结束：当前最大值已经到达最终位置")
            self.play(Transform(status, summary), run_time=0.4)
            self.wait(0.3)

        # ---------- 完成 ----------
        self.play(mark_sorted(cells[0]), run_time=0.4)
        final_caption = make_final_caption("排序完成：[1, 2, 4, 5, 8]")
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

        # ---------- 代码映射（可替换：C++ 与复杂度） ----------
        code_lines = [
            "for (int i=0; i<n-1; ++i) {",
            "    for (int j=0; j<n-i-1; ++j) {",
            "        if (a[j] > a[j+1]) {",
            "            swap(a[j], a[j+1]);",
            "        }",
            "    }",
            "}",
        ]
        complexity_lines = [
            "时间复杂度：平均 / 最坏 O(n²)",
            "空间复杂度：O(1)",
        ]
        show_code_panel(self, code_lines, complexity_lines, VGroup(*cells, caption))
