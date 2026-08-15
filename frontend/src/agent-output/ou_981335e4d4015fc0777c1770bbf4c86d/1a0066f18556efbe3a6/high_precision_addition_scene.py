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
    MONO_FONT,
    MUTED,
    POINTER_BLUE,
)
from scene_shell import show_intro, shrink_title_to_top  # noqa: E402
from code_panel import show_code_panel  # noqa: E402

CARRY_FILL = "#7c3aed"
CARRY_STROKE = "#ddd6fe"
RESULT_FILL = "#0f766e"
RESULT_STROKE = "#5eead4"


class HighPrecisionAdditionVisualization(Scene):
    """高精度加法：拆成一位一位，从个位（下标 0）逐列相加并处理进位。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        title, subtitle = show_intro(
            self,
            "高精度加法 Big Integer Addition",
            "数太大存不下？拆成一位一位，从个位开始相加",
            title_size=47,
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

        self.show_reverse_storage()

        (a_row, b_row, c_row, c_positions, indices, i_pointer,
         carry_group, carry_text, formula) = self.show_model()

        self.show_process(a_row, b_row, c_row, c_positions, indices,
                          i_pointer, carry_group, carry_text, formula)
        self.show_code_mapping(VGroup(a_row, b_row, c_row, indices), formula)

    def show_reverse_storage(self):
        normal_title = Text("输入：456 + 789", font=FONT, font_size=34, color=WHITE)
        normal_title.move_to(UP * 1.3)

        vertical = VGroup(
            Text("  456", font=MONO_FONT, font_size=44, color=WHITE),
            Text("+ 789", font=MONO_FONT, font_size=44, color=WHITE),
            Line(LEFT * 1.3, RIGHT * 1.3, color=MUTED, stroke_width=3),
            Text(" 1245", font=MONO_FONT, font_size=44, color="#bbf7d0"),
        ).arrange(DOWN, aligned_edge=RIGHT, buff=0.12)
        vertical.next_to(normal_title, DOWN, buff=0.35)

        hint = Text("竖式从个位开始加，所以数组让个位站在下标 0", font=FONT, font_size=28, color=MUTED)
        hint.next_to(vertical, DOWN, buff=0.45)

        self.play(FadeIn(normal_title, shift=UP * 0.15), FadeIn(vertical, shift=UP * 0.2), run_time=0.9)
        self.play(Write(hint), run_time=0.8)
        self.wait(0.6)

        reverse_a = Text("456 -> a = [6, 5, 4]", font=MONO_FONT, font_size=29, color="#bae6fd")
        reverse_b = Text("789 -> b = [9, 8, 7]", font=MONO_FONT, font_size=29, color="#fecdd3")
        reverse_group = VGroup(reverse_a, reverse_b).arrange(DOWN, aligned_edge=LEFT, buff=0.22)
        reverse_group.next_to(hint, DOWN, buff=0.38)
        self.play(FadeIn(reverse_group, shift=UP * 0.18), run_time=0.8)
        self.wait(0.7)

        self.play(FadeOut(VGroup(normal_title, vertical, hint, reverse_group)), run_time=0.45)

    def show_model(self):
        c_row = self.make_row("c", [" "] * 4, -1.35)
        c_positions = [cell.get_center() for cell in c_row.cells]

        a_row = self.make_row("a", [6, 5, 4], 1.35, x_positions=c_positions[:3])
        b_row = self.make_row("b", [9, 8, 7], 0.0, x_positions=c_positions[:3])

        indices = VGroup(*[
            Text(str(i), font=FONT, font_size=20, color="#94a3b8").move_to([c_positions[i][0], 2.07, 0])
            for i in range(4)
        ])

        i_pointer = make_pointer("i", POINTER_BLUE)
        place_pointer(i_pointer, c_positions[0])

        carry_box, carry_text = self.make_carry_badge(0)
        carry_group = VGroup(carry_box, carry_text).to_edge(RIGHT, buff=0.6).shift(UP * 2.6)

        formula = Text("", font=FONT, font_size=28, color=WHITE)
        formula.move_to(DOWN * 3.1)

        self.play(
            LaggedStart(
                FadeIn(a_row, shift=UP * 0.2),
                FadeIn(b_row, shift=UP * 0.2),
                FadeIn(c_row, shift=UP * 0.2),
                lag_ratio=0.16,
            ),
            run_time=1.2,
        )
        self.play(FadeIn(indices), FadeIn(i_pointer), FadeIn(carry_group), FadeIn(formula), run_time=0.6)
        self.wait(0.3)
        return a_row, b_row, c_row, c_positions, indices, i_pointer, carry_group, carry_text, formula

    def show_process(self, a_row, b_row, c_row, c_positions, indices, i_pointer,
                     carry_group, carry_text, formula):
        a_digits = [6, 5, 4]
        b_digits = [9, 8, 7]
        carry = 0

        for i in range(3):
            a_val = a_digits[i]
            b_val = b_digits[i]
            total = carry + a_val + b_val
            digit = total % 10
            next_carry = total // 10
            fast = i >= 1

            self.play(i_pointer.animate.move_to(pointer_position(c_positions[i])),
                      run_time=0.22 if fast else 0.36)

            next_formula = Text(
                f"i={i}: t = {carry} + {a_val} + {b_val} = {total}，写 {digit}，进位 {next_carry}",
                font=FONT,
                font_size=28,
                color=WHITE,
            )
            next_formula.move_to(formula.get_center())

            self.play(
                color_cell(a_row.cells[i], COMPARE_FILL, "#fde68a"),
                color_cell(b_row.cells[i], COMPARE_FILL, "#fde68a"),
                Transform(formula, next_formula),
                run_time=0.34 if fast else 0.58,
            )

            self.play(
                color_cell(c_row.cells[i], RESULT_FILL, RESULT_STROKE),
                self.update_cell_text(c_row.cells[i], digit),
                run_time=0.34 if fast else 0.52,
            )

            if next_carry:
                self.show_carry_move(i, c_positions, carry_group)

            next_carry_text = Text(f"carry = {next_carry}", font=FONT, font_size=26, color=WHITE)
            next_carry_text.move_to(carry_text.get_center())
            self.play(Transform(carry_text, next_carry_text), run_time=0.24 if fast else 0.36)

            self.play(
                reset_cell(a_row.cells[i]),
                reset_cell(b_row.cells[i]),
                mark_sorted(c_row.cells[i]),
                run_time=0.18 if fast else 0.28,
            )
            carry = next_carry

        final_note = Text("循环结束 carry = 1，需要补最高位", font=FONT, font_size=30, color="#fef3c7")
        final_note.move_to(formula.get_center())
        self.play(Transform(formula, final_note), run_time=0.55)
        self.play(
            i_pointer.animate.move_to(pointer_position(c_positions[3])),
            color_cell(c_row.cells[3], CARRY_FILL, CARRY_STROKE),
            run_time=0.45,
        )
        self.play(self.update_cell_text(c_row.cells[3], 1), run_time=0.35)
        self.play(mark_sorted(c_row.cells[3]), run_time=0.3)

        answer = Text("c = [5, 4, 2, 1]，倒序输出：1245", font=FONT, font_size=32, color="#bbf7d0")
        answer.move_to(formula.get_center())
        self.play(
            Transform(formula, answer),
            FadeOut(i_pointer),
            FadeOut(carry_group),
            run_time=0.75,
        )
        self.wait(0.7)

    def show_code_mapping(self, rows, formula):
        self.play(FadeOut(formula), run_time=0.4)

        code_lines = [
            "int carry = 0;",
            "for (int i = 0; i < n; ++i) {",
            "    int t = a[i] + b[i] + carry;",
            "    c.push_back(t % 10);",
            "    carry = t / 10;",
            "}",
            "if (carry) c.push_back(carry);",
        ]
        complexity_lines = [
            "结果：456 + 789 = 1245",
            "当前位 t % 10，进位 t / 10",
            "复杂度：O(max(lenA, lenB))",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            rows,
            code_size=22,
            complexity_size=26,
            complexity_anchor="right",
            left_scale=0.66,
            left_buff=0.55,
        )

    def make_row(self, label_text, values, y, x_positions=None):
        cells = [make_array_cell(v) for v in values]
        if x_positions is not None:
            for cell, xp in zip(cells, x_positions):
                cell.move_to([xp[0], y, 0])
        else:
            VGroup(*cells).arrange(RIGHT, buff=0.18).move_to([0, y, 0])
        label = Text(label_text, font=MONO_FONT, font_size=32, color=WHITE)
        label.next_to(VGroup(*cells), LEFT, buff=0.5)
        row = VGroup(label, *cells)
        row.cells = cells
        return row

    def make_carry_badge(self, carry):
        box = RoundedRectangle(
            width=1.8,
            height=0.72,
            corner_radius=0.12,
            stroke_width=2.5,
            stroke_color=CARRY_STROKE,
            fill_color=CARRY_FILL,
            fill_opacity=0.95,
        )
        text = Text(f"carry = {carry}", font=FONT, font_size=26, color=WHITE)
        text.move_to(box.get_center())
        return box, text

    def show_carry_move(self, index, positions, carry_group):
        start = positions[index] + UP * 0.52
        if index + 1 < len(positions):
            end = positions[index + 1] + UP * 0.52
        else:
            end = positions[index] + RIGHT * 1.25 + UP * 0.52

        dot = Circle(radius=0.12, fill_color=CARRY_FILL, fill_opacity=1,
                     stroke_color=CARRY_STROKE, stroke_width=2)
        dot.move_to(start)
        label = Text("进位", font=FONT, font_size=20, color=CARRY_STROKE)
        label.next_to(dot, UP, buff=0.05)
        carry_token = VGroup(dot, label)
        self.play(FadeIn(carry_token), run_time=0.16)
        self.play(carry_token.animate.move_to(end), carry_group.animate.set_color(CARRY_STROKE), run_time=0.38)
        self.play(FadeOut(carry_token), carry_group.animate.set_color(WHITE), run_time=0.16)

    def update_cell_text(self, cell, value):
        label = Text(str(value), font=FONT, weight="BOLD", font_size=38, color=WHITE)
        label.move_to(cell[0].get_center())
        return Transform(cell[1], label)
