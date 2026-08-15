"""01 背包：选或不选（C09-06，V2 翻新）。

由 algorithm-manim-builder 翻新重做：旧版 `dynamic_programming_scenes.py::DpKnapsackChoiceVisualization`
保留不删；本场景套 B 类表格递推骨架（table_dp_skeleton）+ 公共件（scene_shell / code_panel /
stage_bars / theme）。单行表变两行容量表：i-1 行已知、i 行待填，来源箭头从"上一行同列 /
上一行 j−w"进入当前格。

镜头：开场 → 状态含义与容量表建模 → 不选（继承上一行）→ 选（j−w 加价值，双候选同屏）→
两候选取最大 → 容量不足选分支消失 + 整行补齐 → C++ 代码映射。

演示数据：物品 i 重量 3 价值 5；容量 j = 0..6；
dp[i-1] = [0,4,4,6,9,9,10]；dp[i]   = [0,4,4,6,9,9,11]。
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
    COMPARE_FILL,
    FONT,
    MONO_FONT,
    MUTED,
    POINTER_BLUE,
    SORTED_FILL,
    SWAP_FILL,
)
from scene_shell import show_intro, shrink_title_to_top  # noqa: E402
from stage_bars import make_bottom_status  # noqa: E402
from code_panel import show_code_panel  # noqa: E402

# ---- 表格语义色 ----
KNOWN_FILL = "#2563eb"          # i-1 行已知值（蓝）
KNOWN_STROKE = "#93c5fd"
DONE_STROKE = "#bbf7d0"         # 完成格描边
SKIP_COLOR = POINTER_BLUE       # 不选候选来源（蓝）
SKIP_LIGHT = "#93c5fd"
TAKE_COLOR = SWAP_FILL          # 选候选来源（橙）
TAKE_LIGHT = "#fed7aa"
ERR_RED = "#fca5a5"             # 容量不足 ✗


class DpKnapsackChoiceVisualizationV2(Scene):
    """两行容量表：i-1 行已知，i 行由两个候选取最大填出。"""

    # 表格几何：7 列 × 2 行（列心 x = (c-3)*0.63；行距 1.55 给来源箭头留可视长度，
    # 480p 下线描边会掉饱和，箭头必须够长才清晰）
    COL_X = [(c - 3) * 0.63 for c in range(7)]
    ROW0_Y = 0.60
    ROW1_Y = -0.95
    ROW0_VALUES = ["0", "4", "4", "6", "9", "9", "10"]
    ROW1_VALUES = ["0", "4", "4", "6", "9", "9", "11"]
    CELL_SIDE = 0.58

    def construct(self):
        self.camera.background_color = BACKGROUND
        title, subtitle = show_intro(
            self, "01 背包：选或不选", "每件物品最多一次，两个候选都来自上一行", title_size=47
        )
        shrink_title_to_top(self, VGroup(title, subtitle))
        self.wait(0.15)

        self.show_model()
        self.show_skip()
        self.show_take()
        self.show_max()
        self.show_insufficient()
        self.show_code_mapping()

    # ------------------------------------------------------------------
    # 小部件
    # ------------------------------------------------------------------

    def make_tag(self, text, width, stroke, font_size=22, fill=CELL_FILL,
                 height=0.6, color=WHITE):
        """解释卡片：圆角框 + 居中文字（文字用 FONT，可含中文）。"""
        box = RoundedRectangle(
            width=width, height=height, corner_radius=0.09,
            stroke_width=2.2, stroke_color=stroke,
            fill_color=fill, fill_opacity=1,
        )
        label = Text(text, font=FONT, font_size=font_size, color=color)
        label.move_to(box.get_center())
        return VGroup(box, label)

    def make_cell(self, value, fill=CELL_FILL, stroke=CELL_STROKE, font_size=20):
        """容量表单元格：圆角框 + 值文字（值可能是数字或 ?）。"""
        box = RoundedRectangle(
            width=self.CELL_SIDE, height=self.CELL_SIDE, corner_radius=0.07,
            stroke_width=2.1, stroke_color=stroke,
            fill_color=fill, fill_opacity=1,
        )
        text = Text(str(value), font=MONO_FONT, weight="BOLD",
                    font_size=font_size, color=WHITE)
        text.move_to(box.get_center())
        return VGroup(box, text)

    def reveal_cell(self, cell, value):
        """把格值变为确定值并染完成绿。"""
        new_value = Text(str(value), font=MONO_FONT, weight="BOLD",
                         font_size=20, color=WHITE)
        new_value.move_to(cell[1].get_center())
        return AnimationGroup(
            cell[0].animate.set_fill(SORTED_FILL, opacity=1).set_stroke(DONE_STROKE, width=2.8),
            Transform(cell[1], new_value),
        )

    def show_status(self, text, color=WHITE):
        """底部状态总结，逐镜更新（Transform 保留位置）。"""
        new = make_bottom_status(text, font_size=25, color=color)
        if getattr(self, "_status", None) is None:
            self._status = new
            self.play(FadeIn(self._status, shift=UP * 0.15), run_time=0.4)
        else:
            self.play(Transform(self._status, new), run_time=0.4)

    # ------------------------------------------------------------------
    # 镜头 1：状态含义 + 容量表建模
    # ------------------------------------------------------------------

    def show_model(self):
        self.state_card = self.make_tag(
            "dp[i][j] = 前 i 件物品装入容量 j 的最大价值",
            width=7.0, stroke=POINTER_BLUE, font_size=21,
        )
        self.state_card.move_to(UP * 2.35)
        self.item_card = self.make_tag(
            "当前物品 i：重量 3，价值 5",
            width=4.8, stroke=COMPARE_FILL, font_size=21,
        )
        self.item_card.move_to(UP * 1.70)

        self.play(FadeIn(self.state_card, shift=UP * 0.1), run_time=0.5)
        self.wait(0.5)
        self.play(FadeIn(self.item_card, shift=UP * 0.08), run_time=0.45)
        self.wait(0.3)

        # 两行容量表：i-1 行已知蓝、i 行待填
        self.grid = VGroup()
        for r, y, values in (
            (0, self.ROW0_Y, self.ROW0_VALUES),
            (1, self.ROW1_Y, ["?"] * 7),
        ):
            for c, x in enumerate(self.COL_X):
                fill = KNOWN_FILL if r == 0 else CELL_FILL
                stroke = KNOWN_STROKE if r == 0 else CELL_STROKE
                cell = self.make_cell(values[c], fill=fill, stroke=stroke)
                cell.move_to([x, y, 0])
                self.grid.add(cell)
        self.play(
            LaggedStart(*[FadeIn(cell, shift=UP * 0.08) for cell in self.grid],
                        lag_ratio=0.05),
            run_time=0.9,
        )

        self.cap_labels = VGroup(*[
            Text(str(c), font=MONO_FONT, font_size=16, color=MUTED)
            .next_to(self.grid[c], UP, buff=0.06)
            for c in range(7)
        ])
        self.tag_i1 = Text("i-1 行", font=FONT, font_size=16, color=SKIP_LIGHT) \
            .next_to(self.grid[0], LEFT, buff=0.42)
        self.tag_i = Text("i 行", font=FONT, font_size=16, color=MUTED) \
            .next_to(self.grid[7], LEFT, buff=0.42)
        self.play(FadeIn(self.cap_labels), FadeIn(self.tag_i1), FadeIn(self.tag_i),
                  run_time=0.5)
        self.wait(0.6)

        self.show_status("上一行 = 已处理完前 i-1 件的答案，i 行待填", color=MUTED)
        self.wait(0.8)

    # ------------------------------------------------------------------
    # 镜头 2：不选——继承上一行同容量格
    # ------------------------------------------------------------------

    def show_skip(self):
        # 来源格 = 上一行同容量格（i-1, j=6）= 10
        self.skip_source = self.grid[6]
        self.play(self.skip_source[0].animate.set_stroke(SKIP_LIGHT, width=3.2),
                  run_time=0.45)
        self.wait(0.3)
        self.skip_arrow = Arrow(
            self.skip_source.get_bottom(), self.grid[13].get_top(),
            buff=0.05, color=SKIP_COLOR, stroke_width=5,
            max_tip_length_to_length_ratio=0.16,
        )
        self.skip_label = Text("不选：继承 10", font=FONT, font_size=20, color=SKIP_LIGHT)
        self.skip_label.move_to(RIGHT * 4.2 + UP * 0.35)
        self.play(Create(self.skip_arrow), FadeIn(self.skip_label), run_time=0.7)
        self.show_status("不选：dp[i][j] = dp[i-1][j]，直接继承同容量格", color=SKIP_LIGHT)
        self.wait(1.4)

    # ------------------------------------------------------------------
    # 镜头 3：选——容量足够时从上一行 j−w 加价值
    # ------------------------------------------------------------------

    def show_take(self):
        # 来源格 = 上一行 j−w 格（i-1, j=3）= 6，加价值 5 → 11
        self.take_source = self.grid[3]
        self.play(self.take_source[0].animate.set_stroke(TAKE_LIGHT, width=3.2),
                  run_time=0.45)
        self.wait(0.3)
        self.take_arrow = Arrow(
            self.take_source.get_bottom(), self.grid[13].get_top(),
            buff=0.05, color=TAKE_COLOR, stroke_width=5, path_arc=0.45,
            max_tip_length_to_length_ratio=0.16,
        )
        self.take_label = Text("选：6 + 5 = 11", font=FONT, font_size=20, color=TAKE_LIGHT)
        self.take_label.move_to(RIGHT * 1.5 + DOWN * 1.6)
        self.play(Create(self.take_arrow), FadeIn(self.take_label), run_time=0.7)
        self.show_status("选：dp[i][j] = dp[i-1][j-w] + v[i]，加价值", color=TAKE_LIGHT)
        self.wait(1.4)

    # ------------------------------------------------------------------
    # 镜头 4：两候选取最大，当前格变绿
    # ------------------------------------------------------------------

    def show_max(self):
        self.play(FadeOut(self.skip_arrow), FadeOut(self.take_arrow),
                  FadeOut(self.skip_label), FadeOut(self.take_label),
                  run_time=0.25)
        self.play(self.skip_source[0].animate.set_stroke(KNOWN_STROKE, width=2.1),
                  self.take_source[0].animate.set_stroke(KNOWN_STROKE, width=2.1),
                  run_time=0.3)

        result = self.make_tag("max(10, 11) = 11", width=4.2,
                               stroke=DONE_STROKE, fill=SORTED_FILL, font_size=22)
        result.move_to(DOWN * 1.85)
        self.play(FadeIn(result, shift=UP * 0.08), run_time=0.5)
        self.wait(0.5)
        self.play(self.reveal_cell(self.grid[13], "11"), run_time=0.55)
        self.show_status("两个来源都在 i-1 行：当前物品不会被重复使用")
        self.wait(1.4)
        self.play(FadeOut(result), run_time=0.3)

    # ------------------------------------------------------------------
    # 镜头 5：容量不足时选分支消失 + 整行补齐
    # ------------------------------------------------------------------

    def show_insufficient(self):
        # j=2：w=3 > 2，选分支不合法，只能继承 dp[i-1][2] = 4
        target = self.grid[9]
        self.play(target[0].animate.set_stroke(COMPARE_FILL, width=3.2), run_time=0.4)
        ghost = Text("选：需要容量 3 > 2", font=FONT, font_size=20, color=TAKE_LIGHT)
        ghost.move_to(RIGHT * 1.4 + DOWN * 1.7)
        # ✗ 顶替格内 "?"，表示该位置"选"分支不合法
        x_mark = Text("✗", font=FONT, weight="BOLD", font_size=30, color=ERR_RED)
        x_mark.move_to(target.get_center())
        self.play(FadeIn(ghost, shift=UP * 0.08), Transform(target[1], x_mark),
                  run_time=0.55)
        self.show_status("容量不足：选分支消失，只能继承 dp[i-1][2] = 4", color=ERR_RED)
        self.wait(1.2)
        self.play(FadeOut(ghost), run_time=0.25)
        # 继承 4：✗ 换成确定值并染完成绿
        new_value = Text("4", font=MONO_FONT, weight="BOLD", font_size=20, color=WHITE)
        new_value.move_to(target.get_center())
        self.play(Transform(target[1], new_value),
                  target[0].animate.set_fill(SORTED_FILL, opacity=1)
                  .set_stroke(DONE_STROKE, width=2.8),
                  run_time=0.5)

        # 整行补齐：j=0,1,3,4,5 → 0,4,6,9,9（j=2、j=6 已确定）
        remaining = [(0, "0"), (1, "4"), (3, "6"), (4, "9"), (5, "9")]
        self.play(
            LaggedStart(*[self.reveal_cell(self.grid[7 + col], val)
                          for col, val in remaining], lag_ratio=0.12),
            run_time=1.1,
        )
        self.show_status("第 i 行全部确定：每格都是上一行两个候选的最大值")
        self.wait(0.8)

    # ------------------------------------------------------------------
    # 镜头 6：C++ 代码映射
    # ------------------------------------------------------------------

    def show_code_mapping(self):
        # 底部状态淡出：复杂度卡携带结论文案，避免与居中状态重叠
        self.play(FadeOut(self.state_card), FadeOut(self.item_card),
                  FadeOut(self.cap_labels), FadeOut(self.tag_i1), FadeOut(self.tag_i),
                  FadeOut(self._status), run_time=0.35)

        code_lines = [
            "for (int i = 1; i <= n; ++i)",
            "    for (int j = 0; j <= W; ++j) {",
            "        dp[i][j] = dp[i-1][j];",
            "        if (j >= w[i])",
            "            dp[i][j] = max(dp[i][j],",
            "                           dp[i-1][j-w[i]] + v[i]);",
            "    }",
        ]
        complexity_lines = [
            "不选：继承上一行；容量足够才可选",
            "两来源都在 i-1 行：物品不会重复使用",
            "时间 O(n·W)，空间 O(n·W)",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            self.grid,
            code_size=21,
            left_scale=0.8,
            left_buff=0.5,
            code_title_size=28,
            complexity_size=24,
            complexity_anchor="right",
            complexity_buff=0.5,
        )
