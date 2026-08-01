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
PURPLE = "#7e22ce"
PURPLE_LIGHT = "#d8b4fe"
SLATE = "#1e293b"
SLATE_LIGHT = "#64748b"
RED = "#991b1b"
RED_LIGHT = "#fca5a5"
YELLOW = "#ca8a04"
YELLOW_LIGHT = "#fde68a"


class SearchScene(Scene):
    """Shared teaching components for chapter 5 search and backtracking."""

    pace_factor = 3.2

    def setup(self):
        self.camera.background_color = BACKGROUND

    def play(self, *animations, **kwargs):
        if "run_time" in kwargs:
            kwargs["run_time"] *= self.pace_factor
        return super().play(*animations, **kwargs)

    def wait(self, duration=1, *args, **kwargs):
        return super().wait(duration * self.pace_factor, *args, **kwargs)

    def intro(self, title, subtitle):
        heading = Text(title, font=FONT, weight="BOLD", font_size=42, color=WHITE)
        subheading = Text(subtitle, font=FONT, font_size=23, color=MUTED)
        group = VGroup(heading, subheading).arrange(DOWN, buff=0.16)
        self.play(FadeIn(heading, shift=UP * 0.12), Write(subheading), run_time=0.62)
        self.wait(0.12)
        self.play(group.animate.scale(0.67).to_edge(UP, buff=0.16), run_time=0.46)
        return group

    def card(self, text, width=1.65, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=22, font=MONO_FONT):
        box = RoundedRectangle(
            width=width,
            height=height,
            corner_radius=0.1,
            stroke_width=2.4,
            stroke_color=stroke,
            fill_color=fill,
            fill_opacity=0.98,
        )
        label = Text(text, font=font, weight="BOLD", font_size=size, color=WHITE).move_to(box)
        return VGroup(box, label)

    def note(self, text, color=GREEN_LIGHT):
        return Text(text, font=FONT, weight="BOLD", font_size=25, color=color).to_edge(DOWN, buff=0.24)

    def code_panel(self, lines, width=5.35):
        labels = VGroup(
            *[Text(line, font=MONO_FONT, font_size=18, color=BLUE_LIGHT if index == 0 else WHITE) for index, line in enumerate(lines)]
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.11)
        box = RoundedRectangle(
            width=width,
            height=labels.height + 0.52,
            corner_radius=0.12,
            stroke_width=2,
            stroke_color=SLATE_LIGHT,
            fill_color="#111827",
            fill_opacity=0.98,
        )
        labels.move_to(box)
        return VGroup(box, labels)

    def tree(self, depth=2, x_gap=2.0, y_gap=1.2):
        nodes = []
        for level in range(depth + 1):
            count = 2**level
            for index in range(count):
                x = (index - (count - 1) / 2) * x_gap * (2 ** (depth - level))
                y = 1.5 - level * y_gap
                circle = Circle(radius=0.25, stroke_width=2.2, stroke_color=BLUE_LIGHT, fill_color=BLUE, fill_opacity=1)
                label = Text("" if level == 0 else str(index % 2), font=MONO_FONT, font_size=17, color=WHITE)
                nodes.append(VGroup(circle, label).move_to([x, y, 0]))
        edges = VGroup()
        offset = 0
        next_offset = 1
        for level in range(depth):
            parents = 2**level
            for index in range(parents):
                parent = nodes[offset + index]
                left = nodes[next_offset + index * 2]
                right = nodes[next_offset + index * 2 + 1]
                edges.add(Line(parent.get_center(), left.get_center(), color=SLATE_LIGHT, stroke_width=2).set_z_index(-1))
                edges.add(Line(parent.get_center(), right.get_center(), color=SLATE_LIGHT, stroke_width=2).set_z_index(-1))
            offset = next_offset
            next_offset += 2 ** (level + 1)
        return VGroup(edges, VGroup(*nodes))


class SearchEnumerationTreeVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：枚举与搜索树", "一层决定一个位置，一片叶子代表一个完整方案")
        tree = self.tree(depth=3, x_gap=0.78, y_gap=0.82).scale(0.92).shift(LEFT * 2.4 + DOWN * 0.1)
        self.play(Create(tree[0]), LaggedStart(*[FadeIn(node) for node in tree[1]], lag_ratio=0.05), run_time=1.05)
        path = [0, 1, 4, 10]
        self.play(*[tree[1][index][0].animate.set_fill(ORANGE).set_stroke(ORANGE_LIGHT, width=4) for index in path], run_time=0.58)
        leaves = VGroup(*[self.card(f"{value:03b}", width=1.15, height=0.46, fill=GREEN, stroke=GREEN_LIGHT, size=17) for value in range(8)])
        leaves.arrange_in_grid(rows=4, cols=2, buff=(0.18, 0.16)).to_edge(RIGHT, buff=0.7).shift(UP * 0.55)
        self.play(LaggedStart(*[FadeIn(item, shift=RIGHT * 0.08) for item in leaves], lag_ratio=0.07), run_time=0.75)
        panel = self.code_panel(["if (pos == n) output(path);", "choose(0); dfs(pos + 1); undo();", "choose(1); dfs(pos + 1); undo();"], width=5.0)
        panel.scale(0.75).next_to(leaves, DOWN, buff=0.25)
        self.play(FadeIn(panel), run_time=0.44)
        self.play(FadeIn(self.note("pos 是层数，path 是根到当前节点的选择")), run_time=0.38)
        self.wait(0.8)


class SearchDfsFrameworkVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：DFS 基本框架", "先走到底，再返回最近的岔路口")
        tree = self.tree(depth=2, x_gap=1.15, y_gap=1.25).shift(LEFT * 1.55 + UP * 0.1)
        self.play(Create(tree[0]), FadeIn(tree[1]), run_time=0.75)
        order = [0, 1, 3, 4, 2, 5, 6]
        stack = VGroup()
        for step, index in enumerate(order):
            self.play(tree[1][index][0].animate.set_fill(ORANGE).set_stroke(ORANGE_LIGHT), run_time=0.15)
            marker = self.card(str(index), width=0.72, height=0.42, fill=PURPLE, stroke=PURPLE_LIGHT, size=16)
            stack.add(marker)
        stack.arrange(UP, buff=0.08).to_edge(RIGHT, buff=1.05).shift(UP * 0.25)
        stack_title = Text("访问顺序", font=FONT, font_size=22, color=MUTED).next_to(stack, UP, buff=0.16)
        self.play(FadeIn(stack_title), LaggedStart(*[FadeIn(item, shift=UP * 0.08) for item in stack], lag_ratio=0.08), run_time=0.6)
        panel = self.code_panel(["if (atLeaf()) output();", "for (choice : choices) {", "  choose(); dfs(next); undo();", "}"], width=4.6)
        panel.scale(0.78).next_to(stack, DOWN, buff=0.25)
        self.play(FadeIn(panel), FadeIn(self.note("出口、本层候选、进入下一层：DFS 的三块骨架")), run_time=0.46)
        self.wait(0.8)


class SearchChooseUndoVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：选择、递归、撤销", "递归返回时，把现场恢复到进入分支之前")
        labels = ["选择", "递归", "撤销"]
        colors = [(BLUE, BLUE_LIGHT), (PURPLE, PURPLE_LIGHT), (GREEN, GREEN_LIGHT)]
        steps = VGroup(*[self.card(label, width=2.3, height=0.75, fill=fill, stroke=stroke, size=25, font=FONT) for label, (fill, stroke) in zip(labels, colors)])
        steps.arrange(RIGHT, buff=0.6).shift(UP * 0.65)
        arrows = VGroup(*[Arrow(steps[i].get_right(), steps[i + 1].get_left(), buff=0.08, color=POINTER_BLUE) for i in range(2)])
        self.play(LaggedStart(*[FadeIn(item, shift=RIGHT * 0.12) for item in steps], lag_ratio=0.18), Create(arrows), run_time=0.86)
        path_box = self.card("path = [ ]", width=3.3, fill=SLATE, stroke=SLATE_LIGHT, size=24)
        path_box.shift(DOWN * 0.35)
        self.play(FadeIn(path_box), run_time=0.3)
        chosen = self.card("path = [1]", width=3.3, fill=BLUE, stroke=BLUE_LIGHT, size=24).move_to(path_box)
        polluted = self.card("path = [1, 2]  ×", width=3.8, fill=RED, stroke=RED_LIGHT, size=23).move_to(path_box)
        restored = self.card("path = [ ]  ✓", width=3.3, fill=GREEN, stroke=GREEN_LIGHT, size=24).move_to(path_box)
        self.play(Transform(path_box, chosen), run_time=0.38)
        self.play(Transform(path_box, polluted), run_time=0.38)
        self.play(Transform(path_box, restored), run_time=0.38)
        panel = self.code_panel(["path.push_back(choice);", "dfs(next);", "path.pop_back();"], width=4.6)
        panel.scale(0.82).next_to(path_box, DOWN, buff=0.42)
        self.play(FadeIn(panel), FadeIn(self.note("改了几份状态，回来时就恢复几份")), run_time=0.46)
        self.wait(0.8)


class SearchPermutationVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：全排列", "path 保存顺序，used 保证每个数只用一次")
        candidates = VGroup(*[self.card(str(n), width=1.0, height=0.68, fill=BLUE, stroke=BLUE_LIGHT) for n in [1, 2, 3]])
        candidates.arrange(RIGHT, buff=0.25).to_edge(LEFT, buff=0.75).shift(UP * 0.7)
        slots = VGroup(*[self.card("_", width=1.0, height=0.68, fill=SLATE, stroke=SLATE_LIGHT) for _ in range(3)])
        slots.arrange(RIGHT, buff=0.25).to_edge(RIGHT, buff=0.75).shift(UP * 0.7)
        self.play(FadeIn(candidates), FadeIn(slots), run_time=0.48)
        for index in range(3):
            self.play(
                Transform(slots[index], self.card(str(index + 1), width=1.0, height=0.68, fill=GREEN, stroke=GREEN_LIGHT).move_to(slots[index])),
                candidates[index][0].animate.set_fill(SLATE).set_stroke(SLATE_LIGHT),
                candidates[index][1].animate.set_color(MUTED),
                run_time=0.28,
            )
        used = Text("used = [true, true, true]", font=MONO_FONT, font_size=23, color=YELLOW_LIGHT).shift(DOWN * 0.2)
        self.play(FadeIn(used), run_time=0.32)
        permutations = VGroup(*[Text(text, font=MONO_FONT, font_size=22, color=GREEN_LIGHT) for text in ["123", "132", "213", "231", "312", "321"]])
        permutations.arrange_in_grid(rows=2, cols=3, buff=(0.75, 0.22)).shift(DOWN * 1.15)
        self.play(LaggedStart(*[FadeIn(item) for item in permutations], lag_ratio=0.08), run_time=0.65)
        self.play(FadeIn(self.note("回退时 path 和 used 必须成对恢复；共 n! 个叶子")), run_time=0.38)
        self.wait(0.8)


class SearchCombinationVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：组合枚举", "组合不关心顺序，用 start 只向右选择")
        nums = VGroup(*[self.card(str(n), width=1.0, fill=BLUE, stroke=BLUE_LIGHT) for n in range(1, 5)])
        nums.arrange(RIGHT, buff=0.42).shift(UP * 1.0)
        self.play(LaggedStart(*[FadeIn(item) for item in nums], lag_ratio=0.1), run_time=0.55)
        self.play(nums[0][0].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), run_time=0.25)
        allowed = SurroundingRectangle(VGroup(*nums[1:]), color=YELLOW_LIGHT, buff=0.12, corner_radius=0.12)
        start_label = Text("start = 2，只看右侧候选", font=FONT, font_size=23, color=YELLOW_LIGHT).next_to(allowed, DOWN, buff=0.2)
        self.play(Create(allowed), FadeIn(start_label), run_time=0.45)
        duplicate = VGroup(
            self.card("[1, 2]  ✓", width=2.5, fill=GREEN, stroke=GREEN_LIGHT, size=22),
            self.card("[2, 1]  ×", width=2.5, fill=RED, stroke=RED_LIGHT, size=22),
        ).arrange(RIGHT, buff=0.85).shift(DOWN * 0.2)
        self.play(FadeIn(duplicate), run_time=0.42)
        combos = Text("12   13   14   23   24   34", font=MONO_FONT, font_size=25, color=GREEN_LIGHT).shift(DOWN * 1.2)
        self.play(Write(combos), run_time=0.5)
        self.play(FadeIn(self.note("路径严格递增，同一组数不会因顺序不同而重复")), run_time=0.38)
        self.wait(0.8)


class SearchSubsetVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：子集枚举", "每个元素都是一个独立的“不选 / 选”开关")
        switches = VGroup()
        for n in [1, 2, 3]:
            off = self.card(f"{n}: 不选", width=2.0, fill=SLATE, stroke=SLATE_LIGHT, size=20, font=FONT)
            on = self.card(f"{n}: 选", width=1.65, fill=GREEN, stroke=GREEN_LIGHT, size=20, font=FONT)
            switches.add(VGroup(off, on).arrange(RIGHT, buff=0.24))
        switches.arrange(DOWN, buff=0.28).to_edge(LEFT, buff=0.75).shift(DOWN * 0.05)
        self.play(LaggedStart(*[FadeIn(row, shift=RIGHT * 0.12) for row in switches], lag_ratio=0.15), run_time=0.8)
        subsets = ["{}", "{3}", "{2}", "{2,3}", "{1}", "{1,3}", "{1,2}", "{1,2,3}"]
        results = VGroup(*[self.card(value, width=1.65, height=0.48, fill=PURPLE, stroke=PURPLE_LIGHT, size=17) for value in subsets])
        results.arrange_in_grid(rows=4, cols=2, buff=(0.2, 0.16)).to_edge(RIGHT, buff=0.8).shift(UP * 0.05)
        self.play(LaggedStart(*[FadeIn(item) for item in results], lag_ratio=0.06), run_time=0.7)
        count = Text("3 层决策  →  2³ = 8 个叶子", font=MONO_FONT, font_size=24, color=YELLOW_LIGHT).to_edge(DOWN, buff=0.78)
        self.play(FadeIn(count), run_time=0.38)
        self.play(ReplacementTransform(count, self.note("空集也是答案；不选分支的 path 保持不变")), run_time=0.42)
        self.wait(0.8)


class SearchMazeDfsVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：迷宫 DFS", "坐标是状态，四个方向是候选分支")
        walls = {(0, 2), (1, 0), (1, 2), (3, 1), (3, 3), (4, 3)}
        grid = VGroup()
        for row in range(5):
            for col in range(5):
                blocked = (row, col) in walls
                square = Square(
                    side_length=0.72,
                    stroke_width=2,
                    stroke_color=SLATE_LIGHT,
                    fill_color=SLATE if blocked else "#111827",
                    fill_opacity=1,
                )
                square.move_to([(col - 2) * 0.72, (2 - row) * 0.72 - 0.05, 0])
                grid.add(square)
        self.play(LaggedStart(*[FadeIn(cell) for cell in grid], lag_ratio=0.015), run_time=0.6)
        start = Text("S", font=MONO_FONT, weight="BOLD", font_size=25, color=BLUE_LIGHT).move_to(grid[0])
        target = Text("T", font=MONO_FONT, weight="BOLD", font_size=25, color=GREEN_LIGHT).move_to(grid[24])
        self.play(FadeIn(start), FadeIn(target), run_time=0.28)
        route = [(0, 0), (0, 1), (1, 1), (2, 1), (2, 2), (2, 3), (2, 4), (3, 4), (4, 4)]
        for row, col in route:
            index = row * 5 + col
            self.play(grid[index].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT), run_time=0.09)
        dead = 2 * 5 + 0
        self.play(grid[dead].animate.set_fill(RED).set_stroke(RED_LIGHT), run_time=0.2)
        self.play(grid[dead].animate.set_fill("#111827").set_stroke(SLATE_LIGHT), run_time=0.2)
        self.play(grid[24].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT), run_time=0.25)
        self.play(FadeIn(self.note("越界、墙、已访问要先过滤；统计简单路径时回退需撤销 visited")), run_time=0.4)
        self.wait(0.8)


class SearchPruningVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：剪枝", "先证明子树不可能成功，再安全地整棵跳过")
        tree = self.tree(depth=3, x_gap=0.8, y_gap=0.82).scale(0.94).shift(LEFT * 1.8)
        self.play(Create(tree[0]), FadeIn(tree[1]), run_time=0.65)
        pruned_nodes = VGroup(*[tree[1][index] for index in [2, 5, 6, 11, 12, 13, 14]])
        cross = Cross(pruned_nodes, stroke_color=RED_LIGHT, stroke_width=5)
        rule = self.card("sum = 12 > target = 10", width=4.5, fill=RED, stroke=RED_LIGHT, size=21)
        rule.to_edge(RIGHT, buff=0.55).shift(UP * 0.65)
        self.play(FadeIn(rule), Create(cross), pruned_nodes.animate.set_opacity(0.18), run_time=0.55)
        bound = self.card("sum + remainMax < target", width=4.6, fill=YELLOW, stroke=YELLOW_LIGHT, size=21)
        bound.next_to(rule, DOWN, buff=0.35)
        self.play(FadeIn(bound), run_time=0.35)
        warning = Text("有负数时，sum > target 未必能剪！", font=FONT, font_size=22, color=RED_LIGHT).next_to(bound, DOWN, buff=0.36)
        self.play(FadeIn(warning), run_time=0.36)
        self.play(FadeIn(self.note("剪枝跳过的是整棵子树；不能证明不漏解，就不能剪")), run_time=0.4)
        self.wait(0.8)


class SearchNQueensVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：N 皇后", "按行搜索，用列与两类对角线快速排除冲突")
        board = VGroup()
        for row in range(4):
            for col in range(4):
                color = "#334155" if (row + col) % 2 else "#e2e8f0"
                cell = Square(side_length=0.92, stroke_width=0, fill_color=color, fill_opacity=1)
                cell.move_to([(col - 1.5) * 0.92 - 1.6, (1.5 - row) * 0.92 - 0.05, 0])
                board.add(cell)
        self.play(FadeIn(board), run_time=0.45)
        solution = [1, 3, 0, 2]
        queens = VGroup()
        for row, col in enumerate(solution):
            queen = Text("♛", font="Segoe UI Symbol", font_size=40, color=ORANGE)
            queen.move_to(board[row * 4 + col])
            queens.add(queen)
            self.play(FadeIn(queen, shift=DOWN * 0.1), run_time=0.22)
        bad_cell = board[2 * 4 + 3]
        self.play(bad_cell.animate.set_fill(RED).set_stroke(RED_LIGHT, width=3), run_time=0.25)
        self.play(bad_cell.animate.set_fill("#334155").set_stroke(width=0), run_time=0.22)
        marks = VGroup(
            self.card("columnUsed[col]", width=3.0, fill=BLUE, stroke=BLUE_LIGHT, size=20),
            self.card("diagDown[row-col]", width=3.0, fill=PURPLE, stroke=PURPLE_LIGHT, size=20),
            self.card("diagUp[row+col]", width=3.0, fill=GREEN, stroke=GREEN_LIGHT, size=20),
        ).arrange(DOWN, buff=0.25).to_edge(RIGHT, buff=0.7)
        self.play(LaggedStart(*[FadeIn(mark) for mark in marks], lag_ratio=0.12), run_time=0.6)
        result = Text("列序列：2  4  1  3", font=MONO_FONT, font_size=25, color=GREEN_LIGHT).next_to(marks, DOWN, buff=0.4)
        self.play(FadeIn(result), FadeIn(self.note("某行无处可放，就取下上一行皇后并恢复三组标记")), run_time=0.42)
        self.wait(0.8)


class SearchComplexityVisualization(SearchScene):
    def construct(self):
        self.intro("搜索与回溯：复杂度直觉", "分支因子 b × 决策深度 d，决定搜索树的规模")
        powers = VGroup()
        for depth, count in enumerate([1, 2, 4, 8, 16, 32]):
            bar = Rectangle(width=0.82, height=0.28 + depth * 0.43, stroke_width=0, fill_color=BLUE, fill_opacity=0.95)
            label = Text(str(count), font=MONO_FONT, font_size=18, color=WHITE).next_to(bar, UP, buff=0.08)
            powers.add(VGroup(bar, label))
        powers.arrange(RIGHT, aligned_edge=DOWN, buff=0.3).to_edge(LEFT, buff=0.75).shift(DOWN * 0.65)
        self.play(LaggedStart(*[GrowFromEdge(item[0], DOWN) for item in powers], lag_ratio=0.12), FadeIn(VGroup(*[item[1] for item in powers])), run_time=0.9)
        formula = VGroup(
            self.card("叶子上界：bᵈ", width=3.65, fill=PURPLE, stroke=PURPLE_LIGHT, size=24, font=FONT),
            self.card("总节点：1+b+…+bᵈ", width=4.35, fill=SLATE, stroke=SLATE_LIGHT, size=22, font=FONT),
            self.card("全排列：n!", width=3.65, fill=GREEN, stroke=GREEN_LIGHT, size=24, font=FONT),
        ).arrange(DOWN, buff=0.3).to_edge(RIGHT, buff=0.65).shift(UP * 0.05)
        self.play(LaggedStart(*[FadeIn(item, shift=LEFT * 0.1) for item in formula], lag_ratio=0.15), run_time=0.72)
        prune = Text("剪枝会缩小实际树，但先估最坏上界", font=FONT, font_size=23, color=YELLOW_LIGHT).next_to(formula, DOWN, buff=0.35)
        self.play(FadeIn(prune), run_time=0.36)
        self.play(FadeIn(self.note("先看数据范围，再决定搜索、剪枝或换一种算法")), run_time=0.4)
        self.wait(0.8)
