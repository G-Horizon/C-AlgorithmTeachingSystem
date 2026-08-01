from pathlib import Path
import sys
from manim import *

COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path: sys.path.insert(0, str(COMMON_DIR))
from theme import BACKGROUND, FONT, MONO_FONT, MUTED  # noqa: E402

BLUE, BLUE_LIGHT = "#2563eb", "#93c5fd"
GREEN, GREEN_LIGHT = "#15803d", "#bbf7d0"
ORANGE, ORANGE_LIGHT = "#c2410c", "#fed7aa"
PURPLE, PURPLE_LIGHT = "#7e22ce", "#d8b4fe"
SLATE, SLATE_LIGHT = "#1e293b", "#64748b"
RED_LIGHT, YELLOW_LIGHT = "#fca5a5", "#fde68a"


class DivideScene(Scene):
    pace_factor = 2.6
    def setup(self): self.camera.background_color = BACKGROUND
    def play(self, *a, **k):
        if "run_time" in k: k["run_time"] *= self.pace_factor
        return super().play(*a, **k)
    def wait(self, duration=1, *a, **k): return super().wait(duration * self.pace_factor, *a, **k)
    def intro(self, title, subtitle):
        a = Text(title, font=FONT, weight="BOLD", font_size=40, color=WHITE)
        b = Text(subtitle, font=FONT, font_size=22, color=MUTED)
        g = VGroup(a, b).arrange(DOWN, buff=0.14)
        self.play(FadeIn(a), Write(b), run_time=0.46)
        self.play(g.animate.scale(0.68).to_edge(UP, buff=0.15), run_time=0.36)
    def card(self, text, width=1.0, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=21, font=MONO_FONT):
        box = RoundedRectangle(width=width, height=height, corner_radius=0.09, fill_color=fill,
                               fill_opacity=1, stroke_color=stroke, stroke_width=2.2)
        return VGroup(box, Text(str(text), font=font, weight="BOLD", font_size=size, color=WHITE).move_to(box))
    def row(self, values, center=ORIGIN):
        return VGroup(*[self.card(v) for v in values]).arrange(RIGHT, buff=0.07).move_to(center)
    def note(self, text, color=GREEN_LIGHT):
        return Text(text, font=FONT, weight="BOLD", font_size=23, color=color).to_edge(DOWN, buff=0.24)


class DivideFrameworkVisualization(DivideScene):
    def construct(self):
        self.intro("分解、解决、合并", "把大问题拆成同类小问题，递归解决后合并答案")
        root = self.card("[0..7]", width=2, fill=PURPLE, stroke=PURPLE_LIGHT).shift(UP * 1.15)
        left = self.card("[0..3]", width=2, fill=BLUE, stroke=BLUE_LIGHT).shift(LEFT * 2 + UP * 0.05)
        right = self.card("[4..7]", width=2, fill=BLUE, stroke=BLUE_LIGHT).shift(RIGHT * 2 + UP * 0.05)
        leaves = VGroup(*[self.card(f"[{i}]", width=0.8, fill=SLATE) for i in range(8)]).arrange(RIGHT, buff=0.25).shift(DOWN * 1.15)
        edges = VGroup(Line(root.get_bottom(), left.get_top(), color=SLATE_LIGHT),
                       Line(root.get_bottom(), right.get_top(), color=SLATE_LIGHT),
                       *[Line((left if i < 4 else right).get_bottom(), leaves[i].get_top(), color=SLATE_LIGHT) for i in range(8)]).set_z_index(-1)
        self.play(FadeIn(root), Create(edges), FadeIn(left), FadeIn(right), FadeIn(leaves), run_time=0.62)
        combine = Text("combine(leftAnswer, rightAnswer)", font=MONO_FONT, font_size=23, color=GREEN_LIGHT).shift(DOWN * 2)
        self.play(Write(combine), FadeIn(self.note("出口、规模缩小、合并规则缺一不可")), run_time=0.38)
        self.wait(0.7)


class DivideBinarySearchVisualization(DivideScene):
    def construct(self):
        self.intro("二分查找", "比较中点后，证明目标不在其中一半")
        row = self.row([1, 3, 5, 7, 9, 11, 13, 15], center=UP * 0.4)
        self.play(FadeIn(row), run_time=0.3)
        target = Text("target = 11", font=MONO_FONT, font_size=25, color=YELLOW_LIGHT).shift(DOWN * 0.55)
        self.play(FadeIn(target), row[3][0].animate.set_fill(ORANGE), run_time=0.3)
        self.play(*[row[i].animate.set_opacity(0.2) for i in range(4)], row[5][0].animate.set_fill(GREEN), run_time=0.4)
        self.play(FadeIn(self.note("每轮区间至少减半：8 → 4 → 2 → 1")), run_time=0.3)
        self.wait(0.7)


class DivideBinaryBoundaryVisualization(DivideScene):
    def construct(self):
        self.intro("查找边界：第一个大于等于", "满足条件的中点仍保留为候选，继续向左逼近")
        row = self.row([1, 3, 5, 5, 5, 8, 10], center=UP * 0.45)
        self.play(FadeIn(row), run_time=0.3)
        self.play(*[row[i][0].animate.set_fill(BLUE) for i in [2, 3, 4]], run_time=0.3)
        pointer = Triangle(fill_color=GREEN_LIGHT, fill_opacity=1, stroke_width=0).scale(0.14).rotate(PI).next_to(row[2], UP)
        label = Text("lower_bound(5)", font=MONO_FONT, font_size=24, color=GREEN_LIGHT).shift(DOWN * 0.7)
        self.play(FadeIn(pointer), FadeIn(label), run_time=0.35)
        range_text = Text("重复值范围：[lower_bound, upper_bound)", font=FONT, font_size=24,
                          color=YELLOW_LIGHT).shift(DOWN * 1.35)
        self.play(Write(range_text), FadeIn(self.note("边界二分寻找的是“真假分界”，不是任意一次命中")), run_time=0.4)
        self.wait(0.7)


class DivideMergeSortVisualization(DivideScene):
    def construct(self):
        self.intro("归并排序的分治视角", "先拆到长度 1，再利用两段已有序完成线性合并")
        top = self.row([7, 2, 6, 1, 5, 3], center=UP * 0.85)
        left = self.row([2, 6, 7], center=LEFT * 2 + DOWN * 0.15)
        right = self.row([1, 3, 5], center=RIGHT * 2 + DOWN * 0.15)
        final = self.row([1, 2, 3, 5, 6, 7], center=DOWN * 1.25)
        self.play(FadeIn(top), run_time=0.28)
        self.play(TransformFromCopy(top[:3], left), TransformFromCopy(top[3:], right), run_time=0.45)
        self.play(TransformFromCopy(VGroup(left, right), final), run_time=0.52)
        self.play(*[cell[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for cell in final],
                  FadeIn(self.note("双指针每次取较小者；合并阶段为 O(n)")), run_time=0.4)
        self.wait(0.7)


class DivideQuickSortVisualization(DivideScene):
    def construct(self):
        self.intro("快速排序的分治视角", "一次分区让 pivot 就位，再递归处理互不干扰的两侧")
        row = self.row([7, 2, 9, 4, 6, 1, 5], center=UP * 0.5)
        self.play(FadeIn(row), run_time=0.3)
        self.play(row[-1][0].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT), run_time=0.25)
        partitioned = self.row([2, 4, 1, 5, 6, 9, 7], center=DOWN * 0.55)
        self.play(TransformFromCopy(row, partitioned), run_time=0.48)
        self.play(partitioned[3][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT),
                  *[partitioned[i][0].animate.set_fill(BLUE) for i in range(3)],
                  *[partitioned[i][0].animate.set_fill(ORANGE) for i in range(4, 7)], run_time=0.38)
        self.play(FadeIn(self.note("分区越平衡，递归树越矮；持续极端分区会退化到 O(n²)")), run_time=0.32)
        self.wait(0.7)


class DivideFastPowerVisualization(DivideScene):
    def construct(self):
        self.intro("快速幂", "按指数二进制位处理贡献，把线性乘法降为对数轮")
        bits = self.row(["1", "1", "0", "1"], center=UP * 0.65)
        powers = VGroup(*[self.card(x, width=1.55, fill=BLUE, stroke=BLUE_LIGHT, size=20)
                          for x in ["a¹", "a²", "a⁴", "a⁸"]]).arrange(RIGHT, buff=0.22).shift(DOWN * 0.45)
        self.play(FadeIn(bits), FadeIn(powers), run_time=0.4)
        self.play(*[powers[i][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for i in [0, 1, 3]], run_time=0.35)
        formula = Text("13 = 1101₂  →  a¹³ = a⁸ × a⁴ × a¹", font=MONO_FONT, font_size=25,
                       color=YELLOW_LIGHT).shift(DOWN * 1.35)
        self.play(Write(formula), FadeIn(self.note("每轮 base 平方、exponent 右移；总轮数 O(log b)")), run_time=0.42)
        self.wait(0.7)


class DivideInversionVisualization(DivideScene):
    def construct(self):
        self.intro("归并统计逆序对", "右值更小时，它与左段剩余全部元素形成逆序对")
        left = self.row([2, 5, 8], center=LEFT * 2 + UP * 0.55)
        right = self.row([1, 4, 7], center=RIGHT * 2 + UP * 0.55)
        self.play(FadeIn(left), FadeIn(right), run_time=0.32)
        self.play(right[0][0].animate.set_fill(ORANGE), *[x[0].animate.set_fill(PURPLE) for x in left], run_time=0.35)
        count = self.card("1 < 2  →  一次增加 3 对", width=5.1, fill=GREEN, stroke=GREEN_LIGHT,
                          size=24, font=FONT).shift(DOWN * 0.55)
        self.play(FadeIn(count), run_time=0.35)
        self.play(FadeIn(self.note("批量增加 mid - i + 1，同时继续正常归并保持有序")), run_time=0.32)
        self.wait(0.7)


class DivideRecursionTreeVisualization(DivideScene):
    def construct(self):
        self.intro("递归树复杂度", "同时看树高和每层总工作量")
        levels = VGroup()
        for level, count in enumerate([1, 2, 4, 8]):
            nodes = VGroup(*[Circle(radius=0.18, fill_color=[PURPLE, BLUE, GREEN, ORANGE][level],
                                    fill_opacity=1, stroke_color=WHITE, stroke_width=1.5) for _ in range(count)])
            nodes.arrange(RIGHT, buff=0.38).shift(UP * (1.2-level*0.75))
            label = Text(f"第 {level} 层：总工作量 n", font=FONT, font_size=19,
                         color=YELLOW_LIGHT).next_to(nodes, RIGHT, buff=0.45)
            levels.add(VGroup(nodes, label))
        self.play(LaggedStart(*[FadeIn(x) for x in levels], lag_ratio=0.15), run_time=0.65)
        result = self.card("log n 层 × 每层 n = O(n log n)", width=6.2, fill=GREEN,
                           stroke=GREEN_LIGHT, size=25, font=FONT).to_edge(DOWN, buff=0.3)
        self.play(FadeIn(result), run_time=0.38)
        self.wait(0.75)
