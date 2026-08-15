"""最大公约数（辗转相除法）可视化（数论 · 套 A 类骨架 + 公共件）。

镜头：开场 → 建模（两数格 a/b）→ 三轮"取余 → 替换" → 代码映射 → 结论。
主对象是两个数格 a、b，逐轮被替换：a % b 取余得 r（右侧橙色余数格浮现），
然后 a 变成 b、b 变成 r；余数为 0 时答案格 a 高亮绿。

由 algorithm-manim-builder 生产，样式基准见同目录《视频设计.md》。
变量标签 a（蓝）/ b（粉）置于数格下方承担"下标"职责，取余高亮黄承担"指针"职责。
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

from array_widgets import color_cell, make_array_cell, mark_sorted, reset_cell  # noqa: E402
from code_panel import show_code_panel  # noqa: E402
from scene_shell import EXPLANATION_Y, shrink_title_to_top, show_intro  # noqa: E402
from stage_bars import make_bottom_status, make_stage_title  # noqa: E402
from theme import BACKGROUND, COMPARE_FILL, FONT, POINTER_BLUE, POINTER_PINK, SWAP_FILL  # noqa: E402


class GcdVisualization(Scene):
    """辗转相除法：a % b 取余 → a 变 b、b 变余数 → 余数为 0 时 a 即答案。"""

    A0, B0 = 48, 18

    def construct(self):
        self.camera.background_color = BACKGROUND
        self.op_text = Text("", font=FONT, font_size=32, color=WHITE)
        self.op_text.move_to(EXPLANATION_Y)

        self.build_cells()
        self.show_intro()
        self.show_model()
        self.show_process()
        self.show_code_mapping()
        self.show_conclusion()

    # ------------------------------------------------------------------ 准备
    def build_cells(self):
        """预建 a/b 数格与变量标签落点（不加入画面）。"""
        self.a_cell = make_array_cell(self.A0)
        self.b_cell = make_array_cell(self.B0)
        self.a_cell.move_to(LEFT * 3.0 + UP * 0.3)
        self.b_cell.move_to(ORIGIN + UP * 0.3)

        self.a_label = Text("a", font=FONT, font_size=24, color=POINTER_BLUE)
        self.b_label = Text("b", font=FONT, font_size=24, color=POINTER_PINK)
        self.a_label.move_to(self.a_cell.get_center() + DOWN * 0.86)
        self.b_label.move_to(self.b_cell.get_center() + DOWN * 0.86)

    @staticmethod
    def _make_remainder_cell(value):
        """橙色余数格：宽高 1.08、字号 38，色 = 交换/变化橙。"""
        box = RoundedRectangle(
            width=1.08,
            height=1.08,
            corner_radius=0.1,
            stroke_width=2.5,
            stroke_color="#fed7aa",
            fill_color=SWAP_FILL,
            fill_opacity=1,
        )
        number = Text(str(value), font=FONT, weight="BOLD", font_size=38, color=WHITE)
        number.move_to(box.get_center())
        return VGroup(box, number)

    def _number_text(self, value):
        return Text(str(value), font=FONT, weight="BOLD", font_size=38, color=WHITE)

    def _update_cell(self, cell, value):
        new_num = self._number_text(value)
        new_num.move_to(cell[0].get_center())
        return Transform(cell[1], new_num)

    # ------------------------------------------------------------------ 镜头 1
    def show_intro(self):
        title, subtitle = show_intro(
            self,
            "最大公约数 GCD（辗转相除法）",
            "大数 % 小数取余，余数为 0 时的除数就是答案",
            title_size=44,
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

    # ------------------------------------------------------------------ 镜头 2
    def show_model(self):
        stage = make_stage_title("1 认识两个数")
        self.play(FadeIn(stage, shift=RIGHT * 0.2), run_time=0.4)

        self.play(
            LaggedStart(
                FadeIn(self.a_cell, shift=UP * 0.25),
                FadeIn(self.b_cell, shift=UP * 0.25),
                lag_ratio=0.3,
            ),
            run_time=1.0,
        )
        self.play(FadeIn(self.a_label, shift=UP * 0.1), FadeIn(self.b_label, shift=UP * 0.1), run_time=0.5)

        status = make_bottom_status("目标：求 48 和 18 的最大公约数")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.6)
        self.wait(0.4)

        self.model_stage = stage
        self.model_status = status

    # ------------------------------------------------------------------ 镜头 3
    def show_process(self):
        stage = make_stage_title("2 辗转相除")
        self.play(Transform(self.model_stage, stage), run_time=0.5)

        status = make_bottom_status("每轮：a % b 取余 → a 变成 b，b 变成余数")
        self.play(Transform(self.model_status, status), run_time=0.5)

        a, b = self.A0, self.B0
        rounds = []
        while b != 0:
            rounds.append((a, b, a % b))
            a, b = b, a % b
        # rounds: [(48,18,12), (18,12,6), (12,6,0)]；循环后 a = 6（答案）

        pace = [1.0, 0.85, 0.75]
        for idx, (a_val, b_val, r_val) in enumerate(rounds):
            self._play_round(a_val, b_val, r_val, idx, pace[idx])

        self.gcd = a

    def _play_round(self, a_val, b_val, r_val, idx, pct):
        is_first = idx == 0
        is_last = r_val == 0

        # 第 1 拍：取余 —— 两格高亮黄 + 除式文案
        formula = Text(f"{a_val} ÷ {b_val} = {a_val // b_val} 余 {r_val}", font=FONT, font_size=34, color=WHITE)
        formula.move_to(EXPLANATION_Y)
        self.play(
            color_cell(self.a_cell, COMPARE_FILL, "#fde68a"),
            color_cell(self.b_cell, COMPARE_FILL, "#fde68a"),
            Transform(self.op_text, formula),
            run_time=0.6 * pct,
        )

        if is_first:
            tip = Text("先取余：48 ÷ 18 余 12", font=FONT, font_size=26, color="#fde68a")
            tip.next_to(formula, DOWN, buff=0.15)
            self.play(FadeIn(tip, shift=UP * 0.1), run_time=0.5)
            self.wait(0.4)
            self.play(FadeOut(tip), run_time=0.3)

        # 第 2 拍：余数格 r 浮现（右侧橙色）
        r_cell = self._make_remainder_cell(r_val)
        r_cell.move_to(RIGHT * 3.0 + UP * 0.3)
        r_label = Text("r", font=FONT, font_size=24, color="#fdba74")
        r_label.move_to(r_cell.get_center() + DOWN * 0.86)
        self.play(FadeIn(r_cell, shift=UP * 0.25), FadeIn(r_label, shift=UP * 0.1), run_time=0.5 * pct)
        self.wait(0.3 * pct)

        # 第 3 拍：替换 —— a 变 b、b 变 r，余数格淡出
        self.play(reset_cell(self.a_cell), reset_cell(self.b_cell), run_time=0.2 * pct)
        self.play(
            self._update_cell(self.a_cell, b_val),
            self._update_cell(self.b_cell, r_val),
            FadeOut(r_cell),
            FadeOut(r_label),
            run_time=0.7 * pct,
        )

        if is_first:
            tip = Text(f"a 变成 {b_val}，b 变成 {r_val}", font=FONT, font_size=26, color="#fdba74")
            tip.next_to(self.op_text, DOWN, buff=0.15)
            self.play(FadeIn(tip, shift=UP * 0.1), run_time=0.5)
            self.wait(0.3)
            self.play(FadeOut(tip), run_time=0.3)

        if is_last:
            new_status = make_bottom_status("余数是 0，结束！")
        else:
            new_status = make_bottom_status(f"a={b_val}，b={r_val}，继续算")
        self.play(Transform(self.model_status, new_status), run_time=0.4 * pct)
        self.wait(0.25)

    # ------------------------------------------------------------------ 镜头 4
    def show_code_mapping(self):
        self.play(FadeOut(self.op_text), FadeOut(self.model_status), FadeOut(self.model_stage), run_time=0.4)

        caption = Text("a 就是最大公约数", font=FONT, font_size=26, color="#bbf7d0")
        caption.next_to(self.a_cell, UP, buff=0.45)

        left_group = VGroup(self.a_cell, self.b_cell, self.a_label, self.b_label, caption)

        code_lines = [
            "int gcd(int a, int b) {",
            "    while (b != 0) {",
            "        int r = a % b;",
            "        a = b;",
            "        b = r;",
            "    }",
            "    return a;",
        ]
        complexity_lines = [
            "口诀：a % b 取余，a←b、b←余数，直到 b=0",
            "最后 a 就是最大公约数",
        ]
        _, code_group = show_code_panel(self, code_lines, complexity_lines, left_group)
        self.code_group = code_group
        self.caption = caption

    # ------------------------------------------------------------------ 镜头 5
    def show_conclusion(self):
        self.play(FadeOut(self.code_group), FadeOut(self.b_cell), FadeOut(self.b_label), FadeOut(self.caption), run_time=0.5)

        self.play(
            self.a_cell.animate.move_to(ORIGIN + UP * 0.5),
            self.a_label.animate.move_to(ORIGIN + UP * 0.5 + DOWN * 0.86),
            run_time=0.6,
        )
        self.play(mark_sorted(self.a_cell), run_time=0.5)

        line1 = Text("余数为 0，停止", font=FONT, font_size=30, color=WHITE)
        line2 = Text("48 和 18 的最大公约数 = 6", font=FONT, font_size=34, color="#bbf7d0")
        conclusion = VGroup(line1, line2).arrange(DOWN, buff=0.22)
        conclusion.move_to(EXPLANATION_Y)
        self.play(FadeIn(conclusion, shift=UP * 0.15), run_time=0.7)
        self.wait(0.4)

        status = make_bottom_status("最大公约数 = 6（辗转相除，余数变 0 就停）")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.5)
        self.wait(2.0)
