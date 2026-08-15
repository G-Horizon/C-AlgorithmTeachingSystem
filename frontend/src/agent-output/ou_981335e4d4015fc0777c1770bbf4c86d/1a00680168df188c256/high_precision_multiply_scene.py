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
    pointer_position,
    reset_cell,
)
from scene_shell import show_intro, shrink_title_to_top  # noqa: E402
from code_panel import show_code_panel  # noqa: E402
from theme import (  # noqa: E402
    BACKGROUND,
    COMPARE_FILL,
    FONT,
    MONO_FONT,
    MUTED,
    POINTER_BLUE,
)

CARRY_FILL = "#7c3aed"
CARRY_STROKE = "#ddd6fe"
RESULT_FILL = "#0f766e"
RESULT_STROKE = "#5eead4"
MULTIPLY_FILL = "#c2410c"
MULTIPLY_STROKE = "#fed7aa"


class HighPrecisionMultiplyVisualization(Scene):
    """高精度乘法（大整数 × 小整数）：反向存储 + 逐位 t=a[i]*b+carry + 剩余进位。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        title, subtitle = self.show_intro()
        shrink_title_to_top(self, VGroup(title, subtitle))

        self.show_reverse_storage()

        a_row, c_row, multiplier_card, carry_group, formula, status = self.show_model()
        self.show_process(a_row, c_row, multiplier_card, carry_group, formula, status)

        self.show_code_mapping(
            VGroup(a_row, c_row, multiplier_card, carry_group, status, formula)
        )

    def show_intro(self):
        title, subtitle = show_intro(
            self,
            "高精度乘法 Big Integer × Small Int",
            "大数乘小数：每位 t = a[i]×b + carry，留个位、传进位",
            title_size=48,
        )
        return title, subtitle

    def show_reverse_storage(self):
        normal = Text("示例：12345 × 12", font=FONT, font_size=36, color=WHITE)
        normal.move_to(UP * 1.45)

        vertical = VGroup(
            Text("  12345", font=MONO_FONT, font_size=44, color=WHITE),
            Text("*    12", font=MONO_FONT, font_size=44, color=WHITE),
            Line(LEFT * 1.6, RIGHT * 1.6, color=MUTED, stroke_width=3),
            Text("148140", font=MONO_FONT, font_size=44, color="#bbf7d0"),
        ).arrange(DOWN, aligned_edge=RIGHT, buff=0.12)
        vertical.next_to(normal, DOWN, buff=0.32)

        reverse_a = Text("12345 → a = [5, 4, 3, 2, 1]", font=MONO_FONT, font_size=29, color="#bae6fd")
        multiplier_b = Text("b = 12", font=MONO_FONT, font_size=29, color="#fed7aa")
        reverse_group = VGroup(reverse_a, multiplier_b).arrange(DOWN, aligned_edge=LEFT, buff=0.2)
        reverse_group.next_to(vertical, DOWN, buff=0.42)

        hint = Text("大整数反向存储；b 是普通整数", font=FONT, font_size=28, color=MUTED)
        hint.next_to(reverse_group, DOWN, buff=0.34)

        self.play(FadeIn(normal, shift=UP * 0.15), FadeIn(vertical, shift=UP * 0.2), run_time=0.85)
        self.play(FadeIn(reverse_group, shift=UP * 0.18), Write(hint), run_time=0.85)
        self.wait(0.8)
        self.play(FadeOut(VGroup(normal, vertical, reverse_group, hint)), run_time=0.4)

    def show_model(self):
        a_row = self.make_digit_row("a", [5, 4, 3, 2, 1], UP * 1.25, "12345 反向数组")
        c_row = self.make_digit_row("c", [" "] * 6, DOWN * 0.18, "结果先反向生成")
        rows = VGroup(a_row, c_row)

        multiplier_card = self.make_multiplier_card(12)
        multiplier_card.to_edge(RIGHT, buff=0.72).shift(UP * 1.38)

        carry_box, carry_text = self.make_carry_badge(0)
        carry_group = VGroup(carry_box, carry_text)
        carry_group.next_to(multiplier_card, DOWN, buff=0.32)

        formula = Text("每一位都做：t = a[i] * b + carry", font=FONT, font_size=28, color=WHITE)
        formula.move_to(DOWN * 2.52)
        status = Text("b 是普通整数，a 的每一位依次和它相乘", font=FONT, font_size=27, color=MUTED)
        status.next_to(formula, UP, buff=0.16)

        self.play(
            LaggedStart(
                FadeIn(a_row, shift=UP * 0.2),
                FadeIn(c_row, shift=UP * 0.2),
                FadeIn(multiplier_card, shift=LEFT * 0.15),
                FadeIn(carry_group, shift=LEFT * 0.15),
                lag_ratio=0.15,
            ),
            run_time=1.1,
        )
        self.play(Write(status), FadeIn(formula), run_time=0.7)

        return a_row, c_row, multiplier_card, carry_group, formula, status

    def show_process(self, a_row, c_row, multiplier_card, carry_group, formula, status):
        a_digits = [5, 4, 3, 2, 1]
        multiplier = 12

        a_positions = [cell.get_center() for cell in a_row.cells]
        c_positions = [cell.get_center() for cell in c_row.cells]
        pointer = make_pointer("i", POINTER_BLUE).scale(0.86)
        pointer.move_to(pointer_position(a_positions[0]))
        self.play(FadeIn(pointer), run_time=0.35)

        carry = 0
        for i, digit_value in enumerate(a_digits):
            t = digit_value * multiplier + carry
            result_digit = t % 10
            next_carry = t // 10
            fast = i >= 2

            self.play(
                pointer.animate.move_to(pointer_position(a_positions[i])),
                run_time=0.24 if fast else 0.38,
            )

            next_formula = Text(
                f"i={i}: t = {digit_value} × {multiplier} + {carry} = {t}，写 {result_digit}，进位 {next_carry}",
                font=FONT,
                font_size=27,
                color=WHITE,
            )
            next_formula.move_to(formula.get_center())

            self.play(
                color_cell(a_row.cells[i], COMPARE_FILL, "#fde68a"),
                multiplier_card[0].animate.set_fill(MULTIPLY_FILL, opacity=1).set_stroke(MULTIPLY_STROKE, width=3.5),
                Transform(formula, next_formula),
                run_time=0.32 if fast else 0.55,
            )

            self.play(
                color_cell(c_row.cells[i], RESULT_FILL, RESULT_STROKE),
                self.update_cell_text(c_row.cells[i], result_digit),
                run_time=0.28 if fast else 0.44,
            )

            self.show_carry_move(i, c_positions, next_carry, fast=fast)

            next_carry_text = Text(f"carry = {next_carry}", font=FONT, font_size=26, color=WHITE)
            next_carry_text.move_to(carry_group[1].get_center())
            self.play(Transform(carry_group[1], next_carry_text), run_time=0.22 if fast else 0.34)

            self.play(
                reset_cell(a_row.cells[i]),
                multiplier_card[0].animate.set_fill(MULTIPLY_FILL, opacity=0.92).set_stroke(MULTIPLY_STROKE, width=2.5),
                mark_sorted(c_row.cells[i]),
                run_time=0.16 if fast else 0.25,
            )
            carry = next_carry

        carry_status = Text("主循环结束，carry = 1，还不能丢掉：继续按十进制拆位", font=FONT, font_size=28, color="#fef3c7")
        carry_status.move_to(status.get_center())
        self.play(Transform(status, carry_status), pointer.animate.move_to(pointer_position(c_positions[5])), run_time=0.55)

        index = len(a_digits)
        while carry > 0:
            result_digit = carry % 10
            next_carry = carry // 10
            split_formula = Text(
                f"剩余进位：{carry} % 10 = {result_digit}，下一轮 carry = {next_carry}",
                font=FONT,
                font_size=28,
                color=WHITE,
            )
            split_formula.move_to(formula.get_center())

            self.play(
                pointer.animate.move_to(pointer_position(c_positions[index])),
                Transform(formula, split_formula),
                run_time=0.4,
            )
            self.play(
                color_cell(c_row.cells[index], RESULT_FILL, RESULT_STROKE),
                self.update_cell_text(c_row.cells[index], result_digit),
                run_time=0.38,
            )
            next_carry_text = Text(f"carry = {next_carry}", font=FONT, font_size=26, color=WHITE)
            next_carry_text.move_to(carry_group[1].get_center())
            self.play(Transform(carry_group[1], next_carry_text), mark_sorted(c_row.cells[index]), run_time=0.34)
            carry = next_carry
            index += 1

        answer = Text("c = [0, 4, 1, 8, 4, 1]，倒序输出 148140", font=FONT, font_size=31, color="#bbf7d0")
        answer.move_to(formula.get_center())
        self.play(Transform(formula, answer), FadeOut(pointer), run_time=0.65)
        self.wait(0.75)

    def make_digit_row(self, name, values, offset, caption):
        cells = [make_array_cell(value).scale(0.86) for value in values]
        cells_group = VGroup(*cells).arrange(RIGHT, buff=0.12).move_to(offset)
        indexes = make_indices([cell.get_center() for cell in cells])

        label = Text(name, font=MONO_FONT, font_size=29, color=WHITE)
        caption_text = Text(caption, font=FONT, font_size=17, color=MUTED)
        label_group = VGroup(label, caption_text).arrange(DOWN, buff=0.08)
        label_group.next_to(cells_group, LEFT, buff=0.32)

        row = VGroup(label_group, cells_group, indexes)
        row.cells = cells
        return row

    def make_multiplier_card(self, multiplier):
        box = RoundedRectangle(
            width=2.05,
            height=0.9,
            corner_radius=0.12,
            stroke_width=2.5,
            stroke_color=MULTIPLY_STROKE,
            fill_color=MULTIPLY_FILL,
            fill_opacity=0.92,
        )
        text = Text(f"b = {multiplier}", font=MONO_FONT, weight="BOLD", font_size=30, color=WHITE)
        text.move_to(box.get_center())
        return VGroup(box, text)

    def make_carry_badge(self, carry):
        box = RoundedRectangle(
            width=2.2,
            height=0.74,
            corner_radius=0.12,
            stroke_width=2.5,
            stroke_color=CARRY_STROKE,
            fill_color=CARRY_FILL,
            fill_opacity=0.94,
        )
        text = Text(f"carry = {carry}", font=FONT, font_size=26, color=WHITE)
        text.move_to(box.get_center())
        return box, text

    def show_carry_move(self, index, positions, carry_value, fast=False):
        if carry_value == 0:
            return
        start = positions[index] + UP * 0.58
        end_index = min(index + 1, len(positions) - 1)
        end = positions[end_index] + UP * 0.58

        dot = Circle(radius=0.11, fill_color=CARRY_FILL, fill_opacity=1, stroke_color=CARRY_STROKE, stroke_width=2)
        label = Text(str(carry_value), font=MONO_FONT, font_size=18, color=CARRY_STROKE)
        label.next_to(dot, UP, buff=0.04)
        token = VGroup(dot, label).move_to(start)

        self.play(FadeIn(token), run_time=0.12 if fast else 0.18)
        self.play(token.animate.move_to(end), run_time=0.25 if fast else 0.36)
        self.play(FadeOut(token), run_time=0.1 if fast else 0.15)

    def update_cell_text(self, cell, value):
        label = Text(str(value), font=FONT, weight="BOLD", font_size=34, color=WHITE)
        label.move_to(cell[0].get_center())
        return Transform(cell[1], label)

    def show_code_mapping(self, scene_group):
        code_lines = [
            "int carry = 0;",
            "for (int i = 0; i < a.size(); i++) {",
            "    int t = a[i] * b + carry;",
            "    c.push_back(t % 10);",
            "    carry = t / 10;",
            "}",
            "while (carry) {",
            "    c.push_back(carry % 10);",
            "    carry /= 10;",
            "}",
        ]
        complexity_lines = [
            "时间复杂度：O(n)，n 为大整数位数",
            "空间复杂度：O(n)，结果数组 c",
            "t = a[i]×b + carry：留个位、传进位",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            scene_group,
            code_size=20,
            complexity_size=22,
            complexity_anchor="left",
            left_scale=0.58,
            left_buff=0.35,
            right_buff=0.95,
            panel_shift=UP * 0.08,
        )
