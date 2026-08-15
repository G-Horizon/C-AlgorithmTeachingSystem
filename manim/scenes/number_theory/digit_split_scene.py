"""数位拆分可视化（C00-01 · 套 A 类骨架 + 公共件）。

镜头：开场 → 位值建模 → 引出问题（两个工具）→ 循环取位（% 取个位 / / 去掉个位
重复六轮）→ 代码映射 → 结论。主对象是 6 个数字格组成的 142857，逐格从右往左剥除，
拆出的数字依次落进下方的绿色结果行。

由 algorithm-manim-builder 生产，样式基准见
docs/视频设计/C00-01-数位拆分-视频设计.md。位权标签承担"下标"职责（哪一位），
当前操作格用黄色高亮承担"指针"职责（现在拆哪一位），故不用三角指针。
"""
from pathlib import Path
import sys

from manim import *

COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from array_widgets import color_cell, make_array_cell, reset_cell  # noqa: E402
from theme import BACKGROUND, COMPARE_FILL, FONT, SORTED_FILL  # noqa: E402
from scene_shell import EXPLANATION_Y, show_intro, shrink_title_to_top  # noqa: E402
from stage_bars import make_bottom_status, make_stage_title  # noqa: E402
from code_panel import show_code_panel  # noqa: E402


class DigitSplitVisualization(Scene):
    """数位拆分：位值建模 → % 取个位 → / 去掉个位 → 循环拆完。"""

    DIGITS = [1, 4, 2, 8, 5, 7]
    PLACE_LABELS = ["十万", "万", "千", "百", "十", "个"]

    def construct(self):
        self.camera.background_color = BACKGROUND
        self.op_text = Text("", font=FONT, font_size=32, color=WHITE)
        self.op_text.move_to(EXPLANATION_Y)

        self.build_number()
        self.show_intro()
        self.show_model()
        self.show_tools()
        self.show_loop()
        self.show_code_mapping()
        self.show_conclusion()

    # ------------------------------------------------------------------ 准备
    def build_number(self):
        """预建主数字格、位权标签与结果行落点（不加入画面）。"""
        self.cells = [make_array_cell(v) for v in self.DIGITS]
        self.cell_group = VGroup(*self.cells).arrange(RIGHT, buff=0.22).move_to(ORIGIN)
        self.cell_group.shift(UP * 0.3)
        self.slot_positions = [c.get_center() for c in self.cells]

        self.place_labels = VGroup()
        for label_text, cell in zip(self.PLACE_LABELS, self.cells):
            label = Text(label_text, font=FONT, font_size=20, color="#94a3b8")
            label.move_to(cell.get_center() + DOWN * 0.86)
            self.place_labels.add(label)

        # 结果行 6 个绿色小格的落点（只取位置，不显示占位）
        placeholders = [self._make_result_cell(1) for _ in self.DIGITS]
        result_row = VGroup(*placeholders).arrange(RIGHT, buff=0.22).move_to(ORIGIN + DOWN * 1.9)
        self.result_slots = [c.get_center() for c in result_row]

    @staticmethod
    def _make_result_cell(value):
        """结果行绿色小格：宽高 0.9、字号 30，色 = 已完成绿。"""
        box = RoundedRectangle(
            width=0.9,
            height=0.9,
            corner_radius=0.1,
            stroke_width=2.5,
            stroke_color="#bbf7d0",
            fill_color=SORTED_FILL,
            fill_opacity=1,
        )
        number = Text(str(value), font=FONT, weight="BOLD", font_size=30, color=WHITE)
        number.move_to(box.get_center())
        return VGroup(box, number)

    # ------------------------------------------------------------------ 镜头 1
    def show_intro(self):
        title, subtitle = show_intro(
            self,
            "数位拆分 Digit Split",
            "把 142857 一位一位拆出来",
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

    # ------------------------------------------------------------------ 镜头 2
    def show_model(self):
        stage = make_stage_title("1 位值建模")
        self.play(FadeIn(stage, shift=RIGHT * 0.2), run_time=0.4)

        # 主数字格亮相
        self.play(
            LaggedStart(*[FadeIn(cell, shift=UP * 0.25) for cell in self.cells], lag_ratio=0.12),
            run_time=1.2,
        )
        self.wait(0.3)

        status = make_bottom_status("把 142857 按位值拆开")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.6)

        # 位权标签从右（个）到左（十万）逐个点亮，对应格闪黄
        for idx in range(len(self.DIGITS) - 1, -1, -1):
            self.play(
                FadeIn(self.place_labels[idx], shift=UP * 0.1),
                color_cell(self.cells[idx], COMPARE_FILL, "#fde68a"),
                run_time=0.6,
            )
            self.play(reset_cell(self.cells[idx]), run_time=0.3)

        # 位值展开式（两行）
        eq1 = Text("142857 = 1×100000 + 4×10000 + 2×1000", font=FONT, font_size=26, color=WHITE)
        eq2 = Text("         + 8×100 + 5×10 + 7", font=FONT, font_size=26, color=WHITE)
        equation = VGroup(eq1, eq2).arrange(DOWN, aligned_edge=LEFT, buff=0.18)
        equation.move_to(EXPLANATION_Y)
        self.play(FadeIn(equation, shift=UP * 0.15), run_time=0.6)
        self.wait(0.8)

        self.equation = equation
        self.model_status = status
        self.model_stage = stage

    # ------------------------------------------------------------------ 镜头 3
    def show_tools(self):
        stage = make_stage_title("2 两个工具")
        self.play(
            Transform(self.model_stage, stage),
            FadeOut(self.equation),
            run_time=0.5,
        )

        question = Text("怎样用程序把每一位拆出来？", font=FONT, font_size=32, color=WHITE)
        question.move_to(EXPLANATION_Y)
        self.play(Transform(self.op_text, question), run_time=0.6)
        self.wait(0.4)

        chip1 = Text("% 取余 → 得到个位", font=FONT, font_size=26, color="#fde68a")
        chip2 = Text("/ 整除 → 去掉个位", font=FONT, font_size=26, color="#bae6fd")
        chips = VGroup(chip1, chip2).arrange(RIGHT, buff=0.6).move_to(ORIGIN + DOWN * 2.6)
        self.play(
            LaggedStart(*[FadeIn(chip, shift=UP * 0.15) for chip in chips], lag_ratio=0.4),
            run_time=1.0,
        )
        self.wait(0.3)

        status = make_bottom_status("两个工具轮流用：取一位 → 丢一位 → 再取 → 再丢…")
        self.play(Transform(self.model_status, status), run_time=0.5)
        self.wait(0.4)

        self.tool_chips = chips

    # ------------------------------------------------------------------ 镜头 4-6
    def show_loop(self):
        self.play(FadeOut(self.tool_chips), run_time=0.4)

        status = make_bottom_status("第一轮：n = 142857，从个位开始拆")
        self.play(Transform(self.model_status, status), run_time=0.5)

        # 计算六轮拆位数据
        cycles = []
        remaining = 142857
        while remaining > 0:
            d = remaining % 10
            cycles.append((remaining, d, remaining // 10))
            remaining //= 10

        # 每轮节奏：前两轮慢，第三轮中，后三轮快（倍率 + 停顿）
        pace = [
            {"pct": 1.0, "wait": 0.5},
            {"pct": 1.0, "wait": 0.4},
            {"pct": 0.85, "wait": 0.3},
            {"pct": 0.72, "wait": 0.25},
            {"pct": 0.65, "wait": 0.2},
            {"pct": 0.65, "wait": 0.2},
        ]
        CUT, FLY, PEEL = 0.9, 0.8, 0.7

        self.result_cells = []
        for idx, (n_val, d_val, next_n) in enumerate(cycles):
            source_cell = self.cells[len(self.DIGITS) - 1 - idx]
            source_label = self.place_labels[len(self.DIGITS) - 1 - idx]
            landing = self.result_slots[idx]
            p = pace[idx]

            # 第 1 拍：% 切个位
            cut_formula = Text(f"{n_val} % 10 = {d_val}", font=FONT, font_size=32, color=WHITE)
            cut_formula.move_to(EXPLANATION_Y)
            self.play(
                color_cell(source_cell, COMPARE_FILL, "#fde68a"),
                Transform(self.op_text, cut_formula),
                run_time=CUT * p["pct"],
            )
            if idx == 0:
                tip = Text("余数就是它的个位！", font=FONT, font_size=26, color="#fde68a")
                tip.next_to(cut_formula, DOWN, buff=0.15)
                self.play(FadeIn(tip, shift=UP * 0.1), run_time=0.5)
                self.wait(0.4)
                self.play(FadeOut(tip), run_time=0.3)

            # 第 2 拍：数字飞进结果行（cout << d）
            # 起点放在源格正上方空位（不叠在源格数字上），随后弧线下落到结果落点
            mini = self._make_result_cell(d_val)
            mini.scale(0.35).move_to(source_cell.get_top() + UP * 0.3)
            self.play(FadeIn(mini), run_time=0.3)
            self.play(
                mini.animate(path_arc=-PI / 3).scale(1 / 0.35).move_to(landing),
                run_time=FLY * p["pct"],
            )
            self.result_cells.append(mini)

            # 第 3 拍：/ 去掉个位 —— 先复位到默认色（剥除不额外染色），再淡出
            peel_formula = Text(f"{n_val} / 10 = {next_n}", font=FONT, font_size=32, color=WHITE)
            peel_formula.move_to(EXPLANATION_Y)
            self.play(
                Transform(self.op_text, peel_formula),
                reset_cell(source_cell),
                run_time=PEEL * p["pct"] * 0.8,
            )
            self.play(
                FadeOut(source_cell),
                FadeOut(source_label),
                run_time=PEEL * p["pct"] * 0.6,
            )
            if idx == 0:
                tip = Text(f"去掉个位，n 变成 {next_n}", font=FONT, font_size=26, color="#bae6fd")
                tip.next_to(peel_formula, DOWN, buff=0.15)
                self.play(FadeIn(tip, shift=UP * 0.1), run_time=0.5)
                self.wait(0.4)
                self.play(FadeOut(tip), run_time=0.3)

            new_status = make_bottom_status(f"拆出 {d_val}，n：{n_val} → {next_n}")
            self.play(Transform(self.model_status, new_status), run_time=0.4)
            self.wait(p["wait"])

        # 循环结束：结果行已满
        self.result_group = VGroup(*self.result_cells)
        final_status = make_bottom_status("拆完！结果：7 5 8 2 4 1（倒着出来的）")
        self.play(Transform(self.model_status, final_status), run_time=0.5)
        self.wait(0.6)

    # ------------------------------------------------------------------ 镜头 7
    def show_code_mapping(self):
        self.play(FadeOut(self.op_text), FadeOut(self.model_status), run_time=0.4)

        # 重新亮出完整 142857 作为"输入"，与结果行并排
        self.play(
            LaggedStart(*[FadeIn(cell, shift=UP * 0.15) for cell in self.cells], lag_ratio=0.1),
            run_time=0.8,
        )
        self.wait(0.2)

        left_group = VGroup(self.cell_group, self.result_group)
        code_lines = [
            "int n = 142857;",
            "while (n > 0) {",
            "    int d = n % 10;",
            "    cout << d;",
            "    n = n / 10;",
            "}",
        ]
        complexity_lines = [
            "口诀：% 取个位，/ 去个位，循环拆完",
            "拆出的顺序：从个位到高位",
        ]
        _, code_group = show_code_panel(self, code_lines, complexity_lines, left_group)
        self.code_group = code_group

    # ------------------------------------------------------------------ 镜头 8
    def show_conclusion(self):
        self.play(FadeOut(self.code_group), FadeOut(self.cell_group), FadeOut(self.result_group), run_time=0.5)

        # 结果行重建于中央
        result_cells = [self._make_result_cell(v) for v in [7, 5, 8, 2, 4, 1]]
        result_group = VGroup(*result_cells).arrange(RIGHT, buff=0.22).move_to(ORIGIN + DOWN * 0.9)
        self.play(FadeIn(result_group, shift=UP * 0.15), run_time=0.5)
        self.wait(0.2)

        line1 = Text("% 取个位，/ 去个位，循环拆完", font=FONT, font_size=32, color=WHITE)
        line2 = Text("拆出来的顺序是倒着的：7 5 8 2 4 1", font=FONT, font_size=32, color="#bbf7d0")
        conclusion = VGroup(line1, line2).arrange(DOWN, buff=0.2)
        conclusion.move_to(EXPLANATION_Y)
        self.play(FadeIn(conclusion, shift=UP * 0.15), run_time=0.7)
        self.wait(0.5)

        status = make_bottom_status("% 取个位，/ 去个位，循环拆完 → 拆出来是倒着的")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.5)
        self.wait(2.5)
