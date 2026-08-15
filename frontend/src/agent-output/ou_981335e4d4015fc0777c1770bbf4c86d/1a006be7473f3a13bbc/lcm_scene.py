"""最小公倍数（枚举倍数法）可视化（数论 · 套 A 数组/数列骨架 + 公共件）。

镜头：开场 → 建模（两行倍数标签）→ 列出倍数 → 找共同倍数 → 代码映射 → 结论。
主对象是两行倍数数列（4 的倍数 6 格 / 6 的倍数 4 格），逐个列出后第一个共同倍数
12 高亮黄、再转绿；24 也是公倍数但非最小，保留黄色。

由 algorithm-manim-builder 生产，样式基准见同目录《视频设计.md》。
行标签"4 的倍数"（蓝）/ "6 的倍数"（粉）置于每行左侧承担变量职责，
共同倍数高亮黄承担"指针"职责。
"""
from pathlib import Path
import sys

from manim import *

COMMON_DIR = None
_probe = Path(__file__).resolve().parent
for _ in range(10):
    _cand = _probe / "manim" / "common"
    if _cand.is_dir():
        COMMON_DIR = _cand
        break
    _probe = _probe.parent
if COMMON_DIR is not None and str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from array_widgets import color_cell, make_array_cell, mark_sorted  # noqa: E402
from code_panel import show_code_panel  # noqa: E402
from scene_shell import EXPLANATION_Y, shrink_title_to_top, show_intro  # noqa: E402
from stage_bars import make_bottom_status, make_stage_title  # noqa: E402
from theme import (  # noqa: E402
    BACKGROUND,
    COMPARE_FILL,
    FONT,
    POINTER_BLUE,
    POINTER_PINK,
    SWAP_FILL,
)

# 布局常量（设计文档 §3）
CELL_SCALE = 0.68
CELL_BUFF = 0.12
ROW_A_Y = 0.9
ROW_B_Y = -1.3
START_X = -3.2
LABEL_X = -4.7


class LcmVisualization(Scene):
    """枚举倍数法：列出两行倍数，第一个共同倍数 12 即最小公倍数。"""

    A, B = 4, 6
    MULT_A = [4, 8, 12, 16, 20, 24]
    MULT_B = [6, 12, 18, 24]

    def construct(self):
        self.camera.background_color = BACKGROUND
        self.op_text = Text("", font=FONT, font_size=30, color=WHITE)
        self.op_text.move_to(EXPLANATION_Y)

        self.build_rows()
        self.show_intro()
        self.show_model()
        self.show_listing()
        self.show_finding()
        self.show_code_mapping()
        self.show_conclusion()

    # ------------------------------------------------------------------ 准备
    def _build_row(self, values, y):
        cells = [make_array_cell(v) for v in values]
        for c in cells:
            c.scale(CELL_SCALE)
        row = VGroup(*cells).arrange(RIGHT, buff=CELL_BUFF)
        row.move_to([START_X + row.width / 2, y, 0])
        return row, cells

    def build_rows(self):
        self.row_a, self.cells_a = self._build_row(self.MULT_A, ROW_A_Y)
        self.row_b, self.cells_b = self._build_row(self.MULT_B, ROW_B_Y)
        self.label_a = Text("4 的倍数", font=FONT, font_size=26, color=POINTER_BLUE)
        self.label_a.move_to([LABEL_X, ROW_A_Y, 0])
        self.label_b = Text("6 的倍数", font=FONT, font_size=26, color=POINTER_PINK)
        self.label_b.move_to([LABEL_X, ROW_B_Y, 0])

    # ------------------------------------------------------------------ 镜头 1
    def show_intro(self):
        title, subtitle = show_intro(
            self,
            "最小公倍数 LCM（枚举倍数法）",
            "列出两个数的倍数，第一个共同的就是答案",
            title_size=44,
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

    # ------------------------------------------------------------------ 镜头 2
    def show_model(self):
        stage = make_stage_title("1 认识问题")
        self.play(FadeIn(stage, shift=RIGHT * 0.2), run_time=0.4)

        self.play(FadeIn(self.label_a, shift=UP * 0.1), FadeIn(self.label_b, shift=UP * 0.1), run_time=0.5)

        status = make_bottom_status("目标：求 4 和 6 的最小公倍数")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.6)
        self.wait(0.3)

        self.model_stage = stage
        self.model_status = status

    # ------------------------------------------------------------------ 镜头 3
    def show_listing(self):
        stage = make_stage_title("2 列出倍数")
        self.play(Transform(self.model_stage, stage), run_time=0.5)

        note = Text("先写出 4 的倍数：4、8、12、16、20、24…", font=FONT, font_size=30, color=WHITE)
        note.move_to(EXPLANATION_Y)
        self.play(Transform(self.op_text, note), run_time=0.4)
        self.play(
            LaggedStart(*[FadeIn(c, shift=UP * 0.2) for c in self.cells_a], lag_ratio=0.14),
            run_time=1.3,
        )
        self.wait(0.3)

        note2 = Text("再写出 6 的倍数：6、12、18、24…", font=FONT, font_size=30, color=WHITE)
        note2.move_to(EXPLANATION_Y)
        self.play(Transform(self.op_text, note2), run_time=0.4)
        self.play(
            LaggedStart(*[FadeIn(c, shift=UP * 0.2) for c in self.cells_b], lag_ratio=0.14),
            run_time=1.0,
        )
        self.wait(0.3)

    # ------------------------------------------------------------------ 镜头 4
    def show_finding(self):
        stage = make_stage_title("3 找共同倍数")
        self.play(Transform(self.model_stage, stage), run_time=0.5)

        note = Text("两行都有的数：12 和 24", font=FONT, font_size=30, color=WHITE)
        note.move_to(EXPLANATION_Y)
        self.play(Transform(self.op_text, note), run_time=0.4)
        self.play(
            color_cell(self.cells_a[2], COMPARE_FILL, "#fde68a"),
            color_cell(self.cells_b[1], COMPARE_FILL, "#fde68a"),
            color_cell(self.cells_a[5], COMPARE_FILL, "#fde68a"),
            color_cell(self.cells_b[3], COMPARE_FILL, "#fde68a"),
            run_time=0.5,
        )
        self.wait(0.2)

        note2 = Text("12 更小，是第一个共同倍数", font=FONT, font_size=30, color="#bbf7d0")
        note2.move_to(EXPLANATION_Y)
        self.play(Transform(self.op_text, note2), run_time=0.4)
        self.play(mark_sorted(self.cells_a[2]), mark_sorted(self.cells_b[1]), run_time=0.5)
        self.wait(0.3)

        note3 = Text("24 也是公倍数，但不是最小", font=FONT, font_size=30, color="#fdba74")
        note3.move_to(EXPLANATION_Y)
        self.play(Transform(self.op_text, note3), run_time=0.4)
        self.play(
            color_cell(self.cells_a[5], SWAP_FILL, "#fed7aa"),
            color_cell(self.cells_b[3], SWAP_FILL, "#fed7aa"),
            run_time=0.4,
        )
        self.wait(0.3)

        status = make_bottom_status("最小公倍数 = 12（第一个共同倍数）")
        self.play(Transform(self.model_status, status), run_time=0.5)
        self.wait(0.3)

    # ------------------------------------------------------------------ 镜头 5
    def show_code_mapping(self):
        self.play(
            FadeOut(self.op_text),
            FadeOut(self.model_status),
            FadeOut(self.model_stage),
            FadeOut(self.label_a),
            FadeOut(self.label_b),
            run_time=0.4,
        )
        self.play(
            self.row_a.animate.scale(0.6).move_to(UP * 2.3),
            self.row_b.animate.scale(0.6).move_to(UP * 1.3),
            run_time=0.7,
        )

        code_lines = [
            "int lcm(int a, int b) {",
            "    int m = a;",
            "    while (m % b != 0) {",
            "        m = m + a;",
            "    }",
            "    return m;",
        ]
        complexity_lines = [
            "4 的倍数：4、8、12…",
            "12 能被 6 整除 → 最小公倍数 = 12",
        ]
        _, code_group = show_code_panel(
            self,
            code_lines,
            complexity_lines,
            VGroup(),
            left_layout="preset",
            complexity_anchor="right",
            complexity_size=24,
            complexity_buff=0.4,
            code_size=22,
            code_buff=0.15,
            code_position=DOWN * 0.7,
        )
        self.code_group = code_group

    # ------------------------------------------------------------------ 镜头 6
    def show_conclusion(self):
        self.play(FadeOut(self.code_group), run_time=0.4)

        line1 = Text("第一个共同倍数就是答案", font=FONT, font_size=30, color=WHITE)
        line2 = Text("4 和 6 的最小公倍数 = 12", font=FONT, font_size=36, color="#bbf7d0")
        conclusion = VGroup(line1, line2).arrange(DOWN, buff=0.22)
        conclusion.move_to(DOWN * 0.4)
        self.play(FadeIn(conclusion, shift=UP * 0.15), run_time=0.7)

        status = make_bottom_status("最小公倍数 = 12（枚举倍数法）")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.5)
        self.wait(2.0)
