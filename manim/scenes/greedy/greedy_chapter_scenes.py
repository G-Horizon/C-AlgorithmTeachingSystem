from pathlib import Path
import sys

from manim import *

COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))
from theme import BACKGROUND, FONT, MONO_FONT, MUTED  # noqa: E402

BLUE, BLUE_LIGHT = "#2563eb", "#93c5fd"
GREEN, GREEN_LIGHT = "#15803d", "#bbf7d0"
ORANGE, ORANGE_LIGHT = "#c2410c", "#fed7aa"
PURPLE, PURPLE_LIGHT = "#7e22ce", "#d8b4fe"
SLATE, SLATE_LIGHT = "#1e293b", "#64748b"
RED_LIGHT, YELLOW_LIGHT = "#fca5a5", "#fde68a"
GRAY, GRAY_LIGHT = "#334155", "#94a3b8"
POINTER_BLUE, POINTER_PINK = "#38bdf8", "#fb7185"
COMPARE_FILL, SORTED_FILL, SWAP_FILL = "#eab308", "#16a34a", "#f97316"


class GreedyScene(Scene):
    pace_factor = 4.5

    def setup(self):
        self.camera.background_color = BACKGROUND

    def play(self, *a, **k):
        if "run_time" in k:
            k["run_time"] *= self.pace_factor
        return super().play(*a, **k)

    def wait(self, duration=1, *a, **k):
        return super().wait(duration * self.pace_factor, *a, **k)

    def intro(self, title, subtitle):
        a = Text(title, font=FONT, weight="BOLD", font_size=40, color=WHITE)
        b = Text(subtitle, font=FONT, font_size=22, color=MUTED)
        g = VGroup(a, b).arrange(DOWN, buff=0.14)
        self.play(FadeIn(a), Write(b), run_time=0.46)
        self.wait(0.14)
        self.play(g.animate.scale(0.68).to_edge(UP, buff=0.15), run_time=0.36)

    def card(self, text, width=1.05, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=21, font=MONO_FONT):
        box = RoundedRectangle(width=width, height=height, corner_radius=0.09, fill_color=fill,
                               fill_opacity=1, stroke_color=stroke, stroke_width=2.2)
        return VGroup(box, Text(str(text), font=font, weight="BOLD", font_size=size, color=WHITE).move_to(box))

    def duo(self, top, bottom, width=1.5, height=0.85, fill=SLATE, stroke=SLATE_LIGHT, size=19):
        """对象卡：上半行排序字段（黄色）、下半行次要字段。"""
        box = RoundedRectangle(width=width, height=height, corner_radius=0.09, fill_color=fill,
                               fill_opacity=1, stroke_color=stroke, stroke_width=2.2)
        a = Text(top, font=MONO_FONT, weight="BOLD", font_size=size, color=YELLOW_LIGHT)
        b = Text(bottom, font=MONO_FONT, font_size=size - 5, color=WHITE)
        labels = VGroup(a, b).arrange(DOWN, buff=0.06).move_to(box)
        return VGroup(box, labels)

    def row(self, values, center=ORIGIN):
        return VGroup(*[self.card(v) for v in values]).arrange(RIGHT, buff=0.08).move_to(center)

    def note(self, text, color=GREEN_LIGHT):
        return Text(text, font=FONT, weight="BOLD", font_size=23, color=color).to_edge(DOWN, buff=0.24)

    def show_note(self, text, color=GREEN_LIGHT):
        """替换底部旁白：旧的先淡出，新的淡入（避免残留）。"""
        anims = []
        old = getattr(self, "_note", None)
        if old is not None:
            anims.append(FadeOut(old, shift=DOWN * 0.05))
        new = Text(text, font=FONT, weight="BOLD", font_size=23, color=color).to_edge(DOWN, buff=0.24)
        anims.append(FadeIn(new, shift=UP * 0.05))
        self._note = new
        self.play(*anims, run_time=0.34)

    def code_panel(self, lines, title="代码映射", width=5.6):
        def line_font(line):
            # Consolas lacks CJK glyphs; use the project CJK font for mixed lines.
            return FONT if any(ord(char) > 127 for char in str(line)) else MONO_FONT

        labels = VGroup(
            *[Text(line, font=line_font(line), font_size=19, color=BLUE_LIGHT if index == 0 else WHITE)
              for index, line in enumerate(lines)]
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.12)
        heading = Text(title, font=FONT, font_size=19, color=MUTED)
        content = VGroup(heading, labels).arrange(DOWN, aligned_edge=LEFT, buff=0.16)
        box = RoundedRectangle(width=width, height=content.height + 0.46, corner_radius=0.12,
                               stroke_width=2, stroke_color=SLATE_LIGHT, fill_color="#111827", fill_opacity=0.98)
        content.move_to(box)
        return VGroup(box, content)

    def gray(self, item, opacity=0.32):
        """把对象置灰：表示不再属于合法候选。"""
        return item.animate.set_fill(GRAY).set_stroke(GRAY_LIGHT, width=2).set_opacity(opacity)


class GreedyLocalGlobalVisualization(GreedyScene):
    def construct(self):
        self.intro("局部最优与全局最优", "每一步选当前最好，不等于最后一定最好")

        # ---- 镜头1~2：路口分支图，每轮选眼前收益最大的分支，候选集缩小 ----
        root = self.card("路口", width=1.5, height=0.8, fill=SLATE, stroke=SLATE_LIGHT,
                         size=22, font=FONT).shift(LEFT * 4.7 + UP * 0.15)
        l1 = [self.card("收益 4", width=1.8, height=0.7, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT).shift([-1.0, 1.15, 0]),
              self.card("收益 3", width=1.8, height=0.7, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT).shift([0.7, 0.5, 0]),
              self.card("收益 2", width=1.8, height=0.7, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT).shift([2.4, 1.15, 0])]
        l2 = [self.card("收益 3", width=1.8, height=0.7, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT).shift([-2.3, -1.05, 0]),
              self.card("收益 1", width=1.8, height=0.7, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT).shift([-0.1, -1.05, 0])]
        edges = VGroup(*[
            Line(root.get_right(), l1[i].get_left(), color=SLATE_LIGHT, stroke_width=2.5) for i in range(3)
        ] + [
            Line(l1[0].get_bottom(), l2[0].get_top(), color=SLATE_LIGHT, stroke_width=2.5),
            Line(l1[0].get_bottom(), l2[1].get_top(), color=SLATE_LIGHT, stroke_width=2.5),
        ])
        tree = VGroup(root, edges, VGroup(*l1), VGroup(*l2))
        self.play(FadeIn(root), Create(edges), run_time=0.55)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.08) for x in l1 + l2], lag_ratio=0.1), run_time=0.6)
        self.wait(0.45)

        # 第 1 轮：选收益最大的分支，其余候选被排除（候选集缩小）
        self.play(l1[0][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3.4), run_time=0.4)
        self.wait(0.3)
        self.play(self.gray(l1[1]), self.gray(l1[2]), run_time=0.42)
        self.show_note("第 1 轮：选眼前收益最大者，候选集随之缩小", BLUE_LIGHT)
        self.wait(0.5)
        # 第 2 轮：从收益 4 的分支继续，选 3
        self.play(l2[0][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3.4), run_time=0.4)
        self.wait(0.3)
        self.play(self.gray(l2[1]), run_time=0.4)

        # ---- 镜头3：正例，贪心路径变绿，且就是全局最优 ----
        total = self.card("贪心总收益 4 + 3 = 7", width=3.6, height=0.7, fill=GREEN, stroke=GREEN_LIGHT,
                          size=22, font=FONT).shift(RIGHT * 2.9 + DOWN * 0.15)
        self.play(FadeIn(total), run_time=0.4)
        self.play(edges[0].animate.set_color(GREEN_LIGHT), edges[3].animate.set_color(GREEN_LIGHT), run_time=0.4)
        self.show_note("正例：每条局部选择拼起来 = 全局最优，贪心路径变绿")
        self.wait(0.6)
        self.play(FadeOut(tree), FadeOut(total), run_time=0.35)

        # ---- 镜头4：切换币值反例（最大面额优先 3 枚 vs 最优 2 枚）----
        coins = self.row([4, 3, 1], center=UP * 0.95)
        target = Text("金额 6，币值 {4, 3, 1}", font=FONT, font_size=24, color=PURPLE_LIGHT).next_to(coins, DOWN, buff=0.22)
        self.play(FadeIn(coins), FadeIn(target), run_time=0.45)
        self.wait(0.4)
        greedy = self.card("贪心：4 + 1 + 1 = 3 枚", width=4.6, fill=ORANGE, stroke=RED_LIGHT, size=22, font=FONT).shift(LEFT * 2.2 + DOWN * 0.35)
        optimal = self.card("最优：3 + 3 = 2 枚", width=4.1, fill=GREEN, stroke=GREEN_LIGHT, size=22, font=FONT).shift(RIGHT * 2.2 + DOWN * 0.35)
        self.play(FadeIn(greedy, shift=LEFT * 0.2), run_time=0.4)
        self.play(FadeIn(optimal, shift=RIGHT * 0.2), run_time=0.4)
        cross = Cross(greedy, stroke_color=RED_LIGHT, stroke_width=6)
        badge = Text("3 枚  >  2 枚", font=FONT, weight="BOLD", font_size=26, color=RED_LIGHT).shift(DOWN * 1.05)
        self.play(Create(cross), run_time=0.35)
        self.play(Write(badge), run_time=0.3)
        self.show_note("同样一步步选：最大面额优先反而得到 3 枚 > 最优 2 枚")
        self.wait(0.55)

        # ---- 镜头5："规则 + 证明/反例"检查卡 ----
        check = self.card("检查卡：选择规则  +  证明 / 反例", width=5.4, height=0.8, fill=PURPLE,
                          stroke=PURPLE_LIGHT, size=23, font=FONT).shift(UP * 0.45)
        self.play(FadeIn(check, shift=UP * 0.1), run_time=0.42)
        self.play(FadeOut(cross), FadeOut(badge), run_time=0.25)
        panel = self.code_panel(["while (还有候选) {", "  cur = 收益最大者;", "  ans += cur; 更新;", "  删除 cur; 候选缩小;", "}"],
                                title="代码映射：候选 · 规则 · 状态更新", width=5.6)
        panel.shift(RIGHT * 0.05)
        self.play(FadeIn(panel, shift=UP * 0.12), FadeOut(check), run_time=0.5)
        self.wait(0.7)


class GreedyCandidateSetVisualization(GreedyScene):
    def construct(self):
        self.intro("贪心策略的候选集", "能选什么、选完删掉什么、状态怎样缩小")

        # ---- 镜头1：全部对象进入蓝色候选区，预算与限制显示在侧边 ----
        items = self.row([2, 4, 5, 7, 9], center=UP * 0.75)
        for item in items:
            item[0].set_fill(BLUE).set_stroke(BLUE_LIGHT)
        side = VGroup(
            Text("预算 = 11", font=MONO_FONT, weight="BOLD", font_size=24, color=YELLOW_LIGHT),
            Text("限制：重量 ≤ 5", font=MONO_FONT, font_size=21, color=MUTED),
        ).arrange(DOWN, buff=0.14).shift(RIGHT * 3.1 + UP * 0.05)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.08) for x in items], lag_ratio=0.09), run_time=0.6)
        self.play(FadeIn(side), run_time=0.4)
        self.show_note("所有对象先进入候选区，再判断合法性", BLUE_LIGHT)
        self.wait(0.5)

        # ---- 镜头2：不满足限制的对象变灰，只保留合法候选 ----
        self.play(self.gray(items[3]), self.gray(items[4]), run_time=0.45)
        self.show_note("先判合法性：7、9 超重变灰，候选集只剩 {2, 4, 5}")
        self.wait(0.5)
        answer_zone = Text("答案区", font=FONT, font_size=21, color=GREEN_LIGHT).shift(DOWN * 1.62)
        self.play(FadeIn(answer_zone), run_time=0.3)

        # ---- 镜头3~4：每轮"选择→更新"，候选区重新筛选 ----
        budget = Text("剩余预算 = 11", font=MONO_FONT, font_size=24, color=YELLOW_LIGHT).next_to(side, DOWN, buff=0.5)
        self.play(FadeIn(budget), run_time=0.3)
        for idx, new_budget in [(0, 9), (1, 5), (2, 0)]:
            self.play(items[idx][0].animate.set_fill(SWAP_FILL).set_stroke(COMPARE_FILL, width=3.4), run_time=0.3)
            self.wait(0.22)
            self.play(items[idx].animate.move_to([-2.75 + idx * 1.15, -2.05, 0]), run_time=0.4)
            self.play(items[idx][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3.2),
                      Transform(budget, Text(f"剩余预算 = {new_budget}", font=MONO_FONT, font_size=24,
                                             color=YELLOW_LIGHT).move_to(budget)), run_time=0.35)
            if new_budget in (9, 5):
                self.show_note(f"预算 {new_budget + (2 if new_budget == 9 else 4)} → {new_budget}：状态更新，候选集重新筛选", BLUE_LIGHT)
                self.wait(0.4)
        self.show_note("已选 3 件，剩余预算 0：每轮选择都让问题规模变小")
        self.wait(0.55)

        # ---- 镜头5："筛选—选择—更新"三步循环卡 ----
        loop = VGroup(*[self.card(t, width=2.5, height=0.72, fill=BLUE, stroke=BLUE_LIGHT, size=22, font=FONT)
                        for t in ["筛选", "选择", "更新"]]).arrange(RIGHT, buff=0.16).shift(DOWN * 0.25)
        arrows = VGroup(*[Arrow(loop[i].get_right(), loop[i + 1].get_left(), buff=0.08, color=GRAY_LIGHT)
                          for i in range(2)])
        self.play(FadeOut(answer_zone), run_time=0.25)
        self.play(LaggedStart(*[FadeIn(x, shift=DOWN * 0.1) for x in loop], lag_ratio=0.12), Create(arrows), run_time=0.55)
        self.wait(0.3)
        panel = self.code_panel(["for (每轮) {", "  筛选: 排除不合法;", "  cur = 按规则选择;", "  更新预算/时间/边界;", "}"],
                                title="代码映射：筛选—选择—更新", width=5.7)
        panel.shift(RIGHT * 0.0)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.wait(0.7)


class GreedySortScanVisualization(GreedyScene):
    def construct(self):
        self.intro("排序后贪心", "先建立可靠的决策顺序，再用一次线性扫描选择")

        # 对象：结束时间(排序字段) + 长度(次要字段)，初始乱序
        data = {"D": (4, 6), "A": (1, 3), "F": (6, 4), "B": (2, 5), "E": (5, 1), "C": (3, 2)}

        def obj(name):
            end, length = data[name]
            return self.duo(f"结束 {end}", f"长度 {length}", width=1.55, height=0.85, size=19)

        # ---- 镜头1：杂乱对象，选择关系交错 ----
        messy = VGroup(*[obj(k) for k in ["D", "A", "F", "B", "E", "C"]]).arrange(RIGHT, buff=0.1).shift(UP * 0.55)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.06) for x in messy], lag_ratio=0.07), run_time=0.6)
        tangle = VGroup(*[Line(messy[i].get_bottom(), messy[j].get_top(), color=GRAY, stroke_width=1.4)
                          for i, j in [(0, 5), (1, 3), (4, 2)]])
        self.play(Create(tangle), run_time=0.4)
        self.show_note("每个对象带结束时间与长度，关系交错：直接挑很难决策", BLUE_LIGHT)
        self.wait(0.55)

        # ---- 镜头2：按结束时间稳定排列，排序字段统一高亮 ----
        sorted_row = VGroup(*[obj(k) for k in ["A", "B", "C", "D", "E", "F"]]).arrange(RIGHT, buff=0.1).shift(UP * 0.55)
        self.play(FadeOut(tangle), run_time=0.25)
        self.play(TransformFromCopy(messy, sorted_row), run_time=0.55)
        self.show_note("按结束时间升序排列：排序字段统一高亮")
        self.wait(0.45)
        marks = VGroup(*[SurroundingRectangle(x[1][0], buff=0.05, color=YELLOW_LIGHT, stroke_width=2.2) for x in sorted_row])
        self.play(LaggedStart(*[Create(m) for m in marks], lag_ratio=0.06), run_time=0.5)
        self.wait(0.45)

        # ---- 镜头3：扫描指针从左到右，合法进答案区，非法变灰 ----
        cursor = Triangle(fill_color=POINTER_BLUE, fill_opacity=1, stroke_width=0).scale(0.13).rotate(PI).next_to(sorted_row[0], UP)
        self.play(FadeIn(cursor), run_time=0.25)
        answer_zone = Text("答案区", font=FONT, font_size=21, color=GREEN_LIGHT).shift(DOWN * 1.6)
        self.play(FadeIn(answer_zone), run_time=0.25)
        picked = VGroup()
        for i, name in enumerate(["A", "B", "C", "D", "E", "F"]):
            card = sorted_row[i]
            self.play(cursor.animate.next_to(card, UP), run_time=0.16)
            if data[name][1] <= 4:
                picked.add(card)
                self.play(card.animate.move_to([-2.75 + i * 1.15, -2.1, 0]),
                          card[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3), run_time=0.3)
            else:
                self.play(self.gray(card), run_time=0.25)
        self.show_note("一次扫描：长度 ≤ 4 进入答案区，超长的变灰跳过")
        self.wait(0.5)

        # ---- 镜头4：错误排序字段 → 不同结果，给出警告 ----
        self.play(FadeOut(cursor), FadeOut(marks), FadeOut(picked), FadeOut(answer_zone), run_time=0.25)
        wrong = VGroup(*[obj(k) for k in ["E", "C", "A", "F", "B", "D"]]).arrange(RIGHT, buff=0.1).shift(DOWN * 0.45)
        warn = VGroup(RoundedRectangle(width=8.4, height=0.72, corner_radius=0.1, fill_color="#7f1d1d",
                                       fill_opacity=1, stroke_color=RED_LIGHT, stroke_width=2.4),
                      Text("警告：换成按长度排序，扫描结果与答案完全不同", font=FONT, weight="BOLD",
                           font_size=21, color=RED_LIGHT).move_to(LEFT * 0.05)).shift(DOWN * 1.15)
        self.play(TransformFromCopy(sorted_row, wrong), run_time=0.5)
        self.play(FadeIn(warn), run_time=0.42)
        self.show_note("排序字段不是固定套路：它属于策略，由题目目标决定", RED_LIGHT)
        self.wait(0.55)

        # ---- 镜头5：复杂度卡 sort + scan ----
        complexity = self.card("复杂度：sort + scan  =  O(n log n) + O(n)", width=5.6, height=0.72,
                               fill=PURPLE, stroke=PURPLE_LIGHT, size=21, font=FONT).shift(UP * 0.45)
        self.play(FadeOut(wrong), FadeOut(warn), run_time=0.25)
        self.play(FadeIn(complexity, shift=UP * 0.1), run_time=0.4)
        panel = self.code_panel(["sort(a,cmp); // 排序", "for (x : a) {", "  合法则入选;否则置灰;", "}"],
                                title="代码映射：排序 + 扫描", width=5.4)
        panel.shift(RIGHT * 0.1)
        self.play(FadeIn(panel, shift=UP * 0.12), FadeOut(complexity), run_time=0.5)
        self.wait(0.7)


class GreedyActivitySelectionVisualization(GreedyScene):
    def construct(self):
        self.intro("活动选择", "按结束时间最早选择，为后续活动留下最大空间")
        axis = NumberLine(x_range=[0, 10, 1], length=8.6, include_numbers=True, font_size=16).shift(UP * 1.75)
        interval_specs = [(0.5, 3), (1.5, 4.5), (3, 5), (4.2, 7), (5.2, 8), (7.2, 9.5)]

        def make_bar(spec, y, ax):
            l, r = spec
            bar = RoundedRectangle(width=(r - l) * 0.62, height=0.34, corner_radius=0.07,
                                   fill_color=SLATE, fill_opacity=1, stroke_color=SLATE_LIGHT, stroke_width=2)
            pos = ax.n2p((l + r) / 2)
            bar.move_to([pos[0], y, 0])
            return bar

        # ---- 镜头1：多个活动区间叠放在时间轴上 ----
        y0 = 0.8
        scrambled = [(4.2, 7), (1.5, 4.5), (0.5, 3), (5.2, 8), (3, 5), (7.2, 9.5)]
        bars = VGroup(*[make_bar(s, y0 - i * 0.42, axis) for i, s in enumerate(scrambled)])
        self.play(Create(axis), run_time=0.45)
        self.play(LaggedStart(*[FadeIn(x) for x in bars], lag_ratio=0.08), run_time=0.55)
        self.show_note("多个活动叠放：相互冲突，目标是最多不冲突的活动", BLUE_LIGHT)
        self.wait(0.5)

        # ---- 镜头2：按右端点从小到大重排 ----
        sorted_bars = VGroup(*[make_bar(s, y0 - i * 0.42, axis) for i, s in enumerate(interval_specs)])
        self.play(Transform(bars, sorted_bars), run_time=0.6)
        label = Text("按右端点升序重排", font=FONT, font_size=21, color=YELLOW_LIGHT).shift(DOWN * 1.5)
        self.play(FadeIn(label), run_time=0.3)
        self.show_note("排序后，最左边的区间就是当前最早的结束点")
        self.wait(0.5)

        # ---- 镜头3：选中最早结束活动，lastEnd 移动，冲突区间变灰 ----
        lastEnd = Line(UP * 0.28, DOWN * 0.28, color=POINTER_PINK, stroke_width=5)
        lastEnd.move_to(axis.n2p(0.5))
        tag = Text("lastEnd", font=MONO_FONT, font_size=17, color=POINTER_PINK).next_to(lastEnd, UP, buff=0.08)
        self.play(bars[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3.4), run_time=0.35)
        self.play(Create(lastEnd), FadeIn(tag), run_time=0.35)
        self.play(lastEnd.animate.move_to(axis.n2p(3)), tag.animate.next_to(axis.n2p(3), UP, buff=0.08), run_time=0.35)
        self.play(bars[1].animate.set_fill(GRAY).set_opacity(0.32), run_time=0.4)
        self.show_note("选中 (0.5, 3)，lastEnd = 3；与之冲突的区间变灰")
        self.wait(0.5)

        # ---- 镜头4：扫描剩余区间，start >= lastEnd 依次入选 ----
        for idx in [2, 4]:
            self.play(bars[idx].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3.4), run_time=0.32)
            self.play(lastEnd.animate.move_to(axis.n2p(interval_specs[idx][1])),
                      tag.animate.next_to(axis.n2p(interval_specs[idx][1]), UP, buff=0.08), run_time=0.35)
            self.wait(0.3)
        self.play(bars[3].animate.set_fill(GRAY).set_opacity(0.32), bars[5].animate.set_fill(GRAY).set_opacity(0.32), run_time=0.4)
        self.show_note("start ≥ lastEnd 即可衔接：共选出 3 个活动")
        self.wait(0.5)

        # ---- 镜头5："优先选最长活动"反例并排比较 ----
        self.play(FadeOut(axis), FadeOut(bars), FadeOut(lastEnd), FadeOut(tag), FadeOut(label), run_time=0.3)
        axis2 = NumberLine(x_range=[0, 6, 1], length=5.0, include_numbers=True, font_size=15).shift(DOWN * 0.55)
        ce = [(1, 5), (2, 3), (3, 4), (4, 6)]
        bars2 = VGroup(*[make_bar(s, 0.65 - i * 0.42, axis2) for i, s in enumerate(ce)])
        for bar, color in zip(bars2, [ORANGE, SLATE, SLATE, SLATE]):
            bar.set_fill(color)
        bar_longest = self.card("最长优先：选 [1,5] → 1 个", width=4.2, height=0.7, fill=ORANGE, stroke=RED_LIGHT,
                                size=20, font=FONT).shift(LEFT * 2.5 + DOWN * 1.5)
        bar_opt = self.card("结束最早：2 个", width=3.4, height=0.7, fill=GREEN, stroke=GREEN_LIGHT,
                            size=20, font=FONT).shift(RIGHT * 2.7 + DOWN * 1.5)
        self.play(Create(axis2), FadeIn(bars2), run_time=0.5)
        self.play(bars2[0].animate.set_stroke(RED_LIGHT, width=3.4), run_time=0.3)
        self.play(FadeIn(bar_longest, shift=LEFT * 0.15), FadeIn(bar_opt, shift=RIGHT * 0.15), run_time=0.42)
        self.show_note("最长不是可靠规则：选 [1,5] 后只剩 1 个，结束最早可得 2 个", RED_LIGHT)
        self.wait(0.5)

        # ---- 片尾代码面板：比较器 + lastEnd + start >= lastEnd ----
        panel = self.code_panel(["sort(a, cmp: end);", "int lastEnd = -1;", "for (act : a)", "  if (start >= lastEnd)", "ans++; lastEnd = end;", "}"],
                                title="代码映射：右端点比较器 · lastEnd", width=5.8)
        panel.shift(RIGHT * 0.05)
        self.play(FadeOut(axis2), FadeOut(bars2), FadeOut(bar_longest), FadeOut(bar_opt), run_time=0.28)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.wait(0.7)


class GreedyIntervalCoverVisualization(GreedyScene):
    def construct(self):
        self.intro("区间覆盖", "在所有能接上当前位置的区间中，选择右端点最远者")
        axis = NumberLine(x_range=[0, 10, 1], length=8.6, include_numbers=True, font_size=16).shift(UP * 1.6)
        target = Line(axis.n2p(1), axis.n2p(9), color=YELLOW_LIGHT, stroke_width=8)
        intervals = [(0, 3), (1, 5), (3, 6), (4, 8), (6, 10)]
        lines = VGroup(*[Line(axis.n2p(l), axis.n2p(r), color=SLATE_LIGHT, stroke_width=7).shift(UP * (1.0 - i * 0.34))
                         for i, (l, r) in enumerate(intervals)])

        # ---- 镜头1：目标线段与候选区间 ----
        self.play(Create(axis), Create(target), run_time=0.5)
        self.play(LaggedStart(*[Create(x) for x in lines], lag_ratio=0.09), run_time=0.55)
        self.show_note("目标 [1, 9]：用最少的区间把它连续覆盖", BLUE_LIGHT)
        self.wait(0.5)

        # ---- 镜头2：扫描左端点 ≤ cover 的区间，右端点逐一比较 ----
        cover = Dot(axis.n2p(1), color=POINTER_PINK, radius=0.09)
        cover_tag = Text("cover", font=MONO_FONT, font_size=17, color=POINTER_PINK).next_to(cover, DOWN, buff=0.12)
        self.play(FadeIn(cover), FadeIn(cover_tag), run_time=0.3)
        self.play(lines[0].animate.set_color(COMPARE_FILL).set_stroke(width=9),
                  lines[1].animate.set_color(COMPARE_FILL).set_stroke(width=9), run_time=0.35)
        self.show_note("左端点 ≤ 1 的区间进入候选窗口：右端点 3 与 5 逐一比较", BLUE_LIGHT)
        self.wait(0.45)

        # ---- 镜头3：选择延伸最远的区间，cover 跳到新右端点 ----
        self.play(lines[1].animate.set_color(GREEN_LIGHT).set_stroke(width=9), run_time=0.35)
        self.play(cover.animate.move_to(axis.n2p(5)), cover_tag.animate.next_to(axis.n2p(5), DOWN, buff=0.12), run_time=0.4)
        self.show_note("选右端点更远的 (1,5)，cover 跳到 5")
        self.wait(0.45)

        # ---- 镜头4：重复扫描直到覆盖 R，已选区间变绿 ----
        for chosen, flash, new_cover in [(3, [2, 3], 8), (4, [4], 10)]:
            self.play(*[lines[j].animate.set_color(COMPARE_FILL).set_stroke(width=9) for j in flash], run_time=0.3)
            self.play(lines[chosen].animate.set_color(GREEN_LIGHT).set_stroke(width=9), run_time=0.3)
            self.play(cover.animate.move_to(axis.n2p(new_cover)),
                      cover_tag.animate.next_to(axis.n2p(new_cover), DOWN, buff=0.12), run_time=0.35)
            self.wait(0.3)
        self.play(target.animate.set_color(GREEN_LIGHT), run_time=0.35)
        self.show_note("cover 到达 10 ≥ R：目标被完全覆盖，已选区间全部变绿")
        self.wait(0.5)

        # ---- 镜头5：无法延伸时出现断口，判定失败 ----
        axis2 = NumberLine(x_range=[0, 8, 1], length=6.4, include_numbers=True, font_size=14).shift(DOWN * 1.25)
        target2 = Line(axis2.n2p(1), axis2.n2p(8), color=YELLOW_LIGHT, stroke_width=6)
        bad = [(0, 3), (1, 5), (3, 6), (6, 7)]
        bad_lines = VGroup(*[Line(axis2.n2p(l), axis2.n2p(r), color=SLATE_LIGHT, stroke_width=6).shift(UP * (0.55 - i * 0.3))
                             for i, (l, r) in enumerate(bad)])
        self.play(FadeOut(axis), FadeOut(target), FadeOut(lines), FadeOut(cover), FadeOut(cover_tag), run_time=0.3)
        self.play(Create(axis2), Create(target2), FadeIn(bad_lines), run_time=0.5)
        gap = Line(axis2.n2p(7), axis2.n2p(8), color=RED_LIGHT, stroke_width=10).shift(UP * 1.15)
        self.play(Create(gap), run_time=0.35)
        self.show_note("扫描后最远只到 7，无法延伸到 8：断口出现，判定不可覆盖", RED_LIGHT)
        self.wait(0.5)

        # ---- 片尾代码面板：排序 · 候选扫描 · farthest · cover ----
        panel = self.code_panel(["sort(区间, 按左端点);", "cover = L; i = 0;", "while (cover < R) {", "  mx = max(..., r);", "  if (mx==cover) 失败;", "  ans++; cover = mx;", "}"],
                                title="代码映射：候选扫描 · farthest · cover", width=5.7)
        panel.shift(RIGHT * 0.0)
        self.play(FadeOut(axis2), FadeOut(target2), FadeOut(bad_lines), FadeOut(gap), run_time=0.28)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.wait(0.7)


class GreedyWaterQueueVisualization(GreedyScene):
    def construct(self):
        self.intro("排队接水", "短任务优先，让较短耗时被更多后续人共享")
        queue = [6, 2, 5, 1, 3]
        sorted_q = [1, 2, 3, 5, 6]

        def waits(arr):
            acc, out = 0, []
            for t in arr:
                out.append(acc)
                acc += t
            return out

        def bar(w, x, y):
            return Rectangle(width=0.42, height=max(w * 0.08, 0.06), fill_color=BLUE, fill_opacity=0.95,
                             stroke_color=BLUE_LIGHT, stroke_width=1.4).move_to([x, y, 0])

        # ---- 镜头1：多人携带不同接水时间，按原顺序排队 ----
        people = self.row(queue, center=UP * 0.75)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.06) for x in people], lag_ratio=0.09), run_time=0.6)
        self.show_note("每个人带一个接水时间；等待不含本人的接水时间", BLUE_LIGHT)
        self.wait(0.5)

        # ---- 镜头2：等待条累加，长任务在前造成大面积等待 ----
        w0 = waits(queue)
        bars = VGroup(*[bar(w, people[i].get_center()[0], people[i].get_center()[1] - 0.95)
                        for i, w in enumerate(w0)])
        total0 = self.card("总等待 = 0 + 6 + 8 + 13 + 14 = 41", width=4.6, height=0.68, fill=ORANGE,
                           stroke=RED_LIGHT, size=20, font=FONT).shift(DOWN * 1.35)
        self.play(LaggedStart(*[GrowFromEdge(b, DOWN) for b in bars], lag_ratio=0.14), run_time=0.7)
        self.play(FadeIn(total0, shift=UP * 0.1), run_time=0.38)
        self.show_note("第 3 人等待 6+2=8：长任务 6 分钟被后面所有人共同等待", RED_LIGHT)
        self.wait(0.55)

        # ---- 镜头3：按时间从短到长排序，等待条整体缩短 ----
        sorted_people = self.row(sorted_q, center=UP * 0.75)
        self.play(FadeOut(total0), run_time=0.25)
        self.play(TransformFromCopy(people, sorted_people), run_time=0.5)
        w1 = waits(sorted_q)
        bars2 = VGroup(*[bar(w, sorted_people[i].get_center()[0], sorted_people[i].get_center()[1] - 0.95)
                         for i, w in enumerate(w1)])
        self.play(Transform(bars, bars2), run_time=0.45)
        total1 = self.card("总等待 = 0 + 1 + 3 + 6 + 11 = 21", width=4.6, height=0.68, fill=GREEN,
                           stroke=GREEN_LIGHT, size=20, font=FONT).shift(DOWN * 1.35)
        self.play(FadeIn(total1, shift=UP * 0.1), run_time=0.38)
        self.show_note("短任务提前：等待条整体缩短，总等待 41 → 21")
        self.wait(0.55)

        # ---- 镜头4：交换相邻的"长在前、短在后"，总等待减少 long-short ----
        self.play(FadeOut(bars), FadeOut(total1), FadeOut(people), FadeOut(sorted_people), run_time=0.3)
        a, b = self.card("5", width=1.2, height=0.7, fill=ORANGE, stroke=RED_LIGHT, size=26), self.card("3", width=1.2, height=0.7, fill=BLUE, stroke=BLUE_LIGHT, size=26)
        VGroup(a, b).arrange(RIGHT, buff=0.9).shift(UP * 0.35)
        label1 = Text("长在前：短者等 5 分钟", font=FONT, font_size=21, color=MUTED).next_to(a, DOWN, buff=0.35)
        self.play(FadeIn(a), FadeIn(b), FadeIn(label1), run_time=0.4)
        self.wait(0.4)
        self.play(Swap(a, b), run_time=0.42)
        label2 = Text("交换后：长者只等 3 分钟", font=FONT, font_size=21, color=GREEN_LIGHT).next_to(b, DOWN, buff=0.35)
        self.play(Transform(label1, label2), run_time=0.35)
        delta = Text("总等待减少 5 − 3 = 2", font=FONT, weight="BOLD", font_size=24, color=YELLOW_LIGHT).shift(DOWN * 1.25)
        self.play(Write(delta), run_time=0.3)
        self.show_note("交换相邻长/短对：不影响其他人，只有这两人贡献变化")
        self.wait(0.5)

        # ---- 镜头5：前缀时间逐项累加得到总等待 ----
        prefix_cards = VGroup(*[self.card(str(p), width=1.15, height=0.6, fill=PURPLE, stroke=PURPLE_LIGHT, size=24)
                                for p in [1, 3, 6, 11, 17]]).arrange(RIGHT, buff=0.1).shift(DOWN * 0.15)
        pre_tag = Text("前缀完成时刻", font=FONT, font_size=20, color=MUTED).next_to(prefix_cards, UP, buff=0.3)
        self.play(FadeOut(delta), FadeOut(label1), run_time=0.2)
        self.play(FadeIn(pre_tag), LaggedStart(*[FadeIn(x, shift=UP * 0.08) for x in prefix_cards], lag_ratio=0.12), run_time=0.6)
        running = Text("总等待 = 0 + 1 + 3 + 6 + 11 = 21", font=MONO_FONT, weight="BOLD", font_size=23,
                       color=GREEN_LIGHT).shift(DOWN * 1.15)
        self.play(Write(running), run_time=0.35)
        self.show_note("把每个前缀（不含自己）累加，就是总等待")
        self.wait(0.5)

        # ---- 片尾代码面板：升序排序 · 前缀和 · 总等待 ----
        panel = self.code_panel(["sort(t, 升序);", "long long ans = 0;", "for (i : n) {", "  ans += 前缀和;", "  前缀和 += t[i];", "}"],
                                title="代码映射：升序排序 · 前缀和", width=5.6)
        panel.shift(RIGHT * 0.05)
        self.play(FadeOut(pre_tag), FadeOut(prefix_cards), FadeOut(running), run_time=0.28)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.wait(0.7)


class GreedyCoinsCounterexampleVisualization(GreedyScene):
    def construct(self):
        self.intro("零钱问题与反例", "币制改变后，大面额优先可能失效")

        # ---- 镜头1：币值 {1,5,10} 找零，最大面额优先快速完成 ----
        warm = self.row([10, 5, 1], center=UP * 0.75)
        warm_target = Text("找零 16，币值 {1, 5, 10}", font=FONT, font_size=23, color=MUTED).next_to(warm, DOWN, buff=0.25)
        warm_ok = self.card("贪心：10 + 5 + 1 = 16 ✓  共 3 枚", width=4.4, height=0.7, fill=GREEN,
                            stroke=GREEN_LIGHT, size=21, font=FONT).shift(DOWN * 1.0)
        self.play(FadeIn(warm), FadeIn(warm_target), run_time=0.45)
        self.play(FadeIn(warm_ok, shift=UP * 0.1), run_time=0.4)
        self.show_note("常见币值下，大面额优先快速完成：这是币制性质，不是定理", BLUE_LIGHT)
        self.wait(0.55)

        # ---- 镜头2：币值切换为 {1,3,4}，目标为 6 ----
        coins = self.row([4, 3, 1], center=UP * 0.75)
        target = self.card("目标 = 6，币值 {1, 3, 4}", width=4.6, height=0.68, fill=PURPLE, stroke=PURPLE_LIGHT,
                           size=23, font=FONT).shift(DOWN * 1.0)
        self.play(FadeOut(warm), FadeOut(warm_ok), FadeOut(warm_target), run_time=0.25)
        self.play(FadeIn(coins, shift=DOWN * 0.1), FadeIn(target, shift=UP * 0.1), run_time=0.45)
        self.wait(0.45)

        # ---- 镜头3：贪心先选 4，再选两个 1，共 3 枚 ----
        slots = VGroup(*[self.card("?", width=1.2, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=26)
                         for _ in range(3)]).arrange(RIGHT, buff=0.12).shift(DOWN * 0.35)
        extra1 = self.card("1", width=1.2, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=26).move_to(coins[2].get_center())
        order = [(coins[0], 0), (coins[2], 1), (extra1, 2)]
        self.play(FadeIn(slots), run_time=0.35)
        for card, slot in order:
            if card is extra1:
                self.play(FadeIn(card), run_time=0.2)
            self.play(card[0].animate.set_fill(SWAP_FILL).set_stroke(COMPARE_FILL, width=3.2), run_time=0.25)
            self.wait(0.15)
            self.play(card.animate.move_to(slots[slot].get_center()), run_time=0.32)
            self.play(card[0].animate.set_fill(ORANGE).set_stroke(RED_LIGHT, width=2.6), run_time=0.2)
        greedy_badge = Text("贪心：4 + 1 + 1 = 3 枚", font=FONT, weight="BOLD", font_size=24,
                            color=ORANGE_LIGHT).shift(DOWN * 1.3)
        self.play(Write(greedy_badge), run_time=0.3)
        self.show_note("先选最大面额 4，再补两个 1：得到 3 枚")
        self.wait(0.5)

        # ---- 镜头4：3+3 只需 2 枚，与贪心结果并排，硬币数量醒目 ----
        better = VGroup(*[self.card("3", width=1.2, height=0.62, fill=GREEN, stroke=GREEN_LIGHT, size=26)
                          for _ in range(2)]).arrange(RIGHT, buff=0.12).shift(RIGHT * 2.6 + DOWN * 0.35)
        opt_badge = Text("最优：3 + 3 = 2 枚", font=FONT, weight="BOLD", font_size=24, color=GREEN_LIGHT).shift(RIGHT * 2.6 + DOWN * 1.3)
        self.play(FadeIn(better), FadeIn(opt_badge, shift=UP * 0.1), run_time=0.45)
        count = Text("3 枚  vs  2 枚", font=FONT, weight="BOLD", font_size=28, color=RED_LIGHT).shift(DOWN * 1.85)
        cross = Cross(greedy_badge, stroke_color=RED_LIGHT, stroke_width=6)
        self.play(Create(cross), run_time=0.32)
        self.play(Write(count), run_time=0.3)
        self.show_note("两套方案并排：贪心的硬币数更多，规则失效", RED_LIGHT)
        self.wait(0.55)

        # ---- 镜头5：搜索/DP 卡片，提示选择可靠方法 ----
        fallback = self.card("无证明时改用：搜索 / 动态规划 求全局最优", width=6.0, height=0.8, fill=GREEN,
                             stroke=GREEN_LIGHT, size=23, font=FONT).shift(UP * 0.35)
        self.play(FadeOut(cross), run_time=0.22)
        self.play(FadeIn(fallback, shift=UP * 0.1), run_time=0.42)
        panel = self.code_panel(["// 贪心(可能非最优)", "while (target > 0) {", "  cnt++; target -= x;", "}", "// 反例 → 用 DP/搜索"],
                                title="代码映射：贪心结果不当标准答案", width=5.8)
        panel.shift(RIGHT * 0.0)
        self.play(FadeIn(panel, shift=UP * 0.12), FadeOut(fallback), run_time=0.5)
        self.wait(0.7)


class GreedyBoatsVisualization(GreedyScene):
    def construct(self):
        self.intro("船载人问题", "最重者本轮一定上船，尝试与最轻者配对")
        weights = [40, 50, 60, 80, 90]
        limit = 140
        row = self.row(weights, center=UP * 0.75)
        limit_card = self.card(f"限重 {limit}", width=2.4, height=0.72, fill=ORANGE, stroke=ORANGE_LIGHT,
                               size=24, font=MONO_FONT).shift(RIGHT * 2.9 + UP * 1.55)
        self.play(FadeIn(row), run_time=0.4)
        self.play(FadeIn(limit_card, shift=UP * 0.1), run_time=0.35)
        self.show_note("人员按体重从轻到重排列", BLUE_LIGHT)
        self.wait(0.5)

        left = Triangle(fill_color=GREEN_LIGHT, fill_opacity=1, stroke_width=0).scale(0.13).next_to(row[0], UP)
        right = Triangle(fill_color=POINTER_PINK, fill_opacity=1, stroke_width=0).scale(0.13).rotate(PI).next_to(row[-1], DOWN)
        self.play(FadeIn(left), FadeIn(right), run_time=0.3)

        # ---- 镜头2：右指针锁定最重者，说明其本轮必须上船 ----
        self.play(row[-1][0].animate.set_stroke(RED_LIGHT, width=3.4), run_time=0.35)
        self.show_note("右指针锁定 90：它迟早要坐船，本轮必须处理", RED_LIGHT)
        self.wait(0.45)

        # ---- 镜头3~4：尝试与最轻者配对，不超重两指针同移；不能配对则独自成船 ----
        boat_counter = Text("船数 = 0", font=MONO_FONT, weight="BOLD", font_size=24, color=YELLOW_LIGHT).shift(DOWN * 1.45)
        self.play(FadeIn(boat_counter), run_time=0.3)
        pair_steps = [(0, 4, "40 + 90 = 130 ≤ 140", LEFT * 2.2), (1, 3, "50 + 80 = 130 ≤ 140", RIGHT * 2.2)]
        boats = 0
        for li, ri, text, pos in pair_steps:
            self.play(left.animate.next_to(row[li], UP), right.animate.next_to(row[ri], DOWN), run_time=0.28)
            self.play(row[li][0].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT, width=3),
                      row[ri][0].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT, width=3), run_time=0.3)
            self.wait(0.2)
            boat = self.card(text, width=3.4, height=0.66, fill=GREEN, stroke=GREEN_LIGHT, size=19, font=MONO_FONT).shift(pos + DOWN * 0.15)
            self.play(FadeIn(boat, shift=UP * 0.08), run_time=0.36)
            boats += 1
            self.play(Transform(boat_counter, Text(f"船数 = {boats}", font=MONO_FONT, weight="BOLD",
                                                   font_size=24, color=YELLOW_LIGHT).move_to(boat_counter)), run_time=0.3)
            self.play(FadeOut(boat), FadeOut(row[li]), FadeOut(row[ri]), run_time=0.25)
            self.wait(0.35)
        # 60 独自上船：最轻者无人可配
        self.play(left.animate.next_to(row[2], UP), right.animate.next_to(row[2], DOWN), run_time=0.28)
        solo = self.card("60 无人可配，独自成船", width=3.4, height=0.66, fill=ORANGE, stroke=ORANGE_LIGHT,
                         size=19, font=MONO_FONT).shift(DOWN * 0.15)
        self.play(FadeIn(solo, shift=UP * 0.08), run_time=0.36)
        boats += 1
        self.play(Transform(boat_counter, Text(f"船数 = {boats}", font=MONO_FONT, weight="BOLD",
                                               font_size=24, color=YELLOW_LIGHT).move_to(boat_counter)), run_time=0.3)
        self.show_note("只剩 60：连最轻者也无法配对，最重者独自成船")
        self.wait(0.45)

        # ---- 镜头5：指针相遇，船数计数器给出答案 ----
        self.play(FadeOut(solo), FadeOut(row[2]), FadeOut(left), FadeOut(right), run_time=0.3)
        answer = self.card("答案：最少 3 条船", width=3.4, height=0.78, fill=GREEN, stroke=GREEN_LIGHT,
                           size=24, font=FONT).shift(UP * 0.4)
        self.play(FadeIn(answer, shift=UP * 0.1), run_time=0.4)
        self.show_note("每轮右指针必移动；只剩一人也增加一条船")
        self.wait(0.5)

        # ---- 片尾代码面板：排序 · 双指针 · 船数 ----
        panel = self.code_panel(["sort(w);", "int l = 0, r = n - 1;", "int b = 0;", "while (l <= r) {", "  if (配对成功) l++;", "  r--; b++;", "}", "// 最重必上船; 单人成船"],
                                title="代码映射：l · r · 重量判断 · 船数", width=5.6)
        panel.shift(RIGHT * 0.05)
        self.play(FadeOut(boat_counter), FadeOut(answer), run_time=0.28)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.wait(0.7)


class GreedyExchangeProofVisualization(GreedyScene):
    def construct(self):
        self.intro("贪心正确性直觉：交换", "把最优方案的第一处不同换成贪心选择")
        optimal_vals = ["B", "A", "E", "C", "D"]
        greedy_vals = ["A", "B", "C", "D", "E"]
        optimal = self.row(optimal_vals, center=LEFT * 0.35 + UP * 0.7)
        greedy = self.row(greedy_vals, center=LEFT * 0.35 + DOWN * 0.45)
        o_label = Text("最优方案", font=FONT, font_size=20, color=MUTED).next_to(optimal, LEFT, buff=0.5)
        g_label = Text("贪心方案", font=FONT, font_size=20, color=MUTED).next_to(greedy, LEFT, buff=0.5)

        # ---- 镜头1：最优方案与贪心首选并排，首项不同 ----
        self.play(FadeIn(optimal), FadeIn(greedy), FadeIn(o_label), FadeIn(g_label), run_time=0.5)
        self.play(optimal[0][0].animate.set_fill(ORANGE).set_stroke(RED_LIGHT, width=3.4),
                  greedy[0][0].animate.set_fill(ORANGE).set_stroke(RED_LIGHT, width=3.4), run_time=0.35)
        self.show_note("第一个位置不同：最优先放 B，贪心首选 A", BLUE_LIGHT)
        self.wait(0.5)

        # ---- 镜头2：在最优方案中找到 A 的位置，交换 B 与 A ----
        self.play(optimal[1][0].animate.set_fill(YELLOW_LIGHT).set_stroke(COMPARE_FILL, width=3.2), run_time=0.32)
        self.show_note("最优方案里 A 在第 2 位：把 B 与 A 交换", BLUE_LIGHT)
        self.wait(0.35)
        self.play(Swap(optimal[0], optimal[1]), run_time=0.45)
        self.play(optimal[0][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3), run_time=0.3)

        # ---- 镜头3：合法性检查逐项点亮，目标值显示"不变差" ----
        checks = VGroup(
            Text("① 方案仍合法 ✓", font=FONT, weight="BOLD", font_size=23, color=GREEN_LIGHT),
            Text("② 目标值不变差 ✓", font=FONT, weight="BOLD", font_size=23, color=GREEN_LIGHT),
        ).arrange(DOWN, buff=0.2).shift(DOWN * 1.45)
        self.play(FadeIn(checks[0], shift=UP * 0.1), run_time=0.35)
        self.wait(0.3)
        self.play(FadeIn(checks[1], shift=UP * 0.1), run_time=0.35)
        self.wait(0.4)

        # ---- 镜头4：对后续位置重复交换，方案逐步与贪心一致 ----
        self.play(FadeOut(checks), run_time=0.25)
        for pos in [2, 3]:
            if optimal_vals[pos] != greedy_vals[pos]:
                self.play(optimal[pos][0].animate.set_fill(YELLOW_LIGHT).set_stroke(COMPARE_FILL, width=3.2), run_time=0.3)
                self.play(Swap(optimal[pos], optimal[pos + 1]), run_time=0.42)
                self.wait(0.2)
        self.play(*[c[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3) for c in optimal], run_time=0.4)
        self.show_note("重复交换后续位置：最优方案逐步变成与贪心完全一致")
        self.wait(0.5)

        # ---- 镜头5："存在一个包含贪心选择的最优方案"结论 ----
        conclusion = self.card("结论：存在一个包含贪心选择的最优方案", width=6.0, height=0.8, fill=PURPLE,
                               stroke=PURPLE_LIGHT, size=23, font=FONT).shift(UP * 0.45)
        self.play(FadeIn(conclusion, shift=UP * 0.1), run_time=0.42)
        self.show_note("反复交换后：贪心方案本身就是一个最优方案")
        self.wait(0.5)

        # ---- 片尾代码面板：对应排序与选择规则 ----
        panel = self.code_panel(["// 规则: 按 end 升序", "sort + 一次扫描;", "// 交换论证核心", "// 合法✓ 不变差✓ 重复", "// 最后与贪心一致"],
                                title="代码映射：证明逻辑 + 选择规则", width=5.8)
        panel.shift(RIGHT * 0.0)
        self.play(FadeOut(conclusion), FadeOut(optimal), FadeOut(greedy), FadeOut(o_label), FadeOut(g_label), run_time=0.28)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.wait(0.7)


class GreedySelfCheckVisualization(GreedyScene):
    def construct(self):
        self.intro("贪心自检清单", "候选、规则、更新、正确性四问闭环")
        names = ["候选是什么？", "规则是什么？", "状态怎么更新？", "为何不变差？"]
        fills = [BLUE, PURPLE, GREEN, ORANGE]
        strokes = [BLUE_LIGHT, PURPLE_LIGHT, GREEN_LIGHT, ORANGE_LIGHT]

        # ---- 镜头1：四张检查卡出现 ----
        cards = VGroup(*[self.card(t, width=3.15, height=0.85, fill=f, stroke=s, size=22, font=FONT)
                         for t, f, s in zip(names, fills, strokes)]).arrange_in_grid(2, 2, buff=0.45).shift(UP * 0.3)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.1) for x in cards], lag_ratio=0.12), run_time=0.6)
        self.wait(0.4)

        # ---- 镜头2：活动选择案例逐项回答，卡片变绿 ----
        act_answers = ["剩余活动", "结束最早优先", "lastEnd = 选中活动结束点", "交换论证：最早结束留最大空间"]
        answers = VGroup()
        for card, ans in zip(cards, act_answers):
            a = Text(ans, font=FONT, font_size=19, color=GREEN_LIGHT)
            a.next_to(card, DOWN, buff=0.12)
            answers.add(a)
            self.play(card[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3),
                      FadeIn(a, shift=UP * 0.06), run_time=0.38)
            self.wait(0.3)
        self.show_note("活动选择：四问全部通过 → 可以放心实现")
        self.wait(0.5)

        # ---- 镜头3：零钱反例在"正确性"卡停住并变红 ----
        coin_answers = ["币值 {1,3,4}", "最大面额优先", "target -= 面额", "×"]
        for card, a, ans in zip(cards, answers, coin_answers):
            self.play(card[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3), run_time=0.3)
            self.play(Transform(a, Text(ans, font=FONT, font_size=19, color=GREEN_LIGHT).next_to(card, DOWN, buff=0.12)), run_time=0.3)
            self.wait(0.18)
        bad = cards[3]
        self.play(bad[0].animate.set_fill("#7f1d1d").set_stroke(RED_LIGHT, width=3.4), run_time=0.35)
        self.play(Transform(answers[3], Text("4 + 1 + 1 = 3 枚 ≠ 最优 2 枚 ✗", font=FONT, weight="BOLD",
                                             font_size=19, color=RED_LIGHT).next_to(bad, DOWN, buff=0.12)), run_time=0.35)
        self.show_note("零钱反例：前三问能过，第四问卡住 → 找反例，不要写循环", RED_LIGHT)
        self.wait(0.5)

        # ---- 镜头4：数据范围、排序字段、端点条件和溢出检查依次出现 ----
        boundary = [("数据范围：int 不够就 long long", POINTER_BLUE), ("排序字段：由目标决定", YELLOW_LIGHT),
                    ("端点条件：start == lastEnd 是否算衔接", POINTER_PINK), ("溢出检查：总等待/总和", RED_LIGHT)]
        b_cards = VGroup()
        for i, (t, c) in enumerate(boundary):
            x = -3.2 + (i % 2) * 3.4
            y = -1.55 - (i // 2) * 0.78
            card = self.card(t, width=3.2, height=0.62, fill=SLATE, stroke=c, size=17, font=FONT).shift([x, y, 0])
            b_cards.add(card)
            self.play(FadeIn(card, shift=UP * 0.08), run_time=0.34)
            self.wait(0.22)
        self.show_note("实现边界检查：范围、排序字段、端点条件、溢出，逐项核对", BLUE_LIGHT)
        self.wait(0.5)

        # ---- 镜头5："先写一句策略，再写代码"课尾任务 ----
        self.play(FadeOut(b_cards), FadeOut(answers), run_time=0.3)
        task = self.card("课尾任务：先写一句策略，再写代码", width=5.6, height=0.85, fill=GREEN, stroke=GREEN_LIGHT,
                         size=24, font=FONT).shift(UP * 0.35)
        self.play(FadeIn(task, shift=UP * 0.1), run_time=0.4)
        self.show_note("策略一句话说不清 → 说明还没想清楚，先补证明或找反例")
        self.wait(0.5)

        # ---- 片尾代码面板：策略注释 · 排序 · 扫描 · 边界判断 ----
        panel = self.code_panel(["// 策略: 结束最早优先", "sort(a, cmp);", "lastEnd = -1; ans = 0;", "for (act : a)", "  if (start >= lastEnd)", "ans++; lastEnd = end;", "}", "// 范围/端点/溢出检查"],
                                title="代码映射：策略注释 + 边界判断", width=5.8)
        panel.shift(RIGHT * 0.0)
        self.play(FadeOut(task), run_time=0.28)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.wait(0.7)
