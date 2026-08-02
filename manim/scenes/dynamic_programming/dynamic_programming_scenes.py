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
RED, RED_LIGHT = "#991b1b", "#fca5a5"
YELLOW_LIGHT = "#fde68a"


class DpScene(Scene):
    pace_factor = 6.0

    def setup(self):
        self.camera.background_color = BACKGROUND

    def play(self, *animations, **kwargs):
        kwargs.setdefault("run_time", 0.5)
        kwargs["run_time"] *= self.pace_factor
        return super().play(*animations, **kwargs)

    def wait(self, duration=1, *args, **kwargs):
        return super().wait(duration * self.pace_factor, *args, **kwargs)

    def intro(self, title, subtitle):
        a = Text(title, font=FONT, weight="BOLD", font_size=40, color=WHITE)
        b = Text(subtitle, font=FONT, font_size=22, color=MUTED)
        group = VGroup(a, b).arrange(DOWN, buff=0.14)
        self.play(FadeIn(a, shift=UP * 0.1), Write(b), run_time=0.5)
        self.wait(0.1)
        self.play(group.animate.scale(0.66).to_edge(UP, buff=0.14), run_time=0.4)

    def card(self, text, width=1.1, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=21, font=MONO_FONT):
        box = RoundedRectangle(width=width, height=height, corner_radius=0.09,
                               fill_color=fill, fill_opacity=1, stroke_color=stroke, stroke_width=2.2)
        label = Text(str(text), font=font, weight="BOLD", font_size=size, color=WHITE).move_to(box)
        return VGroup(box, label)

    def row(self, values, center=ORIGIN, width=0.92):
        cells = VGroup(*[self.card(v, width=width) for v in values]).arrange(RIGHT, buff=0.07).move_to(center)
        return cells

    def note(self, text, color=GREEN_LIGHT):
        self._current_note = Text(text, font=FONT, weight="BOLD", font_size=23, color=color).to_edge(DOWN, buff=0.24)
        return self._current_note

    def clear_note(self):
        if getattr(self, "_current_note", None) is None:
            self._current_note = Text("", font=FONT, font_size=1).to_edge(DOWN, buff=0.24)
        return FadeOut(self._current_note)

    def grid(self, values, center=ORIGIN, side=0.62):
        rows, cols = len(values), len(values[0])
        result = VGroup()
        for r, row in enumerate(values):
            for c, value in enumerate(row):
                cell = self.card(value, width=side, height=side, size=18)
                cell.move_to([(c - (cols - 1) / 2) * (side + 0.04),
                              ((rows - 1) / 2 - r) * (side + 0.04), 0])
                result.add(cell)
        return result.move_to(center)

    def value_text(self, text, size=21):
        return Text(str(text), font=MONO_FONT, weight="BOLD", font_size=size, color=WHITE)

    def set_cell(self, cell, text, fill=GREEN, stroke=GREEN_LIGHT, size=21):
        label = self.value_text(text, size).move_to(cell[0])
        return [cell[1].animate.become(label), cell[0].animate.set_fill(fill).set_stroke(stroke)]

    def code_panel(self, title, lines):
        code_title = Text(title, font=FONT, font_size=27, color=WHITE)
        code = VGroup(*[Text(line, font=MONO_FONT, font_size=18, color=MUTED) for line in lines])
        code.arrange(DOWN, aligned_edge=LEFT, buff=0.12)
        panel = VGroup(code_title, code).arrange(DOWN, aligned_edge=LEFT, buff=0.22)
        panel.scale_to_fit_width(6.5)
        panel.to_edge(RIGHT, buff=0.42).shift(UP * 0.35)
        return panel

    def reveal_code(self, panel, highlights):
        self.play(FadeIn(panel[0], shift=UP * 0.1), run_time=0.38)
        self.play(LaggedStart(*[FadeIn(line, shift=UP * 0.07) for line in panel[1]], lag_ratio=0.05), run_time=0.8)
        for indices in highlights:
            targets = [panel[1][i] for i in indices]
            rect = SurroundingRectangle(VGroup(*targets), color=YELLOW_LIGHT, buff=0.07, stroke_width=2.2)
            self.play(Create(rect), *[t.animate.set_color(YELLOW_LIGHT) for t in targets], run_time=0.5)
            self.wait(0.15)


class DpRecursionMemoVisualization(DpScene):
    def construct(self):
        self.intro("从递归到记忆化再到 DP", "重复子问题只计算一次，再按依赖顺序整理成表")

        # 镜头 1：fib(5) 递归树展开，相同 fib(3)、fib(2) 同色闪烁
        pos = {
            "F5": [0, 2.6, 0],
            "F4": [-1.55, 1.75, 0], "F3a": [1.55, 1.75, 0],
            "F3b": [-2.7, 0.9, 0], "F2a": [-0.9, 0.9, 0],
            "F2b": [0.9, 0.9, 0], "F1a": [2.7, 0.9, 0],
            "F2c": [-3.35, 0.05, 0], "F1b": [-2.15, 0.05, 0],
            "F1c": [-1.1, 0.05, 0], "F0a": [0.0, 0.05, 0],
            "F1d": [1.1, 0.05, 0], "F0b": [2.15, 0.05, 0],
            "F1e": [-3.8, -0.8, 0], "F0c": [-3.1, -0.8, 0],
        }
        fill_of = {"F3": PURPLE, "F2": ORANGE}
        stroke_of = {"F3": PURPLE_LIGHT, "F2": ORANGE_LIGHT}
        nodes = {}
        for key, p in pos.items():
            value = key.replace("a", "").replace("b", "").replace("c", "").replace("d", "").replace("e", "")
            nodes[key] = self.card(value, width=0.8, fill=fill_of.get(value, BLUE),
                                   stroke=stroke_of.get(value, BLUE_LIGHT)).move_to(p)
        tree_edges = [("F5", "F4"), ("F5", "F3a"), ("F4", "F3b"), ("F4", "F2a"), ("F3a", "F2b"), ("F3a", "F1a"),
                      ("F3b", "F2c"), ("F3b", "F1b"), ("F2a", "F1c"), ("F2a", "F0a"), ("F2b", "F1d"), ("F2b", "F0b"),
                      ("F2c", "F1e"), ("F2c", "F0c")]
        edges = VGroup(*[Line(nodes[a].get_center(), nodes[b].get_center(), color=SLATE_LIGHT,
                              stroke_width=2.2).set_z_index(-1) for a, b in tree_edges])
        self.play(Create(edges), LaggedStart(*[FadeIn(nodes[k], shift=UP * 0.05) for k in pos], lag_ratio=0.05),
                  run_time=1.05)
        self.play(Indicate(nodes["F3a"], color=YELLOW_LIGHT), Indicate(nodes["F3b"], color=YELLOW_LIGHT),
                  Indicate(nodes["F2a"], color=YELLOW_LIGHT), Indicate(nodes["F2b"], color=YELLOW_LIGHT),
                  Indicate(nodes["F2c"], color=YELLOW_LIGHT), run_time=0.6)
        self.wait(0.2)

        # 镜头 2：首次计算写入 memo，再访问直接读取
        memo = self.row(["F0", "F1", "F2", "F3", "F4", "F5"], center=DOWN * 1.95)
        self.play(FadeIn(memo, shift=UP * 0.1), run_time=0.4)
        self.play(*self.set_cell(nodes["F1c"], "1"), *self.set_cell(nodes["F0a"], "0"), run_time=0.36)
        write_arrow = Arrow(nodes["F2a"].get_top(), memo[2].get_top(), color=GREEN_LIGHT, buff=0.12)
        self.play(Create(write_arrow), *self.set_cell(nodes["F2a"], "2"), *self.set_cell(memo[2], "2"), run_time=0.72)
        self.play(FadeOut(write_arrow), FadeOut(nodes["F1d"]), FadeOut(nodes["F0b"]), run_time=0.3)
        read_arrow = Arrow(nodes["F2b"].get_top(), memo[2].get_top(), color=PURPLE_LIGHT, buff=0.12)
        self.play(Create(read_arrow), *self.set_cell(nodes["F2b"], "2"), Indicate(memo[2], color=YELLOW_LIGHT),
                  run_time=0.7)
        self.play(FadeOut(read_arrow), run_time=0.15)
        memo_note = self.note("首次计算写入 memo；再次访问直接读取，不再展开子树")
        self.play(FadeIn(memo_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 3：递归树折叠成依赖图，状态只保留一次
        dag_pos = {"F5": [0, 2.6, 0], "F4": [-1.35, 1.35, 0], "F3": [1.35, 1.35, 0],
                   "F2": [0, 0.25, 0], "F1": [-1.0, -0.95, 0], "F0": [1.0, -0.95, 0]}
        f3_card = self.card("F3", width=0.8, fill=PURPLE, stroke=PURPLE_LIGHT).move_to(dag_pos["F3"])
        f2_card = self.card("F2", width=0.8, fill=ORANGE, stroke=ORANGE_LIGHT).move_to(dag_pos["F2"])
        f1_card = self.card("F1", width=0.8, fill=BLUE, stroke=BLUE_LIGHT).move_to(dag_pos["F1"])
        f0_card = self.card("F0", width=0.8, fill=BLUE, stroke=BLUE_LIGHT).move_to(dag_pos["F0"])
        dup_keys = ["F3b", "F2b", "F2c", "F1b", "F1c", "F1d", "F1e", "F0b", "F0c"]
        dups = VGroup(*[nodes[k] for k in dup_keys])
        dag_edges = VGroup(*[Line(dag_pos[a], dag_pos[b], color=SLATE_LIGHT, stroke_width=2.2).set_z_index(-1)
                             for a, b in [("F5", "F4"), ("F5", "F3"), ("F4", "F3"), ("F4", "F2"),
                                          ("F3", "F2"), ("F3", "F1"), ("F2", "F1"), ("F2", "F0")]])
        fold_note = self.note("递归树折叠为依赖图：每个状态只保留一次，边代表子问题来源", color=PURPLE_LIGHT)
        self.play(FadeOut(dups), FadeOut(edges), FadeOut(memo_note), nodes["F4"].animate.move_to(dag_pos["F4"]),
                  Transform(nodes["F3a"], f3_card), Transform(nodes["F2a"], f2_card),
                  Transform(nodes["F1a"], f1_card), Transform(nodes["F0a"], f0_card),
                  Create(dag_edges), FadeIn(fold_note), run_time=0.95)
        self.wait(0.2)

        # 镜头 4：状态按 0→n 排成表格并顺序填充
        self.play(FadeOut(fold_note), run_time=0.25)
        fill_values = [0, 1, 1, 2, 3, 5]
        self.play(LaggedStart(*[self.set_cell(memo[i], fill_values[i]) for i in range(6)], lag_ratio=0.12), run_time=0.95)
        table_note = self.note("状态按 0→n 排成表格，从最小问题顺序填充到目标")
        self.play(FadeIn(table_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 5：三种方法的调用数与空间并排
        self.play(FadeOut(table_note), memo.animate.scale(0.78).to_edge(LEFT, buff=0.55).shift(DOWN * 0.15),
                  run_time=0.45)
        compare = VGroup(
            self.card("递归：15 次调用\n重复子问题反复展开", width=3.6, height=1.3, fill=ORANGE, stroke=RED_LIGHT, size=18, font=FONT),
            self.card("记忆化：6 次调用\n缓存避免重复计算", width=3.6, height=1.3, fill=PURPLE, stroke=PURPLE_LIGHT, size=18, font=FONT),
            self.card("自底向上：6 次递推\n空间 O(n) 可继续压缩", width=3.6, height=1.3, fill=GREEN, stroke=GREEN_LIGHT, size=18, font=FONT),
        ).arrange(DOWN, buff=0.3).to_edge(RIGHT, buff=0.85).shift(UP * 0.1)
        self.play(LaggedStart(*[FadeIn(x, shift=RIGHT * 0.1) for x in compare], lag_ratio=0.15), run_time=0.8)
        compare_note = self.note("记忆化与自底向上计算量相同：都是每个状态一次")
        self.play(FadeIn(compare_note), run_time=0.35)
        self.wait(0.3)

        # 镜头 6：代码面板
        self.play(FadeOut(compare), FadeOut(compare_note), run_time=0.3)
        panel = self.code_panel("代码：记忆化 → 自底向上", [
            "int memo[N]; fill(memo, memo+N, -1);",
            "int f(int n) {",
            "    if (n <= 1) return n;",
            "    if (memo[n] != -1) return memo[n];  // 命中直接读",
            "    return memo[n] = f(n-1) + f(n-2);   // 首算写入",
            "}",
            "// 自底向上: f[i] = f[i-1] + f[i-2]",
        ])
        self.reveal_code(panel, [[3], [4]])
        self.wait(0.5)


class DpStateDefinitionVisualization(DpScene):
    def construct(self):
        self.intro("动态规划：状态定义", "先说清 dp[i] 代表什么，转移与答案位置才有依据")

        # 镜头 1：只有 dp[i] 的空表，无法判断该填什么
        table = self.row(["?", "?", "?", "?", "?"], center=DOWN * 0.75)
        labels = VGroup(*[Text(f"dp[{i}]", font=MONO_FONT, font_size=19, color=MUTED).next_to(table[i], UP, buff=0.14)
                          for i in range(5)])
        self.play(FadeIn(table), FadeIn(labels), run_time=0.5)
        question = Text("只有 dp[i] 这个记号，每格到底回答什么问题？", font=FONT, weight="BOLD",
                        font_size=24, color=RED_LIGHT).to_edge(DOWN, buff=0.6)
        self.play(Write(question), run_time=0.45)
        self.wait(0.2)

        # 镜头 2：原问题被切成“到达第 i 级的最小代价”等小问题
        stairs = VGroup()
        costs = [3, 5, 2, 6, 4]
        for i, cost in enumerate(costs):
            step = Rectangle(width=1.05, height=0.42 + i * 0.2, fill_color=SLATE, fill_opacity=1,
                             stroke_color=SLATE_LIGHT).align_to(ORIGIN, DOWN).shift(RIGHT * (i - 2) * 1.1 + UP * 0.45)
            label = Text(str(cost), font=MONO_FONT, font_size=18).move_to(step.get_top() + DOWN * 0.22)
            stairs.add(VGroup(step, label))
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.08) for x in stairs], lag_ratio=0.1), run_time=0.75)
        split = Text("原问题 → 到达第 i 级的最小总代价", font=FONT, weight="BOLD",
                     font_size=24, color=YELLOW_LIGHT).shift(UP * 2.0)
        self.play(Write(split), run_time=0.45)
        self.wait(0.2)

        # 镜头 3：下标范围、状态含义、答案位置三张标签贴到表格
        tag1 = self.card("下标范围：0 ≤ i ≤ n", width=3.0, fill=BLUE, stroke=BLUE_LIGHT, size=19, font=FONT)
        tag1.next_to(table, LEFT, buff=0.5)
        tag2 = self.card("状态含义：最小总代价", width=3.6, fill=PURPLE, stroke=PURPLE_LIGHT, size=18, font=FONT)
        tag2.next_to(table, RIGHT, buff=0.5)
        tag3 = self.card("答案位置：dp[n]", width=2.6, fill=GREEN, stroke=GREEN_LIGHT, size=19, font=FONT)
        tag3.next_to(table, DOWN, buff=0.45)
        self.play(FadeIn(tag1, shift=LEFT * 0.1), FadeIn(tag2, shift=RIGHT * 0.1), run_time=0.55)
        self.play(FadeIn(tag3, shift=DOWN * 0.1), run_time=0.4)
        tag_note = self.note("合格定义 = 下标范围 + 子问题含义 + 答案位置")
        self.play(FadeIn(tag_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 4：缺少必要信息的状态无法决定转移，画面变红
        self.play(FadeOut(question), FadeOut(split), FadeOut(tag_note), FadeOut(tag1), FadeOut(tag2), FadeOut(tag3),
                  table.animate.shift(DOWN * 0.7), VGroup(*labels).animate.shift(DOWN * 0.7), run_time=0.3)
        bad = self.card("信息不足：只记录已走步数", width=4.2, fill=RED, stroke=RED_LIGHT, size=19, font=FONT)
        bad.next_to(stairs, DOWN, buff=0.35).shift(LEFT * 2.5)
        good = self.card("信息充分：还记录当前位置", width=4.2, fill=GREEN, stroke=GREEN_LIGHT, size=19, font=FONT)
        good.next_to(stairs, DOWN, buff=0.35).shift(RIGHT * 2.5)
        self.play(FadeIn(bad, shift=UP * 0.1), run_time=0.42)
        self.play(bad[0].animate.set_stroke(RED_LIGHT, width=3.4), Circumscribe(bad, color=RED_LIGHT), run_time=0.5)
        self.play(FadeIn(good, shift=UP * 0.1), run_time=0.42)
        red_note = self.note("缺少位置信息就不知道下一步能走哪几级：状态必须包含做决策所需的全部信息", color=RED_LIGHT)
        self.play(FadeIn(red_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 5：状态定义作为代码注释固定在顶部
        self.play(FadeOut(bad), FadeOut(good), FadeOut(red_note), run_time=0.25)
        comment = Text("// dp[i] = 到达第 i 级台阶的最小总代价", font=MONO_FONT, weight="BOLD",
                       font_size=21, color=GREEN_LIGHT).to_edge(UP, buff=1.2)
        self.play(Write(comment), run_time=0.45)
        self.play(comment.animate.scale(1.25).set_color(YELLOW_LIGHT), run_time=0.4)
        self.play(comment.animate.scale(1 / 1.25).set_color(GREEN_LIGHT), run_time=0.4)
        comment_note = self.note("把定义写成注释固定顶部：先注释、再初始化、再转移")
        self.play(FadeIn(comment_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(comment_note), run_time=0.25)
        self.play(table.animate.scale(0.82).to_edge(LEFT, buff=0.55).shift(UP * 0.3),
                  VGroup(*labels).animate.scale(0.82).to_edge(LEFT, buff=0.55).shift(UP * 0.3), run_time=0.4)
        panel = self.code_panel("代码：最小代价台阶", [
            "// dp[i] = 到达第 i 级台阶的最小总代价",
            "dp[1] = cost[1];",
            "for (int i = 2; i <= n; ++i)",
            "    dp[i] = min(dp[i-1], dp[i-2]) + cost[i];",
            "cout << dp[n];   // 答案位置",
        ])
        self.reveal_code(panel, [[0], [4]])
        self.wait(0.5)


class DpTransitionVisualization(DpScene):
    def construct(self):
        self.intro("动态规划：状态转移", "固定当前状态，列出最后一步的全部合法来源")

        values = self.row([4, 1, 7, 3, 6], center=UP * 0.7)
        dp = self.row([4, 4, 11, 11, "?"], center=DOWN * 0.3)
        self.play(FadeIn(values), FadeIn(dp), run_time=0.5)

        # 镜头 1：当前状态格发光，问题卡询问“最后一步怎样到这里”
        self.play(dp[4][0].animate.set_stroke(YELLOW_LIGHT, width=3.4), Circumscribe(dp[4], color=YELLOW_LIGHT),
                  run_time=0.5)
        question = self.card("最后一步怎样到这里？", width=4.6, fill=SLATE, stroke=YELLOW_LIGHT,
                             size=20, font=FONT).shift(DOWN * 1.35)
        self.play(FadeIn(question, shift=UP * 0.08), run_time=0.4)
        self.wait(0.2)

        # 镜头 2：“不选当前”和“选择当前”两条箭头从前驱格指入
        self.play(FadeOut(question), run_time=0.25)
        a_no = Arrow(dp[3].get_top(), dp[4].get_top(), color=BLUE_LIGHT, path_arc=-0.55, buff=0.08)
        a_yes = Arrow(dp[2].get_bottom(), dp[4].get_bottom(), color=ORANGE_LIGHT, path_arc=0.55, buff=0.08)
        no_label = Text("不选当前", font=FONT, weight="BOLD", font_size=19, color=BLUE_LIGHT)
        no_label.next_to(a_no, UP, buff=0.06).shift(LEFT * 0.55)
        yes_label = Text("选当前：dp[2] + 6", font=FONT, weight="BOLD", font_size=19, color=ORANGE_LIGHT)
        yes_label.next_to(a_yes, DOWN, buff=0.06).shift(RIGHT * 0.55)
        self.play(Create(a_no), FadeIn(no_label), dp[3][0].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT, width=3),
                  run_time=0.55)
        self.play(Create(a_yes), FadeIn(yes_label), dp[2][0].animate.set_fill(ORANGE).set_stroke(ORANGE_LIGHT, width=3),
                  run_time=0.55)
        self.wait(0.2)

        # 镜头 3：两个候选分别计算，用 max 合并
        c_no = self.card("不选 → 11", width=2.3, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT)
        c_yes = self.card("选 → 11+6 = 17", width=3.4, fill=ORANGE, stroke=ORANGE_LIGHT, size=20, font=FONT)
        formula = self.card("dp[i]=max(dp[i-1], dp[i-2]+a[i])", width=7.4, fill=GREEN,
                            stroke=GREEN_LIGHT, size=20).shift(DOWN * 1.45)
        candidates = VGroup(c_no, c_yes).arrange(RIGHT, buff=0.5).next_to(formula, UP, buff=0.25)
        self.play(FadeIn(c_no, shift=UP * 0.1), run_time=0.42)
        self.play(FadeIn(c_yes, shift=UP * 0.1), run_time=0.42)
        self.play(FadeIn(formula, shift=UP * 0.1), run_time=0.45)
        self.play(*self.set_cell(dp[4], "17"), run_time=0.5)
        merge_note = self.note("所有合法来源都要列全：漏掉任何一条都可能得到错误答案")
        self.play(FadeIn(merge_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 4：漏掉一条来源的结果与正确答案对比
        self.play(FadeOut(c_no), FadeOut(c_yes), FadeOut(formula), FadeOut(a_no), FadeOut(a_yes),
                  FadeOut(no_label), FadeOut(yes_label), FadeOut(merge_note), run_time=0.3)
        self.play(*self.set_cell(dp[3], "?", fill=SLATE, stroke=SLATE_LIGHT), run_time=0.35)
        only_yes = Arrow(dp[1].get_bottom(), dp[3].get_bottom(), color=ORANGE_LIGHT, path_arc=0.5, buff=0.08)
        wrong_card = self.card("漏掉“不选” → dp[3] = 7（错）", width=5.2, fill=RED, stroke=RED_LIGHT,
                               size=19, font=FONT).shift(DOWN * 1.35)
        self.play(Create(only_yes), FadeIn(wrong_card, shift=UP * 0.08), run_time=0.5)
        self.play(*self.set_cell(dp[3], "7", fill=ORANGE, stroke=RED_LIGHT), run_time=0.45)
        self.wait(0.15)
        add_no = Arrow(dp[2].get_bottom(), dp[3].get_bottom(), color=BLUE_LIGHT, path_arc=-0.5, buff=0.08)
        right_card = self.card("补齐来源 → dp[3] = max(11, 7) = 11（对）", width=6.4, fill=GREEN,
                               stroke=GREEN_LIGHT, size=19, font=FONT).shift(DOWN * 0.55)
        self.play(Create(add_no), FadeOut(wrong_card), FadeIn(right_card, shift=UP * 0.08), run_time=0.5)
        self.play(*self.set_cell(dp[3], "11"), FadeOut(only_yes), FadeOut(add_no), run_time=0.45)
        self.wait(0.2)

        # 镜头 5：加法、最小值、最大值、计数四种合并方式
        self.play(FadeOut(right_card), run_time=0.25)
        merges = VGroup(
            self.card("加法：方案数相加", width=3.0, height=0.95, fill=BLUE, stroke=BLUE_LIGHT, size=17, font=FONT),
            self.card("最小：取最小代价", width=3.0, height=0.95, fill=GREEN, stroke=GREEN_LIGHT, size=17, font=FONT),
            self.card("最大：取最大收益", width=3.0, height=0.95, fill=ORANGE, stroke=ORANGE_LIGHT, size=17, font=FONT),
            self.card("计数：方法总数", width=3.0, height=0.95, fill=PURPLE, stroke=PURPLE_LIGHT, size=17, font=FONT),
        ).arrange(RIGHT, buff=0.3).shift(DOWN * 1.25)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.1) for x in merges], lag_ratio=0.12), run_time=0.85)
        self.play(FadeIn(self.note("合并方式由题目目标决定：取最大、取最小，还是计数、求和")), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(merges), self.clear_note(), values.animate.scale(0.8).to_edge(LEFT, buff=0.5),
                  dp.animate.scale(0.8).to_edge(LEFT, buff=0.5), run_time=0.4)
        panel = self.code_panel("代码：不相邻最大和", [
            "dp[0] = 0; dp[1] = a[1];",
            "for (int i = 2; i <= n; ++i)",
            "    dp[i] = max(dp[i-1], dp[i-2] + a[i]);",
            "cout << dp[n];",
        ])
        self.reveal_code(panel, [[2]])
        self.wait(0.5)


class DpInitializationOrderVisualization(DpScene):
    def construct(self):
        self.intro("初始化与遍历顺序", "循环方向必须让当前格依赖的状态都已经算好")

        grid = self.grid([["?" for _ in range(4)] for _ in range(4)], center=LEFT * 1.6 + DOWN * 0.1)
        self.play(FadeIn(grid), run_time=0.45)

        # 镜头 1：第 0 行、第 0 列与起点先被标记
        init_cells = [0, 1, 2, 3, 4, 8, 12]
        self.play(*[self.set_cell(grid[i], "1") for i in init_cells], run_time=0.55)
        init_note = self.note("第 0 行、第 0 列无需转移，直接初始化；起点也要单独标记")
        self.play(FadeIn(init_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 2：直接填右下格时，上方与左方仍是问号
        self.play(FadeOut(init_note), run_time=0.2)
        a_up = Arrow(grid[11].get_top(), grid[15].get_top(), color=RED_LIGHT, buff=0.08)
        a_left = Arrow(grid[14].get_left(), grid[15].get_left(), color=RED_LIGHT, buff=0.08)
        self.play(Create(a_up), Create(a_left), grid[15][0].animate.set_stroke(RED_LIGHT, width=3.2), run_time=0.5)
        self.play(*self.set_cell(grid[15], "?", fill=RED, stroke=RED_LIGHT), run_time=0.4)
        wrong_card = self.card("直接填右下：上方、左方还是问号，来源未算好", width=7.0, fill=RED, stroke=RED_LIGHT,
                               size=18, font=FONT).to_edge(RIGHT, buff=0.5).shift(UP * 0.9)
        self.play(FadeIn(wrong_card, shift=LEFT * 0.1), run_time=0.42)
        self.play(FadeOut(a_up), FadeOut(a_left), run_time=0.2)
        self.wait(0.2)

        # 镜头 3：箭头从上、左指向当前格，表格按行逐格填充
        self.play(FadeOut(wrong_card), run_time=0.25)
        values = [[1, 1, 1, 1], [1, 2, 3, 4], [1, 3, 6, 10], [1, 4, 10, 20]]
        arrow = Arrow(grid[11].get_top(), grid[15].get_top(), color=YELLOW_LIGHT, buff=0.08)
        self.play(Create(arrow), run_time=0.4)
        for r in range(1, 4):
            for c in range(1, 4):
                idx = r * 4 + c
                new_arrow = Arrow(grid[idx - 4].get_top(), grid[idx].get_top(), color=YELLOW_LIGHT, buff=0.08)
                self.play(arrow.animate.become(new_arrow),
                          *self.set_cell(grid[idx], values[r][c], fill=BLUE, stroke=BLUE_LIGHT), run_time=0.28)
        self.play(FadeOut(arrow), run_time=0.2)
        fill_note = self.note("先画依赖箭头再定循环方向：从左上向右下按行填，来源总在之前算好")
        self.play(FadeIn(fill_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 4：障碍格保持 0，不可达状态使用哨兵值
        self.play(FadeOut(fill_note), run_time=0.2)
        mini = self.grid([[1, 1, 1], [1, 0, 1], [1, 1, 2]], center=RIGHT * 2.1 + UP * 0.55, side=0.5)
        mini[4][0].set_fill(RED).set_stroke(RED_LIGHT)
        self.play(FadeIn(mini, shift=LEFT * 0.1), run_time=0.45)
        chips = VGroup(
            self.card("障碍格：恒为 0", width=2.8, fill=RED, stroke=RED_LIGHT, size=18, font=FONT),
            self.card("不可达：-1 哨兵", width=2.8, fill=ORANGE, stroke=ORANGE_LIGHT, size=18, font=FONT),
        ).arrange(DOWN, buff=0.25).next_to(mini, RIGHT, buff=0.45)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.08) for x in chips], lag_ratio=0.12), run_time=0.55)
        obs_note = self.note("障碍格保持 0（方案数）或跳过；求最值时用 -1 / INF 表示不可达")
        self.play(FadeIn(obs_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 5：极小输入用于检查首行首列
        tiny = self.card("极小输入 n = 1：只核对首行首列与答案位置", width=6.4, fill=GREEN, stroke=GREEN_LIGHT,
                         size=17, font=FONT).shift(DOWN * 1.3)
        self.play(FadeIn(tiny, shift=UP * 0.08), run_time=0.42)
        self.play(FadeOut(obs_note), run_time=0.2)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(tiny), FadeOut(chips), FadeOut(mini), run_time=0.3)
        self.play(grid.animate.scale(0.72).to_edge(LEFT, buff=0.55), run_time=0.4)
        panel = self.code_panel("代码：带障碍网格路径", [
            "dp[0][j] = dp[i][0] = 1;   // 首行首列初始化",
            "for (int i = 1; i < n; ++i)",
            "    for (int j = 1; j < m; ++j)",
            "        if (blocked[i][j]) dp[i][j] = 0;",
            "        else dp[i][j] = dp[i-1][j] + dp[i][j-1];",
        ])
        self.reveal_code(panel, [[0], [4]])
        self.wait(0.5)


class DpNumberTriangleVisualization(DpScene):
    def construct(self):
        self.intro("数字三角形 DP", "从底向上，把两个孩子的较优答案合并到父节点")

        nums = [[7], [3, 8], [8, 1, 0], [2, 7, 4, 4]]
        nodes = []
        for r, row in enumerate(nums):
            nodes.append([])
            for c, value in enumerate(row):
                nodes[r].append(self.card(value, width=0.85, fill=SLATE)
                                .move_to([(c - r / 2) * 1.3, 1.6 - r * 0.85, 0]))
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.05) for n in nodes for x in n], lag_ratio=0.05), run_time=0.85)
        goal = Text("从顶部走到底边，路径数字之和最大", font=FONT, weight="BOLD", font_size=22,
                    color=YELLOW_LIGHT).to_edge(DOWN, buff=0.55)
        self.play(Write(goal), run_time=0.4)
        self.wait(0.2)

        # 镜头 2：底层直接作为初始状态变绿
        self.play(FadeOut(goal), run_time=0.2)
        self.play(*[self.set_cell(nodes[3][c], nums[3][c]) for c in range(4)], run_time=0.5)
        base_note = self.note("底层无需选择，直接作为初始状态", color=GREEN_LIGHT)
        self.play(FadeIn(base_note), run_time=0.3)
        self.wait(0.15)

        # 镜头 3、4：逐层向上比较两个孩子，最优路径同步高亮
        self.play(FadeOut(base_note), run_time=0.2)
        chosen = {(2, 0): (3, 1), (2, 1): (3, 1), (2, 2): (3, 2),
                  (1, 0): (2, 0), (1, 1): (2, 1), (0, 0): (1, 0)}
        path = {(0, 0), (1, 0), (2, 0), (3, 1)}
        calc = None
        for r in range(2, -1, -1):
            for c in range(r + 1):
                left, right = nodes[r + 1][c], nodes[r + 1][c + 1]
                self.play(left[0].animate.set_stroke(YELLOW_LIGHT, width=3),
                          right[0].animate.set_stroke(YELLOW_LIGHT, width=3), run_time=0.25)
                lv, rv = nums[r + 1][c], nums[r + 1][c + 1]
                nv = nums[r][c] + max(lv, rv)
                nums[r][c] = nv
                new_calc = Text(f"{nums[r][c] - max(lv, rv)} + max({lv}, {rv}) = {nv}", font=MONO_FONT,
                                font_size=19, color=YELLOW_LIGHT).to_edge(DOWN, buff=0.55)
                self.play(ReplacementTransform(calc, new_calc) if calc else FadeIn(new_calc), run_time=0.35)
                calc = new_calc
                cr, cc = chosen[(r, c)]
                child = nodes[cr][cc]
                arrow = Arrow(child.get_center(), nodes[r][c].get_center(), color=GREEN_LIGHT, buff=0.12,
                              max_tip_length_to_length_ratio=0.12)
                fill = GREEN if (r, c) in path else BLUE
                stroke = GREEN_LIGHT if (r, c) in path else BLUE_LIGHT
                left_stroke = GREEN_LIGHT if (r + 1, c) in path else SLATE_LIGHT
                right_stroke = GREEN_LIGHT if (r + 1, c + 1) in path else SLATE_LIGHT
                self.play(Create(arrow), *self.set_cell(nodes[r][c], nv, fill=fill, stroke=stroke),
                          left[0].animate.set_stroke(left_stroke, width=2.2),
                          right[0].animate.set_stroke(right_stroke, width=2.2), run_time=0.5)
                self.play(FadeOut(arrow), run_time=0.15)
        self.play(FadeOut(calc), run_time=0.2)
        path_note = self.note("依赖在下方，所以从底向上遍历；绿色格组成最优路径", color=GREEN_LIGHT)
        self.play(FadeIn(path_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 5：顶部状态放大为答案
        self.play(FadeOut(path_note), run_time=0.2)
        self.play(nodes[0][0].animate.scale(1.5).set_z_index(2), run_time=0.5)
        answer = Text("顶部 = 答案 25", font=FONT, weight="BOLD", font_size=26, color=YELLOW_LIGHT)
        answer.next_to(nodes[0][0], UP, buff=0.3)
        self.play(Write(answer), run_time=0.4)
        self.wait(0.2)

        # 验收点：max 改 min 时状态定义同步变化
        self.play(FadeOut(answer), nodes[0][0].animate.scale(1 / 1.5), run_time=0.4)
        max_def = self.card("dp[r][c] = 从 (r,c) 到边界的最大路径和", width=6.2, fill=GREEN, stroke=GREEN_LIGHT,
                            size=20, font=FONT).shift(DOWN * 1.0)
        min_def = self.card("dp[r][c] = 从 (r,c) 到边界的最小路径和", width=6.2, fill=BLUE, stroke=BLUE_LIGHT,
                            size=20, font=FONT).move_to(max_def)
        self.play(FadeIn(max_def, shift=UP * 0.1), run_time=0.4)
        self.play(ReplacementTransform(max_def, min_def), run_time=0.5)
        self.play(FadeIn(self.note("max 改成 min 时，状态定义同步改为“最小路径和”：定义与目标一起变")), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(min_def), self.clear_note(), run_time=0.25)
        triangle = VGroup(*[n for row in nodes for n in row])
        self.play(triangle.animate.scale(0.78).to_edge(LEFT, buff=0.5).shift(UP * 0.3), run_time=0.4)
        panel = self.code_panel("代码：最大路径和", [
            "// dp 初始为每个位置自身数字",
            "for (int r = n-2; r >= 0; --r)",
            "    for (int c = 0; c <= r; ++c)",
            "        f[r][c] += max(f[r+1][c], f[r+1][c+1]);",
            "cout << f[0][0];   // 顶部 = 答案 25",
        ])
        self.reveal_code(panel, [[1], [3], [4]])
        self.wait(0.5)


class DpKnapsackChoiceVisualization(DpScene):
    def construct(self):
        self.intro("01 背包：选或不选", "每件物品最多一次，两个候选都来自上一行")

        # 镜头 1：物品重量、价值与容量表出现，状态含义写在顶部
        state_def = self.card("dp[i][j] = 前 i 件物品装入容量 j 的最大价值", width=6.6, fill=PURPLE,
                              stroke=PURPLE_LIGHT, size=20, font=FONT).to_edge(UP, buff=1.25)
        self.play(FadeIn(state_def, shift=UP * 0.1), run_time=0.45)
        self.wait(0.2)
        item = self.card("物品 i：重量 3，价值 5", width=3.6, fill=SLATE, stroke=YELLOW_LIGHT,
                         size=20, font=FONT).shift(UP * 0.75)
        self.play(FadeIn(item, shift=UP * 0.08), run_time=0.4)
        self.wait(0.15)
        row_i1 = [0, 4, 4, 6, 9, 9, 10]
        grid = VGroup()
        side = 0.5
        for r, row_vals in enumerate([row_i1, ["?"] * 7]):
            for c, v in enumerate(row_vals):
                cell = self.card(v, width=side, height=side, size=17,
                                 fill=BLUE if r == 0 else SLATE,
                                 stroke=BLUE_LIGHT if r == 0 else SLATE_LIGHT)
                cell.move_to([(c - 3) * (side + 0.04), (0.5 - r) * (side + 0.04) - 0.55, 0])
                grid.add(cell)
        grid.move_to(DOWN * 0.5)
        cap_labels = VGroup(*[Text(str(c), font=MONO_FONT, font_size=15, color=MUTED)
                              .next_to(grid[c], UP, buff=0.08) for c in range(7)])
        cap_title = Text("容量", font=FONT, font_size=16, color=MUTED).next_to(cap_labels[0], LEFT, buff=0.28)
        row_tag = VGroup(Text("i-1 行", font=FONT, font_size=15, color=BLUE_LIGHT).next_to(grid[0], LEFT, buff=0.3),
                         Text("i 行", font=FONT, font_size=15, color=MUTED).next_to(grid[7], LEFT, buff=0.3))
        self.play(FadeIn(grid), FadeIn(cap_labels), FadeIn(cap_title), FadeIn(row_tag), run_time=0.6)
        self.wait(0.25)

        # 镜头 2：不选第 i 件，箭头从上一行同容量格进入
        a_no = Arrow(grid[6].get_bottom(), grid[13].get_bottom(), color=BLUE_LIGHT, buff=0.08)
        no_label = Text("不选：dp[i-1][j]", font=FONT, weight="BOLD", font_size=18, color=BLUE_LIGHT)
        no_label.next_to(a_no, LEFT, buff=0.1)
        self.play(Create(a_no), FadeIn(no_label), grid[6][0].animate.set_stroke(BLUE_LIGHT, width=3), run_time=0.55)
        self.wait(0.3)

        # 镜头 3：容量足够时，选择该物品，从上一行 j-w 加价值
        a_yes = Arrow(grid[3].get_bottom(), grid[13].get_bottom(), color=ORANGE_LIGHT, buff=0.08, path_arc=0.35)
        yes_label = Text("选：dp[i-1][3] + 5", font=FONT, weight="BOLD", font_size=18, color=ORANGE_LIGHT)
        yes_label.next_to(a_yes, RIGHT, buff=0.1)
        self.play(Create(a_yes), FadeIn(yes_label), grid[3][0].animate.set_stroke(ORANGE_LIGHT, width=3), run_time=0.55)
        self.wait(0.15)

        # 镜头 4：两个候选取最大，当前格变绿
        result = self.card("max(10, 6+5) = 11", width=4.0, fill=GREEN, stroke=GREEN_LIGHT,
                           size=18, font=FONT).shift(DOWN * 1.6)
        self.play(FadeIn(result, shift=UP * 0.08), run_time=0.42)
        self.play(*self.set_cell(grid[13], "11"), FadeOut(a_no), FadeOut(a_yes), run_time=0.55)
        merge_note = self.note("两个来源都在 i-1 行：当前物品不会被重复使用")
        self.play(FadeIn(merge_note), run_time=0.35)
        self.wait(0.3)

        # 镜头 5：容量不足时选择分支消失
        self.play(FadeOut(result), FadeOut(merge_note), FadeOut(no_label), FadeOut(yes_label), run_time=0.3)
        self.play(grid[9][0].animate.set_stroke(YELLOW_LIGHT, width=3), run_time=0.35)
        ghost_label = Text("选：需要容量 3 > 当前 2，分支不合法", font=FONT, font_size=18, color=ORANGE_LIGHT)
        ghost_label.next_to(grid[9], RIGHT, buff=0.3)
        x_mark = Text("✗", font=FONT, weight="BOLD", font_size=34, color=RED_LIGHT).move_to(grid[9])
        self.play(FadeIn(ghost_label), FadeIn(x_mark), run_time=0.5)
        self.play(FadeOut(ghost_label), FadeOut(x_mark), grid[9][0].animate.set_stroke(RED_LIGHT, width=3), run_time=0.4)
        self.play(*self.set_cell(grid[9], "4", fill=BLUE, stroke=BLUE_LIGHT), run_time=0.45)
        self.play(FadeIn(self.note("容量不足时“选”分支消失：dp[i][j] 只能继承 dp[i-1][j]")), run_time=0.35)
        self.wait(0.3)

        # 镜头 6：代码面板
        self.play(self.clear_note(), FadeOut(state_def), run_time=0.35)
        self.play(grid.animate.scale(0.85).to_edge(LEFT, buff=0.55).shift(DOWN * 0.2),
                  FadeOut(cap_labels), FadeOut(cap_title), FadeOut(row_tag), FadeOut(item), run_time=0.35)
        panel = self.code_panel("代码：01 背包（二维）", [
            "for (int i = 1; i <= n; ++i)",
            "    for (int j = 0; j <= W; ++j) {",
            "        dp[i][j] = dp[i-1][j];       // 不选",
            "        if (j >= w[i])               // 容量足够才可选",
            "            dp[i][j] = max(dp[i][j], dp[i-1][j-w[i]] + v[i]);",
            "    }",
        ])
        self.reveal_code(panel, [[2], [3], [4]])
        self.wait(0.5)


class DpKnapsackRollingVisualization(DpScene):
    def construct(self):
        self.intro("01 背包：一维滚动优化", "压缩物品维后，容量必须从大到小更新")

        # 镜头 1：二维表只依赖上一行，两行重叠压成一行
        side = 0.5
        two_rows = VGroup()
        for r in range(2):
            for c in range(7):
                cell = self.card("0" if r == 0 else "?", width=side, height=side, size=17,
                                 fill=BLUE if r == 0 else SLATE, stroke=BLUE_LIGHT if r == 0 else SLATE_LIGHT)
                cell.move_to([(c - 3) * (side + 0.04), (0.5 - r) * (side + 0.04), 0])
                two_rows.add(cell)
        two_rows.move_to(UP * 0.4)
        cap_labels = VGroup(*[Text(str(c), font=MONO_FONT, font_size=15, color=MUTED)
                              .next_to(two_rows[c], UP, buff=0.08) for c in range(7)])
        tags = VGroup(Text("i-1 行", font=FONT, font_size=15, color=BLUE_LIGHT).next_to(two_rows[0], LEFT, buff=0.3),
                      Text("i 行", font=FONT, font_size=15, color=MUTED).next_to(two_rows[7], LEFT, buff=0.3))
        self.play(FadeIn(two_rows), FadeIn(cap_labels), FadeIn(tags), run_time=0.5)
        roll_note = self.note("第 i 行只依赖第 i-1 行：两行重叠压成一行，原地更新")
        self.play(FadeIn(roll_note), run_time=0.35)
        self.play(Transform(two_rows[7:], two_rows[0:7].copy()), FadeOut(tags[0]), run_time=0.6)
        self.wait(0.2)

        # 镜头 2：正序更新容量，后方格读取本轮刚更新的值，同一物品出现两次
        self.play(FadeOut(roll_note), FadeOut(two_rows), FadeOut(tags), FadeOut(cap_labels), run_time=0.25)
        item = self.card("物品：w = 3，v = 5，容量 6", width=4.8, fill=PURPLE, stroke=PURPLE_LIGHT,
                         size=19, font=FONT).shift(UP * 0.75)
        self.play(FadeIn(item, shift=UP * 0.08), run_time=0.35)
        wrong = VGroup()
        for j in range(7):
            cell = self.card("0", width=side, height=side, size=17, fill=SLATE, stroke=SLATE_LIGHT)
            cell.move_to([(j - 3) * (side + 0.04), -0.55, 0])
            wrong.add(cell)
        wrong_cap = VGroup(*[Text(str(j), font=MONO_FONT, font_size=15, color=MUTED)
                             .next_to(wrong[j], UP, buff=0.08) for j in range(7)])
        self.play(FadeIn(wrong), FadeIn(wrong_cap), run_time=0.4)
        arrow_0 = Arrow(wrong[0].get_top(), wrong[3].get_top(), color=GREEN_LIGHT, buff=0.08)
        self.play(Create(arrow_0), run_time=0.35)
        self.play(*self.set_cell(wrong[3], "5"), run_time=0.4)
        arrow_1 = Arrow(wrong[3].get_bottom(), wrong[6].get_bottom(), color=GREEN_LIGHT, buff=0.08)
        self.play(Create(arrow_1), run_time=0.35)
        self.play(*self.set_cell(wrong[6], "10"), run_time=0.4)
        warn = self.card("正序：j=6 读到本轮刚更新的 dp[3]=5\n同一物品被使用两次 → 结果 10（错）",
                         width=7.2, height=1.35, fill=RED, stroke=RED_LIGHT, size=16, font=FONT).shift(DOWN * 1.2)
        self.play(FadeIn(warn, shift=UP * 0.08), run_time=0.42)
        self.wait(0.2)

        # 镜头 3：改为从大容量向小容量更新，来源格仍保持旧值
        self.play(FadeOut(warn), FadeOut(wrong), FadeOut(arrow_0), FadeOut(arrow_1), FadeOut(wrong_cap), run_time=0.3)
        good = VGroup()
        for j in range(7):
            cell = self.card("0", width=side, height=side, size=17, fill=SLATE, stroke=SLATE_LIGHT)
            cell.move_to([(j - 3) * (side + 0.04), -0.55, 0])
            good.add(cell)
        good_cap = VGroup(*[Text(str(j), font=MONO_FONT, font_size=15, color=MUTED)
                            .next_to(good[j], UP, buff=0.08) for j in range(7)])
        self.play(FadeIn(good), FadeIn(good_cap), run_time=0.4)
        order = [("6→3", Arrow(good[3].get_bottom(), good[6].get_bottom(), color=GREEN_LIGHT, buff=0.08)),
                 ("5→2", Arrow(good[2].get_bottom(), good[5].get_bottom(), color=GREEN_LIGHT, buff=0.08)),
                 ("4→1", Arrow(good[1].get_bottom(), good[4].get_bottom(), color=GREEN_LIGHT, buff=0.08)),
                 ("3→0", Arrow(good[0].get_bottom(), good[3].get_bottom(), color=GREEN_LIGHT, buff=0.08))]
        for label, arrow in order:
            tag = Text(label, font=MONO_FONT, font_size=17, color=GREEN_LIGHT)
            tag.next_to(arrow, LEFT, buff=0.08)
            self.play(Create(arrow), FadeIn(tag), run_time=0.4)
            self.play(*self.set_cell(good[int(label.split("→")[0])], "5"), FadeOut(arrow), FadeOut(tag), run_time=0.4)
        self.play(FadeIn(self.note("倒序：来源格在被读取时仍属于上一轮，旧值未被覆盖")), run_time=0.35)
        self.wait(0.2)

        # 镜头 4：单件物品小样例验证最多使用一次
        self.play(self.clear_note(), run_time=0.25)
        sample = self.card("样例核对：1 件物品（w=3, v=5），容量 6\n倒序答案 5：物品最多被使用一次", width=7.0,
                           height=1.35, fill=GREEN, stroke=GREEN_LIGHT, size=16, font=FONT).shift(DOWN * 1.15)
        self.play(FadeIn(sample, shift=UP * 0.08), run_time=0.42)
        self.wait(0.2)

        # 镜头 5：完全背包正序作为对照提示
        self.play(FadeOut(sample), run_time=0.25)
        contrast = VGroup(
            self.card("01 背包：倒序容量\n每件最多一次", width=4.0, height=1.1, fill=GREEN, stroke=GREEN_LIGHT, size=16, font=FONT),
            self.card("完全背包：正序容量\n可以重复选取", width=4.0, height=1.1, fill=ORANGE, stroke=ORANGE_LIGHT, size=16, font=FONT),
        ).arrange(RIGHT, buff=0.4).shift(DOWN * 1.1)
        self.play(FadeIn(contrast, shift=UP * 0.1), run_time=0.5)
        self.play(FadeIn(self.note("同一个循环方向，因“能否重复取”而不同：先想清模型再看代码")), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(contrast), self.clear_note(), FadeOut(item), FadeOut(good_cap), run_time=0.3)
        self.play(good.animate.scale(0.85).to_edge(LEFT, buff=0.55).shift(UP * 0.3), run_time=0.4)
        panel = self.code_panel("代码：01 背包（一维滚动）", [
            "for (int i = 1; i <= n; ++i)",
            "    for (int j = W; j >= w[i]; --j)   // 倒序！",
            "        dp[j] = max(dp[j], dp[j-w[i]] + v[i]);",
        ])
        self.reveal_code(panel, [[1], [2]])
        self.wait(0.5)


class DpLisVisualization(DpScene):
    def construct(self):
        self.intro("最长上升子序列 LIS", "dp[i] 表示以 a[i] 结尾的最长上升子序列长度")

        arr = self.row([3, 1, 5, 2, 6, 4, 9], center=UP * 0.7)
        dp = self.row([1, 1, 1, 1, 1, 1, 1], center=DOWN * 0.3)
        arr_title = Text("a", font=MONO_FONT, font_size=18, color=MUTED).next_to(arr, LEFT, buff=0.3)
        dp_title = Text("dp", font=MONO_FONT, font_size=18, color=MUTED).next_to(dp, LEFT, buff=0.3)

        # 镜头 1：数列出现，每个元素初值为 1
        self.play(FadeIn(arr), FadeIn(arr_title), run_time=0.45)
        self.play(FadeIn(dp), FadeIn(dp_title), run_time=0.42)
        init_note = self.note("初值 dp[i] = 1：任何单个元素本身就是长度为 1 的上升子序列")
        self.play(FadeIn(init_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 2：固定 i，向左扫描所有 j < i
        self.play(FadeOut(init_note), run_time=0.2)
        i_card = self.card("i = 4，a[i] = 6", width=2.8, fill=PURPLE, stroke=PURPLE_LIGHT,
                           size=18, font=FONT).next_to(arr[4], UP, buff=0.35)
        scan = Text("向左扫描全部 j < i", font=FONT, weight="BOLD", font_size=21, color=YELLOW_LIGHT)
        scan.next_to(dp, DOWN, buff=0.5)
        self.play(FadeIn(i_card, shift=UP * 0.08), Write(scan), run_time=0.5)
        self.play(*[arr[j][0].animate.set_stroke(YELLOW_LIGHT, width=2.6) for j in range(4)], run_time=0.45)
        self.play(*[self.set_cell(dp[j], [1, 1, 2, 2][j]) for j in range(4)], run_time=0.45)
        self.wait(0.2)

        # 镜头 3：只有 a[j] < a[i] 的元素连出绿色箭头，候选为 dp[j]+1
        self.play(FadeOut(scan), run_time=0.2)
        lis_arrows = VGroup()
        for j in range(4):
            if 6 > int(["3", "1", "5", "2"][j]):
                arrow = Arrow(arr[j].get_bottom(), arr[4].get_bottom(), color=GREEN_LIGHT, buff=0.15, path_arc=0.4)
                lis_arrows.add(arrow)
                self.play(Create(arrow), arr[j][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3),
                          run_time=0.45)
        cand_card = self.card("候选：dp[0]+1=2, dp[1]+1=2, dp[2]+1=3, dp[3]+1=3", width=7.2, fill=SLATE,
                              stroke=GREEN_LIGHT, size=17, font=FONT).shift(DOWN * 1.15)
        self.play(FadeIn(cand_card, shift=UP * 0.08), run_time=0.42)
        self.wait(0.2)

        # 镜头 4：当前格取最大候选；所有结尾状态再取全局最大
        self.play(FadeOut(cand_card), run_time=0.25)
        self.play(*self.set_cell(dp[4], "3"), run_time=0.45)
        self.play(FadeOut(lis_arrows), run_time=0.25)
        path_idx = [0, 2, 4, 6]
        self.play(*[arr[i][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3) for i in path_idx],
                  *self.set_cell(dp[4], "3"), run_time=0.45)
        path_arrows = VGroup(*[Arrow(arr[a].get_bottom(), arr[b].get_bottom(), path_arc=0.6, color=GREEN_LIGHT,
                                     buff=0.2) for a, b in zip(path_idx, path_idx[1:])])
        self.play(Create(path_arrows), run_time=0.5)
        self.play(*self.set_cell(dp[6], "4"), FadeIn(self.note("答案是 max(dp) = 4，而不是 dp[n]：结尾位置各不相同")),
                  run_time=0.5)
        self.wait(0.2)

        # 镜头 5：< 与 <= 并排，严格上升和不下降分开
        self.play(FadeOut(path_arrows), run_time=0.25)
        rules = VGroup(
            self.card("严格上升：a[j] < a[i]", width=3.4, fill=GREEN, stroke=GREEN_LIGHT, size=18, font=FONT),
            self.card("不下降：a[j] <= a[i]", width=3.4, fill=BLUE, stroke=BLUE_LIGHT, size=18, font=FONT),
        ).arrange(RIGHT, buff=0.4).shift(DOWN * 1.15)
        self.play(FadeIn(rules, shift=UP * 0.1), run_time=0.5)
        self.play(FadeIn(self.note("一个 < 之差就是“最长上升”与“最长不下降”：边界条件按题意写")), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(rules), self.clear_note(), FadeOut(i_card), run_time=0.3)
        arr.animate.scale(0.85).to_edge(LEFT, buff=0.5)
        dp.animate.scale(0.85).to_edge(LEFT, buff=0.5)
        self.play(arr.animate.scale(0.85).to_edge(LEFT, buff=0.5), dp.animate.scale(0.85).to_edge(LEFT, buff=0.5),
                  FadeOut(arr_title), FadeOut(dp_title), run_time=0.4)
        panel = self.code_panel("代码：LIS（O(n²)）", [
            "dp[i] = 1;                        // 初值：单元素",
            "for (int i = 0; i < n; ++i)",
            "    for (int j = 0; j < i; ++j)   // 枚举 j < i",
            "        if (a[j] < a[i])",
            "            dp[i] = max(dp[i], dp[j] + 1);",
            "ans = max(dp[0..n-1]);            // 结尾取最大",
        ])
        self.reveal_code(panel, [[3], [4], [5]])
        self.wait(0.5)


class DpLcsVisualization(DpScene):
    def construct(self):
        self.intro("最长公共子序列 LCS", "末尾相同看左上，不同则比较上方与左方")

        a, b = "ABCBD", "BACDB"
        values = [[0, 0, 0, 0, 0, 0], [0, 0, 1, 1, 1, 1], [0, 1, 1, 1, 2, 2],
                  [0, 1, 1, 2, 2, 2], [0, 1, 2, 2, 2, 3], [0, 1, 2, 2, 3, 3]]
        grid = self.grid([["0" if r == 0 or c == 0 else "?" for c in range(6)] for r in range(6)],
                         center=DOWN * 0.1, side=0.5)
        top = VGroup(*[Text(ch, font=MONO_FONT, font_size=19, color=YELLOW_LIGHT)
                       .next_to(grid[c], UP, buff=0.14) for c, ch in enumerate(b)])
        left = VGroup(*[Text(ch, font=MONO_FONT, font_size=19, color=YELLOW_LIGHT)
                        .next_to(grid[r * 6], LEFT, buff=0.16) for r, ch in enumerate(a)])

        # 镜头 1：两个字符串分别放在表格行列，第 0 行列填 0
        self.play(FadeIn(grid), FadeIn(top), FadeIn(left), run_time=0.55)
        self.wait(0.4)

        # 镜头 2：末尾字符相同，左上格沿对角箭头加 1
        diag_arrow = Arrow(grid[1].get_center(), grid[8].get_center(), color=PURPLE_LIGHT, buff=0.08)
        match_label = Text("A = A：对角 + 1", font=FONT, weight="BOLD", font_size=20, color=PURPLE_LIGHT)
        match_label.next_to(grid[8], RIGHT, buff=0.3)
        self.play(Create(diag_arrow), grid[1][0].animate.set_stroke(PURPLE_LIGHT, width=3), run_time=0.5)
        self.play(*self.set_cell(grid[8], "1", fill=PURPLE, stroke=PURPLE_LIGHT), FadeIn(match_label), run_time=0.5)
        self.wait(0.15)

        # 镜头 3：字符不同，上方与左方比较取最大
        self.play(FadeOut(diag_arrow), FadeOut(match_label), run_time=0.25)
        up_arrow = Arrow(grid[2].get_bottom(), grid[9].get_bottom(), color=BLUE_LIGHT, buff=0.08)
        left_arrow = Arrow(grid[8].get_right(), grid[9].get_right(), color=BLUE_LIGHT, buff=0.08)
        diff_label = Text("A ≠ C：比较上、左取较大 = 1", font=FONT, weight="BOLD", font_size=20, color=BLUE_LIGHT)
        diff_label.next_to(grid[9], RIGHT, buff=0.3)
        self.play(Create(up_arrow), Create(left_arrow), run_time=0.5)
        self.play(*self.set_cell(grid[9], "1", fill=BLUE, stroke=BLUE_LIGHT), FadeIn(diff_label), run_time=0.5)
        self.play(FadeOut(up_arrow), FadeOut(left_arrow), FadeOut(diff_label), run_time=0.2)
        self.wait(0.15)

        # 镜头 4：表格按行填满，右下角高亮
        row_fills = {1: [7, 8, 9, 10, 11], 2: [13, 14, 15, 16, 17], 3: [19, 20, 21, 22, 23],
                     4: [25, 26, 27, 28, 29], 5: [31, 32, 33, 34, 35]}
        for r in range(1, 6):
            idxs = row_fills[r]
            self.play(LaggedStart(*[self.set_cell(grid[i], values[r][i % 6], fill=BLUE, stroke=BLUE_LIGHT)
                                    for i in idxs], lag_ratio=0.05), run_time=0.55)
        self.play(*self.set_cell(grid[35], "3", fill=GREEN, stroke=GREEN_LIGHT),
                  Circumscribe(grid[35], color=YELLOW_LIGHT), run_time=0.5)
        self.play(FadeIn(self.note("右下角 = 两个完整前缀的 LCS 长度 3")), run_time=0.35)
        self.wait(0.2)

        # 镜头 5：子串连续、子序列可跳过的对比卡
        self.play(self.clear_note(), run_time=0.25)
        contrast = VGroup(
            self.card("子串：必须连续\n“ABC” 是 “ABCBD” 的子串", width=4.2, height=1.05, fill=BLUE,
                      stroke=BLUE_LIGHT, size=17, font=FONT),
            self.card("子序列：可以跳过\n“ACD” 是子序列但不是子串", width=4.2, height=1.05, fill=GREEN,
                      stroke=GREEN_LIGHT, size=17, font=FONT),
        ).arrange(RIGHT, buff=0.4).shift(DOWN * 1.15)
        self.play(FadeIn(contrast, shift=UP * 0.1), run_time=0.5)
        self.play(FadeIn(self.note("LCS 允许跳过字符，所以只看顺序不看连续")), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(contrast), self.clear_note(), run_time=0.3)
        grid.animate.scale(0.72).to_edge(LEFT, buff=0.5).shift(UP * 0.2)
        self.play(grid.animate.scale(0.72).to_edge(LEFT, buff=0.5).shift(UP * 0.2),
                  FadeOut(top), FadeOut(left), run_time=0.4)
        panel = self.code_panel("代码：LCS", [
            "for (int i = 1; i <= n; ++i)",
            "    for (int j = 1; j <= m; ++j)",
            "        if (a[i-1] == b[j-1])",
            "            dp[i][j] = dp[i-1][j-1] + 1;   // 匹配：对角 +1",
            "        else",
            "            dp[i][j] = max(dp[i-1][j], dp[i][j-1]); // 不同：上左较大",
        ])
        self.reveal_code(panel, [[2], [3], [5]])
        self.wait(0.5)


class DpIntervalVisualization(DpScene):
    def construct(self):
        self.intro("区间 DP 入门", "先解决短区间，再枚举分割点合并成长区间")

        # 镜头 1：石子序列与 dp[l][r] 区间框出现
        stones = self.row([4, 2, 7, 3], center=UP * 1.1)
        self.play(FadeIn(stones), run_time=0.4)
        box = self.card("dp[l][r] = 合并 [l, r] 堆石子的最小代价", width=6.4, fill=PURPLE, stroke=PURPLE_LIGHT,
                        size=17, font=FONT).next_to(stones, UP, buff=0.35)
        self.play(FadeIn(box, shift=UP * 0.08), run_time=0.42)
        self.wait(0.2)

        # 镜头 2：长度 1 的对角线格填 0
        side = 0.5
        cells = {}
        table = VGroup()
        for r in range(4):
            for c in range(4):
                cell = self.card("—" if c < r else "?", width=side, height=side, size=17,
                                 fill=SLATE, stroke=SLATE_LIGHT)
                cell.move_to([(c - 1.5) * (side + 0.04), (1.5 - r) * (side + 0.04) - 0.35, 0])
                cells[(r, c)] = cell
                table.add(cell)
        table.move_to(DOWN * 0.35)
        self.play(FadeIn(table), run_time=0.4)
        self.play(*[self.set_cell(cells[(i, i)], "0") for i in range(4)], run_time=0.5)
        diag_note = self.note("长度 1：单堆石子不需要合并，dp[i][i] = 0")
        self.play(FadeIn(diag_note), run_time=0.3)
        self.wait(0.2)

        # 镜头 3：先填短区间（长度 2、3），保证长区间来源已算好
        self.play(FadeOut(diag_note), run_time=0.2)
        self.play(*[self.set_cell(cells[(0, 1)], "6", fill=BLUE, stroke=BLUE_LIGHT),
                    self.set_cell(cells[(1, 2)], "9", fill=BLUE, stroke=BLUE_LIGHT),
                    self.set_cell(cells[(2, 3)], "10", fill=BLUE, stroke=BLUE_LIGHT)], run_time=0.55)
        self.play(*[self.set_cell(cells[(0, 2)], "19", fill=BLUE, stroke=BLUE_LIGHT),
                    self.set_cell(cells[(1, 3)], "21", fill=BLUE, stroke=BLUE_LIGHT)], run_time=0.5)
        self.wait(0.15)

        # 镜头 4：固定长区间 [0,3]，分割点 k 逐个移动，左右子区间高亮
        for k, cand in [(0, 37), (1, 32), (2, 35)]:
            self.play(cells[(0, k)][0].animate.set_stroke(PURPLE_LIGHT, width=3),
                      cells[(k + 1, 3)][0].animate.set_stroke(GREEN_LIGHT, width=3), run_time=0.3)
            lbrace = Line(stones[k].get_left(), stones[k].get_right(), color=PURPLE_LIGHT).shift(DOWN * 0.22)
            rbrace = Line(stones[k + 1].get_left(), stones[3].get_right(), color=GREEN_LIGHT).shift(DOWN * 0.22)
            cand_text = Text(f"k = {k}：dp[0][{k}] + dp[{k + 1}][3] + 16 = {cand}", font=MONO_FONT,
                             font_size=18, color=YELLOW_LIGHT).to_edge(DOWN, buff=0.55)
            self.play(FadeIn(lbrace), FadeIn(rbrace), FadeIn(cand_text), run_time=0.35)
            self.play(FadeOut(lbrace), FadeOut(rbrace), FadeOut(cand_text), run_time=0.2)
        self.play(cells[(0, 0)][0].animate.set_stroke(SLATE_LIGHT, width=2.2),
                  cells[(1, 3)][0].animate.set_stroke(SLATE_LIGHT, width=2.2), run_time=0.25)
        merge_card = self.card("候选 37、32、35 → 取最小 32", width=5.6, fill=GREEN, stroke=GREEN_LIGHT,
                               size=17, font=FONT).shift(DOWN * 1.0)
        self.play(FadeIn(merge_card, shift=UP * 0.08), run_time=0.4)
        self.play(*self.set_cell(cells[(0, 3)], "32"), FadeOut(merge_card), run_time=0.5)
        self.wait(0.2)

        # 镜头 5：表格按区间长度沿对角线向上填充，解释三层循环顺序
        diag_arrow = Arrow(table.get_center() + LEFT * 1.3 + DOWN * 0.7,
                           table.get_center() + RIGHT * 1.3 + UP * 0.7, color=YELLOW_LIGHT, buff=0.1)
        self.play(Create(diag_arrow), run_time=0.4)
        loop_note = self.note("循环顺序：先枚举长度 len，再枚举左端点 l，最后枚举分割点 k")
        self.play(FadeIn(loop_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(diag_arrow), FadeOut(loop_note), run_time=0.25)
        table.animate.scale(0.8).to_edge(LEFT, buff=0.55).shift(UP * 0.25)
        stones.animate.scale(0.8).to_edge(LEFT, buff=0.55).shift(UP * 0.3)
        self.play(table.animate.scale(0.8).to_edge(LEFT, buff=0.55).shift(UP * 0.25),
                  stones.animate.scale(0.8).to_edge(LEFT, buff=0.55).shift(UP * 0.3),
                  FadeOut(box), run_time=0.4)
        panel = self.code_panel("代码：石子合并", [
            "for (int len = 2; len <= n; ++len)      // ① 长度",
            "    for (int l = 0; l + len <= n; ++l) {  // ② 左端点",
            "        int r = l + len - 1; dp[l][r] = INF;",
            "        for (int k = l; k < r; ++k)      // ③ 分割点",
            "            dp[l][r] = min(dp[l][r],",
            "                           dp[l][k] + dp[k+1][r] + sum(l, r));",
            "    }",
        ])
        self.reveal_code(panel, [[0], [1], [3]])
        self.wait(0.5)


class DpDebugTableVisualization(DpScene):
    def construct(self):
        self.intro("DP 表调试", "用小数据定位第一个错误格，再沿依赖箭头回查")

        expected = self.row([1, 1, 2, 3, 5, 8], center=UP * 0.55)
        program = self.row(["?", "?", "?", "?", "?", "?"], center=DOWN * 0.45)
        exp_label = Text("期望（手算）", font=FONT, font_size=20, color=GREEN_LIGHT).next_to(expected, LEFT, buff=0.35)
        prog_label = Text("程序输出", font=FONT, font_size=20, color=ORANGE_LIGHT).next_to(program, LEFT, buff=0.35)

        # 镜头 1：规模不超过 5 的样例与手算表出现
        self.play(FadeIn(expected), FadeIn(exp_label), run_time=0.5)
        self.play(FadeIn(program), FadeIn(prog_label), run_time=0.48)
        self.play(FadeIn(self.note("选能手算的小输入：n = 5，手算表写在旁边")), run_time=0.32)
        self.wait(0.3)

        # 镜头 2：程序表格逐格输出，与期望表并排
        self.play(self.clear_note(), run_time=0.2)
        prog_values = [1, 1, 2, 4, 6, 10]
        expected_values = [1, 1, 2, 3, 5, 8]
        for i in range(6):
            fill = GREEN if prog_values[i] == expected_values[i] else (RED if i == 3 else ORANGE)
            stroke = GREEN_LIGHT if prog_values[i] == expected_values[i] else (RED_LIGHT if i == 3 else ORANGE_LIGHT)
            self.play(*self.set_cell(program[i], prog_values[i], fill=fill, stroke=stroke), run_time=0.34)
        self.wait(0.3)

        # 镜头 3：按遍历顺序找到第一个不同格并标红
        first_card = self.card("按计算顺序第一个差异：dp[3]\n期望 3，程序算出 4", width=6.4, height=1.15,
                               fill=RED, stroke=RED_LIGHT, size=17, font=FONT).shift(DOWN * 1.3)
        self.play(Circumscribe(program[3], color=RED_LIGHT, buff=0.1), FadeIn(first_card, shift=UP * 0.08),
                  run_time=0.6)
        self.wait(0.35)

        # 镜头 4：沿来源箭头检查定义、初值、转移和循环顺序
        self.play(FadeOut(first_card), run_time=0.25)
        a1 = Arrow(program[2].get_top(), program[3].get_top(), color=BLUE_LIGHT, path_arc=-0.6, buff=0.08)
        a2 = Arrow(program[1].get_bottom(), program[3].get_bottom(), color=BLUE_LIGHT, path_arc=0.6, buff=0.08)
        self.play(Create(a1), Create(a2), run_time=0.5)
        checks = VGroup(
            self.card("① 定义：dp[i] = 第 i 项 ✓", width=3.5, fill=SLATE, stroke=GREEN_LIGHT, size=15, font=FONT),
            self.card("② 初值：dp[0] = dp[1] = 1 ✓", width=3.5, fill=SLATE, stroke=GREEN_LIGHT, size=15, font=FONT),
            self.card("③ 转移：dp[i] = dp[i-1]+dp[i-2] ✗", width=3.5, fill=SLATE, stroke=RED_LIGHT, size=15, font=FONT),
            self.card("④ 顺序：i = 2..n ✓", width=3.5, fill=SLATE, stroke=GREEN_LIGHT, size=15, font=FONT),
        ).arrange(DOWN, buff=0.18).to_edge(RIGHT, buff=0.6)
        self.play(LaggedStart(*[FadeIn(x, shift=LEFT * 0.08) for x in checks], lag_ratio=0.12), run_time=0.75)
        self.wait(0.2)

        # 镜头 5：修正后后续错误格一起恢复
        self.play(FadeOut(a1), FadeOut(a2), FadeOut(checks), run_time=0.3)
        self.play(*self.set_cell(program[3], "3"), run_time=0.5)
        self.play(*self.set_cell(program[4], "5"), *self.set_cell(program[5], "8"), run_time=0.6)
        self.play(FadeIn(self.note("错误沿依赖传播：修正源头 dp[3] 后，dp[4]、dp[5] 自动恢复")), run_time=0.35)
        self.wait(0.4)

        # 镜头 6：代码面板
        self.play(self.clear_note(), run_time=0.25)
        expected.animate.scale(0.8).to_edge(LEFT, buff=0.5).shift(UP * 0.4)
        program.animate.scale(0.8).to_edge(LEFT, buff=0.5).shift(DOWN * 0.1)
        self.play(expected.animate.scale(0.8).to_edge(LEFT, buff=0.5).shift(UP * 0.4),
                  program.animate.scale(0.8).to_edge(LEFT, buff=0.5).shift(DOWN * 0.1),
                  FadeOut(exp_label), FadeOut(prog_label), run_time=0.4)
        panel = self.code_panel("代码：调试输出与答案分离", [
            "// 调试输出（临时，正式版删掉）",
            "for (int i = 0; i <= n; ++i) {",
            "    dp[i] = calc(i);",
            "    cerr << i << \": \" << dp[i] << endl;  // 逐格打印",
            "}",
            "cout << dp[n];   // 正式答案输出",
        ])
        self.reveal_code(panel, [[3], [4]])
        self.wait(0.5)


class DpMethodBoundaryVisualization(DpScene):
    def construct(self):
        self.intro("DP、贪心与搜索的边界", "根据问题结构选方法，而不是根据题目外观猜模板")

        # 镜头 1：同一问题分别展开为搜索树、贪心路径和 DP 表
        def circle_node(value, position, color=BLUE):
            node = Circle(radius=0.2, fill_color=color, fill_opacity=1, stroke_color=WHITE, stroke_width=2)
            label = Text(str(value), font=MONO_FONT, font_size=16, color=WHITE).move_to(node)
            return VGroup(node, label).move_to(position)

        tree_pos = {"6": [-3.3, 1.35, 0], "5": [-4.15, 0.35, 0], "3": [-3.3, 0.35, 0], "2": [-2.45, 0.35, 0],
                    "4": [-4.7, -0.65, 0], "2a": [-4.15, -0.65, 0], "1": [-3.6, -0.65, 0],
                    "2b": [-3.05, -0.65, 0], "0": [-2.5, -0.65, 0]}
        tree_nodes = {k: circle_node(v, p) for k, v, p in
                      [("6", "6", tree_pos["6"]), ("5", "5", tree_pos["5"]), ("3", "3", tree_pos["3"]),
                       ("2", "2", tree_pos["2"]), ("4", "4", tree_pos["4"]), ("2a", "2", tree_pos["2a"]),
                       ("1", "1", tree_pos["1"]), ("2b", "2", tree_pos["2b"]), ("0", "0", tree_pos["0"])]}
        tree_edges = VGroup(*[Line(tree_pos[a], tree_pos[b], color=SLATE_LIGHT, stroke_width=1.8).set_z_index(-1)
                              for a, b in [("6", "5"), ("6", "3"), ("6", "2"), ("5", "4"), ("5", "2a"),
                                           ("5", "1"), ("3", "2b"), ("3", "0")]])
        tree_title = Text("搜索树", font=FONT, font_size=20, color=WHITE).next_to(tree_nodes["6"], UP, buff=0.3)
        self.play(FadeIn(tree_title, shift=UP * 0.08), Create(tree_edges),
                  LaggedStart(*[FadeIn(tree_nodes[k]) for k in tree_pos], lag_ratio=0.06), run_time=0.7)

        greedy_cards = VGroup(*[self.card(v, width=0.62, height=0.5, size=19) for v in ["6", "2", "1", "0"]])
        greedy_cards.arrange(RIGHT, buff=0.28).shift(LEFT * 1.0 + DOWN * 0.15)
        coin_chips = VGroup(Text("−4", font=MONO_FONT, font_size=16, color=ORANGE_LIGHT).next_to(greedy_cards[0], RIGHT, buff=0.06).shift(UP * 0.12),
                            Text("−1", font=MONO_FONT, font_size=16, color=ORANGE_LIGHT).next_to(greedy_cards[1], RIGHT, buff=0.06).shift(UP * 0.12),
                            Text("−1", font=MONO_FONT, font_size=16, color=ORANGE_LIGHT).next_to(greedy_cards[2], RIGHT, buff=0.06).shift(UP * 0.12))
        greedy_title = Text("贪心路径：4+1+1 = 3 枚", font=FONT, font_size=20, color=ORANGE_LIGHT)
        greedy_title.next_to(greedy_cards, UP, buff=0.35)
        self.play(FadeIn(greedy_title, shift=UP * 0.08), LaggedStart(*[FadeIn(x) for x in greedy_cards], lag_ratio=0.1),
                  FadeIn(coin_chips), run_time=0.7)

        dp_values = [0, 1, 2, 1, 1, 2, 2]
        dp_row = self.row(dp_values, center=RIGHT * 3.0 + DOWN * 0.15, width=0.52)
        dp_title = Text("dp[i]：凑 i 的最少硬币", font=FONT, font_size=20, color=GREEN_LIGHT)
        dp_title.next_to(dp_row, UP, buff=0.3)
        self.play(FadeIn(dp_title, shift=UP * 0.08), LaggedStart(*[FadeIn(x, shift=UP * 0.04) for x in dp_row],
                                                                 lag_ratio=0.06), run_time=0.7)
        self.wait(0.2)

        # 镜头 2：搜索树中重复子问题合并成少量状态
        self.play(Indicate(tree_nodes["2"], color=YELLOW_LIGHT), Indicate(tree_nodes["2a"], color=YELLOW_LIGHT),
                  Indicate(tree_nodes["2b"], color=YELLOW_LIGHT), run_time=0.55)
        dup_note = self.note("子问题 2、1、0 反复出现且答案可复用 → 合并成少量状态，就是 DP 信号")
        self.play(FadeIn(dup_note), run_time=0.35)
        self.wait(0.2)

        # 镜头 3：贪心选择遭遇反例，证明卡未通过
        self.play(FadeOut(dup_note), run_time=0.25)
        proof = self.card("贪心每一步局部最优\n⟹ 全局最优？", width=3.6, height=1.1, fill=SLATE, stroke=YELLOW_LIGHT,
                          size=18, font=FONT).shift(DOWN * 1.15)
        self.play(FadeIn(proof, shift=UP * 0.08), run_time=0.4)
        counter = self.card("反例：3+3 = 2 枚 < 4+1+1 = 3 枚 → 证明失败 ✗", width=6.6, fill=RED,
                            stroke=RED_LIGHT, size=16, font=FONT).next_to(proof, DOWN, buff=0.2)
        self.play(FadeIn(counter, shift=UP * 0.08), Circumscribe(proof, color=RED_LIGHT), run_time=0.55)
        self.play(FadeIn(self.note("贪心要先用反例或证明过关：本题币制下局部最优不成立", color=RED_LIGHT)), run_time=0.35)
        self.wait(0.2)

        # 镜头 4：状态难以压缩时，搜索与剪枝路径保留
        self.play(FadeOut(proof), FadeOut(counter), self.clear_note(), run_time=0.3)
        prune_title = Text("状态难压缩（如全排列）：保留搜索 + 剪枝", font=FONT, weight="BOLD",
                           font_size=22, color=PURPLE_LIGHT).shift(DOWN * 1.05)
        x1 = Text("✗", font=FONT, font_size=26, color=RED_LIGHT).move_to(tree_pos["2a"] + UP * 0.45)
        x2 = Text("✗", font=FONT, font_size=26, color=RED_LIGHT).move_to(tree_pos["0"] + UP * 0.45)
        self.play(Write(prune_title), FadeIn(x1), FadeIn(x2), run_time=0.55)
        self.wait(0.2)

        # 镜头 5：检查表：目标、状态数、转移数、局部选择证明
        self.play(FadeOut(prune_title), FadeOut(x1), FadeOut(x2), FadeOut(tree_edges),
                  FadeOut(*[tree_nodes[k] for k in tree_pos]), FadeOut(greedy_cards), FadeOut(coin_chips),
                  FadeOut(dp_row), FadeOut(tree_title), FadeOut(greedy_title), FadeOut(dp_title), run_time=0.35)
        checklist = VGroup(
            self.card("目标：最优值 / 方案数 / 方案本身？", width=5.4, fill=SLATE, stroke=BLUE_LIGHT, size=16, font=FONT),
            self.card("状态数：能否用少量变量完整描述？", width=5.4, fill=SLATE, stroke=PURPLE_LIGHT, size=16, font=FONT),
            self.card("转移数：每个状态几步可推？", width=5.4, fill=SLATE, stroke=GREEN_LIGHT, size=16, font=FONT),
            self.card("局部选择：能否证明不后悔？", width=5.4, fill=SLATE, stroke=ORANGE_LIGHT, size=16, font=FONT),
        ).arrange(DOWN, buff=0.2).to_edge(RIGHT, buff=0.6)
        self.play(LaggedStart(*[FadeIn(x, shift=LEFT * 0.08) for x in checklist], lag_ratio=0.12), run_time=0.75)
        self.play(FadeIn(self.note("重复子问题 → DP；局部最优可证 → 贪心；状态难压缩 → 搜索 + 剪枝")), run_time=0.35)
        self.wait(0.2)

        # 镜头 6：代码面板
        self.play(FadeOut(checklist), self.clear_note(), run_time=0.3)
        panel = self.code_panel("代码：任意币制最少硬币", [
            "// dp[i] = min(dp[i-c]) + 1",
            "fill(dp, dp+target+1, INF); dp[0] = 0;",
            "for (int i = 1; i <= target; ++i)",
            "    for (int c : coins)",
            "        if (i >= c) dp[i] = min(dp[i], dp[i-c] + 1);",
        ])
        self.reveal_code(panel, [[2], [4]])
        self.wait(0.5)
