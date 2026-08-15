"""0-1 背包问题：选或不选，填表找最大值。

镜头：开场 → 数据建模（物品卡 + 背包容量）→ 逐格填表（来源箭头 + 当前格高亮
+ 计算式 + 写入）→ 结论 → C++ 代码映射。
骨架：B 类表格递推（table_dp）2D 变体：行 = 考虑前 i 件物品，列 = 容量 j。
实例：物品1(重2值3)、物品2(重1值2)、物品3(重3值4)，容量 0~4，答案 dp[3][4]=6。
"""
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

from theme import (  # noqa: E402
    BACKGROUND,
    CELL_FILL,
    CELL_STROKE,
    FONT,
    MONO_FONT,
    MUTED,
)
from scene_shell import (  # noqa: E402
    fade_out_many,
    make_final_caption,
    show_intro,
    shrink_title_to_top,
)
from code_panel import show_code_panel  # noqa: E402

KNOWN_FILL = "#15803d"
KNOWN_STROKE = "#bbf7d0"
FOCUS_FILL = "#0f766e"
FOCUS_STROKE = "#5eead4"
SOURCE_NOT_TAKE = "#fbbf24"
SOURCE_TAKE = "#38bdf8"
FORMULA_FILL = "#172554"
FORMULA_STROKE = "#93c5fd"
CODE_HIGHLIGHT = "#fef3c7"

CELL_W = 0.82
CELL_H = 0.58
CELL_GAP = 0.09
GRID_X0 = -1.75
GRID_Y0 = 0.30
CALC_Y = DOWN * 2.85
VALUE_FONT = 20
HEADING_Y = UP * 2.28


class KnapsackVisualization(Scene):
    """0-1 背包填表递推。镜头：开场 / 建模 / 逐格填表 / 结论 / 代码映射。"""

    def construct(self):
        self.camera.background_color = BACKGROUND
        self.weights = {1: 2, 2: 1, 3: 3}
        self.values = {1: 3, 2: 2, 3: 4}
        self.dp = [
            [0, 0, 0, 0, 0],
            [0, 0, 3, 3, 3],
            [0, 2, 3, 5, 5],
            [0, 2, 3, 5, 6],
        ]

        title, subtitle = self.show_intro()
        shrink_title_to_top(self, VGroup(title, subtitle))

        caption, cards = self.show_model()
        grid, cells = self.build_grid()

        self.play(FadeOut(caption), FadeOut(cards), run_time=0.4)
        self.play(
            LaggedStart(*[FadeIn(cell, shift=UP * 0.1) for cell in grid], lag_ratio=0.03),
            run_time=1.0,
        )
        self.wait(0.3)

        heading, status = self.show_process(grid, cells)
        caption = self.show_conclusion(cells)
        fade_out_many(self, heading, status, caption, run_time=0.4)
        self.show_code_mapping(grid)

    # ------------------------------------------------------------------
    # 镜头一：开场
    # ------------------------------------------------------------------
    def show_intro(self):
        title, subtitle = show_intro(
            self,
            "0-1 背包问题",
            "每件物品只能选一次，装得下价值最大",
            title_size=52,
        )
        self.wait(0.5)
        return title, subtitle

    # ------------------------------------------------------------------
    # 镜头二：数据建模
    # ------------------------------------------------------------------
    def show_model(self):
        caption = Text(
            "背包容量 4：3 件物品，每件选或不选",
            font=FONT, font_size=27, color=WHITE,
        )
        caption.move_to(UP * 1.55)
        cards = VGroup()
        for idx, (w, v) in enumerate([(2, 3), (1, 2), (3, 4)]):
            box = RoundedRectangle(
                width=3.3, height=1.55, corner_radius=0.1,
                stroke_width=2.2, stroke_color=CELL_STROKE,
                fill_color=CELL_FILL, fill_opacity=1,
            )
            label = Text(
                f"物品{idx + 1}\n重量 {w}    价值 {v}",
                font=FONT, font_size=23, color=WHITE, line_spacing=0.7,
            )
            label.move_to(box.get_center())
            cards.add(VGroup(box, label))
        cards.arrange(RIGHT, buff=0.55).move_to(DOWN * 0.35)
        self.play(FadeIn(caption, shift=UP * 0.1), run_time=0.5)
        self.play(
            LaggedStart(*[FadeIn(card, shift=UP * 0.2) for card in cards], lag_ratio=0.16),
            run_time=1.2,
        )
        self.wait(0.6)
        return caption, cards

    # ------------------------------------------------------------------
    # 表格结构：行 = 前 i 件（i=0..3），列 = 容量 j（j=0..4）
    # ------------------------------------------------------------------
    def build_grid(self):
        cells = {}
        grid = VGroup()
        for i in range(4):
            for j in range(5):
                cell = self.make_dp_cell(i, j)
                cells[(i, j)] = cell
                grid.add(cell)

        row_headers = VGroup()
        row_texts = ["空背包", "物1 重2值3", "物2 重1值2", "物3 重3值4"]
        for i in range(4):
            label = Text(row_texts[i], font=FONT, font_size=16, color=MUTED)
            label.next_to(cells[(i, 0)], LEFT, buff=0.24)
            row_headers.add(label)

        col_headers = VGroup()
        for j in range(5):
            label = Text(str(j), font=MONO_FONT, weight="BOLD", font_size=20, color="#bae6fd")
            label.next_to(cells[(0, j)], UP, buff=0.2)
            col_headers.add(label)
        corner = Text("容量 j", font=FONT, font_size=15, color=MUTED)
        corner.next_to(col_headers[0], LEFT, buff=0.4, aligned_edge=DOWN)

        headers = VGroup(row_headers, col_headers, corner)
        grid.add(headers)
        return grid, cells

    def make_dp_cell(self, i, j):
        box = RoundedRectangle(
            width=CELL_W, height=CELL_H, corner_radius=0.08,
            stroke_width=2.0, stroke_color=CELL_STROKE,
            fill_color=CELL_FILL, fill_opacity=1,
        )
        value = Text("?", font=MONO_FONT, weight="BOLD", font_size=VALUE_FONT, color=WHITE)
        box.move_to(self.cell_center(i, j))
        value.move_to(box.get_center())
        return VGroup(box, value)

    def cell_center(self, i, j):
        x = GRID_X0 + j * (CELL_W + CELL_GAP) + CELL_W / 2
        y = GRID_Y0 - i * (CELL_H + CELL_GAP) - CELL_H / 2
        return np.array([x, y, 0.0])

    def reveal_cell_value(self, cell, value):
        new_value = Text(value, font=MONO_FONT, weight="BOLD", font_size=VALUE_FONT, color=WHITE)
        new_value.move_to(cell[1].get_center())
        return AnimationGroup(
            cell[0].animate.set_fill(KNOWN_FILL, opacity=1).set_stroke(KNOWN_STROKE, width=2.6),
            Transform(cell[1], new_value),
        )

    # ------------------------------------------------------------------
    # 镜头三：逐格填表
    # ------------------------------------------------------------------
    def show_process(self, grid, cells):
        heading = Text(
            "每格 dp[i][j]：放不下 → 抄上一行；放得下 → 比一比选大的",
            font=FONT, font_size=23, color=WHITE,
        )
        heading.move_to(HEADING_Y)
        formula_card = self.make_formula_card()
        formula_card.next_to(heading, DOWN, buff=0.2)
        self.play(FadeIn(heading, shift=UP * 0.1), FadeIn(formula_card, shift=UP * 0.1), run_time=0.7)
        self.wait(0.5)

        status = Text("放不下就抄上一行，放得下就比一比选大的", font=FONT, font_size=26, color=WHITE)
        status.to_edge(DOWN, buff=0.42)
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.5)

        self.play(
            LaggedStart(*[self.reveal_cell_value(cells[(0, j)], "0") for j in range(5)], lag_ratio=0.09),
            run_time=1.0,
        )
        self.wait(0.25)
        self.play(FadeOut(formula_card), run_time=0.3)

        for i in range(1, 4):
            w_i = self.weights[i]
            v_i = self.values[i]
            for j in range(5):
                above = cells[(i - 1, j)]
                target = cells[(i, j)]
                if j < w_i:
                    arrows = VGroup(self.make_copy_arrow(above, target))
                    calc = Text("放不下：抄上一行", font=FONT, font_size=23, color=SOURCE_NOT_TAKE)
                else:
                    take_src = cells[(i - 1, j - w_i)]
                    arrows = self.make_max_arrows(above, take_src, target)
                    calc = self.make_max_calc(
                        str(self.dp[i - 1][j]),
                        f"{self.dp[i - 1][j - w_i]}+{v_i}",
                        str(self.dp[i][j]),
                    )
                calc.move_to(CALC_Y)
                self.play(
                    FadeIn(arrows),
                    target[0].animate.set_fill(FOCUS_FILL, opacity=1).set_stroke(FOCUS_STROKE, width=3.1),
                    run_time=0.35,
                )
                self.play(
                    self.reveal_cell_value(target, str(self.dp[i][j])),
                    FadeIn(calc, shift=UP * 0.08),
                    run_time=0.32,
                )
                self.play(FadeOut(arrows), FadeOut(calc), run_time=0.18)
                self.wait(0.1)

        self.wait(0.4)
        return heading, status

    def make_formula_card(self):
        box = RoundedRectangle(
            width=8.2, height=0.8, corner_radius=0.1,
            stroke_width=2.2, stroke_color=FORMULA_STROKE,
            fill_color=FORMULA_FILL, fill_opacity=0.98,
        )
        text = Text(
            "dp[i][j] = max( 不拿 dp[i-1][j] , 拿 dp[i-1][j-w[i]] + v[i] )",
            font=MONO_FONT, weight="BOLD", font_size=18, color=WHITE,
        )
        text.move_to(box.get_center())
        return VGroup(box, text)

    def make_copy_arrow(self, source_cell, target_cell):
        return Arrow(
            source_cell.get_top() + UP * 0.08,
            target_cell.get_top() + UP * 0.08,
            buff=0.05, color=SOURCE_NOT_TAKE, stroke_width=3,
            max_tip_length_to_length_ratio=0.14,
        )

    def make_max_arrows(self, notake_cell, take_cell, target_cell):
        notake_arrow = Arrow(
            notake_cell.get_top() + UP * 0.08,
            target_cell.get_top() + LEFT * 0.16 + UP * 0.08,
            buff=0.05, color=SOURCE_NOT_TAKE, stroke_width=3,
            max_tip_length_to_length_ratio=0.14,
        )
        take_arrow = Arrow(
            take_cell.get_top() + UP * 0.08,
            target_cell.get_top() + RIGHT * 0.16 + UP * 0.08,
            buff=0.05, color=SOURCE_TAKE, stroke_width=3,
            max_tip_length_to_length_ratio=0.14,
        )
        return VGroup(notake_arrow, take_arrow)

    def make_max_calc(self, notake, take_expr, result):
        return VGroup(
            Text("max(", font=MONO_FONT, weight="BOLD", font_size=22, color=WHITE),
            Text(notake, font=MONO_FONT, weight="BOLD", font_size=22, color=SOURCE_NOT_TAKE),
            Text(", ", font=MONO_FONT, weight="BOLD", font_size=22, color=WHITE),
            Text(take_expr, font=MONO_FONT, weight="BOLD", font_size=22, color=SOURCE_TAKE),
            Text(") = ", font=MONO_FONT, weight="BOLD", font_size=22, color=WHITE),
            Text(result, font=MONO_FONT, weight="BOLD", font_size=22, color=CODE_HIGHLIGHT),
        ).arrange(RIGHT, buff=0.06)

    # ------------------------------------------------------------------
    # 镜头四：结论
    # ------------------------------------------------------------------
    def show_conclusion(self, cells):
        final_cell = cells[(3, 4)]
        self.play(
            final_cell[0].animate.set_fill(KNOWN_FILL, opacity=1).set_stroke("#4ade80", width=3.6),
            run_time=0.4,
        )
        caption = make_final_caption(
            "答案 6：选 物品2(重1值2) + 物品3(重3值4)，价值 2 + 4 = 6",
            color="#bbf7d0", font_size=28,
        )
        caption.move_to(CALC_Y)
        self.play(FadeIn(caption, shift=UP * 0.1), run_time=0.6)
        self.wait(0.7)
        return caption

    # ------------------------------------------------------------------
    # 镜头五：代码映射
    # ------------------------------------------------------------------
    def show_code_mapping(self, left_group):
        code_lines = [
            "int w[4] = {0, 2, 1, 3};",
            "int v[4] = {0, 3, 2, 4};",
            "int dp[5][5] = {};",
            "for (int i = 1; i <= 3; ++i)",
            "    for (int j = 1; j <= 4; ++j)",
            "        if (j < w[i]) dp[i][j] = dp[i-1][j];",
            "        else dp[i][j] = max(dp[i-1][j], dp[i-1][j-w[i]] + v[i]);",
            "cout << dp[3][4];",
        ]
        complexity_lines = [
            "时间 O(n x 容量)，空间 O(n x 容量)",
            "每件物品：选或不选，比一比选大的",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            left_group,
            code_size=19,
            left_scale=0.55,
            left_buff=0.6,
            right_buff=0.4,
            panel_shift=UP * 0.12,
            complexity_anchor="right",
            complexity_buff=0.5,
        )
        self.wait(0.5)
