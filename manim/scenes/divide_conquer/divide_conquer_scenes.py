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
        self.play(FadeIn(a), Write(b), run_time=0.6)
        self.play(g.animate.scale(0.68).to_edge(UP, buff=0.15), run_time=0.5)
    def card(self, text, width=1.0, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=21, font=MONO_FONT):
        box = RoundedRectangle(width=width, height=height, corner_radius=0.09, fill_color=fill,
                               fill_opacity=1, stroke_color=stroke, stroke_width=2.2)
        return VGroup(box, Text(str(text), font=font, weight="BOLD", font_size=size, color=WHITE).move_to(box))
    def row(self, values, center=ORIGIN):
        return VGroup(*[self.card(v) for v in values]).arrange(RIGHT, buff=0.07).move_to(center)
    def note(self, text, color=GREEN_LIGHT):
        return Text(text, font=FONT, weight="BOLD", font_size=23, color=color).to_edge(DOWN, buff=0.24)
    def pointer(self, label, color):
        t = Triangle(fill_color=color, fill_opacity=1, stroke_width=0).scale(0.13).rotate(PI)
        tx = Text(label, font=FONT, font_size=19, color=color)
        tx.next_to(t, DOWN, buff=0.05)
        return VGroup(t, tx)
    def put_pointer(self, p, cell, buff=1.05):
        p.move_to(cell.get_center() + DOWN * buff)
    def chip(self, text, color=YELLOW_LIGHT, size=20):
        t = Text(str(text), font=FONT, weight="BOLD", font_size=size, color=color)
        box = RoundedRectangle(width=t.width + 0.5, height=t.height + 0.32, corner_radius=0.1,
                               fill_color="#0f172a", fill_opacity=1, stroke_color=color, stroke_width=2)
        box.move_to(t)
        return VGroup(box, t)
    def code_panel(self, lines, title="代码映射", width=5.6, size=20, font=MONO_FONT):
        labels = VGroup(*[Text(line, font=font, font_size=size,
                               color=WHITE if index else BLUE_LIGHT) for index, line in enumerate(lines)])
        labels.arrange(DOWN, aligned_edge=LEFT, buff=0.14)
        heading = Text(title, font=FONT, font_size=20, color=MUTED)
        content = VGroup(heading, labels).arrange(DOWN, aligned_edge=LEFT, buff=0.18)
        box = RoundedRectangle(width=width, height=content.height + 0.5, corner_radius=0.12,
                               stroke_width=2, stroke_color=SLATE_LIGHT, fill_color="#111827", fill_opacity=0.98)
        content.move_to(box)
        return VGroup(box, content)
    def hl(self, panel, index, color=ORANGE_LIGHT):
        return SurroundingRectangle(panel[1][1][index], color=color, buff=0.07, stroke_width=2.4)
    def swap_card(self, card, text, fill=GREEN, stroke=GREEN_LIGHT, size=21):
        new = self.card(text, width=card[0].width, height=card[0].height, fill=fill, stroke=stroke, size=size)
        new.move_to(card)
        return Transform(card, new)


class DivideFrameworkVisualization(DivideScene):
    pace_factor = 4.35
    def construct(self):
        self.intro("分解、解决、合并", "把大问题拆成同类小问题，递归解决后合并答案")
        values = [3, 1, 4, 1, 5, 9, 2, 6]
        stage = {}

        # ---------- 镜头1：8 个数字组成一个大区间 ----------
        leaves = VGroup(*[self.card(v, width=0.62, height=0.62, size=18) for v in values])\
            .arrange(RIGHT, buff=0.12).shift(DOWN * 1.75)
        bracket = RoundedRectangle(width=leaves.width + 0.5, height=leaves.height + 0.8, corner_radius=0.16,
                                   stroke_color=PURPLE_LIGHT, stroke_width=2.6)
        bracket.move_to(leaves)
        bracket_label = Text("[0..7]", font=MONO_FONT, font_size=21, color=PURPLE_LIGHT)\
            .next_to(bracket, UP, buff=0.16)
        self.play(FadeIn(leaves), Create(bracket), FadeIn(bracket_label), run_time=0.8)
        self.wait(0.5)

        # ---------- 镜头2：mid 处裂成左右两半，标签 divide ----------
        root = self.card("[0..7]", width=2.0, fill=PURPLE, stroke=PURPLE_LIGHT).move_to(UP * 1.5)
        l1_l = self.card("[0..3]", width=1.5, fill=BLUE, stroke=BLUE_LIGHT).move_to(LEFT * 1.7 + UP * 0.5)
        l1_r = self.card("[4..7]", width=1.5, fill=BLUE, stroke=BLUE_LIGHT).move_to(RIGHT * 1.7 + UP * 0.5)
        e1 = VGroup(Line(root.get_bottom(), l1_l.get_top(), color=SLATE_LIGHT),
                    Line(root.get_bottom(), l1_r.get_top(), color=SLATE_LIGHT)).set_z_index(-1)
        self.play(FadeOut(bracket), FadeOut(bracket_label), FadeIn(root, shift=DOWN * 0.3),
                  Create(e1), FadeIn(l1_l), FadeIn(l1_r), run_time=0.85)
        stage["divide"] = Text("divide", font=FONT, weight="BOLD", font_size=27, color=YELLOW_LIGHT)\
            .move_to(LEFT * 4.35 + UP * 0.9)
        self.play(FadeIn(stage["divide"]), run_time=0.4)
        self.wait(0.45)

        # ---------- 镜头3：继续分裂到单个数，标签 solve ----------
        l2 = [self.card("[0..1]", width=1.15, fill=BLUE, stroke=BLUE_LIGHT).move_to(LEFT * 2.65 + DOWN * 0.55),
              self.card("[2..3]", width=1.15, fill=BLUE, stroke=BLUE_LIGHT).move_to(LEFT * 0.95 + DOWN * 0.55),
              self.card("[4..5]", width=1.15, fill=BLUE, stroke=BLUE_LIGHT).move_to(RIGHT * 0.95 + DOWN * 0.55),
              self.card("[6..7]", width=1.15, fill=BLUE, stroke=BLUE_LIGHT).move_to(RIGHT * 2.65 + DOWN * 0.55)]
        leaf_x = [-3.05, -2.15, -1.25, -0.35, 0.55, 1.45, 2.35, 3.25]
        for i, leaf in enumerate(leaves):
            leaf.move_to(leaf_x[i] * RIGHT + DOWN * 1.75)
        e2 = VGroup(*[Line(l2[k].get_bottom(), leaves[2 * k + c].get_top(), color=SLATE_LIGHT)
                      for k in range(4) for c in (0, 1)]).set_z_index(-1)
        self.play(LaggedStart(*[FadeIn(x, shift=DOWN * 0.25) for x in l2], lag_ratio=0.12),
                  Create(e2), run_time=0.85)
        stage["solve"] = Text("solve", font=FONT, weight="BOLD", font_size=27, color=GREEN_LIGHT)\
            .move_to(LEFT * 4.35 + UP * 0.45)
        self.play(FadeIn(stage["solve"]), run_time=0.4)
        note1 = self.note("每个叶子只有一个数，直接返回该数：递归出口")
        self.play(FadeIn(note1), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头4：叶子值逐层相加，答案向上流动，标签 combine ----------
        stage["combine"] = Text("combine", font=FONT, weight="BOLD", font_size=27, color=ORANGE_LIGHT)\
            .move_to(LEFT * 4.35)
        self.play(FadeIn(stage["combine"]), FadeOut(note1), run_time=0.5)
        tree = VGroup(root, l1_l, l1_r, *l2, leaves, e1, e2)
        sums1 = [4, 5, 14, 8]
        sums2 = [9, 22]
        self.play(*[leaves[i][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for i in range(8)], run_time=0.55)
        self.play(*[self.swap_card(l2[k], sums1[k]) for k in range(4)], run_time=0.6)
        self.wait(0.25)
        self.play(*[self.swap_card(l1_l, sums2[0]), self.swap_card(l1_r, sums2[1])], run_time=0.6)
        self.wait(0.25)
        self.play(self.swap_card(root, 31), run_time=0.6)
        note2 = self.note("答案从叶子向根流动，子问题的答案按规则合并")
        self.play(FadeIn(note2), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头5：左侧递归树 + 右侧 rangeSum 代码高亮 ----------
        self.play(FadeOut(note2), run_time=0.3)
        self.play(tree.animate.scale(0.7).shift(LEFT * 1.8), run_time=0.6)
        panel = self.code_panel([
            "int rangeSum(int l, int r) {",
            "  if (l == r) return a[l];      // 出口",
            "  int mid = (l + r) / 2;",
            "  int L = rangeSum(l, mid);     // 左子问题",
            "  int R = rangeSum(mid + 1, r); // 右子问题",
            "  return L + R;                 // 合并",
            "}"], width=5.4, size=17)
        panel.move_to(RIGHT * 3.0 + DOWN * 0.4).scale(0.85)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        for i in (1, 3, 4, 5):
            self.play(Create(self.hl(panel, i)), run_time=0.35)
        self.wait(0.4)

        # ---------- 镜头6：合并符号 + 换成 max，树结构不变 ----------
        self.play(FadeOut(panel), run_time=0.35)
        plus = self.chip("用 + 合并：整段和 = 31", color=GREEN_LIGHT, size=19)\
            .move_to(RIGHT * 2.7 + UP * 0.25)
        mx = self.chip("用 max 合并：整段最大值 = 9", color=ORANGE_LIGHT, size=19)\
            .move_to(RIGHT * 2.7 + DOWN * 0.6)
        arrow = Arrow(plus.get_bottom(), mx.get_top(), buff=0.12, color=YELLOW_LIGHT, stroke_width=3)
        self.play(FadeIn(plus), FadeIn(mx), Create(arrow), run_time=0.7)
        note3 = self.note("分解结构不变，合并规则决定题目", color=YELLOW_LIGHT)
        self.play(FadeIn(note3), run_time=0.5)
        self.wait(0.8)


class DivideBinarySearchVisualization(DivideScene):
    pace_factor = 4.1
    def construct(self):
        self.intro("二分查找", "比较中点后，证明目标不在其中一半")
        values = [1, 3, 5, 7, 9, 11, 13, 15]

        # ---------- 镜头1：有序数组与目标 11 ----------
        row = self.row(values, center=UP * 0.55)
        self.play(FadeIn(row), run_time=0.6)
        target = Text("target = 11", font=MONO_FONT, font_size=26, color=YELLOW_LIGHT)\
            .next_to(row, DOWN, buff=0.5)
        self.play(FadeIn(target), run_time=0.5)
        self.wait(0.45)

        # ---------- 镜头2：left/right 闭区间，mid 落在中点 ----------
        pl, pr, pm = self.pointer("left", "#38bdf8"), self.pointer("right", "#fb7185"), \
                     self.pointer("mid", ORANGE_LIGHT)
        self.put_pointer(pl, row[0]); self.put_pointer(pr, row[7]); self.put_pointer(pm, row[3])
        self.play(FadeIn(pl), FadeIn(pr), run_time=0.5)
        self.play(FadeIn(pm), run_time=0.4)
        note = self.note("闭区间 [left, right] 框住全部候选元素")
        self.play(FadeIn(note), run_time=0.4)
        self.wait(0.5)

        # ---------- 镜头3：中点小于目标，左半整体退出候选区 ----------
        self.play(row[3][0].animate.set_fill(ORANGE), run_time=0.35)
        self.play(*[row[i].animate.set_opacity(0.22) for i in range(4)], run_time=0.55)
        self.play(pl.animate.move_to(row[4].get_center() + DOWN * 1.05),
                  pm.animate.move_to(row[5].get_center() + DOWN * 1.05), run_time=0.5)
        self.play(Transform(note, self.note("7 < 11：mid 及其左侧都不可能是答案，整体排除")), run_time=0.4)
        self.wait(0.5)

        # ---------- 镜头4：新区间再取中点并命中 ----------
        mid_formula = Text("mid = (4 + 7) / 2 = 5", font=MONO_FONT, font_size=24, color=YELLOW_LIGHT)\
            .next_to(target, DOWN, buff=0.5)
        self.play(FadeIn(mid_formula), run_time=0.45)
        self.play(row[5][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), run_time=0.4)
        self.play(Transform(note, self.note("11 == target：命中，输出下标 5")), FadeOut(mid_formula), run_time=0.45)
        self.wait(0.55)

        # ---------- 镜头5：目标不存在，直到 left > right 失败出口 ----------
        self.play(FadeOut(pl), FadeOut(pr), FadeOut(pm), FadeOut(target), FadeOut(note), run_time=0.4)
        row2 = self.row(values, center=UP * 0.55)
        target2 = Text("target = 6", font=MONO_FONT, font_size=26, color=YELLOW_LIGHT)\
            .next_to(row2, DOWN, buff=0.5)
        self.play(FadeOut(row), FadeIn(row2), FadeIn(target2), run_time=0.55)
        p2l, p2r, p2m = self.pointer("left", "#38bdf8"), self.pointer("right", "#fb7185"), \
                         self.pointer("mid", ORANGE_LIGHT)
        self.put_pointer(p2l, row2[0]); self.put_pointer(p2r, row2[7])
        self.play(FadeIn(p2l), FadeIn(p2r), run_time=0.4)
        note = self.note("第 1 轮：mid = 3，7 > 6 → 排除右半 [4..7]")
        self.put_pointer(p2m, row2[3])
        self.play(FadeIn(p2m), row2[3][0].animate.set_fill(ORANGE), FadeIn(note), run_time=0.5)
        self.play(*[row2[i].animate.set_opacity(0.22) for i in range(4, 8)],
                  p2r.animate.move_to(row2[2].get_center() + DOWN * 1.05), run_time=0.55)
        self.wait(0.35)
        self.play(p2m.animate.move_to(row2[1].get_center() + DOWN * 1.05),
                  Transform(note, self.note("第 2 轮：mid = 1，3 < 6 → 排除左半 [0..1]")), run_time=0.55)
        self.play(*[row2[i].animate.set_opacity(0.22) for i in range(2)],
                  p2l.animate.move_to(row2[2].get_center() + DOWN * 1.05), run_time=0.55)
        self.wait(0.35)
        self.play(p2m.animate.move_to(row2[2].get_center() + DOWN * 1.05),
                  row2[2].animate.set_opacity(0.22),
                  Transform(note, self.note("第 3 轮：mid = 2，5 < 6 → 排除 [2..2]，left 越过 right")),
                  run_time=0.55)
        self.play(p2l.animate.move_to(row2[3].get_center() + DOWN * 1.05), run_time=0.45)
        fail = self.chip("left > right：候选区为空，返回 -1", color=RED_LIGHT, size=21)\
            .next_to(row2, DOWN, buff=1.15)
        self.play(FadeIn(fail), run_time=0.5)
        self.wait(0.5)

        # ---------- 镜头6：闭区间代码面板高亮 ----------
        self.play(FadeOut(row2), FadeOut(p2l), FadeOut(p2r), FadeOut(p2m), FadeOut(target2),
                  FadeOut(fail), FadeOut(note), run_time=0.4)
        panel = self.code_panel([
            "int binarySearch(int a[], int n, int target) {",
            "  int left = 0, right = n - 1;   // 闭区间",
            "  while (left <= right) {        // 候选区非空",
            "    int mid = left + (right - left) / 2; // 防溢出",
            "    if (a[mid] == target) return mid;",
            "    else if (a[mid] < target) left = mid + 1;",
            "    else right = mid - 1;        // 越过 mid",
            "  }",
            "  return -1;                     // left > right",
            "}"], width=7.0, size=17)
        panel.move_to(DOWN * 0.4).scale(0.82)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        for i in (2, 3, 5, 6):
            self.play(Create(self.hl(panel, i)), run_time=0.35)
        note = self.note("每轮都必须越过 mid（±1），区间才会严格缩小", color=YELLOW_LIGHT)
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.7)


class DivideBinaryBoundaryVisualization(DivideScene):
    pace_factor = 3.6
    def construct(self):
        self.intro("查找边界：第一个大于等于", "满足条件的中点仍保留为候选，继续向左逼近")
        values = [1, 3, 4, 4, 4, 4, 9]

        # ---------- 镜头1：连续四个 4 高亮，问题文字 ----------
        row = self.row(values, center=UP * 0.5)
        self.play(FadeIn(row), run_time=0.6)
        self.play(*[row[i][0].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT) for i in (2, 3, 4, 5)], run_time=0.5)
        question = Text("问题：第一个 ≥ 4 的位置是？", font=FONT, font_size=26, color=YELLOW_LIGHT)\
            .next_to(row, DOWN, buff=0.55)
        self.play(FadeIn(question), run_time=0.5)
        self.wait(0.5)

        # ---------- 镜头2：mid 命中 4，标黄候选，搜索继续向左 ----------
        interval = Text("区间 [left, right)：[0, 7)", font=MONO_FONT, font_size=22, color=GREEN_LIGHT)\
            .next_to(row, UP, buff=0.35)
        self.play(FadeIn(interval), run_time=0.45)
        pm = self.pointer("mid", ORANGE_LIGHT)
        self.put_pointer(pm, row[3])
        self.play(FadeIn(pm), row[3][0].animate.set_fill("#eab308"), run_time=0.5)
        note = self.note("mid 命中 4：只标黄色候选，答案可能在更左边，继续向左")
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头3：条件真假在数轴上单调分区 ----------
        self.play(FadeOut(row), FadeOut(question), FadeOut(interval), FadeOut(pm), FadeOut(note), run_time=0.35)
        axis = Line(LEFT * 3.2, RIGHT * 3.2, color=SLATE_LIGHT).shift(DOWN * 0.1)
        ticks = VGroup(*[Line(DOWN * 0.09, UP * 0.09, color=SLATE_LIGHT) for _ in range(7)])\
            .arrange(RIGHT, buff=0.8).shift(DOWN * 0.1)
        labels = VGroup(*[Text(str(v), font=MONO_FONT, font_size=19, color=WHITE).next_to(t, DOWN, buff=0.13)
                          for v, t in zip(values, ticks)])
        false_zone = RoundedRectangle(width=1.75, height=0.85, corner_radius=0.1, fill_color="#7f1d1d",
                                      fill_opacity=0.4, stroke_color=RED_LIGHT, stroke_width=0)\
            .move_to(ticks[1].get_center() + UP * 0.45).set_z_index(-1)
        true_zone = RoundedRectangle(width=4.55, height=0.85, corner_radius=0.1, fill_color=GREEN,
                                     fill_opacity=0.35, stroke_color=GREEN_LIGHT, stroke_width=0)\
            .move_to(ticks[4].get_center() + UP * 0.45).set_z_index(-1)
        self.play(Create(axis), Create(ticks), FadeIn(labels), run_time=0.6)
        self.play(FadeIn(false_zone), FadeIn(true_zone), run_time=0.5)
        false_t = Text("a[mid] < target", font=FONT, font_size=19, color=RED_LIGHT).next_to(false_zone, UP, buff=0.12)
        true_t = Text("a[mid] >= target", font=FONT, font_size=19, color=GREEN_LIGHT).next_to(true_zone, UP, buff=0.12)
        bound = Triangle(fill_color=YELLOW_LIGHT, fill_opacity=1, stroke_width=0).scale(0.15)\
            .next_to(ticks[2], DOWN, buff=0.75)
        bound_label = Text("target = 4", font=FONT, font_size=18, color=YELLOW_LIGHT)\
            .next_to(bound, DOWN, buff=0.12)
        self.play(FadeIn(false_t), FadeIn(true_t), FadeIn(bound), FadeIn(bound_label), run_time=0.55)
        note = self.note("条件真假只会翻转一次：边界二分找的是真假分界线", color=YELLOW_LIGHT)
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头4：半开区间逐轮收缩到同一点 ----------
        self.play(FadeOut(axis), FadeOut(ticks), FadeOut(labels), FadeOut(false_zone), FadeOut(true_zone),
                  FadeOut(false_t), FadeOut(true_t), FadeOut(bound), FadeOut(bound_label), FadeOut(note),
                  run_time=0.35)
        self.play(FadeIn(row), run_time=0.4)
        interval = Text("区间 [left, right)：[0, 7)", font=MONO_FONT, font_size=22, color=GREEN_LIGHT)\
            .next_to(row, UP, buff=0.35)
        self.play(FadeIn(interval), run_time=0.4)
        steps = VGroup(*[self.chip(s, color=GREEN_LIGHT, size=18) for s in
                         ["[0, 7)", "[0, 3)", "[2, 3)", "[2, 2) = 答案 2"]]).arrange(RIGHT, buff=0.3)
        steps.move_to(DOWN * 1.3)
        self.play(FadeIn(steps), run_time=0.6)
        self.wait(0.35)
        pm = self.pointer("mid", ORANGE_LIGHT)
        self.put_pointer(pm, row[3])
        self.play(FadeIn(pm), row[3][0].animate.set_fill("#eab308"), run_time=0.45)
        self.play(pm.animate.move_to(row[1].get_center() + DOWN * 1.05), run_time=0.4)
        self.play(pm.animate.move_to(row[2].get_center() + DOWN * 1.05), row[2][0].animate.set_fill("#eab308"),
                  run_time=0.45)
        self.play(row[2][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), run_time=0.35)
        self.play(Transform(interval, Text("lower_bound(4) = 2", font=MONO_FONT, font_size=22,
                                           color=GREEN_LIGHT).next_to(row, UP, buff=0.35)), run_time=0.45)
        note = self.note("命中后继续向左：右边界收紧到 mid，最终 left = right", color=GREEN_LIGHT)
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头5：目标大于所有元素，指针停在虚拟位置 n ----------
        self.play(FadeOut(note), FadeOut(pm), FadeOut(steps), FadeOut(interval), run_time=0.35)
        target = Text("target = 10", font=MONO_FONT, font_size=26, color=YELLOW_LIGHT)\
            .next_to(row, DOWN, buff=0.55)
        virtual = DashedVMobject(RoundedRectangle(width=0.62, height=0.62, corner_radius=0.09,
                                                  stroke_color=PURPLE_LIGHT, stroke_width=2.5))
        virtual.move_to(row[6].get_center() + RIGHT * 1.14)
        virtual_label = Text("n = 7", font=MONO_FONT, font_size=19, color=PURPLE_LIGHT)\
            .next_to(virtual, UP, buff=0.12)
        self.play(FadeIn(target), FadeIn(virtual), FadeIn(virtual_label), run_time=0.5)
        pn = self.pointer("left = n", GREEN_LIGHT)
        pn.move_to(virtual.get_center() + DOWN * 1.05)
        self.play(FadeIn(pn), run_time=0.45)
        note = self.note("10 大于所有元素：指针停在数组右侧的虚拟位置 n，而不是越界访问", color=YELLOW_LIGHT)
        self.play(FadeIn(note), run_time=0.5)
        self.wait(0.5)

        # ---------- 镜头6：第一个 > target 减一得到最后位置 ----------
        self.play(FadeOut(note), FadeOut(pn), FadeOut(virtual), FadeOut(virtual_label), FadeOut(target),
                  run_time=0.35)
        self.play(row[6][0].animate.set_fill(ORANGE).set_stroke(ORANGE_LIGHT), run_time=0.4)
        first = self.chip("第一个 > 4 的位置 = 6", color=ORANGE_LIGHT, size=19).next_to(row, DOWN, buff=0.55)
        self.play(FadeIn(first), run_time=0.45)
        self.play(row[5][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), run_time=0.4)
        last = self.chip("最后一次出现 = 6 - 1 = 5", color=GREEN_LIGHT, size=19).next_to(first, DOWN, buff=0.4)
        self.play(FadeIn(last), run_time=0.45)
        self.play(Transform(note, self.note("lower_bound 与 upper_bound 配合得到重复值完整范围 [2, 5]")), run_time=0.45)
        self.wait(0.5)

        # ---------- 片尾：lower_bound 代码面板 ----------
        self.play(FadeOut(row), FadeOut(first), FadeOut(last), FadeOut(note), run_time=0.35)
        panel = self.code_panel([
            "int lowerBound(int a[], int n, int target) {",
            "  int left = 0, right = n;       // 半开区间",
            "  while (left < right) {",
            "    int mid = (left + right) / 2;",
            "    if (a[mid] >= target) right = mid;  // 命中仍向左",
            "    else left = mid + 1;                // 排除左半",
            "  }",
            "  return left;                   // 可能是 n",
            "}"], width=6.4, size=17)
        panel.move_to(DOWN * 0.4).scale(0.82)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        for i in (4, 7):
            self.play(Create(self.hl(panel, i)), run_time=0.35)
        self.play(FadeIn(self.note("命中不退出：答案向左收缩，最终 left 就是第一个 ≥ target 的下标")),
                  run_time=0.5)
        self.wait(0.7)


class DivideMergeSortVisualization(DivideScene):
    pace_factor = 3.85
    def construct(self):
        self.intro("归并排序的分治视角", "先拆到长度 1，再利用两段已有序完成线性合并")
        values = [7, 2, 6, 1, 5, 3]

        # ---------- 镜头1：连续二分形成平衡递归树 ----------
        def seg_card(text, width, x, y, fill=SLATE, stroke=SLATE_LIGHT, size=17):
            c = self.card(text, width=width, height=0.55, fill=fill, stroke=stroke, size=size)
            c.move_to(x * RIGHT + y * UP)
            return c
        l0 = seg_card("7 2 6 1 5 3", 2.3, 0, 1.6)
        l1 = [seg_card("7 2 6", 1.3, -1.3, 0.55, BLUE, BLUE_LIGHT),
              seg_card("1 5 3", 1.3, 1.82, 0.55, BLUE, BLUE_LIGHT)]
        l2 = [seg_card("7 2", 0.9, -2.1, -0.55), seg_card("6", 0.55, -0.52, -0.55),
              seg_card("1 5", 0.9, 1.04, -0.55), seg_card("3", 0.55, 2.6, -0.55)]
        lx = [-2.6, -1.56, -0.52, 0.52, 1.56, 2.6]
        leaves = VGroup(*[self.card(v, width=0.55, height=0.55, size=17) for v in values])\
            .arrange(RIGHT, buff=0.44).move_to(DOWN * 1.75)
        for i, leaf in enumerate(leaves):
            leaf.move_to(lx[i] * RIGHT + DOWN * 1.75)
        e1 = VGroup(Line(l0.get_bottom(), l1[0].get_top(), color=SLATE_LIGHT),
                    Line(l0.get_bottom(), l1[1].get_top(), color=SLATE_LIGHT)).set_z_index(-1)
        e2 = VGroup(*[Line(l1[k].get_bottom(), l2[2 * k + c].get_top(), color=SLATE_LIGHT)
                      for k in range(2) for c in (0, 1)]).set_z_index(-1)
        leaf_pairs = [(0, 0), (0, 1), (1, 2), (2, 3), (2, 4), (3, 5)]
        e3 = VGroup(*[Line(l2[k].get_bottom(), leaves[c].get_top(), color=SLATE_LIGHT)
                      for k, c in leaf_pairs]).set_z_index(-1)
        self.play(FadeIn(l0, shift=DOWN * 0.2), run_time=0.55)
        self.play(Create(e1), FadeIn(l1[0]), FadeIn(l1[1]), run_time=0.7)
        self.play(Create(e2), LaggedStart(*[FadeIn(x, shift=DOWN * 0.2) for x in l2], lag_ratio=0.1), run_time=0.75)
        self.play(Create(e3), LaggedStart(*[FadeIn(x, shift=DOWN * 0.2) for x in leaves], lag_ratio=0.05), run_time=0.75)
        self.wait(0.45)

        # ---------- 镜头2：长度 1 叶子全部标绿 ----------
        self.play(*[leaves[i][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for i in range(6)], run_time=0.55)
        note = self.note("长度 1 的区间天然有序：递归出口")
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.45)

        # ---------- 镜头3：双指针 + 临时数组逐位合并 ----------
        tree = VGroup(l0, *l1, *l2, leaves, e1, e2, e3)
        self.play(FadeOut(note), FadeOut(tree), run_time=0.45)
        left = VGroup(*[self.card(v, width=0.72, height=0.55, fill=BLUE, stroke=BLUE_LIGHT, size=20) for v in [2, 6, 7]])\
            .arrange(RIGHT, buff=0.1).move_to(LEFT * 2.4 + UP * 0.8)
        right = VGroup(*[self.card(v, width=0.72, height=0.55, fill=ORANGE, stroke=ORANGE_LIGHT, size=20) for v in [1, 3, 5]])\
            .arrange(RIGHT, buff=0.1).move_to(RIGHT * 2.4 + UP * 0.8)
        self.play(FadeIn(left), FadeIn(right), run_time=0.6)
        li = self.pointer("i", "#38bdf8"); rj = self.pointer("j", "#fb7185")
        self.put_pointer(li, left[0]); self.put_pointer(rj, right[0])
        self.play(FadeIn(li), FadeIn(rj), run_time=0.45)
        lt = Text("left", font=FONT, font_size=17, color="#38bdf8").next_to(left, DOWN, buff=0.5)
        rt = Text("right", font=FONT, font_size=17, color="#fb7185").next_to(right, DOWN, buff=0.5)
        self.play(FadeIn(lt), FadeIn(rt), run_time=0.35)
        temp_title = Text("临时数组 temp", font=FONT, font_size=19, color=MUTED).shift(DOWN * 1.0)
        temp = VGroup(*[RoundedRectangle(width=0.62, height=0.55, corner_radius=0.09,
                                         fill_color=SLATE, stroke_color=SLATE_LIGHT, stroke_width=2.2)
                        for _ in range(6)]).arrange(RIGHT, buff=0.1).shift(DOWN * 1.75)
        self.play(FadeIn(temp_title), FadeIn(temp), run_time=0.55)
        vals = [Text(str(v), font=MONO_FONT, weight="BOLD", font_size=19, color=WHITE).move_to(temp[i])
                for i, v in enumerate([1, 2, 3, 5, 6, 7])]

        note = self.note("双指针比较：2 vs 1")
        self.play(FadeIn(note), run_time=0.35)
        # 2 vs 1 → 取 1
        self.play(left[0][0].animate.set_fill("#eab308"), right[0][0].animate.set_fill("#eab308"), run_time=0.4)
        self.play(Transform(note, self.note("1 < 2：取右值 1")), run_time=0.4)
        self.play(temp[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeIn(vals[0]), run_time=0.35)
        self.play(rj.animate.move_to(right[1].get_center() + DOWN * 1.05), run_time=0.4)
        # 2 vs 3 → 取 2
        self.play(Transform(note, self.note("2 < 3：取左值 2")), run_time=0.4)
        self.play(temp[1].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeIn(vals[1]), run_time=0.35)
        self.play(li.animate.move_to(left[1].get_center() + DOWN * 1.05), run_time=0.4)
        # 6 vs 3 → 取 3
        self.play(Transform(note, self.note("3 < 6：取右值 3")), run_time=0.4)
        self.play(temp[2].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeIn(vals[2]), run_time=0.35)
        self.play(rj.animate.move_to(right[2].get_center() + DOWN * 1.05), run_time=0.4)
        # 6 vs 5 → 取 5，右段耗尽
        self.play(Transform(note, self.note("5 < 6：取右值 5，右段耗尽")), run_time=0.4)
        self.play(temp[3].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeIn(vals[3]), run_time=0.35)
        self.play(rj.animate.move_to(right[2].get_center() + DOWN * 1.05 + RIGHT * 0.85), run_time=0.4)
        self.wait(0.35)

        # ---------- 镜头4：段耗尽，另一段尾部整体接入 ----------
        tail = self.chip("右段耗尽：左段剩余 [6, 7] 整体接入，不再逐位比较", color=YELLOW_LIGHT, size=18)\
            .shift(DOWN * 0.45)
        self.play(FadeIn(tail), run_time=0.5)
        self.play(temp[4].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeIn(vals[4]),
                  temp[5].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeIn(vals[5]), run_time=0.55)
        self.play(li.animate.move_to(left[1].get_center() + DOWN * 1.05 + RIGHT * 0.85), run_time=0.4)
        self.play(Transform(note, self.note("temp = [1, 2, 3, 5, 6, 7] 已有序，写回原区间")), run_time=0.45)
        self.wait(0.45)

        # ---------- 镜头5：合并结果逐层向上，根区间最终有序 ----------
        self.play(FadeOut(left), FadeOut(right), FadeOut(li), FadeOut(rj), FadeOut(lt), FadeOut(rt),
                  FadeOut(temp), FadeOut(temp_title), FadeOut(tail), FadeOut(note),
                  FadeOut(VGroup(*vals)), run_time=0.45)
        rounds = [
            [self.card("2 7", width=0.9, height=0.55, fill=BLUE, stroke=BLUE_LIGHT, size=17).move_to(LEFT * 2.1 + DOWN * 0.4),
             self.card("1 6", width=0.9, height=0.55, fill=BLUE, stroke=BLUE_LIGHT, size=17).move_to(LEFT * 0.6 + DOWN * 0.4),
             self.card("3 5", width=0.9, height=0.55, fill=BLUE, stroke=BLUE_LIGHT, size=17).move_to(RIGHT * 0.6 + DOWN * 0.4)],
            [self.card("2 6 7", width=1.3, height=0.55, fill=PURPLE, stroke=PURPLE_LIGHT, size=17).move_to(LEFT * 1.3 + UP * 0.6),
             self.card("1 3 5", width=1.3, height=0.55, fill=PURPLE, stroke=PURPLE_LIGHT, size=17).move_to(RIGHT * 1.3 + UP * 0.6)],
            [self.card("1 2 3 5 6 7", width=2.3, height=0.6, fill=GREEN, stroke=GREEN_LIGHT, size=18).move_to(UP * 1.6)],
        ]
        round_labels = ["第 1 轮合并", "第 2 轮合并", "第 3 轮合并：根区间有序"]
        for group, label in zip(rounds, round_labels):
            self.play(LaggedStart(*[FadeIn(c, shift=UP * 0.2) for c in group], lag_ratio=0.15), run_time=0.6)
            note = self.note(label)
            self.play(FadeIn(note), run_time=0.35)
            self.wait(0.3)
            self.play(FadeOut(note), run_time=0.25)
        self.wait(0.4)

        # ---------- 镜头6：每层长度和 = n，树高 log n ----------
        result = self.chip("每层区间长度和均为 6（= n），树高 log2 6 ≈ 3 → O(n log n)", color=YELLOW_LIGHT, size=19)\
            .shift(DOWN * 1.9)
        self.play(FadeIn(result), run_time=0.6)
        self.wait(0.5)

        # ---------- 片尾：代码面板 ----------
        self.play(FadeOut(result), FadeOut(VGroup(*rounds[0], *rounds[1], *rounds[2])), run_time=0.4)
        panel = self.code_panel([
            "void mergeSort(int l, int r) {",
            "  if (l >= r) return;           // 长度 1 有序",
            "  int mid = (l + r) / 2;",
            "  mergeSort(l, mid);            // 递归拆左",
            "  mergeSort(mid + 1, r);        // 递归拆右",
            "  merge(l, mid, r);             // 双指针合并",
            "}",
            "// merge：逐位取较小值；某段耗尽后，另一段尾部整体接入"], width=6.6, size=17)
        panel.move_to(DOWN * 0.4).scale(0.82)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        for i in (1, 5, 7):
            self.play(Create(self.hl(panel, i)), run_time=0.35)
        self.play(FadeIn(self.note("临时数组必须写回原区间：排序发生在回收阶段")), run_time=0.5)
        self.wait(0.7)


class DivideQuickSortVisualization(DivideScene):
    pace_factor = 3.35
    def construct(self):
        self.intro("快速排序的分治视角", "先分区，再递归处理互不干扰的两侧")
        values = [7, 2, 9, 4, 6, 1, 5]

        # ---------- 镜头1：选出 pivot ----------
        row = self.row(values, center=UP * 0.55)
        self.play(FadeIn(row), run_time=0.6)
        pivot = self.chip("pivot = 7（取区间最左）", color=PURPLE_LIGHT, size=19)\
            .next_to(row, UP, buff=0.4)
        self.play(row[0][0].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT), FadeIn(pivot), run_time=0.5)
        self.wait(0.45)

        # ---------- 镜头2：两指针向中间移动，错侧元素交换 ----------
        cells = list(row)
        pi = self.pointer("i", "#38bdf8"); pj = self.pointer("j", "#fb7185")
        self.put_pointer(pi, cells[0]); self.put_pointer(pj, cells[6])
        self.play(FadeIn(pi), FadeIn(pj), run_time=0.45)
        note = self.note("j 向左找小于 pivot 的元素")
        self.play(FadeIn(note), run_time=0.35)
        # j：5 < 7 直接停住；i：7、2 通过，9 > 7 停住
        self.play(pj.animate.move_to(cells[6].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(Transform(note, self.note("i 向右找大于 pivot 的元素")), run_time=0.35)
        self.play(pi.animate.move_to(cells[1].get_center() + DOWN * 1.05), run_time=0.35)
        self.play(pi.animate.move_to(cells[2].get_center() + DOWN * 1.05), run_time=0.35)
        self.play(cells[2][0].animate.set_fill(ORANGE), run_time=0.3)
        self.play(Transform(note, self.note("错侧元素 9 与 5 交换")), run_time=0.35)
        self.play(cells[2].animate.move_to(cells[6].get_center()),
                  cells[6].animate.move_to(cells[2].get_center()), run_time=0.6)
        cells[2], cells[6] = cells[6], cells[2]
        # 第二轮：j 从 9 继续向左到 1；i 从 5 向右直到越过 j
        self.play(Transform(note, self.note("j 继续向左：9 保留，1 < 7 停住")), run_time=0.35)
        self.play(pj.animate.move_to(cells[5].get_center() + DOWN * 1.05), run_time=0.4)
        self.play(Transform(note, self.note("i 继续向右：5、4、6、1 都 ≤ pivot")), run_time=0.35)
        self.play(pi.animate.move_to(cells[3].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(pi.animate.move_to(cells[4].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(pi.animate.move_to(cells[5].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(Transform(note, self.note("i 越过 j：扫描结束，pivot 7 落到 j 处")), run_time=0.35)
        self.play(cells[0].animate.move_to(cells[5].get_center()),
                  cells[5].animate.move_to(cells[0].get_center()), run_time=0.6)
        cells[0], cells[5] = cells[5], cells[0]
        self.wait(0.4)

        # ---------- 镜头3：左侧 ≤ pivot、右侧 ≥ pivot，各自加框 ----------
        box_l = SurroundingRectangle(VGroup(*cells[:5]), buff=0.12, color=BLUE_LIGHT, stroke_width=2.4,
                                     corner_radius=0.12)
        box_r = SurroundingRectangle(VGroup(*cells[6:]), buff=0.12, color=ORANGE_LIGHT, stroke_width=2.4,
                                     corner_radius=0.12)
        lab_l = Text("≤ pivot", font=FONT, font_size=20, color=BLUE_LIGHT).next_to(box_l, DOWN, buff=0.14)
        lab_r = Text("≥ pivot", font=FONT, font_size=20, color=ORANGE_LIGHT).next_to(box_r, DOWN, buff=0.14)
        self.play(*[cells[i][0].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT) for i in range(5)], run_time=0.45)
        self.play(Create(box_l), FadeIn(lab_l), run_time=0.45)
        self.play(*[cells[i][0].animate.set_fill(ORANGE).set_stroke(ORANGE_LIGHT) for i in range(6, 7)],
                  Create(box_r), FadeIn(lab_r), run_time=0.45)
        self.play(Transform(note, self.note("分区不要求两侧内部有序，只要求成为互不干扰的两个子问题")),
                  FadeOut(pivot), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头4：两个区间独立递归，完成后变绿 ----------
        arrow_l = Arrow(box_l.get_bottom(), box_l.get_bottom() + DOWN * 0.55, buff=0.05, color=BLUE_LIGHT, stroke_width=3)
        arrow_r = Arrow(box_r.get_bottom(), box_r.get_bottom() + DOWN * 0.55, buff=0.05, color=ORANGE_LIGHT, stroke_width=3)
        rec_l = Text("quickSort(left)", font=MONO_FONT, font_size=19, color=BLUE_LIGHT).next_to(arrow_l, DOWN, buff=0.12)
        rec_r = Text("quickSort(right)", font=MONO_FONT, font_size=19, color=ORANGE_LIGHT).next_to(arrow_r, DOWN, buff=0.12)
        self.play(Create(arrow_l), Create(arrow_r), FadeIn(rec_l), FadeIn(rec_r), run_time=0.6)
        self.wait(0.4)
        final = self.row([1, 2, 4, 5, 6, 7, 9], center=DOWN * 1.35)
        self.play(FadeIn(final), run_time=0.5)
        self.play(*[final[i][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for i in range(7)],
                  FadeOut(box_l), FadeOut(box_r), FadeOut(lab_l), FadeOut(lab_r), FadeOut(rec_l), FadeOut(rec_r),
                  FadeOut(arrow_l), FadeOut(arrow_r), run_time=0.55)
        self.play(Transform(note, self.note("左右两侧各自递归完成，整段有序")), run_time=0.4)
        self.wait(0.45)

        # ---------- 镜头5：平衡分区树 vs 链形树 ----------
        self.play(FadeOut(row), FadeOut(final), FadeOut(pi), FadeOut(pj), FadeOut(note), run_time=0.4)
        def small_tree(pos, levels, color, stroke):
            rows = VGroup()
            for lev in range(levels):
                row_nodes = VGroup(*[Circle(radius=0.17, fill_color=color, fill_opacity=1,
                                            stroke_color=stroke, stroke_width=1.6) for _ in range(2 ** lev)])
                row_nodes.arrange(RIGHT, buff=0.42)
                rows.add(row_nodes)
            rows.arrange(DOWN, buff=0.5).move_to(pos)
            return rows
        bal = small_tree(LEFT * 2.6, 3, BLUE, BLUE_LIGHT)
        chain = VGroup(*[Circle(radius=0.17, fill_color=ORANGE, fill_opacity=1, stroke_color=ORANGE_LIGHT,
                                stroke_width=1.6) for _ in range(5)]).arrange(DOWN, buff=0.42).move_to(RIGHT * 2.6)
        chain_edges = VGroup(*[Line(chain[i].get_bottom(), chain[i + 1].get_top(), color=SLATE_LIGHT) for i in range(4)])\
            .set_z_index(-1)
        self.play(FadeIn(bal), FadeIn(chain), Create(chain_edges), run_time=0.7)
        bal_lab = Text("平衡分区：树高 log n", font=FONT, font_size=20, color=BLUE_LIGHT).next_to(bal, DOWN, buff=0.4)
        chain_lab = Text("每次只少一个元素：树高 n", font=FONT, font_size=20, color=ORANGE_LIGHT)\
            .next_to(chain, DOWN, buff=0.4)
        self.play(FadeIn(bal_lab), FadeIn(chain_lab), run_time=0.5)
        note = self.note("平衡 → O(n log n)；极端不平衡 → O(n²)", color=YELLOW_LIGHT)
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头6：三个等于 pivot 的元素，交换后 i、j 继续移动 ----------
        self.play(FadeOut(bal), FadeOut(chain), FadeOut(chain_edges), FadeOut(bal_lab), FadeOut(chain_lab),
                  FadeOut(note), run_time=0.4)
        eq = self.row([5, 5, 5, 2, 8], center=UP * 0.35)
        self.play(FadeIn(eq), run_time=0.55)
        eq_cells = list(eq)
        e_pivot = self.chip("pivot = 5", color=PURPLE_LIGHT, size=19).next_to(eq, UP, buff=0.35)
        self.play(eq_cells[0][0].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT), FadeIn(e_pivot), run_time=0.4)
        ei = self.pointer("i", "#38bdf8"); ej = self.pointer("j", "#fb7185")
        self.put_pointer(ei, eq_cells[0]); self.put_pointer(ej, eq_cells[4])
        self.play(FadeIn(ei), FadeIn(ej), run_time=0.4)
        note = self.note("j 越过三个 5 到达 2；i 越过三个 5 到达 8")
        self.play(Transform(note, self.note("j：8 保留，三个 5 不是小于，2 停住")), run_time=0.4)
        self.play(ej.animate.move_to(eq_cells[3].get_center() + DOWN * 1.05), run_time=0.35)
        self.play(Transform(note, self.note("i：5、5、5、2 都 ≤ pivot，i 继续移动")), run_time=0.4)
        self.play(ei.animate.move_to(eq_cells[1].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(ei.animate.move_to(eq_cells[2].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(ei.animate.move_to(eq_cells[3].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(ei.animate.move_to(eq_cells[4].get_center() + DOWN * 1.05), run_time=0.3)
        self.play(Transform(note, self.note("i 越过 j：交换 pivot 与 j 处元素，等值不会卡死")), run_time=0.4)
        self.play(eq_cells[0].animate.move_to(eq_cells[3].get_center()),
                  eq_cells[3].animate.move_to(eq_cells[0].get_center()), run_time=0.6)
        eq_cells[0], eq_cells[3] = eq_cells[3], eq_cells[0]
        self.play(FadeOut(e_pivot), run_time=0.3)
        self.wait(0.45)

        # ---------- 片尾：代码面板 ----------
        self.play(FadeOut(eq), FadeOut(ei), FadeOut(ej), FadeOut(note), run_time=0.35)
        panel = self.code_panel([
            "void quickSort(int l, int r) {",
            "  if (l >= r) return;",
            "  int p = partition(l, r);      // 先分区",
            "  quickSort(l, p - 1);          // 左侧递归",
            "  quickSort(p + 1, r);          // 右侧递归",
            "}",
            "// partition：i、j 向中间扫描",
            "while (i < j) {",
            "  while (i < j && a[j] >= pivot) j--;",
            "  while (i < j && a[i] <= pivot) i++;",
            "  if (i < j) swap(a[i], a[j]);",
            "}"], width=6.6, size=17)
        panel.move_to(DOWN * 0.3).scale(0.78)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        for i in (2, 3, 4, 10):
            self.play(Create(self.hl(panel, i)), run_time=0.3)
        self.play(FadeIn(self.note("双指针版不宣称 pivot 一定停在某个固定下标：等值元素照常移动")),
                  run_time=0.5)
        self.wait(0.7)


class DivideFastPowerVisualization(DivideScene):
    pace_factor = 3.7
    def construct(self):
        self.intro("快速幂", "按指数二进制位处理贡献，把线性乘法降为对数轮")

        # ---------- 镜头1：a^13 展开为 13 个 a，朴素计数器 ----------
        a_cards = VGroup(*[self.card("a", width=0.34, height=0.42, size=15) for _ in range(13)])\
            .arrange(RIGHT, buff=0.04).move_to(UP * 0.9)
        times = VGroup(*[Text("×", font=FONT, font_size=16, color=MUTED) for _ in range(12)])\
            .arrange(RIGHT, buff=0).move_to(a_cards)
        for i in range(12):
            times[i].move_to((a_cards[i].get_center() + a_cards[i + 1].get_center()) / 2)
        naive = self.chip("朴素做法：a × a × … × a，需要 12 次乘法", color=YELLOW_LIGHT, size=18)\
            .next_to(a_cards, DOWN, buff=0.55)
        self.play(LaggedStart(*[FadeIn(c, shift=UP * 0.05) for c in a_cards], lag_ratio=0.06),
                  LaggedStart(*[FadeIn(t) for t in times], lag_ratio=0.06), run_time=1.0)
        self.play(FadeIn(naive), run_time=0.5)
        self.wait(0.5)

        # ---------- 镜头2：13 = 1101(2)，位权 1、4、8 ----------
        self.play(FadeOut(a_cards), FadeOut(times), FadeOut(naive), run_time=0.4)
        bits = VGroup(*[self.card(b, width=0.62, height=0.55, size=20) for b in ["1", "1", "0", "1"]])\
            .arrange(RIGHT, buff=0.12).move_to(DOWN * 0.1)
        weights = VGroup(*[self.card(w, width=0.62, height=0.5, size=17) for w in ["8", "4", "2", "1"]])\
            .arrange(RIGHT, buff=0.12).move_to(DOWN * 0.85)
        formula = Text("13 = 1101(2)", font=MONO_FONT, font_size=25, color=YELLOW_LIGHT).next_to(bits, UP, buff=0.95)
        self.play(FadeIn(bits), FadeIn(weights), FadeIn(formula), run_time=0.6)
        self.play(*[weights[i][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for i in (0, 1, 3)],
                  weights[2][0].animate.set_opacity(0.35), run_time=0.45)
        note = self.note("位为 1 的位置贡献位权 1、4、8；位为 0 的位置不贡献")
        self.play(FadeIn(note), run_time=0.4)
        self.wait(0.5)

        # ---------- 镜头3+4：base 逐轮平方，指针右移，位为 1 乘入 answer ----------
        self.play(FadeOut(note), run_time=0.3)
        base_card = self.card("base = a", width=1.7, height=0.55, fill=BLUE, stroke=BLUE_LIGHT, size=18)\
            .move_to(LEFT * 3.4 + DOWN * 1.55)
        ans_card = self.card("ans = 1", width=2.9, height=0.55, fill=GREEN, stroke=GREEN_LIGHT, size=18)\
            .move_to(RIGHT * 3.3 + DOWN * 1.55)
        self.play(FadeIn(base_card), FadeIn(ans_card), run_time=0.5)
        pm = self.pointer("位", ORANGE_LIGHT)
        pm.move_to(bits[3].get_center() + UP * 1.2)
        self.play(FadeIn(pm), run_time=0.35)
        # 轮1：位=1 → ans *= a
        self.play(bits[3][0].animate.set_fill(ORANGE), run_time=0.3)
        self.play(Transform(note, self.note("位 = 1：a 乘入答案，ans = a")), run_time=0.4)
        self.play(self.swap_card(ans_card, "ans = a^1"), run_time=0.45)
        self.play(Transform(note, self.note("base 平方：a → a^2")), run_time=0.35)
        self.play(self.swap_card(base_card, "base = a^2"), run_time=0.45)
        self.play(pm.animate.move_to(bits[2].get_center() + UP * 1.2), run_time=0.35)
        # 轮2：位=0 → 跳过
        self.play(Transform(note, self.note("位 = 0：a^2 不乘入，直接跳过")), run_time=0.4)
        self.play(bits[2][0].animate.set_fill(ORANGE), run_time=0.3)
        self.play(self.swap_card(base_card, "base = a^4"), run_time=0.45)
        self.play(pm.animate.move_to(bits[1].get_center() + UP * 1.2), run_time=0.35)
        # 轮3：位=1 → ans *= a^4
        self.play(Transform(note, self.note("位 = 1：a^4 乘入答案，ans = a^1 × a^4")), run_time=0.4)
        self.play(self.swap_card(ans_card, "ans = a^1 × a^4"), run_time=0.5)
        self.play(self.swap_card(base_card, "base = a^8"), run_time=0.45)
        self.play(pm.animate.move_to(bits[0].get_center() + UP * 1.2), run_time=0.35)
        # 轮4：位=1 → ans *= a^8
        self.play(Transform(note, self.note("位 = 1：a^8 乘入答案，得到 a^13")), run_time=0.4)
        self.play(self.swap_card(ans_card, "ans = a^8 × a^4 × a^1", size=19), run_time=0.5)
        self.wait(0.45)

        # ---------- 镜头5：每次乘法立即 % mod ----------
        mod_chip = self.chip("每次乘法立即 % mod", color=YELLOW_LIGHT, size=18).next_to(ans_card, DOWN, buff=0.5)
        self.play(FadeIn(mod_chip), run_time=0.4)
        self.play(Transform(note, self.note("边乘边取模：中间乘积被压回 mod 范围，防止溢出")), run_time=0.45)
        self.wait(0.45)

        # ---------- 镜头6：4 轮 vs 12 次 + 边界卡 ----------
        self.play(FadeOut(bits), FadeOut(weights), FadeOut(formula), FadeOut(pm), FadeOut(base_card),
                  FadeOut(ans_card), FadeOut(mod_chip), FadeOut(note), run_time=0.4)
        cmp_card = self.chip("4 轮（O(log b)）   vs   12 次（O(b)）", color=GREEN_LIGHT, size=21)\
            .move_to(UP * 0.6)
        self.play(FadeIn(cmp_card), run_time=0.5)
        b0 = self.chip("指数 b = 0：ans 保持 1，循环不执行", color=YELLOW_LIGHT, size=18)\
            .move_to(DOWN * 0.25)
        m1 = self.chip("模数 mod = 1：任何数 % 1 = 0，答案恒为 0", color=YELLOW_LIGHT, size=18)\
            .move_to(DOWN * 1.05)
        self.play(FadeIn(b0), FadeIn(m1), run_time=0.55)
        self.wait(0.5)

        # ---------- 片尾：代码面板 ----------
        self.play(FadeOut(cmp_card), FadeOut(b0), FadeOut(m1), run_time=0.35)
        panel = self.code_panel([
            "long long fastPow(long long a,",
            "                  long long b, long long mod) {",
            "  long long ans = 1, base = a % mod;",
            "  while (b > 0) {",
            "    if (b & 1) ans = ans * base % mod;   // 位为 1 才乘入",
            "    base = base * base % mod;            // 每轮平方",
            "    b >>= 1;                             // 指数右移",
            "  }",
            "  return ans;   // b = 0 或 mod = 1 边界自然成立",
            "}"], width=6.8, size=17)
        panel.move_to(DOWN * 0.4).scale(0.82)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        for i in (3, 4, 5):
            self.play(Create(self.hl(panel, i)), run_time=0.35)
        self.play(FadeIn(self.note("轮数与 b 的二进制位数一致：O(log b)")), run_time=0.5)
        self.wait(0.7)


class DivideInversionVisualization(DivideScene):
    pace_factor = 3.7
    def construct(self):
        self.intro("归并统计逆序对", "右值更小时，它与左段剩余全部元素形成逆序对")

        # ---------- 镜头1：原数组两条交叉连线标出逆序 ----------
        arr = self.row([2, 5, 8, 1, 4, 7], center=UP * 0.55)
        self.play(FadeIn(arr), run_time=0.6)
        arc1 = ArcBetweenPoints(arr[1].get_top(), arr[3].get_top(), angle=-1.2, color=ORANGE_LIGHT, stroke_width=2.6)
        arc2 = ArcBetweenPoints(arr[2].get_top(), arr[5].get_top(), angle=-0.75, color=PURPLE_LIGHT, stroke_width=2.6)
        self.play(Create(arc1), Create(arc2), run_time=0.6)
        note = self.note("逆序对：i < j 且 a[i] > a[j]")
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头2：左内部 / 右内部 / 跨区间三组颜色 ----------
        self.play(FadeOut(arc1), FadeOut(arc2), run_time=0.35)
        mid_line = Line(arr[2].get_bottom() + DOWN * 0.35, arr[2].get_bottom() + DOWN * 0.1,
                        color=SLATE_LIGHT, stroke_width=2)
        zone_l = self.chip("左内部", color=BLUE_LIGHT, size=17).move_to(LEFT * 1.5 + DOWN * 1.2)
        zone_r = self.chip("右内部", color=ORANGE_LIGHT, size=17).move_to(RIGHT * 1.5 + DOWN * 1.2)
        zone_c = self.chip("跨区间", color=PURPLE_LIGHT, size=17).move_to(DOWN * 1.85)
        self.play(FadeIn(mid_line), FadeIn(zone_l), FadeIn(zone_r), FadeIn(zone_c), run_time=0.6)
        self.play(Transform(note, self.note("左右内部在子问题中已统计，本次合并只需统计跨区间")), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头3：left[i] > right[j] 关键时刻 ----------
        self.play(FadeOut(mid_line), FadeOut(zone_l), FadeOut(zone_r), FadeOut(zone_c), run_time=0.35)
        left = self.row([2, 5, 8], center=LEFT * 2.3 + UP * 0.5)
        right = self.row([1, 4, 7], center=RIGHT * 2.3 + UP * 0.5)
        self.play(FadeIn(left), FadeIn(right), run_time=0.55)
        li = self.pointer("i", "#38bdf8"); rj = self.pointer("j", "#fb7185")
        self.put_pointer(li, left[0]); self.put_pointer(rj, right[0])
        self.play(FadeIn(li), FadeIn(rj), run_time=0.4)
        cond = self.chip("left[i] = 2 > right[j] = 1", color=YELLOW_LIGHT, size=19).move_to(DOWN * 0.3)
        self.play(left[0][0].animate.set_fill("#eab308"), right[0][0].animate.set_fill("#eab308"),
                  FadeIn(cond), run_time=0.5)
        self.wait(0.4)

        # ---------- 镜头4：左段剩余全部连向 right[j]，计数器一次跳增 ----------
        fans = VGroup(*[Line(left[k].get_top(), right[0].get_top(), color=PURPLE_LIGHT, stroke_width=2.2)
                        for k in range(3)]).set_z_index(-1)
        self.play(Create(fans), run_time=0.5)
        count = self.card("ans += mid - i + 1 = 3", width=4.6, fill=GREEN, stroke=GREEN_LIGHT, size=20,
                          font=FONT).move_to(DOWN * 1.15)
        self.play(FadeIn(count), run_time=0.5)
        self.play(Transform(note, self.note("2、5、8 都比 1 大：一次增加 3 对，无需逐对枚举")), run_time=0.45)
        self.wait(0.45)
        # 继续合并：取 1；2 vs 4 取 2；5 vs 4 → +2；取 4；5 vs 7 取 5；8 vs 7 → +1；取 7、8
        self.play(FadeOut(fans), FadeOut(cond), FadeOut(count), run_time=0.3)
        self.play(rj.animate.move_to(right[1].get_center() + DOWN * 1.05), run_time=0.35)
        self.play(li.animate.move_to(left[1].get_center() + DOWN * 1.05), run_time=0.35)
        self.play(Transform(note, self.note("5 > 4：增加 2 对（5、8）→ 累计 5")), run_time=0.4)
        fans2 = VGroup(*[Line(left[k].get_top(), right[1].get_top(), color=PURPLE_LIGHT, stroke_width=2.2)
                         for k in (1, 2)]).set_z_index(-1)
        self.play(Create(fans2), run_time=0.4)
        self.play(FadeOut(fans2), run_time=0.25)
        self.play(rj.animate.move_to(right[2].get_center() + DOWN * 1.05),
                  li.animate.move_to(left[2].get_center() + DOWN * 1.05), run_time=0.35)
        self.play(Transform(note, self.note("8 > 7：增加 1 对 → 累计 6，合并完成")), run_time=0.4)
        fans3 = Line(left[2].get_top(), right[2].get_top(), color=PURPLE_LIGHT, stroke_width=2.2).set_z_index(-1)
        self.play(Create(fans3), run_time=0.35)
        total = self.card("ans = 6", width=2.2, fill=GREEN, stroke=GREEN_LIGHT, size=22, font=FONT)\
            .move_to(DOWN * 1.15)
        self.play(FadeIn(total), FadeOut(fans3), run_time=0.4)
        self.wait(0.4)

        # ---------- 镜头5：等值元素：优先取左值且计数不变 ----------
        self.play(FadeOut(left), FadeOut(right), FadeOut(li), FadeOut(rj), FadeOut(total), FadeOut(note),
                  run_time=0.4)
        eq_l = self.row([5, 8], center=LEFT * 1.7 + UP * 0.5)
        eq_r = self.row([4, 5], center=RIGHT * 1.7 + UP * 0.5)
        self.play(FadeIn(eq_l), FadeIn(eq_r), run_time=0.5)
        ei = self.pointer("i", "#38bdf8"); ej = self.pointer("j", "#fb7185")
        self.put_pointer(ei, eq_l[0]); self.put_pointer(ej, eq_r[0])
        self.play(FadeIn(ei), FadeIn(ej), run_time=0.4)
        note = self.note("5 > 4：计数 +2；取右值 4")
        self.play(FadeIn(note), run_time=0.4)
        self.play(eq_l[0][0].animate.set_fill("#eab308"), eq_r[0][0].animate.set_fill("#eab308"), run_time=0.35)
        self.play(ej.animate.move_to(eq_r[1].get_center() + DOWN * 1.05), run_time=0.35)
        self.play(Transform(note, self.note("5 == 5：等值优先取左，计数不变")), run_time=0.4)
        self.play(eq_l[0][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT),
                  eq_r[1][0].animate.set_fill("#eab308"), run_time=0.4)
        self.play(ei.animate.move_to(eq_l[1].get_center() + DOWN * 1.05), run_time=0.35)
        note2 = self.note("只有严格大于才计数：等值绝不计数")
        self.play(FadeIn(note2), FadeOut(note), run_time=0.4)
        self.wait(0.4)

        # ---------- 镜头6：答案汇总到根 + long long ----------
        self.play(FadeOut(eq_l), FadeOut(eq_r), FadeOut(ei), FadeOut(ej), FadeOut(note2), run_time=0.35)
        leaf_cards = VGroup(*[self.chip(s, color=GREEN_LIGHT, size=17) for s in ["左内部 = 0", "右内部 = 0", "跨区间 = 6"]])
        leaf_cards.arrange(RIGHT, buff=0.35).move_to(DOWN * 1.15)
        root_card = self.chip("总逆序数 = 0 + 0 + 6 = 6", color=YELLOW_LIGHT, size=20).move_to(UP * 0.5)
        edges = VGroup(*[Line(root_card.get_bottom(), c.get_top(), color=SLATE_LIGHT) for c in leaf_cards])\
            .set_z_index(-1)
        self.play(FadeIn(root_card), Create(edges), FadeIn(leaf_cards), run_time=0.6)
        ll = self.chip("long long ans", color=GREEN_LIGHT, size=19).move_to(UP * 1.25)
        self.play(FadeIn(ll), run_time=0.4)
        self.wait(0.5)

        # ---------- 片尾：代码面板 ----------
        self.play(FadeOut(root_card), FadeOut(leaf_cards), FadeOut(edges), FadeOut(ll), run_time=0.35)
        panel = self.code_panel([
            "long long cnt = 0;              // 答案用 long long",
            "void merge(int l, int mid, int r) {",
            "  int i = l, j = mid + 1, k = l;",
            "  while (i <= mid && j <= r) {",
            "    if (a[i] <= a[j]) tmp[k++] = a[i++];  // 等值取左",
            "    else {",
            "      cnt += mid - i + 1;                 // 批量计数",
            "      tmp[k++] = a[j++];",
            "    }",
            "  }",
            "  while (i <= mid) tmp[k++] = a[i++];",
            "  while (j <= r) tmp[k++] = a[j++];",
            "}"], width=7.2, size=16)
        panel.move_to(DOWN * 0.3).scale(0.8)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        for i in (4, 6):
            self.play(Create(self.hl(panel, i)), run_time=0.35)
        self.play(FadeIn(self.note("一次增加 mid - i + 1 对：计数与合并同步完成")), run_time=0.5)
        self.wait(0.7)


class DivideRecursionTreeVisualization(DivideScene):
    pace_factor = 4.4
    def construct(self):
        self.intro("递归树复杂度", "先看一条路径有多深，再看同一层总共做多少工作")

        # ---------- 镜头1：n → 2×(n/2) → 4×(n/4) 递归树 ----------
        def node(text, width, x, y, fill=BLUE, stroke=BLUE_LIGHT, size=16):
            c = self.card(text, width=width, height=0.5, fill=fill, stroke=stroke, size=size)
            c.move_to(x * RIGHT + y * UP)
            return c
        root = node("n", 1.5, 0, 1.55, PURPLE, PURPLE_LIGHT, 19)
        l1 = [node("n/2", 1.05, -1.55, 0.55), node("n/2", 1.05, 1.55, 0.55)]
        l2 = [node("n/4", 0.8, -2.55, -0.45), node("n/4", 0.8, -0.85, -0.45),
              node("n/4", 0.8, 0.85, -0.45), node("n/4", 0.8, 2.55, -0.45)]
        e1 = VGroup(Line(root.get_bottom(), l1[0].get_top(), color=SLATE_LIGHT),
                    Line(root.get_bottom(), l1[1].get_top(), color=SLATE_LIGHT)).set_z_index(-1)
        e2 = VGroup(*[Line(l1[k].get_bottom(), l2[2 * k + c].get_top(), color=SLATE_LIGHT)
                      for k in range(2) for c in (0, 1)]).set_z_index(-1)
        self.play(FadeIn(root, shift=DOWN * 0.2), run_time=0.55)
        self.play(Create(e1), FadeIn(l1[0]), FadeIn(l1[1]), run_time=0.7)
        self.play(Create(e2), LaggedStart(*[FadeIn(x, shift=DOWN * 0.2) for x in l2], lag_ratio=0.1), run_time=0.75)
        note = self.note("规模每次减半：n → n/2 → n/4，直到 1")
        self.play(FadeIn(note), run_time=0.4)
        self.wait(0.45)

        # ---------- 镜头2：根到叶路径 n → n/2 → … → 1 ----------
        path_nodes = [root, l1[0], l2[0]]
        self.play(*[c[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for c in path_nodes], run_time=0.45)
        path_chip = self.chip("根到叶：n → n/2 → n/4 → … → 1，共 log2 n 层", color=YELLOW_LIGHT, size=18)\
            .shift(DOWN * 1.5)
        self.play(FadeIn(path_chip), run_time=0.45)
        self.play(Transform(note, self.note("每走一层，规模严格减半：树高是对数级")), run_time=0.4)
        self.wait(0.45)

        # ---------- 镜头3：每一层区间长度横向求和均为 n ----------
        level_labels = VGroup(*[self.chip(s, color=GREEN_LIGHT, size=17) for s in
                                ["第 0 层：1 × n = n", "第 1 层：2 × n/2 = n", "第 2 层：4 × n/4 = n"]])\
            .arrange(DOWN, aligned_edge=LEFT, buff=0.22).move_to(RIGHT * 4.0)
        self.play(FadeOut(path_chip), run_time=0.3)
        self.play(FadeIn(level_labels), run_time=0.6)
        self.play(Transform(note, self.note("同一层所有区间长度相加恒为 n：每层总工作量线性")), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头4：层数 × 每层工作量 → n log n ----------
        self.play(FadeOut(level_labels), run_time=0.3)
        result = self.chip("log2 n 层 × 每层 n = O(n log n)", color=GREEN_LIGHT, size=22)\
            .move_to(DOWN * 1.5)
        self.play(FadeIn(result), run_time=0.5)
        self.play(Transform(note, self.note("归并排序的递归树正好符合这个形状")), run_time=0.4)
        self.wait(0.5)

        # ---------- 镜头5：二分查找只保留一个子节点，每层常数工作 ----------
        self.play(FadeOut(root), FadeOut(l1[0]), FadeOut(l1[1]), FadeOut(l2[0]), FadeOut(l2[1]),
                  FadeOut(l2[2]), FadeOut(l2[3]), FadeOut(e1), FadeOut(e2), FadeOut(result), FadeOut(note),
                  run_time=0.4)
        chain = VGroup(*[self.card(s, width=1.05, height=0.5, size=16) for s in ["n", "n/2", "n/4", "1"]])\
            .arrange(DOWN, buff=0.35).move_to(LEFT * 1.8)
        chain_edges = VGroup(*[Line(chain[i].get_bottom(), chain[i + 1].get_top(), color=SLATE_LIGHT)
                               for i in range(3)]).set_z_index(-1)
        one_child = self.chip("二分查找：每层只保留一个子问题", color=YELLOW_LIGHT, size=18)\
            .move_to(RIGHT * 1.9 + UP * 0.6)
        const_work = self.chip("每层只做常数工作 O(1)", color=YELLOW_LIGHT, size=18).move_to(RIGHT * 1.9)
        res_log = self.chip("总工作量 = 层数 × O(1) = O(log n)", color=GREEN_LIGHT, size=19)\
            .move_to(RIGHT * 1.9 + DOWN * 0.6)
        self.play(FadeIn(chain), Create(chain_edges), run_time=0.6)
        self.play(FadeIn(one_child), run_time=0.4)
        self.play(FadeIn(const_work), run_time=0.4)
        self.play(FadeIn(res_log), run_time=0.45)
        note = self.note("单分支递归：树高 log n，每层常数 → O(log n)，不是 O(n log n)", color=YELLOW_LIGHT)
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.5)

        # ---------- 镜头6：快排平衡形 vs 链形退化 ----------
        self.play(FadeOut(chain), FadeOut(chain_edges), FadeOut(one_child), FadeOut(const_work),
                  FadeOut(res_log), FadeOut(note), run_time=0.4)
        def mini_tree(pos, levels, color, stroke):
            rows = VGroup()
            for lev in range(levels):
                row_nodes = VGroup(*[Circle(radius=0.16, fill_color=color, fill_opacity=1,
                                            stroke_color=stroke, stroke_width=1.6) for _ in range(2 ** lev)])
                row_nodes.arrange(RIGHT, buff=0.4)
                rows.add(row_nodes)
            rows.arrange(DOWN, buff=0.4).move_to(pos)
            return rows
        bal = mini_tree(LEFT * 2.7, 3, BLUE, BLUE_LIGHT)
        chain2 = VGroup(*[Circle(radius=0.16, fill_color=ORANGE, fill_opacity=1, stroke_color=ORANGE_LIGHT,
                                 stroke_width=1.6) for _ in range(5)]).arrange(DOWN, buff=0.32).move_to(RIGHT * 2.7)
        chain2_edges = VGroup(*[Line(chain2[i].get_bottom(), chain2[i + 1].get_top(), color=SLATE_LIGHT)
                                for i in range(4)]).set_z_index(-1)
        self.play(FadeIn(bal), FadeIn(chain2), Create(chain2_edges), run_time=0.7)
        bal_lab = self.chip("平衡分区：高度 log n → O(n log n)", color=GREEN_LIGHT, size=17)\
            .next_to(bal, DOWN, buff=0.35)
        chain_lab = self.chip("退化成链：高度 n → O(n^2)", color=ORANGE_LIGHT, size=17)\
            .next_to(chain2, DOWN, buff=0.35)
        self.play(FadeIn(bal_lab), FadeIn(chain_lab), run_time=0.5)
        note = self.note("分区越不平衡，树越高：持续极端分区就是 O(n²)")
        self.play(FadeIn(note), run_time=0.45)
        self.wait(0.5)

        # ---------- 片尾：复杂度口径面板 ----------
        self.play(FadeOut(bal), FadeOut(chain2), FadeOut(chain2_edges), FadeOut(bal_lab), FadeOut(chain_lab),
                  FadeOut(note), run_time=0.4)
        panel = self.code_panel([
            "// 复杂度口径：根为第 0 层，层数 = log2 n + 1",
            "归并：T(n) = 2T(n/2) + n → O(n log n)",
            "二分：T(n) = T(n/2) + 1 → O(log n)",
            "快排退化：T(n) = T(n-1) + n → O(n^2)"], title="复杂度口径", width=6.6, size=17, font=FONT)
        panel.move_to(DOWN * 0.4).scale(0.9)
        self.play(FadeIn(panel, shift=UP * 0.15), run_time=0.7)
        self.play(FadeIn(self.note("层数口径统一：根为第 0 层；不要把所有二分递归都写成 O(n log n)")),
                  run_time=0.5)
        self.wait(0.7)
