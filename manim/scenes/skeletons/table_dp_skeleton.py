"""B 类骨架：表格/递推/DP 场景（完整可运行，从爬楼梯场景提炼）。

生产递推 / DP 视频时复制本文件，替换标注“可替换”的区域，其余镜头
结构与公共件调用保持一致。

导入约定：公共件用顶层导入（`from scene_shell import ...`），
不要写 `from manim.common....`。

可替换点速查：
  * 表格尺寸与状态标签  —— f[0]..f[n-1] 或 dp[i][j]
  * 初始值              —— 前几格先点亮
  * 来源规则            —— 每格由哪几格推出（本文默认前两格相加）
  * 转移文案            —— “f[i] = f[i-1] + f[i-2]”
  * code_lines / complexity_lines
镜头：开场 → 表格建模 → 逐格填表（来源箭头 + 当前格高亮 + 写入值）→ 代码映射。
"""
from pathlib import Path
import sys

from manim import *

COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from theme import (  # noqa: E402
    BACKGROUND,
    CELL_FILL,
    CELL_STROKE,
    FONT,
    MONO_FONT,
    MUTED,
    POINTER_BLUE,
)
from scene_shell import show_intro, shrink_title_to_top  # noqa: E402
from code_panel import show_code_panel  # noqa: E402

KNOWN_FILL = "#15803d"
KNOWN_STROKE = "#bbf7d0"
FOCUS_FILL = "#0f766e"
FOCUS_STROKE = "#5eead4"
SOURCE_ONE = "#fbbf24"
SOURCE_TWO = "#38bdf8"
FORMULA_FILL = "#172554"
FORMULA_STROKE = "#93c5fd"
CODE_HIGHLIGHT = "#fef3c7"


class TableDpSkeleton(Scene):
    """表格递推场景骨架。镜头：开场 → 表格建模 → 逐格填表 → 代码映射。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        # ============ 可替换：状态定义与标题 ============
        title, subtitle = show_intro(
            self,
            "表格递推 Table DP",
            "每个状态由来源状态推出",
            title_size=47,
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

        # ---------- 表格建模 ----------
        heading = Text("状态：f[i] = 到第 i 格的方法数", font=FONT, font_size=31, color=WHITE)
        heading.next_to(title, DOWN, buff=0.42)

        # ============ 可替换：表格尺寸（几格 / 初值） ============
        size = 7
        cells = VGroup(*[self.make_table_cell(i) for i in range(size)]).arrange(RIGHT, buff=0.12)
        cells.move_to(DOWN * 0.45)
        known_values = ["1", "1", "2", "3", "5", "8", "13"]

        self.play(FadeIn(heading, shift=UP * 0.1), run_time=0.42)
        self.play(LaggedStart(*[FadeIn(cell, shift=UP * 0.1) for cell in cells], lag_ratio=0.06), run_time=0.85)
        self.play(self.reveal_cell(cells[0], known_values[0]), self.reveal_cell(cells[1], known_values[1]), run_time=0.6)

        # ---------- 逐格填表 ----------
        formula_card = self.make_formula_card("f[i] = f[i-1] + f[i-2]")
        formula_card.scale(0.78)
        formula_card.next_to(heading, DOWN, buff=0.26)
        self.play(FadeIn(formula_card, shift=UP * 0.1), run_time=0.5)

        pointer = None
        for offset in range(2, size):
            new_pointer = self.make_pointer(f"i = {offset}")
            new_pointer.next_to(cells[offset], UP, buff=0.34)
            arrows = self.make_dependency_arrows(cells[offset - 2], cells[offset - 1], cells[offset])
            calc = Text(
                f"{known_values[offset - 1]} + {known_values[offset - 2]} = {known_values[offset]}",
                font=MONO_FONT,
                weight="BOLD",
                font_size=25,
                color=CODE_HIGHLIGHT,
            )
            calc.next_to(cells, DOWN, buff=0.58)

            animations = [
                FadeIn(arrows),
                cells[offset][0].animate.set_fill(FOCUS_FILL, opacity=1).set_stroke(FOCUS_STROKE, width=3.1),
                FadeIn(calc, shift=UP * 0.08),
            ]
            if pointer is None:
                animations.insert(0, FadeIn(new_pointer, shift=UP * 0.1))
                pointer = new_pointer
            else:
                animations.insert(0, Transform(pointer, new_pointer))

            self.play(*animations, run_time=0.5)
            self.play(self.reveal_cell(cells[offset], known_values[offset]), run_time=0.38)
            self.play(FadeOut(arrows), FadeOut(calc), run_time=0.22)

        self.play(FadeOut(pointer), FadeOut(formula_card), FadeOut(heading), run_time=0.3)
        self.wait(0.35)

        # ---------- 代码映射（可替换：C++ 与复杂度） ----------
        code_lines = [
            "f[0] = 1;",
            "f[1] = 1;",
            "for (int i = 2; i <= n; ++i) {",
            "    f[i] = f[i - 1] + f[i - 2];",
            "}",
            "cout << f[n];",
        ]
        complexity_lines = [
            "时间：O(n)，空间：O(n)（可滚动优化为 O(1)）",
            "要点：来源必须先算好",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            cells,
            code_size=20,
            left_scale=0.72,
            left_buff=0.42,
            right_buff=0.36,
            panel_shift=UP * 0.08,
            complexity_anchor="right",
            complexity_buff=0.55,
        )

    # ------------------------------------------------------------------
    # 以下为表格递推的小部件；多数可保留，个别按算法形状替换
    # ------------------------------------------------------------------

    def make_table_cell(self, index):
        box = RoundedRectangle(
            width=1.02,
            height=1.02,
            corner_radius=0.08,
            stroke_width=2.1,
            stroke_color=CELL_STROKE,
            fill_color=CELL_FILL,
            fill_opacity=1,
        )
        label = Text(f"f[{index}]", font=MONO_FONT, weight="BOLD", font_size=20, color="#bae6fd")
        value = Text("?", font=MONO_FONT, weight="BOLD", font_size=29, color=WHITE)
        label.move_to(box.get_center() + UP * 0.24)
        value.move_to(box.get_center() + DOWN * 0.22)
        return VGroup(box, label, value)

    def reveal_cell(self, cell, value):
        new_value = Text(value, font=MONO_FONT, weight="BOLD", font_size=29, color=WHITE)
        new_value.move_to(cell[2].get_center())
        return AnimationGroup(
            cell[0].animate.set_fill(KNOWN_FILL, opacity=1).set_stroke(KNOWN_STROKE, width=2.8),
            Transform(cell[2], new_value),
        )

    def make_dependency_arrows(self, left_cell, right_cell, target_cell):
        left_arrow = Arrow(
            left_cell.get_top() + UP * 0.12,
            target_cell.get_top() + LEFT * 0.16 + UP * 0.12,
            buff=0.08,
            color=SOURCE_TWO,
            stroke_width=3,
            max_tip_length_to_length_ratio=0.14,
        )
        right_arrow = Arrow(
            right_cell.get_top() + UP * 0.12,
            target_cell.get_top() + RIGHT * 0.16 + UP * 0.12,
            buff=0.08,
            color=SOURCE_ONE,
            stroke_width=3,
            max_tip_length_to_length_ratio=0.14,
        )
        return VGroup(left_arrow, right_arrow)

    def make_formula_card(self, text):
        box = RoundedRectangle(
            width=3.15,
            height=0.76,
            corner_radius=0.08,
            stroke_width=2.5,
            stroke_color=FORMULA_STROKE,
            fill_color=FORMULA_FILL,
            fill_opacity=0.98,
        )
        parts = VGroup(
            Text("f[i]", font=MONO_FONT, weight="BOLD", font_size=24, color=WHITE),
            Text("=", font=MONO_FONT, weight="BOLD", font_size=24, color=WHITE),
            Text("f[i-1]", font=MONO_FONT, weight="BOLD", font_size=24, color=SOURCE_ONE),
            Text("+", font=MONO_FONT, weight="BOLD", font_size=25, color=WHITE),
            Text("f[i-2]", font=MONO_FONT, weight="BOLD", font_size=24, color=SOURCE_TWO),
        ).arrange(RIGHT, buff=0.08)
        parts.move_to(box.get_center())
        return VGroup(box, parts)

    def make_pointer(self, text):
        box = RoundedRectangle(
            width=1.0,
            height=0.42,
            corner_radius=0.08,
            stroke_width=2,
            stroke_color=FOCUS_STROKE,
            fill_color=FOCUS_FILL,
            fill_opacity=0.98,
        )
        label = Text(text, font=MONO_FONT, weight="BOLD", font_size=20, color=WHITE)
        label.move_to(box.get_center())
        return VGroup(box, label)
