from pathlib import Path
import sys

from manim import *


COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from theme import BACKGROUND, FONT, MONO_FONT, MUTED, POINTER_BLUE  # noqa: E402


BLUE = "#2563eb"
BLUE_LIGHT = "#93c5fd"
GREEN = "#15803d"
GREEN_LIGHT = "#bbf7d0"
ORANGE = "#c2410c"
ORANGE_LIGHT = "#fed7aa"
SLATE = "#1e293b"
SLATE_LIGHT = "#64748b"
PURPLE = "#7e22ce"
PURPLE_LIGHT = "#d8b4fe"


class RecursionScene(Scene):
    """Shared visual language for the nine recursion lessons."""

    pace_factor = 4.0

    def setup(self):
        self.camera.background_color = BACKGROUND

    def play(self, *animations, **kwargs):
        if "run_time" in kwargs:
            kwargs["run_time"] *= self.pace_factor
        return super().play(*animations, **kwargs)

    def wait(self, duration=1, *args, **kwargs):
        return super().wait(duration * self.pace_factor, *args, **kwargs)

    def intro(self, title, subtitle):
        heading = Text(title, font=FONT, weight="BOLD", font_size=43, color=WHITE)
        subheading = Text(subtitle, font=FONT, font_size=24, color=MUTED)
        group = VGroup(heading, subheading).arrange(DOWN, buff=0.18)
        self.play(FadeIn(heading, shift=UP * 0.14), Write(subheading), run_time=0.72)
        self.wait(0.18)
        self.play(group.animate.scale(0.68).to_edge(UP, buff=0.18), run_time=0.55)
        return group

    def card(self, text, width=2.1, height=0.78, fill=SLATE, stroke=SLATE_LIGHT, size=25, font=MONO_FONT):
        box = RoundedRectangle(
            width=width,
            height=height,
            corner_radius=0.1,
            stroke_width=2.5,
            stroke_color=stroke,
            fill_color=fill,
            fill_opacity=0.97,
        )
        label = Text(text, font=font, weight="BOLD", font_size=size, color=WHITE)
        label.move_to(box)
        return VGroup(box, label)

    def note(self, text, color=GREEN_LIGHT):
        label = Text(text, font=FONT, weight="BOLD", font_size=26, color=color)
        label.to_edge(DOWN, buff=0.28)
        return label

    def code_panel(self, lines, title="代码映射", width=5.6):
        labels = VGroup(
            *[
                Text(line, font=MONO_FONT, font_size=20, color=WHITE if index else BLUE_LIGHT)
                for index, line in enumerate(lines)
            ]
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.13)
        heading = Text(title, font=FONT, font_size=20, color=MUTED)
        content = VGroup(heading, labels).arrange(DOWN, aligned_edge=LEFT, buff=0.18)
        box = RoundedRectangle(
            width=width,
            height=content.height + 0.48,
            corner_radius=0.12,
            stroke_width=2,
            stroke_color=SLATE_LIGHT,
            fill_color="#111827",
            fill_opacity=0.98,
        )
        content.move_to(box)
        return VGroup(box, content)


class RecursionSelfCallVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：函数为什么能调用自己", "同一种任务，规模一次比一次小")
        cards = VGroup(*[self.card(f"solve({n})", fill=BLUE, stroke=BLUE_LIGHT) for n in [4, 3, 2, 1]])
        cards.arrange(RIGHT, buff=0.62).shift(UP * 0.35)
        arrows = VGroup(
            *[Arrow(cards[i].get_right(), cards[i + 1].get_left(), buff=0.08, color=POINTER_BLUE) for i in range(3)]
        )
        scales = VGroup(*[Text(label, font=FONT, font_size=17, color=MUTED) for label in ["规模 4", "规模 3", "规模 2", "最小任务"]])
        for label, card in zip(scales, cards):
            label.next_to(card, DOWN, buff=0.16)
        self.play(LaggedStart(*[FadeIn(card, shift=RIGHT * 0.12) for card in cards], lag_ratio=0.17), FadeIn(arrows), run_time=1.15)
        self.play(LaggedStart(*[FadeIn(label, shift=UP * 0.1) for label in scales], lag_ratio=0.16), run_time=0.7)
        panel = self.code_panel(["void solve(int n) {", "  if (n == 1) return;", "  solve(n - 1);", "}"])
        panel.next_to(cards, DOWN, buff=0.62)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.65)
        self.play(cards[-1][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3), run_time=0.38)
        footer = self.note("相似子问题 + 规模变小 + 最小任务 = 可终止的递归")
        self.play(FadeIn(footer, shift=UP * 0.1), run_time=0.5)
        self.wait(1.2)


class RecursionBaseCaseVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：递归出口", "出口让压栈停止，让返回开始")
        # 镜头1：没有出口，栈从 3 压到 -1 并变红
        bad = VGroup(*[self.card(f"solve({n})", width=1.7, fill="#7f1d1d", stroke="#fca5a5", size=21) for n in [3, 2, 1, 0, -1]])
        bad.arrange(UP, buff=0.12).to_edge(LEFT, buff=0.72).shift(DOWN * 0.15)
        bad_title = Text("没有出口", font=FONT, font_size=24, color="#fca5a5").next_to(bad, UP, buff=0.2)
        warning = Text("还在继续……", font=FONT, font_size=20, color=ORANGE_LIGHT).next_to(bad, DOWN, buff=0.18)
        self.play(FadeIn(bad_title), LaggedStart(*[FadeIn(card, shift=UP * 0.1) for card in bad], lag_ratio=0.1), FadeIn(warning), run_time=1.1)

        # 镜头2：加入 n == 0 出口，右侧只压到 0 为止
        good = VGroup(*[self.card(f"solve({n})", width=1.7, fill=BLUE, stroke=BLUE_LIGHT, size=21) for n in [3, 2, 1, 0]])
        good.arrange(UP, buff=0.12).to_edge(RIGHT, buff=0.72).shift(DOWN * 0.05)
        good[-1][0].set_fill(GREEN).set_stroke(GREEN_LIGHT)
        good_title = Text("n == 0：直接返回", font=FONT, font_size=24, color=GREEN_LIGHT).next_to(good, UP, buff=0.2)
        self.play(FadeIn(good_title), LaggedStart(*[FadeIn(card) for card in good], lag_ratio=0.12), run_time=0.9)

        panel = self.code_panel(["if (n == 0) return;", "printUp(n - 1);", "cout << n;"])
        panel.move_to(DOWN * 2.15)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.6)

        # 镜头3：最深层命中出口，箭头逐层向上
        returns = VGroup(
            *[Arrow(good[i + 1].get_left(), good[i].get_left(), path_arc=-0.6, buff=0.1, color=GREEN_LIGHT) for i in range(3)]
        )
        self.play(Create(returns), run_time=0.6)

        # 镜头4：写了出口 vs 可达出口
        self.play(FadeOut(panel), run_time=0.3)
        written = VGroup(
            self.card("写了出口", width=4.2, height=0.62, fill="#7f1d1d", stroke="#fca5a5", size=24, font=FONT),
            Text("if (n == 0) return;", font=MONO_FONT, font_size=21, color=WHITE),
            Text("solve(n + 1);  ← 参数远离", font=FONT, font_size=21, color="#fca5a5"),
        ).arrange(DOWN, buff=0.12)
        reachable = VGroup(
            self.card("可达出口", width=4.2, height=0.62, fill="#14532d", stroke=GREEN_LIGHT, size=24, font=FONT),
            Text("if (n == 0) return;", font=MONO_FONT, font_size=21, color=WHITE),
            Text("solve(n - 1);  ← 参数逼近", font=FONT, font_size=21, color=GREEN_LIGHT),
        ).arrange(DOWN, buff=0.12)
        written.move_to(LEFT * 2.05 + DOWN * 1.75)
        reachable.move_to(RIGHT * 2.05 + DOWN * 1.75)
        self.play(FadeIn(written, shift=UP * 0.08), FadeIn(reachable, shift=UP * 0.08), run_time=0.55)

        # 镜头5：总结最小输入检查法
        footer = self.note("写完递归，先用 n = 0 或 n = 1 单独检查边界")
        self.play(FadeIn(footer, shift=UP * 0.1), run_time=0.45)
        self.wait(1.2)


class RecursionParameterVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：参数变化", "每一层都要更靠近出口")
        # 镜头1-2：参数卡片与向右箭头
        route = VGroup(*[self.card(str(n), width=1.0, height=0.72, fill=PURPLE, stroke=PURPLE_LIGHT) for n in [5, 4, 3, 2, 1]])
        route.arrange(RIGHT, buff=0.64).shift(UP * 0.55)
        arrows = VGroup(*[Arrow(route[i].get_right(), route[i + 1].get_left(), buff=0.07, color=PURPLE_LIGHT) for i in range(4)])
        self.play(LaggedStart(*[FadeIn(card, shift=RIGHT * 0.1) for card in route], lag_ratio=0.12), Create(arrows), run_time=1.0)
        measure = Text("规模：5 → 4 → 3 → 2 → 1", font=FONT, font_size=29, color=WHITE)
        measure.next_to(route, DOWN, buff=0.5)
        self.play(Write(measure), run_time=0.6)

        # 镜头3-4：参数不变 vs 参数变小
        bad = self.card("solve(n)", width=2.3, fill="#7f1d1d", stroke="#fca5a5")
        bad.next_to(measure, DOWN, buff=0.46).shift(LEFT * 1.4)
        bad_note = Text("参数不变：原地打转", font=FONT, font_size=21, color="#fca5a5").next_to(bad, DOWN, buff=0.15)
        good = self.card("solve(n - 1)", width=2.8, fill=GREEN, stroke=GREEN_LIGHT)
        good.next_to(measure, DOWN, buff=0.46).shift(RIGHT * 1.4)
        good_note = Text("严格变小：走向出口", font=FONT, font_size=21, color=GREEN_LIGHT).next_to(good, DOWN, buff=0.15)
        self.play(FadeIn(bad), FadeIn(bad_note), FadeIn(good), FadeIn(good_note), run_time=0.65)

        # 镜头5：printRange 代码面板 + 手写前三层参数
        self.play(FadeOut(measure), FadeOut(bad), FadeOut(bad_note), FadeOut(good), FadeOut(good_note), run_time=0.35)
        panel = self.code_panel(
            ["void printRange(int current, int right) {", "    if (current > right) return;", "    cout << current << ' ';", "    printRange(current + 1, right);", "}"],
            width=6.8,
        )
        panel.to_edge(LEFT, buff=0.5).shift(DOWN * 1.35)
        trace_title = Text("手写前三层参数", font=FONT, font_size=24, color=MUTED)
        trace_lines = VGroup(
            Text("solve(5)", font=MONO_FONT, font_size=26, color=WHITE),
            Text("solve(4)", font=MONO_FONT, font_size=26, color=WHITE),
            Text("solve(3)", font=MONO_FONT, font_size=26, color=WHITE),
        ).arrange(DOWN, buff=0.18)
        trace_check = Text("参数每次变小：方向正确", font=FONT, font_size=21, color=GREEN_LIGHT)
        trace = VGroup(trace_title, trace_lines, trace_check).arrange(DOWN, buff=0.2)
        trace.to_edge(RIGHT, buff=1.1).shift(DOWN * 1.4)
        self.play(FadeIn(panel, shift=UP * 0.12), FadeIn(trace, shift=UP * 0.12), run_time=0.6)
        self.play(*[card[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for card in route[:3]], run_time=0.4)
        footer = self.note("调试第一步：手写前三层参数，确认它真的在前进")
        self.play(FadeIn(footer), run_time=0.45)
        self.wait(1.2)


class RecursionCallStackVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：调用栈压入与弹出", "先后进，后先出；返回值逐层向上")
        # 镜头1：sum(4) 到 sum(1) 从下到上压入
        frames = VGroup(*[self.card(f"sum({n})", width=2.3, fill=BLUE, stroke=BLUE_LIGHT) for n in [4, 3, 2, 1]])
        frames.arrange(UP, buff=0.1).to_edge(LEFT, buff=1.15).shift(DOWN * 0.2)
        stack_label = Text("调用栈", font=FONT, font_size=25, color=MUTED).next_to(frames, DOWN, buff=0.2)
        self.play(FadeIn(stack_label), LaggedStart(*[FadeIn(frame, shift=UP * 0.25) for frame in frames], lag_ratio=0.17), run_time=1.25)

        # 镜头2：上层栈帧暂停，最深层命中出口
        hit = Text("命中出口，直接返回", font=FONT, font_size=20, color=GREEN_LIGHT).next_to(frames[-1], RIGHT, buff=0.25)
        waiting = Text("父层暂停等待…", font=FONT, font_size=20, color=MUTED).next_to(frames[0], RIGHT, buff=0.25)
        self.play(frames[-1][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeIn(hit), FadeIn(waiting), run_time=0.55)

        panel = self.code_panel(["    long long child = recursiveSum(n - 1);", "    return n + child;"], width=6.0)
        panel.next_to(frames, RIGHT, buff=1.2)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.55)

        # 镜头3：右侧依次出现 1、3、6、10
        equations = VGroup(
            Text("sum(1) = 1", font=MONO_FONT, font_size=25, color=GREEN_LIGHT),
            Text("sum(2) = 2 + 1 = 3", font=MONO_FONT, font_size=25, color=WHITE),
            Text("sum(3) = 3 + 3 = 6", font=MONO_FONT, font_size=25, color=WHITE),
            Text("sum(4) = 4 + 6 = 10", font=MONO_FONT, font_size=25, color=WHITE),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.28).to_edge(RIGHT, buff=0.65)
        self.play(LaggedStart(*[FadeIn(line, shift=UP * 0.08) for line in equations], lag_ratio=0.17), run_time=1.0)

        # 镜头4：栈帧从顶到底变绿并弹出
        self.play(FadeOut(hit), FadeOut(waiting), run_time=0.25)
        for frame in reversed(frames):
            self.play(frame[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), FadeOut(frame, shift=UP * 0.06), run_time=0.3)

        # 镜头5：总结局部变量隔离
        self.play(FadeOut(panel), run_time=0.3)
        footer = self.note("每层变量同名，但属于不同栈帧，互不覆盖")
        self.play(FadeIn(footer), run_time=0.45)
        self.wait(1.2)


class RecursionFactorialVisualization(RecursionScene):
    def construct(self):
        self.intro("递归展开与回收：阶乘", "展开时留下乘法，回收时得到结果")
        # 镜头1：左侧从 5! 展开到 5×4×3×2×1!
        expand = VGroup(
            *[Text(text, font=MONO_FONT, font_size=28, color=BLUE_LIGHT) for text in ["5!", "5 × 4!", "5 × 4 × 3!", "5 × 4 × 3 × 2!", "5 × 4 × 3 × 2 × 1!"]]
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.22).to_edge(LEFT, buff=0.62).shift(UP * 0.7)
        expand_title = Text("展开", font=FONT, font_size=24, color=MUTED).next_to(expand, UP, buff=0.2)
        self.play(FadeIn(expand_title), LaggedStart(*[FadeIn(line, shift=DOWN * 0.08) for line in expand], lag_ratio=0.13), run_time=1.05)

        # 镜头2：最小任务 1! 高亮
        base = self.card("1! = 1", width=1.7, height=0.6, fill=GREEN, stroke=GREEN_LIGHT, size=22)
        base.next_to(expand[-1], RIGHT, buff=0.35)
        self.play(FadeIn(base, shift=UP * 0.1), run_time=0.4)
        self.play(base[0].animate.set_stroke(GREEN_LIGHT, width=5), run_time=0.3)

        # 镜头3：右侧从 1、2、6、24 回收到 120
        returns = VGroup(
            *[Text(text, font=MONO_FONT, font_size=28, color=GREEN_LIGHT) for text in ["1", "2", "6", "24", "120"]]
        ).arrange(UP, buff=0.22).to_edge(RIGHT, buff=1.25).shift(UP * 0.7)
        return_title = Text("回收", font=FONT, font_size=24, color=MUTED).next_to(returns, UP, buff=0.2)
        self.play(FadeIn(return_title), LaggedStart(*[FadeIn(value, shift=UP * 0.1) for value in returns], lag_ratio=0.13), run_time=1.0)

        # 镜头4：连接展开末端与回收起点
        bridge = Arrow(base.get_right(), returns[0].get_left(), buff=0.12, color=GREEN_LIGHT)
        self.play(Create(bridge), run_time=0.45)

        # 镜头5：显示 C++ 返回表达式
        panel = self.code_panel(["return n * factorial(n - 1);"], width=5.0)
        panel.move_to(DOWN * 2.4)
        self.play(FadeIn(panel, shift=UP * 0.12), run_time=0.5)
        self.play(FadeOut(panel), run_time=0.3)
        footer = self.note("return n * factorial(n - 1)：子问题与合并方式写在同一行")
        self.play(FadeIn(footer), run_time=0.45)
        self.wait(1.2)


class RecursionFibonacciVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：Fibonacci 递归树", "双分支很直观，重复计算也很明显")
        labels = {
            "root": self.card("fib(5)", width=1.7, fill=PURPLE, stroke=PURPLE_LIGHT, size=22),
            "l": self.card("fib(4)", width=1.6, fill=BLUE, stroke=BLUE_LIGHT, size=20),
            "r": self.card("fib(3)", width=1.6, fill=ORANGE, stroke=ORANGE_LIGHT, size=20),
            "ll": self.card("fib(3)", width=1.5, fill=ORANGE, stroke=ORANGE_LIGHT, size=19),
            "lr": self.card("fib(2)", width=1.5, fill=SLATE, stroke=SLATE_LIGHT, size=19),
            "rl": self.card("fib(2)", width=1.5, fill=SLATE, stroke=SLATE_LIGHT, size=19),
            "rr": self.card("fib(1)", width=1.5, fill=GREEN, stroke=GREEN_LIGHT, size=19),
        }
        labels["root"].move_to(UP * 1.65)
        labels["l"].move_to(LEFT * 2.1 + UP * 0.35)
        labels["r"].move_to(RIGHT * 2.1 + UP * 0.35)
        labels["ll"].move_to(LEFT * 3.3 + DOWN * 1.15)
        labels["lr"].move_to(LEFT * 1.1 + DOWN * 1.15)
        labels["rl"].move_to(RIGHT * 1.1 + DOWN * 1.15)
        labels["rr"].move_to(RIGHT * 3.3 + DOWN * 1.15)
        edges = VGroup()
        for parent, child in [("root", "l"), ("root", "r"), ("l", "ll"), ("l", "lr"), ("r", "rl"), ("r", "rr")]:
            edges.add(Line(labels[parent].get_bottom(), labels[child].get_top(), color=SLATE_LIGHT, stroke_width=2.5))
        # 镜头1-2：逐层展开
        self.play(FadeIn(labels["root"]), run_time=0.35)
        self.play(Create(edges[:2]), FadeIn(labels["l"]), FadeIn(labels["r"]), run_time=0.6)
        self.play(Create(edges[2:]), *[FadeIn(labels[key]) for key in ["ll", "lr", "rl", "rr"]], run_time=0.8)
        # 镜头3：两个 fib(3) 相同颜色与描边突出
        repeated = VGroup(labels["r"], labels["ll"])
        self.play(*[card[0].animate.set_stroke("#facc15", width=5) for card in repeated], run_time=0.45)
        duplicate = Text("同一个 fib(3) 被重复展开", font=FONT, font_size=25, color="#fde68a").to_edge(DOWN, buff=0.55)
        self.play(FadeIn(duplicate), run_time=0.45)

        # 镜头4：叶子返回，父节点相加（子树回收）
        chips = {}
        for key, value in [("ll", "3"), ("lr", "2"), ("rl", "2"), ("rr", "1")]:
            self.play(labels[key][0].animate.set_stroke(GREEN_LIGHT, width=3), run_time=0.15)
            chips[key] = Text(value, font=MONO_FONT, font_size=22, color=GREEN_LIGHT).next_to(labels[key], DOWN, buff=0.12)
            self.play(FadeIn(chips[key]), run_time=0.2)
        for key, formula, side in [("l", "3 + 2 = 5", LEFT), ("r", "2 + 1 = 3", RIGHT)]:
            self.play(labels[key][0].animate.set_stroke(GREEN_LIGHT, width=3), run_time=0.15)
            chips[key] = Text(formula, font=MONO_FONT, font_size=22, color=GREEN_LIGHT).next_to(labels[key], side, buff=0.3)
            self.play(FadeIn(chips[key]), run_time=0.2)
        self.play(labels["root"][0].animate.set_stroke(GREEN_LIGHT, width=3), run_time=0.15)
        root_chip = Text("5 + 3 = 8", font=MONO_FONT, font_size=22, color=GREEN_LIGHT).next_to(labels["root"], RIGHT, buff=0.4)
        self.play(FadeIn(root_chip), run_time=0.2)

        # 镜头5：保存已算结果
        footer = self.note("保存已经算过的结果，就能从朴素递归走向记忆化", color=GREEN_LIGHT)
        self.play(ReplacementTransform(duplicate, footer), run_time=0.5)
        self.wait(1.2)


class RecursionHanoiVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：汉诺塔", "n 个盘子的任务，固定拆成三步")
        steps = VGroup(
            self.card("① 移 n-1：A → B", width=4.0, fill=BLUE, stroke=BLUE_LIGHT, size=23, font=FONT),
            self.card("② 移最大盘：A → C", width=4.0, fill=ORANGE, stroke=ORANGE_LIGHT, size=23, font=FONT),
            self.card("③ 移 n-1：B → C", width=4.0, fill=GREEN, stroke=GREEN_LIGHT, size=23, font=FONT),
        ).arrange(DOWN, buff=0.28).to_edge(LEFT, buff=0.58).shift(DOWN * 0.12)
        self.play(LaggedStart(*[FadeIn(step, shift=RIGHT * 0.12) for step in steps], lag_ratio=0.18), run_time=0.9)

        # 镜头1：三根柱子与三个盘子
        bases = VGroup(*[Line(DOWN * 1.5, UP * 1.25, color=SLATE_LIGHT, stroke_width=5) for _ in range(3)])
        bases.arrange(RIGHT, buff=1.45).to_edge(RIGHT, buff=0.72).shift(DOWN * 0.1)
        names = VGroup(*[Text(name, font=MONO_FONT, font_size=26, color=WHITE).next_to(base, DOWN, buff=0.16) for name, base in zip("ABC", bases)])
        self.play(FadeIn(bases), FadeIn(names), run_time=0.5)
        disk_colors = [ORANGE, BLUE, PURPLE]
        disk_widths = [1.6, 1.25, 0.9]
        disks = VGroup()
        for index in range(3):
            disk = RoundedRectangle(width=disk_widths[index], height=0.28, corner_radius=0.08, stroke_width=0, fill_color=disk_colors[index], fill_opacity=1)
            disk.move_to(bases[0].get_bottom() + UP * (0.22 + index * 0.3))
            disks.add(disk)
        self.play(LaggedStart(*[FadeIn(disk) for disk in disks], lag_ratio=0.12), run_time=0.5)

        centers = [base.get_center()[0] for base in bases]
        bottom_y = bases[0].get_bottom()[1]
        stacks = [list(range(3)), [], []]

        def move(disk_index, target):
            src = next(i for i, s in enumerate(stacks) if disk_index in s)
            stacks[src].remove(disk_index)
            stacks[target].append(disk_index)
            target_y = bottom_y + 0.22 + 0.3 * (len(stacks[target]) - 1)
            self.play(disks[disk_index].animate(path_arc=1.6).move_to([centers[target], target_y, 0]), run_time=0.26)

        # 镜头2：第一步，上面 n-1 个从 A 整体搬到 B（小盘借助 C，角色互换）
        self.play(steps[0][0].animate.set_stroke("#facc15", width=4.5), run_time=0.2)
        caption = Text("hanoi(2, A→B)，C 作辅助", font=FONT, font_size=20, color=BLUE_LIGHT).next_to(steps, DOWN, buff=0.3)
        self.play(FadeIn(caption, shift=UP * 0.08), run_time=0.3)
        move(2, 2)
        move(1, 1)
        move(2, 1)
        self.play(steps[0][0].animate.set_stroke(BLUE_LIGHT, width=2.5), run_time=0.2)

        # 镜头3：第二步，最大盘从 A 到 C
        self.play(steps[1][0].animate.set_stroke("#facc15", width=4.5), run_time=0.2)
        caption2 = Text("最大盘 A→C：一步到位", font=FONT, font_size=20, color=ORANGE_LIGHT).next_to(steps, DOWN, buff=0.3)
        self.play(ReplacementTransform(caption, caption2), run_time=0.3)
        move(0, 2)
        self.play(steps[1][0].animate.set_stroke(ORANGE_LIGHT, width=2.5), run_time=0.2)

        # 镜头4：第三步，n-1 个从 B 到 C
        self.play(steps[2][0].animate.set_stroke("#facc15", width=4.5), run_time=0.2)
        caption3 = Text("hanoi(2, B→C)，A 作辅助", font=FONT, font_size=20, color=GREEN_LIGHT).next_to(steps, DOWN, buff=0.3)
        self.play(ReplacementTransform(caption2, caption3), run_time=0.3)
        move(2, 0)
        move(1, 2)
        move(2, 2)
        self.play(steps[2][0].animate.set_stroke(GREEN_LIGHT, width=2.5), FadeOut(caption3), run_time=0.3)

        # 镜头5：三组参数角色交换
        role_title = Text("递归骨架：子调用中角色互换", font=FONT, font_size=23, color=MUTED)
        role_lines = VGroup(
            Text("① hanoi(n-1, from, aux, to)", font=FONT, font_size=21, color=BLUE_LIGHT),
            Text("② 移最大盘：from → to", font=FONT, font_size=21, color=ORANGE_LIGHT),
            Text("③ hanoi(n-1, aux, to, from)", font=FONT, font_size=21, color=GREEN_LIGHT),
        ).arrange(DOWN, buff=0.14)
        role = VGroup(role_title, role_lines).arrange(DOWN, buff=0.18)
        role.to_edge(DOWN, buff=0.8)
        self.play(FadeIn(role, shift=UP * 0.1), run_time=0.5)
        self.wait(0.7)
        self.play(FadeOut(role), run_time=0.3)
        footer = self.note("hanoi(n-1, from, aux, to) → 移最大盘 → hanoi(n-1, aux, to, from)")
        self.play(FadeIn(footer), run_time=0.4)
        self.wait(1.0)


class RecursionTreeTraversalVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：树形递归输出", "visit 放在哪里，决定遍历顺序")
        # 镜头1：七个节点组成二叉树
        positions = [UP * 1.25, LEFT * 2.0, RIGHT * 2.0, LEFT * 3.1 + DOWN * 1.45, LEFT * 0.9 + DOWN * 1.45, RIGHT * 0.9 + DOWN * 1.45, RIGHT * 3.1 + DOWN * 1.45]
        values = ["1", "2", "3", "4", "5", "6", "7"]
        nodes = VGroup()
        for value, position in zip(values, positions):
            circle = Circle(radius=0.36, stroke_width=2.5, stroke_color=BLUE_LIGHT, fill_color=BLUE, fill_opacity=1)
            label = Text(value, font=MONO_FONT, weight="BOLD", font_size=24, color=WHITE).move_to(circle)
            nodes.add(VGroup(circle, label).move_to(position))
        edges = VGroup()
        for parent, child in [(0, 1), (0, 2), (1, 3), (1, 4), (2, 5), (2, 6)]:
            edges.add(Line(nodes[parent].get_center(), nodes[child].get_center(), color=SLATE_LIGHT, stroke_width=2.5).set_z_index(-1))
        self.play(Create(edges), LaggedStart(*[FadeIn(node) for node in nodes], lag_ratio=0.08), run_time=0.9)

        def color_order(order, fill, stroke):
            for index in order:
                self.play(nodes[index][0].animate.set_fill(fill).set_stroke(stroke), run_time=0.11)

        def reset_nodes():
            self.play(*[node[0].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT) for node in nodes], run_time=0.35)

        # 镜头2-3：前序
        color_order([0, 1, 3, 4, 2, 5, 6], ORANGE, ORANGE_LIGHT)
        sequence = Text("前序：1  2  4  5  3  6  7　→　visit 在递归之前", font=FONT, font_size=25, color=ORANGE_LIGHT)
        sequence.to_edge(DOWN, buff=0.72)
        self.play(FadeIn(sequence, shift=UP * 0.08), run_time=0.45)

        # 镜头4：切换中序 / 后序
        reset_nodes()
        color_order([3, 1, 4, 0, 5, 2, 6], GREEN, GREEN_LIGHT)
        sequence2 = Text("中序：4  2  5  1  6  3  7　→　visit 夹在两次递归之间", font=FONT, font_size=25, color=GREEN_LIGHT)
        sequence2.to_edge(DOWN, buff=0.72)
        self.play(ReplacementTransform(sequence, sequence2), run_time=0.45)
        reset_nodes()
        color_order([3, 4, 1, 5, 6, 2, 0], BLUE, BLUE_LIGHT)
        sequence3 = Text("后序：4  5  2  6  7  3  1　→　visit 在递归之后", font=FONT, font_size=25, color=BLUE_LIGHT)
        sequence3.to_edge(DOWN, buff=0.72)
        self.play(ReplacementTransform(sequence2, sequence3), run_time=0.45)

        # 镜头5：空节点卡片直接返回
        self.play(FadeOut(sequence3), run_time=0.3)
        empty = VGroup(
            self.card("空子树 NULL", width=3.4, height=0.68, fill=SLATE, stroke=SLATE_LIGHT, size=23, font=FONT),
            Text("直接返回：任何树递归都要先处理空子树出口", font=FONT, font_size=22, color=GREEN_LIGHT),
        ).arrange(DOWN, buff=0.16)
        empty.to_edge(DOWN, buff=0.72)
        self.play(FadeIn(empty, shift=UP * 0.1), run_time=0.5)
        self.wait(1.5)


class RecursionDebugVisualization(RecursionScene):
    def construct(self):
        self.intro("递归算法：递归调试方法", "用缩进日志把调用栈变成可读轨迹")
        # 镜头1-3：缩进日志，左蓝右绿
        logs = [
            ("enter 3", 0, BLUE_LIGHT),
            ("enter 2", 1, BLUE_LIGHT),
            ("enter 1", 2, BLUE_LIGHT),
            ("leave 1", 2, GREEN_LIGHT),
            ("leave 2", 1, GREEN_LIGHT),
            ("leave 3", 0, GREEN_LIGHT),
        ]
        lines = VGroup()
        for text, depth, color in logs:
            prefix = "│  " * depth
            lines.add(Text(prefix + text, font=MONO_FONT, font_size=27, color=color))
        lines.arrange(DOWN, aligned_edge=LEFT, buff=0.2).to_edge(LEFT, buff=1.0).shift(DOWN * 0.08)
        self.play(LaggedStart(*[FadeIn(line, shift=RIGHT * 0.1) for line in lines], lag_ratio=0.14), run_time=1.2)

        # 镜头4：参数、出口、返回值三项检查表
        checklist = VGroup(
            self.card("① 参数是否变化", width=3.45, fill=SLATE, stroke=BLUE_LIGHT, size=22, font=FONT),
            self.card("② 出口是否命中", width=3.45, fill=SLATE, stroke=GREEN_LIGHT, size=22, font=FONT),
            self.card("③ 返回值流向哪里", width=3.45, fill=SLATE, stroke=ORANGE_LIGHT, size=22, font=FONT),
        ).arrange(DOWN, buff=0.26).to_edge(RIGHT, buff=0.78).shift(DOWN * 0.08)
        self.play(LaggedStart(*[FadeIn(item, shift=LEFT * 0.1) for item in checklist], lag_ratio=0.14), run_time=0.9)

        # 镜头5：二分 / 欧几里得参数示例闪现
        binary = Text("二分查找：每次进入打印 left、right、mid", font=FONT, font_size=24, color=BLUE_LIGHT)
        euclid = Text("欧几里得：每轮打印 a、b，直到 b 为 0", font=FONT, font_size=24, color=ORANGE_LIGHT)
        examples = VGroup(binary, euclid).arrange(DOWN, buff=0.22)
        examples.to_edge(DOWN, buff=0.8)
        self.play(FadeIn(examples, shift=UP * 0.08), run_time=0.5)
        self.wait(0.3)
        self.play(FadeOut(examples), run_time=0.3)
        footer = self.note("进入时打印参数，返回时打印结果；先看最小样例，再看分支样例")
        self.play(FadeIn(footer), run_time=0.45)
        self.wait(1.2)
