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


class DpScene(Scene):
    pace_factor = 2.6

    def setup(self):
        self.camera.background_color = BACKGROUND

    def play(self, *animations, **kwargs):
        if "run_time" in kwargs:
            kwargs["run_time"] *= self.pace_factor
        return super().play(*animations, **kwargs)

    def wait(self, duration=1, *args, **kwargs):
        return super().wait(duration * self.pace_factor, *args, **kwargs)

    def intro(self, title, subtitle):
        a = Text(title, font=FONT, weight="BOLD", font_size=40, color=WHITE)
        b = Text(subtitle, font=FONT, font_size=22, color=MUTED)
        group = VGroup(a, b).arrange(DOWN, buff=0.14)
        self.play(FadeIn(a, shift=UP * 0.1), Write(b), run_time=0.48)
        self.play(group.animate.scale(0.68).to_edge(UP, buff=0.15), run_time=0.38)

    def card(self, text, width=1.1, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=21, font=MONO_FONT):
        box = RoundedRectangle(width=width, height=height, corner_radius=0.09,
                               fill_color=fill, fill_opacity=1, stroke_color=stroke, stroke_width=2.2)
        label = Text(str(text), font=font, weight="BOLD", font_size=size, color=WHITE).move_to(box)
        return VGroup(box, label)

    def row(self, values, center=ORIGIN, width=0.92):
        cells = VGroup(*[self.card(v, width=width) for v in values]).arrange(RIGHT, buff=0.07).move_to(center)
        return cells

    def note(self, text, color=GREEN_LIGHT):
        return Text(text, font=FONT, weight="BOLD", font_size=23, color=color).to_edge(DOWN, buff=0.24)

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


class DpRecursionMemoVisualization(DpScene):
    def construct(self):
        self.intro("从递归到记忆化再到 DP", "重复子问题只计算一次，再按依赖顺序整理成表")
        pos = {"F5": UP * 1.15, "F4": LEFT * 2 + UP * 0.25, "F3a": RIGHT * 2 + UP * 0.25,
               "F3b": LEFT * 2.8 + DOWN, "F2a": LEFT * 1.2 + DOWN, "F2b": RIGHT * 1.2 + DOWN, "F1": RIGHT * 2.8 + DOWN}
        nodes = {k: self.card(k.replace("a", "").replace("b", ""), width=0.9, fill=PURPLE if "3" in k else BLUE,
                              stroke=PURPLE_LIGHT if "3" in k else BLUE_LIGHT).move_to(v) for k, v in pos.items()}
        edges = VGroup(*[Line(nodes[a].get_center(), nodes[b].get_center(), color=SLATE_LIGHT).set_z_index(-1)
                         for a, b in [("F5", "F4"), ("F5", "F3a"), ("F4", "F3b"), ("F4", "F2a"), ("F3a", "F2b"), ("F3a", "F1")]])
        self.play(Create(edges), LaggedStart(*[FadeIn(n) for n in nodes.values()], lag_ratio=0.08), run_time=0.62)
        self.play(Indicate(nodes["F3a"], color=YELLOW_LIGHT), Indicate(nodes["F3b"], color=YELLOW_LIGHT), run_time=0.38)
        memo = self.row(["F0", "F1", "F2", "F3", "F4", "F5"], center=DOWN * 1.8)
        self.play(FadeOut(VGroup(edges, *nodes.values())), FadeIn(memo), run_time=0.45)
        self.play(LaggedStart(*[cell[0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for cell in memo],
                              lag_ratio=0.1), FadeIn(self.note("递归树合并为状态表：时间从指数级降到线性")), run_time=0.72)
        self.wait(0.7)


class DpStateDefinitionVisualization(DpScene):
    def construct(self):
        self.intro("动态规划：状态定义", "先说清 dp[i] 代表什么，转移与答案位置才有依据")
        stairs = VGroup()
        costs = [3, 5, 2, 6, 4]
        for i, cost in enumerate(costs):
            step = Rectangle(width=1.15, height=0.45 + i * 0.23, fill_color=SLATE, fill_opacity=1,
                             stroke_color=SLATE_LIGHT).align_to(ORIGIN, DOWN).shift(RIGHT * (i - 2) * 1.18 + DOWN * 0.85)
            label = Text(str(cost), font=MONO_FONT, font_size=20).move_to(step.get_top() + DOWN * 0.25)
            stairs.add(VGroup(step, label))
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.1) for x in stairs], lag_ratio=0.1), run_time=0.55)
        definition = self.card("dp[i] = 到达第 i 级台阶的最小总代价", width=6.7, fill=PURPLE,
                               stroke=PURPLE_LIGHT, size=23, font=FONT).shift(UP * 0.6)
        self.play(FadeIn(definition), run_time=0.38)
        answer = Text("原问题答案 → dp[n]", font=FONT, weight="BOLD", font_size=26, color=YELLOW_LIGHT).shift(DOWN * 2)
        self.play(Write(answer), FadeIn(self.note("状态必须包含完成下一步决策所需的全部信息")), run_time=0.48)
        self.wait(0.7)


class DpTransitionVisualization(DpScene):
    def construct(self):
        self.intro("动态规划：状态转移", "固定当前状态，列出最后一步的全部合法来源")
        values = self.row([4, 1, 7, 3, 6], center=UP * 0.65)
        dp = self.row([4, 4, 11, 11, "?"], center=DOWN * 0.55)
        self.play(FadeIn(values), FadeIn(dp), run_time=0.42)
        a1 = Arrow(dp[3].get_top(), dp[4].get_top(), color=BLUE_LIGHT, path_arc=-0.55)
        a2 = Arrow(dp[2].get_bottom(), dp[4].get_bottom(), color=ORANGE_LIGHT, path_arc=0.55)
        self.play(Create(a1), Create(a2), run_time=0.35)
        formula = self.card("dp[i] = max(dp[i-1], dp[i-2] + a[i])", width=7.1, fill=GREEN,
                            stroke=GREEN_LIGHT, size=22).shift(DOWN * 1.55)
        self.play(FadeIn(formula), dp[4][1].animate.become(Text("17", font=MONO_FONT, weight="BOLD",
                                                               font_size=21, color=WHITE).move_to(dp[4][0])), run_time=0.45)
        self.play(FadeIn(self.note("不选当前：继承前一项；选当前：连接到前两项")), run_time=0.32)
        self.wait(0.7)


class DpInitializationOrderVisualization(DpScene):
    def construct(self):
        self.intro("初始化与遍历顺序", "循环方向必须让当前格依赖的状态都已经算好")
        values = [[1, 1, 1, 1], [1, 2, 3, 4], [1, 3, 6, 10], [1, 4, 10, 20]]
        grid = self.grid([["?" for _ in range(4)] for _ in range(4)])
        self.play(FadeIn(grid), run_time=0.38)
        for index, value in enumerate(sum(values, [])):
            replacement = Text(str(value), font=MONO_FONT, weight="BOLD", font_size=18, color=WHITE).move_to(grid[index][0])
            self.play(grid[index][1].animate.become(replacement),
                      grid[index][0].animate.set_fill(GREEN if index in [0, 1, 2, 3, 4, 8, 12] else BLUE),
                      run_time=0.06)
        arrows = VGroup(Arrow(LEFT * 2.2 + UP * 1.5, RIGHT * 2.2 + UP * 1.5, color=YELLOW_LIGHT),
                        Arrow(RIGHT * 2.45 + UP, RIGHT * 2.45 + DOWN * 1.35, color=YELLOW_LIGHT))
        self.play(Create(arrows), FadeIn(self.note("先初始化首行首列，再从左上向右下填表")), run_time=0.4)
        self.wait(0.65)


class DpNumberTriangleVisualization(DpScene):
    def construct(self):
        self.intro("数字三角形 DP", "从底向上，把两个孩子的较优答案合并到父节点")
        nums = [[7], [3, 8], [8, 1, 0], [2, 7, 4, 4]]
        nodes = VGroup()
        for r, row in enumerate(nums):
            for c, value in enumerate(row):
                nodes.add(self.card(value, width=0.8, fill=SLATE).move_to([(c - r / 2) * 1.25, 1.15 - r * 0.8, 0]))
        self.play(LaggedStart(*[FadeIn(x) for x in nodes], lag_ratio=0.05), run_time=0.52)
        updates = [(3, "10"), (2, "11"), (1, "20"), (0, "27")]
        for idx, value in updates:
            self.play(nodes[idx][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT),
                      nodes[idx][1].animate.become(Text(value, font=MONO_FONT, weight="BOLD",
                                                       font_size=21, color=WHITE).move_to(nodes[idx][0])), run_time=0.18)
        self.play(FadeIn(self.note("底行是初始状态；顶部最终汇总全局最优答案 27")), run_time=0.35)
        self.wait(0.7)


class DpKnapsackChoiceVisualization(DpScene):
    def construct(self):
        self.intro("01 背包：选或不选", "每件物品最多一次，两个候选都来自上一行")
        item = self.card("物品：重量 3 / 价值 5", width=4.0, fill=PURPLE, stroke=PURPLE_LIGHT,
                         size=23, font=FONT).shift(UP * 1.05)
        no = self.card("不选：dp[i-1][j]", width=3.0, fill=BLUE, stroke=BLUE_LIGHT, font=FONT).shift(LEFT * 2 + DOWN * 0.1)
        yes = self.card("选：dp[i-1][j-3] + 5", width=3.6, fill=ORANGE, stroke=ORANGE_LIGHT, font=FONT).shift(RIGHT * 2 + DOWN * 0.1)
        result = self.card("取两者最大值", width=3.3, fill=GREEN, stroke=GREEN_LIGHT, font=FONT).shift(DOWN * 1.35)
        self.play(FadeIn(item), run_time=0.3)
        self.play(FadeIn(no, shift=LEFT * 0.15), FadeIn(yes, shift=RIGHT * 0.15), run_time=0.4)
        self.play(Create(Arrow(no.get_bottom(), result.get_top(), color=BLUE_LIGHT)),
                  Create(Arrow(yes.get_bottom(), result.get_top(), color=ORANGE_LIGHT)), FadeIn(result), run_time=0.42)
        self.play(FadeIn(self.note("容量不足时只能不选；容量足够时比较两个合法方案")), run_time=0.3)
        self.wait(0.7)


class DpKnapsackRollingVisualization(DpScene):
    def construct(self):
        self.intro("01 背包：一维滚动优化", "压缩物品维后，容量必须从大到小更新")
        row = self.row([0, 0, 0, 0, 0, 0, 0], center=UP * 0.45)
        indices = Text("容量     0      1      2      3      4      5      6", font=FONT,
                       font_size=19, color=MUTED).next_to(row, UP, buff=0.22)
        self.play(FadeIn(row), FadeIn(indices), run_time=0.38)
        arrow = Arrow(row[-1].get_bottom(), row[2].get_bottom(), color=GREEN_LIGHT, buff=0.08)
        label = Text("j = 6 → 3", font=MONO_FONT, font_size=25, color=GREEN_LIGHT).next_to(arrow, DOWN)
        self.play(Create(arrow), FadeIn(label), run_time=0.36)
        for i, value in zip([6, 5, 4, 3], [5, 5, 5, 5]):
            self.play(row[i][0].animate.set_fill(GREEN),
                      row[i][1].animate.become(Text(str(value), font=MONO_FONT, weight="BOLD",
                                                   font_size=21, color=WHITE).move_to(row[i][0])), run_time=0.11)
        bad = self.card("正序会读到本轮新值 → 同一物品被重复使用", width=6.6, fill=ORANGE,
                        stroke=RED_LIGHT, size=22, font=FONT).shift(DOWN * 1.35)
        self.play(FadeIn(bad), FadeIn(self.note("倒序保证来源仍是“处理当前物品之前”的旧状态")), run_time=0.4)
        self.wait(0.7)


class DpLisVisualization(DpScene):
    def construct(self):
        self.intro("最长上升子序列 LIS", "dp[i] 表示以 a[i] 结尾的最长上升子序列长度")
        arr = self.row([3, 1, 5, 2, 6, 4, 9], center=UP * 0.65)
        dp = self.row([1, 1, 2, 2, 3, 3, 4], center=DOWN * 0.55)
        self.play(FadeIn(arr), FadeIn(dp), run_time=0.42)
        chosen = [1, 3, 5, 6]
        self.play(*[arr[i][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT) for i in chosen], run_time=0.38)
        arrows = VGroup(*[Arrow(arr[a].get_bottom(), arr[b].get_bottom(), path_arc=0.6,
                               color=GREEN_LIGHT, buff=0.2) for a, b in zip(chosen, chosen[1:])])
        self.play(Create(arrows), run_time=0.38)
        self.play(FadeIn(self.note("只连接左侧更小的前驱；所有结尾状态的最大值才是答案 4")), run_time=0.32)
        self.wait(0.7)


class DpLcsVisualization(DpScene):
    def construct(self):
        self.intro("最长公共子序列 LCS", "末尾相同看左上，不同则比较上方与左方")
        a, b = "ABCBD", "BACDB"
        values = [[0, 0, 0, 0, 0, 0], [0, 0, 1, 1, 1, 1], [0, 1, 1, 1, 2, 2],
                  [0, 1, 1, 2, 2, 2], [0, 1, 2, 2, 2, 3], [0, 1, 2, 2, 3, 3]]
        grid = self.grid(values, center=DOWN * 0.25, side=0.52)
        top = Text("      " + "   ".join(b), font=MONO_FONT, font_size=19, color=YELLOW_LIGHT).next_to(grid, UP, buff=0.16)
        left = VGroup(*[Text(ch, font=MONO_FONT, font_size=19, color=YELLOW_LIGHT) for ch in a]).arrange(DOWN, buff=0.3).next_to(grid, LEFT, buff=0.18)
        self.play(FadeIn(grid), FadeIn(top), FadeIn(left), run_time=0.5)
        diagonal = [7, 14, 21, 28, 35]
        self.play(LaggedStart(*[grid[i][0].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT) for i in diagonal],
                              lag_ratio=0.08), run_time=0.46)
        self.play(grid[-1][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT),
                  FadeIn(self.note("右下角得到完整字符串答案；本例 LCS 长度为 3")), run_time=0.36)
        self.wait(0.7)


class DpIntervalVisualization(DpScene):
    def construct(self):
        self.intro("区间 DP 入门", "先解决短区间，再枚举分割点合并成长区间")
        blocks = self.row([4, 2, 7, 3], center=UP * 0.75)
        self.play(FadeIn(blocks), run_time=0.3)
        braces = VGroup()
        for start, end, y, text in [(0, 1, 0.1, "len=2"), (1, 3, -0.65, "len=3"), (0, 3, -1.4, "len=4")]:
            line = Line(blocks[start].get_left(), blocks[end].get_right(), color=[BLUE_LIGHT, PURPLE_LIGHT, GREEN_LIGHT][len(braces)//2]).shift(DOWN * (0.75 - y))
            label = Text(text, font=MONO_FONT, font_size=20, color=WHITE).next_to(line, DOWN, buff=0.08)
            braces.add(line, label)
        self.play(LaggedStart(*[Create(x) if isinstance(x, Line) else FadeIn(x) for x in braces], lag_ratio=0.1), run_time=0.65)
        formula = self.card("dp[l][r] = min(dp[l][k] + dp[k+1][r] + sum)", width=7.5,
                            fill=GREEN, stroke=GREEN_LIGHT, size=21).to_edge(DOWN, buff=0.35)
        self.play(FadeIn(formula), run_time=0.35)
        self.wait(0.7)


class DpDebugTableVisualization(DpScene):
    def construct(self):
        self.intro("DP 表调试", "用小数据定位第一个错误格，再沿依赖箭头回查")
        expected = self.row([1, 1, 2, 3, 5, 8], center=UP * 0.6)
        actual = self.row([1, 1, 2, 4, 6, 10], center=DOWN * 0.45)
        labels = VGroup(Text("期望", font=FONT, font_size=22, color=GREEN_LIGHT).next_to(expected, LEFT),
                        Text("程序", font=FONT, font_size=22, color=ORANGE_LIGHT).next_to(actual, LEFT))
        self.play(FadeIn(expected), FadeIn(actual), FadeIn(labels), run_time=0.42)
        self.play(Circumscribe(actual[3], color=RED_LIGHT), Circumscribe(expected[3], color=RED_LIGHT), run_time=0.45)
        arrows = VGroup(Arrow(actual[2].get_top(), actual[3].get_top(), color=BLUE_LIGHT, path_arc=-0.6),
                        Arrow(actual[1].get_bottom(), actual[3].get_bottom(), color=BLUE_LIGHT, path_arc=0.6))
        self.play(Create(arrows), FadeIn(self.note("从第一个错误格检查：定义、初值、转移、遍历顺序")), run_time=0.42)
        self.wait(0.7)


class DpMethodBoundaryVisualization(DpScene):
    def construct(self):
        self.intro("DP、贪心与搜索的边界", "根据问题结构选方法，而不是根据题目外观猜模板")
        cards = VGroup(
            self.card("重复子问题\n状态可压缩\n→ DP", width=3.1, height=1.35, fill=BLUE, stroke=BLUE_LIGHT, size=22, font=FONT),
            self.card("局部选择\n可证明不后悔\n→ 贪心", width=3.1, height=1.35, fill=GREEN, stroke=GREEN_LIGHT, size=22, font=FONT),
            self.card("状态难压缩\n需枚举方案\n→ 搜索", width=3.1, height=1.35, fill=PURPLE, stroke=PURPLE_LIGHT, size=22, font=FONT),
        ).arrange(RIGHT, buff=0.35)
        self.play(LaggedStart(*[FadeIn(x, shift=UP * 0.12) for x in cards], lag_ratio=0.15), run_time=0.62)
        question = Text("能否用少量变量完整描述“未来所需信息”？", font=FONT, weight="BOLD",
                        font_size=27, color=YELLOW_LIGHT).shift(DOWN * 1.25)
        self.play(Write(question), FadeIn(self.note("先判断结构，再估算状态数、转移数或搜索树规模")), run_time=0.48)
        self.wait(0.75)
