from pathlib import Path
import sys
from collections import deque

from manim import *


COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from theme import BACKGROUND, FONT, MONO_FONT, MUTED  # noqa: E402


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
YELLOW_LIGHT = "#fde68a"
GRAY = "#475569"
GRAY_LIGHT = "#94a3b8"


class BfsScene(Scene):
    pace_factor = 4.6

    def setup(self):
        self.camera.background_color = BACKGROUND

    def play(self, *animations, **kwargs):
        if "run_time" in kwargs:
            kwargs["run_time"] *= self.pace_factor
        return super().play(*animations, **kwargs)

    def wait(self, duration=1, *args, **kwargs):
        return super().wait(duration * self.pace_factor, *args, **kwargs)

    def intro(self, title, subtitle):
        title_text = Text(title, font=FONT, weight="BOLD", font_size=42, color=WHITE)
        subtitle_text = Text(subtitle, font=FONT, font_size=23, color=MUTED)
        group = VGroup(title_text, subtitle_text).arrange(DOWN, buff=0.16)
        self.play(FadeIn(title_text, shift=UP * 0.12), Write(subtitle_text), run_time=0.62)
        self.wait(0.12)
        self.play(group.animate.scale(0.67).to_edge(UP, buff=0.16), run_time=0.46)

    def card(self, text, width=1.25, height=0.62, fill=SLATE, stroke=SLATE_LIGHT, size=21, font=MONO_FONT):
        box = RoundedRectangle(
            width=width,
            height=height,
            corner_radius=0.1,
            stroke_width=2.3,
            stroke_color=stroke,
            fill_color=fill,
            fill_opacity=0.98,
        )
        label = Text(text, font=font, weight="BOLD", font_size=size, color=WHITE).move_to(box)
        return VGroup(box, label)

    def note(self, text, color=GREEN_LIGHT):
        return Text(text, font=FONT, weight="BOLD", font_size=24, color=color).to_edge(DOWN, buff=0.25)

    def queue_visual(self, values, center=ORIGIN, fills=None, strokes=None, width=1.0, height=0.66, size=21):
        fills = fills or [BLUE] * len(values)
        strokes = strokes or [BLUE_LIGHT] * len(values)
        cells = VGroup(*[
            self.card(str(value), width=width, height=height, fill=fills[i], stroke=strokes[i], size=size)
            for i, value in enumerate(values)
        ])
        cells.arrange(RIGHT, buff=0.08).move_to(center)
        border = SurroundingRectangle(cells, buff=0.12, color=SLATE_LIGHT, stroke_width=2, corner_radius=0.1)
        return VGroup(border, cells)

    def grid(self, rows, cols, walls=None, side=0.65, center=ORIGIN):
        walls = walls or set()
        cells = VGroup()
        for row in range(rows):
            for col in range(cols):
                blocked = (row, col) in walls
                cell = Square(
                    side_length=side,
                    stroke_width=1.8,
                    stroke_color=SLATE_LIGHT,
                    fill_color=SLATE if blocked else "#111827",
                    fill_opacity=1,
                )
                cell.move_to([(col - (cols - 1) / 2) * side, ((rows - 1) / 2 - row) * side, 0])
                cells.add(cell)
        cells.move_to(center)
        return cells

    def code_panel(self, lines, title="代码映射", width=6.2, highlight=None, font_size=19, buff=0.12):
        labels = VGroup(*[
            Text(
                line,
                font=MONO_FONT,
                font_size=font_size,
                color=YELLOW_LIGHT if i == highlight else (WHITE if i else BLUE_LIGHT),
            )
            for i, line in enumerate(lines)
        ]).arrange(DOWN, aligned_edge=LEFT, buff=buff)
        heading = Text(title, font=FONT, font_size=19, color=MUTED)
        content = VGroup(heading, labels).arrange(DOWN, aligned_edge=LEFT, buff=0.16)
        box = RoundedRectangle(
            width=width,
            height=content.height + 0.42,
            corner_radius=0.12,
            stroke_width=2,
            stroke_color=SLATE_LIGHT,
            fill_color="#111827",
            fill_opacity=0.98,
        )
        content.move_to(box)
        return VGroup(box, content)


class BfsQueueFifoVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：队列与 FIFO", "先进入的状态先处理，新状态从队尾加入")

        # 镜头 1：状态从右侧依次进入传送带，队首与队尾标签固定
        q = self.queue_visual(["A", "B", "C"], center=UP * 0.85)
        front = Text("front", font=MONO_FONT, font_size=22, color=ORANGE_LIGHT).next_to(q[1][0], UP, buff=0.2)
        back = Text("back", font=MONO_FONT, font_size=22, color=GREEN_LIGHT).next_to(q[1][-1], UP, buff=0.2)
        self.play(LaggedStart(*[FadeIn(cell, shift=RIGHT * 0.5) for cell in q[1]], lag_ratio=0.2), FadeIn(q[0]), run_time=0.9)
        self.play(FadeIn(front), FadeIn(back), run_time=0.3)
        self.wait(0.4)

        # 镜头 2：读取队首后再弹出，旧队首进入“当前处理”区
        current_label = self.card("当前处理", width=2.2, fill=SLATE, stroke=ORANGE_LIGHT, size=21, font=FONT)
        current_label.to_edge(LEFT, buff=1.0).shift(DOWN * 0.2)
        self.play(Indicate(q[1][0], color=ORANGE_LIGHT), run_time=0.4)
        self.play(FadeIn(current_label), run_time=0.3)
        popped = q[1][0].copy()
        self.play(popped.animate.move_to(current_label).set_opacity(0.9), q[1][0].animate.set_opacity(0.12), run_time=0.5)
        self.play(VGroup(*q[1][1:]).animate.shift(LEFT * 1.08), run_time=0.35)
        self.wait(0.4)

        # 镜头 3：新发现状态从队尾加入，原有顺序保持
        d = self.card("D", width=1.0, height=0.66, fill=GREEN, stroke=GREEN_LIGHT).next_to(q[1][-1], RIGHT, buff=0.08)
        e = self.card("E", width=1.0, height=0.66, fill=GREEN, stroke=GREEN_LIGHT).next_to(d, RIGHT, buff=0.08)
        self.play(FadeIn(d, shift=RIGHT * 0.2), run_time=0.38)
        self.play(FadeIn(e, shift=RIGHT * 0.2), run_time=0.38)
        self.play(FadeIn(self.card("顺序保持：B、C、D、E", width=3.3, fill=SLATE, stroke=GREEN_LIGHT, size=20, font=FONT)
                         .next_to(q, DOWN, buff=0.55)), run_time=0.32)
        self.wait(0.4)

        # 镜头 4：与栈的后进先出快速对比
        stack_cells = VGroup(*[
            self.card(v, width=1.0, height=0.66, fill=PURPLE, stroke=PURPLE_LIGHT) for v in ["A", "B", "C"]
        ]).arrange(UP, buff=0.06).to_edge(RIGHT, buff=2.3).shift(UP * 0.85)
        stack_border = SurroundingRectangle(stack_cells, buff=0.12, color=SLATE_LIGHT, stroke_width=2, corner_radius=0.1)
        stack_label = Text("栈 LIFO：后进先出", font=FONT, font_size=21, color=PURPLE_LIGHT).next_to(stack_border, DOWN, buff=0.16)
        queue_label = Text("队列 FIFO：先进先出", font=FONT, font_size=21, color=GREEN_LIGHT).next_to(q, DOWN, buff=1.05)
        self.play(LaggedStart(*[FadeIn(cell, shift=UP * 0.25) for cell in stack_cells], lag_ratio=0.18),
                  FadeIn(stack_border), FadeIn(stack_label), FadeIn(queue_label), run_time=0.85)
        top = stack_cells[-1].copy()
        self.play(top.animate.shift(RIGHT * 1.6).set_opacity(0.85), run_time=0.4)
        self.play(FadeIn(Text("C 最后进，最先出", font=FONT, font_size=20, color=ORANGE_LIGHT)
                         .next_to(stack_border, RIGHT, buff=0.35)), run_time=0.32)
        self.wait(0.45)

        # 镜头 5：空队列时循环结束
        self.play(FadeOut(current_label), run_time=0.2)
        for cell, name in zip(list(q[1][:]) + [d, e], ["B", "C", "D", "E"]):
            self.play(cell.animate.set_opacity(0.12), run_time=0.2)
        empty = self.card("队列为空  →  while (!q.empty()) 循环结束", width=6.6, fill=GREEN, stroke=GREEN_LIGHT, size=20, font=FONT)
        empty.move_to(q)
        self.play(FadeIn(empty), FadeOut(front), FadeOut(back), run_time=0.4)
        self.wait(0.4)

        # 代码面板：队列 BFS 主循环
        panel = self.code_panel(
            ["queue<int> q;  q.push(s);",
             "while (!q.empty()) {",
             "  int u = q.front();  q.pop();",
             "  for (int v : adj[u])",
             "    if (!vis[v]) { vis[v] = 1; q.push(v); }",
             "}"],
            title="队列 BFS 主循环", highlight=2,
        )
        panel.to_edge(DOWN, buff=0.75)
        self.play(FadeOut(empty), FadeIn(panel, shift=UP * 0.1), run_time=0.65)
        self.play(FadeIn(self.note("front 只读取队首，pop 才删除；新状态统一从队尾 push")), run_time=0.5)
        self.wait(0.7)


class BfsLevelExpansionVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：层序扩散", "距离相同的节点形成同一层，近层总会先于远层处理")

        positions = [UP * 1.25, LEFT * 2.4 + UP * 0.15, ORIGIN + UP * 0.15, RIGHT * 2.4 + UP * 0.15,
                     LEFT * 3.0 + DOWN * 1.25, LEFT * 1.3 + DOWN * 1.25, RIGHT * 1.3 + DOWN * 1.25, RIGHT * 3.0 + DOWN * 1.25]
        levels = [0, 1, 1, 1, 2, 2, 2, 2]
        nodes = VGroup()
        for index, (position, level) in enumerate(zip(positions, levels)):
            color, stroke = [(PURPLE, PURPLE_LIGHT), (BLUE, BLUE_LIGHT), (GREEN, GREEN_LIGHT)][level]
            circle = Circle(radius=0.33, fill_color=color, fill_opacity=1, stroke_color=stroke, stroke_width=2.5)
            label = Text(str(index), font=MONO_FONT, font_size=21, color=WHITE).move_to(circle)
            nodes.add(VGroup(circle, label).move_to(position))
        edges = VGroup(*[
            Line(nodes[a].get_center(), nodes[b].get_center(), color=SLATE_LIGHT, stroke_width=2).set_z_index(-1)
            for a, b in [(0, 1), (0, 2), (0, 3), (1, 4), (1, 5), (3, 6), (3, 7)]
        ])
        self.play(Create(edges), FadeIn(nodes[0]), run_time=0.45)
        self.wait(0.3)

        # 镜头 1：起点入队并标记距离 0
        queue_center = DOWN * 2.3
        q0 = self.queue_visual(["0"], center=queue_center, fills=[PURPLE], strokes=[PURPLE_LIGHT])
        dist0 = Text("dist[0] = 0", font=MONO_FONT, font_size=21, color=YELLOW_LIGHT).next_to(q0, DOWN, buff=0.18)
        self.play(FadeIn(q0), run_time=0.35)
        self.play(FadeIn(dist0), run_time=0.28)
        self.wait(0.35)

        # 镜头 2：起点出队，相邻节点进入距离 1 的蓝色环
        self.play(FadeOut(q0), FadeOut(dist0), FadeIn(VGroup(*nodes[1:4])), run_time=0.4)
        q1 = self.queue_visual(["1", "2", "3"], center=queue_center)
        self.play(FadeIn(q1), run_time=0.32)
        self.wait(0.35)

        # 镜头 3：距离 1 的节点依次出队，距离 2 的节点加入队尾
        self.play(FadeOut(q1), FadeIn(VGroup(*nodes[4:6])), run_time=0.35)
        self.wait(0.2)
        self.play(FadeIn(VGroup(*nodes[6:])), run_time=0.35)
        q2 = self.queue_visual(["2", "3", "4", "5"], center=queue_center, fills=[BLUE, BLUE, GREEN, GREEN],
                               strokes=[BLUE_LIGHT, BLUE_LIGHT, GREEN_LIGHT, GREEN_LIGHT])
        self.play(FadeIn(q2), run_time=0.3)
        self.wait(0.3)
        self.play(FadeOut(q2), run_time=0.22)
        q3 = self.queue_visual(["3", "4", "5"], center=queue_center, fills=[BLUE, GREEN, GREEN],
                               strokes=[BLUE_LIGHT, GREEN_LIGHT, GREEN_LIGHT])
        self.play(FadeIn(q3), run_time=0.28)
        self.wait(0.3)
        self.play(FadeOut(q3), run_time=0.22)
        q4 = self.queue_visual(["4", "5", "6", "7"], center=queue_center, fills=[GREEN, GREEN, GREEN, GREEN],
                               strokes=[GREEN_LIGHT, GREEN_LIGHT, GREEN_LIGHT, GREEN_LIGHT])
        self.play(FadeIn(q4), run_time=0.3)
        self.wait(0.35)

        # 镜头 4：队列被分隔线划成当前层和下一层
        x_sep = (q4[1][0].get_left()[0] + q4[1][0].get_right()[0]) / 2
        sep_line = DashedLine([x_sep, -1.85, 0], [x_sep, -2.75, 0], color=YELLOW_LIGHT, stroke_width=2, dash_length=0.08)
        cur = Text("当前层（已清空）", font=FONT, font_size=18, color=YELLOW_LIGHT).next_to(sep_line, UP, buff=0.08)
        nxt = Text("下一层", font=FONT, font_size=18, color=GREEN_LIGHT).next_to(sep_line, DOWN, buff=0.08)
        self.play(Create(sep_line), FadeIn(cur), FadeIn(nxt), run_time=0.35)
        shot4_note = self.note("处理完第 1 层后，队内只剩第 2 层的节点")
        self.play(FadeIn(shot4_note), run_time=0.42)
        self.wait(0.4)
        self.play(FadeOut(sep_line), FadeOut(cur), FadeOut(nxt), FadeOut(q4), FadeOut(shot4_note), run_time=0.3)

        # 镜头 5：各层节点数与距离表同时出现
        rows = VGroup(
            self.card("第 0 层    1 个节点", width=3.5, fill=PURPLE, stroke=PURPLE_LIGHT, size=20, font=FONT),
            self.card("第 1 层    3 个节点", width=3.5, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT),
            self.card("第 2 层    4 个节点", width=3.5, fill=GREEN, stroke=GREEN_LIGHT, size=20, font=FONT),
        ).arrange(DOWN, buff=0.18).shift(DOWN * 0.9)
        table_title = Text("各层节点数", font=FONT, font_size=26, color=WHITE).next_to(rows, UP, buff=0.25)
        self.play(FadeIn(table_title), LaggedStart(*[FadeIn(row, shift=LEFT * 0.1) for row in rows], lag_ratio=0.15), run_time=0.6)
        self.wait(0.4)

        # 代码面板：高亮 dist[v] = dist[u] + 1
        self.play(FadeOut(table_title), FadeOut(rows), FadeOut(nodes), FadeOut(edges), run_time=0.35)
        panel = self.code_panel(
            ["dist[s] = 0;  q.push(s);",
             "while (!q.empty()) {",
             "  int u = q.front();  q.pop();",
             "  for (int v : adj[u])",
             "    if (dist[v] == -1) {",
             "      dist[v] = dist[u] + 1;  // 高亮",
             "      q.push(v);",
             "    }",
             "}"],
            title="层序扩散：距离更新", highlight=5,
        )
        panel.to_edge(DOWN, buff=0.7)
        self.play(FadeIn(panel, shift=UP * 0.1), run_time=0.6)
        self.play(FadeIn(self.note("邻居入队时立刻赋 dist = dist[u] + 1，避免重复入队")), run_time=0.5)
        self.wait(0.9)


class BfsGridVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：网格 BFS", "方向数组生成邻格，边界、墙、访问状态依次过滤")

        rows = cols = 5
        walls = {(0, 2), (1, 2), (2, 0), (3, 3), (4, 1)}
        source, target = (0, 0), (4, 4)

        # 预计算 BFS 分层
        dist = {source: 0}
        dq = deque([source])
        layers = []
        while dq:
            u = dq.popleft()
            d = dist[u]
            if len(layers) <= d:
                layers.append([])
            layers[d].append(u)
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                v = (u[0] + dr, u[1] + dc)
                if v in walls or v in dist:
                    continue
                if 0 <= v[0] < rows and 0 <= v[1] < cols:
                    dist[v] = d + 1
                    dq.append(v)

        def idx(cell):
            return cell[0] * cols + cell[1]

        grid = self.grid(rows, cols, walls, side=0.7, center=LEFT * 1.65)
        self.play(FadeIn(grid), run_time=0.45)

        # 镜头 1：起点、终点和墙出现，起点入队
        s_tag = Text("S 起点", font=FONT, font_size=19, color=PURPLE_LIGHT).next_to(grid[idx(source)], UP, buff=0.14)
        t_tag = Text("T 终点", font=FONT, font_size=19, color=GREEN_LIGHT).next_to(grid[idx(target)], DOWN, buff=0.14)
        grid[idx(source)].set_fill(PURPLE).set_stroke(PURPLE_LIGHT, width=3)
        grid[idx(target)].set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3)
        self.play(FadeIn(s_tag), FadeIn(t_tag), run_time=0.35)
        queue_card = self.card("队首：(0, 0)  dist = 0", width=4.1, fill=PURPLE, stroke=PURPLE_LIGHT, size=19, font=FONT)
        queue_card.to_edge(RIGHT, buff=0.5).shift(UP * 1.1)
        self.play(FadeIn(queue_card, shift=LEFT * 0.15), run_time=0.35)
        self.wait(0.4)

        def cell_pos(cell):
            # 网格相对坐标（越界位置也可用）
            return np.array([(cell[1] - 2) * 0.7 + grid.get_center()[0], (2 - cell[0]) * 0.7 + grid.get_center()[1], 0])

        marker = SurroundingRectangle(grid[idx(source)], buff=0.03, color=YELLOW_LIGHT, stroke_width=3)
        self.play(Create(marker), run_time=0.25)

        # 镜头 2：四个方向箭头依次尝试（起点处：右侧与下侧合法，上、左越界）
        def arrow_to(frm, to, color, dash=False):
            arrow = Arrow(cell_pos(frm), cell_pos(to), buff=0.06, color=color, stroke_width=3)
            if dash:
                arrow = DashedLine(cell_pos(frm), cell_pos(to), color=color, stroke_width=3, dash_length=0.07)
            return arrow

        right_ok = arrow_to(source, (0, 1), GREEN_LIGHT)
        down_ok = arrow_to(source, (1, 0), GREEN_LIGHT)
        up_oob = arrow_to(source, (-1, 0), GRAY_LIGHT)
        left_oob = arrow_to(source, (0, -1), GRAY_LIGHT)
        up_tag = Text("上 → 越界", font=FONT, font_size=16, color=GRAY_LIGHT).next_to(grid[idx(source)], UP, buff=0.42)
        left_tag = Text("左 → 越界", font=FONT, font_size=16, color=GRAY_LIGHT).next_to(grid[idx(source)], LEFT, buff=0.42)
        right_tag = Text("右 → 合法，入队", font=FONT, font_size=16, color=GREEN_LIGHT).next_to(grid[idx((0, 1))], RIGHT, buff=0.42)
        down_tag = Text("下 → 合法，入队", font=FONT, font_size=16, color=GREEN_LIGHT).next_to(grid[idx((1, 0))], DOWN, buff=0.42)
        self.play(Create(right_ok), FadeIn(right_tag), run_time=0.3)
        self.play(Create(down_ok), FadeIn(down_tag), run_time=0.3)
        self.play(Create(up_oob), FadeIn(up_tag), Create(left_oob), FadeIn(left_tag), run_time=0.35)
        self.wait(0.35)
        self.play(grid[idx((0, 1))].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT),
                  grid[idx((1, 0))].animate.set_fill(BLUE).set_stroke(BLUE_LIGHT), run_time=0.3)
        self.play(FadeOut(right_ok), FadeOut(down_ok), FadeOut(up_oob), FadeOut(left_oob),
                  FadeOut(right_tag), FadeOut(down_tag), FadeOut(up_tag), FadeOut(left_tag),
                  FadeOut(queue_card), run_time=0.28)

        # 镜头 3：越界、墙、已访问分别被拒绝（以 (1,1) 为例）
        probe = (1, 1)
        self.play(marker.animate.move_to(grid[idx(probe)]), run_time=0.3)
        ar_up = arrow_to(probe, (0, 1), GRAY_LIGHT)
        ar_left = arrow_to(probe, (1, 0), GRAY_LIGHT)
        ar_right = arrow_to(probe, (1, 2), ORANGE_LIGHT)
        ar_down = arrow_to(probe, (2, 1), GREEN_LIGHT)
        tag_up = Text("上 → 已访问，拒绝", font=FONT, font_size=16, color=GRAY_LIGHT).next_to(grid[idx((0, 1))], UP, buff=0.3)
        tag_left = Text("左 → 已访问，拒绝", font=FONT, font_size=16, color=GRAY_LIGHT).next_to(grid[idx((1, 0))], LEFT, buff=0.3)
        tag_right = Text("右 → 障碍，拒绝", font=FONT, font_size=16, color=ORANGE_LIGHT).next_to(grid[idx((1, 2))], RIGHT, buff=0.3)
        tag_down = Text("下 → 合法，入队", font=FONT, font_size=16, color=GREEN_LIGHT).next_to(grid[idx((2, 1))], DOWN, buff=0.3)
        self.play(Create(ar_up), FadeIn(tag_up), run_time=0.28)
        self.play(Create(ar_left), FadeIn(tag_left), run_time=0.28)
        self.play(Create(ar_right), FadeIn(tag_right), run_time=0.28)
        self.play(Create(ar_down), FadeIn(tag_down), run_time=0.28)
        self.play(grid[idx((2, 1))].animate.set_fill("#0369a1").set_stroke(BLUE_LIGHT), run_time=0.28)
        self.play(FadeOut(ar_up), FadeOut(ar_left), FadeOut(ar_right), FadeOut(ar_down),
                  FadeOut(tag_up), FadeOut(tag_left), FadeOut(tag_right), FadeOut(tag_down), run_time=0.25)
        self.wait(0.35)

        # 镜头 4：距离随波纹逐层写入，终点首次出现
        layer_colors = [BLUE, "#1d4ed8", "#0369a1", "#0e7490", "#0f766e", GREEN, "#047857", "#166534"]
        numbers = VGroup()
        for layer_index, layer in enumerate(layers[1:], start=1):
            color = layer_colors[layer_index - 1]
            cells_anim = [grid[idx(cell)].animate.set_fill(color).set_stroke(BLUE_LIGHT) for cell in layer]
            num_texts = []
            for cell in layer:
                t = Text(str(dist[cell]), font=MONO_FONT, font_size=16, color=WHITE)
                t.move_to(grid[idx(cell)])
                num_texts.append(t)
            numbers.add(*num_texts)
            self.play(*cells_anim, run_time=0.22)
            self.play(*[FadeIn(t) for t in num_texts], run_time=0.22)
            if layer_index in (2, 4):
                self.wait(0.15)
        grid[idx(target)].set_fill(GREEN).set_stroke(GREEN_LIGHT, width=4)
        dist_card = self.card("dist[终点] = 8", width=3.4, fill=GREEN, stroke=GREEN_LIGHT, size=20, font=MONO_FONT)
        dist_card.next_to(grid, DOWN, buff=0.35)
        self.play(FadeIn(dist_card, shift=UP * 0.12), run_time=0.35)
        self.wait(0.4)

        # 镜头 5：重复入队反例变红，提示“入队即标记”
        dup_cell = (2, 2)
        self.play(marker.animate.move_to(grid[idx((3, 2))]), run_time=0.3)
        dup_arrow = arrow_to((3, 2), dup_cell, RED_LIGHT)
        dup_tag = Text("上 → 已访问：不入队", font=FONT, font_size=16, color=RED_LIGHT).next_to(grid[idx(dup_cell)], RIGHT, buff=0.3)
        self.play(Create(dup_arrow), FadeIn(dup_tag), run_time=0.32)
        self.play(grid[idx(dup_cell)].animate.set_stroke(RED_LIGHT, width=5), run_time=0.3)
        bad_queue = self.queue_visual(["…", "12", "12", "…"], center=RIGHT * 2.4 + DOWN * 1.6,
                                      fills=[GRAY, RED, RED, GRAY], strokes=[GRAY_LIGHT, RED_LIGHT, RED_LIGHT, GRAY_LIGHT], size=18)
        self.play(FadeIn(bad_queue, shift=LEFT * 0.15), run_time=0.35)
        shot5_note = self.note("若入队时不标记，同一格会被两个方向重复加入（变红）")
        self.play(FadeIn(shot5_note), run_time=0.4)
        self.wait(0.4)
        self.play(FadeOut(bad_queue), FadeOut(dup_arrow), FadeOut(dup_tag), FadeOut(shot5_note), run_time=0.25)

        # 检查顺序卡 + 代码面板
        checks = VGroup(
            self.card("① 边界", width=2.1, fill=SLATE, stroke=GRAY_LIGHT, font=FONT),
            self.card("② 障碍", width=2.1, fill=SLATE, stroke=ORANGE_LIGHT, font=FONT),
            self.card("③ 已访问", width=2.1, fill=SLATE, stroke=RED_LIGHT, font=FONT),
        ).arrange(DOWN, buff=0.22).to_edge(RIGHT, buff=0.85).shift(DOWN * 0.35)
        self.play(LaggedStart(*[FadeIn(item) for item in checks], lag_ratio=0.14), run_time=0.5)
        self.wait(0.35)
        self.play(FadeOut(checks), FadeOut(dist_card), FadeOut(marker), FadeOut(numbers),
                  FadeOut(s_tag), FadeOut(t_tag), FadeOut(grid), run_time=0.3)
        panel = self.code_panel(
            ["int dx[4]={-1,1,0,0}, dy[4]={0,0,-1,1};",
             "queue<pair<int,int>> q;",
             "vis[sx][sy]=1; dist[sx][sy]=0; q.push({sx,sy});",
             "while (!q.empty()) {",
             "  auto [x,y]=q.front(); q.pop();",
             "  for (int k=0;k<4;k++) {",
             "    int nx=x+dx[k], ny=y+dy[k];",
             "    if (nx<0||nx>=n||ny<0||ny>=m) continue;",
             "    if (vis[nx][ny]) continue;   // 入队即标记",
             "    vis[nx][ny]=1;",
             "    dist[nx][ny]=dist[x][y]+1; q.push({nx,ny});",
             "  }",
             "}"],
            title="网格 BFS：方向数组 + vis + dist", highlight=8, font_size=16, buff=0.09, width=6.6,
        )
        panel.to_edge(DOWN, buff=0.7)
        self.play(FadeIn(panel, shift=UP * 0.1), run_time=0.6)
        self.play(FadeIn(self.note("先判边界再访问数组；dist = -1 可以同时表示未访问")), run_time=0.5)
        self.wait(0.7)


class BfsShortestProofVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：最短步数为什么成立", "队列按非递减距离处理节点，第一次到达已经是最短")

        # 镜头 1：两条长度不同的路线同时指向终点
        def node(text, pos, color=WHITE, stroke=BLUE_LIGHT, fill=BLUE):
            circle = Circle(radius=0.34, fill_color=fill, fill_opacity=1, stroke_color=stroke, stroke_width=2.5)
            label = Text(text, font=MONO_FONT, font_size=21, color=color).move_to(circle)
            group = VGroup(circle, label).move_to(pos)
            return group

        s_node = node("S", LEFT * 3.4 + UP * 0.5, fill=PURPLE, stroke=PURPLE_LIGHT)
        a_node = node("a", LEFT * 1.3 + UP * 2.0)
        t_node = node("T", RIGHT * 3.2 + UP * 0.3, fill=GREEN, stroke=GREEN_LIGHT)
        b_node = node("b", LEFT * 1.0 + DOWN * 1.6, fill=ORANGE, stroke=ORANGE_LIGHT)
        c_node = node("c", RIGHT * 0.4 + DOWN * 2.2, fill=ORANGE, stroke=ORANGE_LIGHT)
        d_node = node("d", RIGHT * 2.1 + DOWN * 1.3, fill=ORANGE, stroke=ORANGE_LIGHT)
        self.play(FadeIn(s_node), FadeIn(t_node), run_time=0.4)
        short_edges = VGroup(
            Line(s_node.get_center(), a_node.get_center(), color=GREEN_LIGHT, stroke_width=3),
            Line(a_node.get_center(), t_node.get_center(), color=GREEN_LIGHT, stroke_width=3),
        )
        route1 = Text("路线①  2 步", font=FONT, font_size=19, color=GREEN_LIGHT).next_to(short_edges[1], UP, buff=0.14)
        self.play(Create(short_edges[0]), FadeIn(a_node), run_time=0.35)
        self.play(Create(short_edges[1]), FadeIn(route1), run_time=0.35)
        long_edges = VGroup(
            Line(s_node.get_center(), b_node.get_center(), color=SLATE_LIGHT, stroke_width=2.5),
            Line(b_node.get_center(), c_node.get_center(), color=SLATE_LIGHT, stroke_width=2.5),
            Line(c_node.get_center(), d_node.get_center(), color=SLATE_LIGHT, stroke_width=2.5),
            Line(d_node.get_center(), t_node.get_center(), color=SLATE_LIGHT, stroke_width=2.5),
        )
        route2 = Text("路线②  4 步", font=FONT, font_size=19, color=MUTED).next_to(long_edges[2], DOWN, buff=0.14)
        self.play(Create(long_edges[0]), FadeIn(b_node), run_time=0.3)
        self.play(Create(long_edges[1]), FadeIn(c_node), run_time=0.3)
        self.play(Create(long_edges[2]), FadeIn(d_node), run_time=0.3)
        self.play(Create(long_edges[3]), FadeIn(route2), run_time=0.3)
        self.wait(0.4)

        # 镜头 2：BFS 波纹按 0、1、2 层推进，短路线先触达终点
        rings = VGroup()
        ring_labels = VGroup()
        for distance, radius in enumerate([0.5, 1.15, 1.8, 2.45, 3.1]):
            ring = Circle(radius=radius, stroke_color=[PURPLE_LIGHT, BLUE_LIGHT, GREEN_LIGHT, ORANGE_LIGHT, GRAY_LIGHT][distance],
                          stroke_width=3.5).move_to(s_node)
            rings.add(ring)
            ring_labels.add(Text(f"第 {distance} 层", font=MONO_FONT, font_size=17, color=WHITE)
                            .next_to(ring, RIGHT, buff=0.25))
        self.play(Create(rings[0]), FadeIn(ring_labels[0]), run_time=0.3)
        short_dot = Dot(radius=0.13, color=GREEN_LIGHT).move_to(s_node)
        long_dot = Dot(radius=0.13, color=ORANGE_LIGHT).move_to(s_node)
        self.play(FadeIn(short_dot), FadeIn(long_dot), run_time=0.25)
        self.play(Create(rings[1]), FadeIn(ring_labels[1]),
                  short_dot.animate.move_to(a_node), long_dot.animate.move_to(b_node), run_time=0.4)
        self.play(Create(rings[2]), FadeIn(ring_labels[2]),
                  short_dot.animate.move_to(t_node), long_dot.animate.move_to(c_node), run_time=0.42)
        self.wait(0.2)

        # 镜头 3：终点距离锁定，后到长路线看到已访问后被丢弃
        lock = SurroundingRectangle(t_node, buff=0.14, color=YELLOW_LIGHT, stroke_width=3, corner_radius=0.3)
        lock_card = self.card("dist[T] = 2  已锁定", width=3.6, fill=GREEN, stroke=YELLOW_LIGHT, size=19, font=MONO_FONT)
        lock_card.next_to(t_node, DOWN, buff=0.75)
        self.play(Create(lock), FadeIn(lock_card), run_time=0.4)
        self.wait(0.3)
        self.play(Create(rings[3]), FadeIn(ring_labels[3]), long_dot.animate.move_to(d_node), run_time=0.35)
        self.play(Create(rings[4]), FadeIn(ring_labels[4]), long_dot.animate.move_to(t_node), run_time=0.38)
        self.play(t_node[0].animate.set_stroke(RED_LIGHT, width=5), run_time=0.28)
        discard = self.card("已访问 → 后到的路线被丢弃", width=4.4, fill=RED, stroke=RED_LIGHT, size=19, font=FONT)
        discard.next_to(lock_card, DOWN, buff=0.3)
        self.play(FadeIn(discard), run_time=0.35)
        self.wait(0.4)

        # 镜头 4：加权边出现警告，层数不再等于总代价
        self.play(FadeOut(rings), FadeOut(ring_labels), FadeOut(short_dot), FadeOut(long_dot),
                  FadeOut(route1), FadeOut(route2), FadeOut(lock), FadeOut(lock_card), FadeOut(discard), run_time=0.35)
        w_edges = VGroup(
            Line(s_node.get_center(), a_node.get_center(), color=ORANGE_LIGHT, stroke_width=3),
            Line(a_node.get_center(), t_node.get_center(), color=ORANGE_LIGHT, stroke_width=3),
        )
        w1 = Text("2", font=MONO_FONT, font_size=19, color=YELLOW_LIGHT).move_to((s_node.get_center() + a_node.get_center()) / 2 + LEFT * 0.3)
        w2 = Text("5", font=MONO_FONT, font_size=19, color=YELLOW_LIGHT).move_to((a_node.get_center() + t_node.get_center()) / 2 + RIGHT * 0.35)
        self.play(Create(w_edges), FadeIn(w1), FadeIn(w2), run_time=0.45)
        warn = self.note("边权不同：第 2 层的 T 总代价是 2 + 5 = 7，层数 ≠ 总代价", color=RED_LIGHT)
        self.play(FadeIn(warn), run_time=0.45)
        self.wait(0.4)

        # 镜头 5：结论卡：“无权边 + FIFO + 入队标记”
        self.play(FadeOut(w_edges), FadeOut(w1), FadeOut(w2), FadeOut(warn), FadeOut(s_node), FadeOut(a_node),
                  FadeOut(t_node), FadeOut(b_node), FadeOut(c_node), FadeOut(d_node), FadeOut(short_edges), FadeOut(long_edges), run_time=0.4)
        conclusion = VGroup(
            self.card("无权边", width=2.8, fill=GREEN, stroke=GREEN_LIGHT, size=23, font=FONT),
            self.card("FIFO 队列", width=2.8, fill=BLUE, stroke=BLUE_LIGHT, size=23, font=FONT),
            self.card("入队即标记", width=2.8, fill=PURPLE, stroke=PURPLE_LIGHT, size=23, font=FONT),
        ).arrange(RIGHT, buff=0.3)
        title_c = Text("第一次到达就是最短距离，成立条件：", font=FONT, font_size=25, color=WHITE).next_to(conclusion, UP, buff=0.4)
        self.play(FadeIn(title_c), LaggedStart(*[FadeIn(item, shift=UP * 0.1) for item in conclusion], lag_ratio=0.15), run_time=0.65)
        self.wait(1.0)


class BfsPathRestoreVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：路径还原", "第一次发现节点时记录前驱，从终点逆推后再反转")

        # 镜头 1：每个新格入队时画箭头指回发现它的格子（建立前驱）
        nodes = VGroup(*[self.card(str(n), width=0.85, height=0.6, fill=BLUE, stroke=BLUE_LIGHT) for n in [1, 2, 5, 7, 9]])
        nodes.arrange(RIGHT, buff=0.72).shift(UP * 0.55)
        self.play(LaggedStart(*[FadeIn(node) for node in nodes], lag_ratio=0.12), run_time=0.55)
        pre_texts = []
        for i in range(4):
            arrow = Arrow(nodes[i].get_right(), nodes[i + 1].get_left(), buff=0.08, color=GREEN_LIGHT)
            pre_label = Text(f"pre[{nodes[i + 1][1].text}] = {nodes[i][1].text}", font=MONO_FONT, font_size=19, color=YELLOW_LIGHT)
            pre_label.next_to(arrow, UP, buff=0.1)
            pre_texts.append(pre_label)
            self.play(Create(arrow), run_time=0.28)
            self.play(FadeIn(pre_label), run_time=0.22)
        self.wait(0.4)

        # 镜头 2：BFS 到达终点，距离锁定
        nodes[-1][0].set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3.5)
        dist_card = self.card("dist[9] = 4  到达终点", width=3.9, fill=GREEN, stroke=YELLOW_LIGHT, size=19, font=MONO_FONT)
        dist_card.next_to(nodes[-1], UP, buff=0.3)
        self.play(FadeIn(dist_card), run_time=0.38)
        self.wait(0.35)

        # 镜头 3：从终点沿前驱箭头逐格回到起点，路径暂时反向
        self.play(FadeOut(dist_card), run_time=0.2)
        chain = Text("", font=MONO_FONT, font_size=21, color=YELLOW_LIGHT).shift(DOWN * 0.45)
        self.play(FadeIn(chain), run_time=0.2)
        values = ["9", "7", "5", "2", "1"]
        current = Text("", font=MONO_FONT, font_size=21, color=YELLOW_LIGHT)
        for index, value in enumerate(values):
            self.play(nodes[len(values) - 1 - index][0].animate.set_stroke(YELLOW_LIGHT, width=4), run_time=0.2)
            if index > 0:
                self.play(Transform(current, Text(" ← ".join(values[:index + 1]), font=MONO_FONT, font_size=21, color=YELLOW_LIGHT)
                                    .shift(DOWN * 0.45)), run_time=0.25)
            else:
                current = Text("9", font=MONO_FONT, font_size=21, color=YELLOW_LIGHT).shift(DOWN * 0.45)
                self.play(FadeIn(current), run_time=0.2)
        self.wait(0.4)

        # 镜头 4：路径数组反转，按起点到终点高亮
        reverse_card = self.card("9 ← 7 ← 5 ← 2 ← 1", width=5.5, fill=PURPLE, stroke=PURPLE_LIGHT, size=22)
        reverse_card.shift(DOWN * 1.25)
        forward_card = self.card("1 → 2 → 5 → 7 → 9", width=5.5, fill=GREEN, stroke=GREEN_LIGHT, size=22)
        forward_card.move_to(reverse_card)
        self.play(Transform(current, reverse_card[1]), FadeIn(reverse_card[0]), run_time=0.4)
        self.play(Transform(reverse_card, forward_card), run_time=0.42)
        self.play(FadeIn(self.note("前驱链天然是反向的；reverse 后才得到起点到终点的路径")), run_time=0.45)
        self.wait(0.55)

        # 镜头 5：不可达终点没有前驱，单独判定
        self.play(FadeOut(nodes), FadeOut(reverse_card), FadeOut(forward_card), FadeOut(current),
                  FadeOut(VGroup(*pre_texts)), run_time=0.35)
        z_card = self.card("Z（不可达）", width=2.9, fill=GRAY, stroke=GRAY_LIGHT, size=20, font=FONT).shift(UP * 0.5)
        no_pre = Text("没有箭头指回它 → pre[Z] 无前驱", font=FONT, font_size=22, color=MUTED).next_to(z_card, DOWN, buff=0.35)
        judge = self.card("if (dist[Z] == INF)  判定不可达", width=5.6, fill=RED, stroke=RED_LIGHT, size=20, font=MONO_FONT)
        judge.next_to(no_pre, DOWN, buff=0.35)
        self.play(FadeIn(z_card), run_time=0.35)
        self.play(FadeIn(no_pre), run_time=0.32)
        self.play(FadeIn(judge), run_time=0.35)
        self.wait(0.35)
        self.play(FadeOut(z_card), FadeOut(no_pre), FadeOut(judge), run_time=0.25)

        # 代码面板：pre 回溯
        panel = self.code_panel(
            ["// 第一次发现 v 时记录前驱",
             "pre[v] = u;  vis[v] = 1;  q.push(v);",
             "",
             "// 从终点回溯到起点",
             "vector<int> path;",
             "for (int v = T; v != S; v = pre[v])",
             "  path.push_back(v);",
             "path.push_back(S);",
             "reverse(path.begin(), path.end());"],
            title="路径还原：pre 数组 + 回溯反转", highlight=6,
        )
        panel.to_edge(DOWN, buff=0.7)
        self.play(FadeIn(panel, shift=UP * 0.1), run_time=0.6)
        self.wait(1.0)


class BfsMultiSourceVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：多源 BFS", "所有源点以距离 0 同时入队，多圈波纹一起扩散")

        rows, cols = 5, 7
        sources = [(0, 1), (2, 5), (4, 2)]
        source_colors = [PURPLE, ORANGE, GREEN]
        source_lights = [PURPLE_LIGHT, ORANGE_LIGHT, GREEN_LIGHT]
        source_names = ["A", "B", "C"]

        # 预计算：每个格子的最近源与距离
        owner, mdist = {}, {}
        for r in range(rows):
            for c in range(cols):
                best = sorted((abs(r - sr) + abs(c - sc), i) for i, (sr, sc) in enumerate(sources))[0]
                mdist[(r, c)], owner[(r, c)] = best

        def idx(cell):
            return cell[0] * cols + cell[1]

        grid = self.grid(rows, cols, side=0.55, center=LEFT * 2.6)
        self.play(FadeIn(grid), run_time=0.42)

        # 镜头 1：多个火源同时标记距离 0，并依次进入同一队列
        self.play(*[grid[idx(s)].animate.set_fill(source_colors[i]).set_stroke(source_lights[i], width=3)
                    for i, s in enumerate(sources)], run_time=0.35)
        src_tags = VGroup(*[
            Text(source_names[i], font=MONO_FONT, font_size=19, color=source_lights[i]).next_to(grid[idx(s)], UP, buff=0.1)
            for i, s in enumerate(sources)
        ])
        self.play(FadeIn(src_tags), run_time=0.3)
        q_init = self.queue_visual(source_names, center=DOWN * 2.3, fills=source_colors, strokes=source_lights, width=0.9, size=20)
        init_note = Text("所有源点 dist = 0，同一队列", font=FONT, font_size=20, color=YELLOW_LIGHT).next_to(q_init, DOWN, buff=0.16)
        self.play(LaggedStart(*[FadeIn(cell, shift=RIGHT * 0.2) for cell in q_init[1]], lag_ratio=0.22), FadeIn(q_init[0]), run_time=0.65)
        self.play(FadeIn(init_note), run_time=0.3)
        self.wait(0.4)

        # 镜头 2：不同颜色波纹同步扩张，先到者锁定格子
        self.play(FadeOut(q_init), FadeOut(init_note), run_time=0.25)
        for distance in range(1, 4):
            cells = [(r, c) for r in range(rows) for c in range(cols) if mdist[(r, c)] == distance]
            anims = []
            for cell in cells:
                fill = source_colors[owner[cell]]
                anims.append(grid[idx(cell)].animate.set_fill(fill).set_stroke(source_lights[owner[cell]]))
            self.play(*anims, run_time=0.4)
            self.play(FadeIn(Text(f"第 {distance} 层", font=MONO_FONT, font_size=17, color=MUTED)
                             .next_to(grid, RIGHT, buff=0.3).shift(UP * (1.4 - distance * 0.7))), run_time=0.2)
            self.wait(0.2)
        lock_note = self.note("每个格子第一次到达的距离，就是它到最近源的距离")
        self.play(FadeIn(lock_note), run_time=0.4)
        self.wait(0.35)

        # 镜头 3：两股波纹相遇，已访问规则阻止重复处理
        tie_cell = (0, 4)
        self.play(FadeOut(lock_note), run_time=0.2)
        meet_arrow = Arrow(grid[idx((0, 5))].get_center(), grid[idx(tie_cell)].get_center(),
                           buff=0.06, color=ORANGE_LIGHT, stroke_width=3)
        meet_tag = Text("B 的波纹到达 → 已被 A 锁定，拒绝", font=FONT, font_size=17, color=RED_LIGHT)
        meet_tag.next_to(grid[idx(tie_cell)], RIGHT, buff=0.32)
        self.play(Create(meet_arrow), run_time=0.3)
        self.play(grid[idx(tie_cell)].animate.set_stroke(RED_LIGHT, width=5), FadeIn(meet_tag), run_time=0.32)
        self.play(grid[idx(tie_cell)].animate.set_stroke(PURPLE_LIGHT, width=3), run_time=0.25)
        meet_note = self.note("已访问规则让两股波纹在交界处自动停住，不重复处理")
        self.play(FadeIn(meet_note), run_time=0.4)
        self.wait(0.35)
        self.play(FadeOut(meet_arrow), FadeOut(meet_tag), FadeOut(meet_note), run_time=0.2)

        # 镜头 4：与“每个源分别 BFS”并排，重复工作变灰
        overlap_cells = [(r, c) for r in range(rows) for c in range(cols)
                         if sum(1 for (sr, sc) in sources if abs(r - sr) + abs(c - sc) <= 3) >= 2]
        separate = VGroup(
            self.card("源 A 独立 BFS：13 格", width=3.0, fill=PURPLE, stroke=PURPLE_LIGHT, size=19, font=FONT),
            self.card("源 B 独立 BFS：19 格", width=3.0, fill=ORANGE, stroke=ORANGE_LIGHT, size=19, font=FONT),
            self.card("源 C 独立 BFS：15 格", width=3.0, fill=GREEN, stroke=GREEN_LIGHT, size=19, font=FONT),
            self.card("合计 47 次访问（重叠 11 格变灰）", width=4.0, fill=GRAY, stroke=GRAY_LIGHT, size=18, font=FONT),
        ).arrange(DOWN, buff=0.2).to_edge(RIGHT, buff=0.55).shift(UP * 0.55)
        self.play(LaggedStart(*[FadeIn(card, shift=LEFT * 0.12) for card in separate], lag_ratio=0.16), run_time=0.75)
        self.play(*[grid[idx(c)].animate.set_fill(GRAY).set_stroke(GRAY_LIGHT) for c in overlap_cells], run_time=0.4)
        compare_note = self.note("分别 BFS 会重复访问交界处；多源 BFS 每个格子只处理一次")
        self.play(FadeIn(compare_note), run_time=0.42)
        self.wait(0.35)
        self.play(FadeOut(separate), FadeOut(compare_note), run_time=0.25)

        # 镜头 5：最远感染时间 / 最近源距离表
        table_rows = VGroup(
            self.card("格 (0, 0) → 最近源 A · 距离 1", width=4.6, height=0.5, fill=SLATE, stroke=BLUE_LIGHT, size=17, font=FONT),
            self.card("格 (0, 6) → 最近源 B · 距离 3", width=4.6, height=0.5, fill=SLATE, stroke=ORANGE_LIGHT, size=17, font=FONT),
            self.card("格 (4, 0) → 最近源 C · 距离 2", width=4.6, height=0.5, fill=SLATE, stroke=GREEN_LIGHT, size=17, font=FONT),
            self.card("格 (4, 6) → 最近源 B · 距离 3", width=4.6, height=0.5, fill=SLATE, stroke=ORANGE_LIGHT, size=17, font=FONT),
        ).arrange(DOWN, buff=0.12)
        table_title = Text("最近源距离表", font=FONT, font_size=22, color=WHITE).next_to(table_rows, UP, buff=0.2)
        max_card = self.card("最远感染时间 = 3", width=3.2, height=0.5, fill=GREEN, stroke=GREEN_LIGHT, size=18, font=MONO_FONT)
        max_card.next_to(table_rows, DOWN, buff=0.22)
        table = VGroup(table_title, table_rows, max_card).to_edge(RIGHT, buff=0.6).shift(DOWN * 0.4)
        self.play(FadeIn(table), run_time=0.55)
        self.wait(0.35)
        self.play(FadeOut(table), FadeOut(grid), FadeOut(src_tags), run_time=0.25)

        # 代码面板：多源初始化
        panel = self.code_panel(
            ["queue<pair<int,int>> q;",
             "memset(dist, -1, sizeof(dist));",
             "for (auto &s : sources) {  // 初始化：全部源点",
             "  dist[s] = 0;  q.push(s);  // 同进第 0 层",
             "}",
             "while (!q.empty()) {  // 主循环与单源相同",
             "  auto [x, y] = q.front(); q.pop();",
             "  for (int k = 0; k < 4; k++) { ... }",
             "}"],
            title="多源 BFS：初始化不同，主循环相同", highlight=3,
        )
        panel.to_edge(DOWN, buff=0.7)
        self.play(FadeIn(panel, shift=UP * 0.1), run_time=0.6)
        self.wait(0.7)


class BfsKnightVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：骑士移动", "BFS 不限定四方向，合法操作就是图上的边")

        board = self.grid(7, 7, side=0.53, center=LEFT * 1.5)
        moves = [(-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1)]
        knight = (3, 3)
        target = (6, 6)

        def idx(cell):
            return cell[0] * 7 + cell[1]

        # 镜头 1：棋盘与骑士起点出现
        self.play(FadeIn(board), run_time=0.42)
        k_tag = Text("K", font=MONO_FONT, font_size=24, color=PURPLE_LIGHT).move_to(board[idx(knight)])
        self.play(FadeIn(k_tag), board[idx(knight)].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT, width=3), run_time=0.35)
        self.wait(0.35)

        # 镜头 2：八个 L 形箭头从当前格展开，坐标增量同步显示
        delta_texts = {mv: Text(f"({mv[0]}, {mv[1]})", font=MONO_FONT, font_size=14, color=GREEN_LIGHT) for mv in moves}
        arrows = VGroup()
        for mv in moves:
            to = (knight[0] + mv[0], knight[1] + mv[1])
            arrow = Arrow(board[idx(knight)].get_center(), board[idx(to)].get_center(), buff=0.06, color=GREEN_LIGHT, stroke_width=2.5)
            arrows.add(arrow)
            delta_texts[mv].next_to(board[idx(to)], DOWN, buff=0.04)
        self.play(LaggedStart(*[Create(a) for a in arrows], lag_ratio=0.1), run_time=0.9)
        self.play(LaggedStart(*[FadeIn(delta_texts[mv]) for mv in moves], lag_ratio=0.08),
                  *[board[idx((knight[0] + mv[0], knight[1] + mv[1]))].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3)
                    for mv in moves], run_time=0.5)
        offset_card = self.card("坐标增量 (±2, ±1) 与 (±1, ±2)", width=3.7, fill=SLATE, stroke=BLUE_LIGHT, size=18, font=FONT)
        offset_card.to_edge(RIGHT, buff=0.7).shift(UP * 1.2)
        self.play(FadeIn(offset_card), run_time=0.32)
        self.wait(0.35)

        # 镜头 3：越界目标灰化，合法位置入队
        self.play(FadeOut(arrows), FadeOut(VGroup(*delta_texts.values())), FadeOut(offset_card), run_time=0.25)
        edge_pos = (0, 3)
        self.play(k_tag.animate.move_to(board[idx(edge_pos)]),
                  board[idx(knight)].animate.set_fill("#111827").set_stroke(SLATE_LIGHT, width=1.8),
                  board[idx(edge_pos)].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT, width=3), run_time=0.4)
        oob_ghosts = VGroup()
        valid_arrows = VGroup()
        for mv in moves:
            to = (edge_pos[0] + mv[0], edge_pos[1] + mv[1])
            if 0 <= to[0] < 7 and 0 <= to[1] < 7:
                arrow = Arrow(board[idx(edge_pos)].get_center(), board[idx(to)].get_center(),
                              buff=0.06, color=GREEN_LIGHT, stroke_width=2.5)
                valid_arrows.add(arrow)
                self.play(Create(arrow), run_time=0.16)
                self.play(board[idx(to)].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3), run_time=0.16)
            else:
                ghost = Square(side_length=0.53, stroke_width=1.8, stroke_color=GRAY_LIGHT,
                               fill_color=GRAY, fill_opacity=0.7)
                ghost.move_to([(to[1] - 3) * 0.53 + board.get_center()[0], (3 - to[0]) * 0.53 + board.get_center()[1], 0])
                ghost_x = Text("✕", font=MONO_FONT, font_size=18, color=WHITE).move_to(ghost)
                oob_ghosts.add(VGroup(ghost, ghost_x))
                arrow = DashedLine(board[idx(edge_pos)].get_center(), ghost.get_center(), color=GRAY_LIGHT,
                                   stroke_width=2.5, dash_length=0.06)
                self.play(Create(arrow), FadeIn(ghost), FadeIn(ghost_x), run_time=0.16)
        oob_label = Text("越界位置 → 灰化，不生成邻居", font=FONT, font_size=19, color=GRAY_LIGHT).to_edge(RIGHT, buff=0.6).shift(DOWN * 0.2)
        self.play(FadeIn(oob_label), run_time=0.3)
        bound_note = self.note("先检查 0 ≤ x < 7、0 ≤ y < 7；合法位置才入队")
        self.play(FadeIn(bound_note), run_time=0.4)
        self.wait(0.35)
        self.play(FadeOut(valid_arrows), FadeOut(oob_ghosts), FadeOut(oob_label), FadeOut(bound_note), run_time=0.25)

        # 镜头 4：距离层继续扩散，终点首次到达
        self.play(k_tag.animate.move_to(board[idx(knight)]),
                  board[idx(edge_pos)].animate.set_fill("#111827").set_stroke(SLATE_LIGHT, width=1.8),
                  board[idx(knight)].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT, width=3), run_time=0.4)
        dist = {knight: 0}
        dq = deque([knight])
        layers = []
        while dq:
            u = dq.popleft()
            d = dist[u]
            if len(layers) <= d:
                layers.append([])
            layers[d].append(u)
            for mv in moves:
                v = (u[0] + mv[0], u[1] + mv[1])
                if 0 <= v[0] < 7 and 0 <= v[1] < 7 and v not in dist:
                    dist[v] = d + 1
                    dq.append(v)
        layer2_cells = [c for c in layers[2] if c != target]
        self.play(*[board[idx(c)].animate.set_fill("#0369a1").set_stroke(BLUE_LIGHT) for c in layer2_cells], run_time=0.5)
        self.play(board[idx(target)].animate.set_fill(GREEN).set_stroke(GREEN_LIGHT, width=4), run_time=0.3)
        t_label = Text("T", font=MONO_FONT, font_size=22, color=WHITE).move_to(board[idx(target)])
        self.play(FadeIn(t_label), run_time=0.25)
        dist_card = self.card("dist[终点] = 2  最少步数", width=3.9, fill=GREEN, stroke=YELLOW_LIGHT, size=19, font=MONO_FONT)
        dist_card.to_edge(RIGHT, buff=0.7).shift(DOWN * 0.55)
        self.play(FadeIn(dist_card), run_time=0.35)
        self.wait(0.4)

        # 镜头 5：四方向数组替换为八方向数组，主循环保持不变
        four = self.card("四方向 dx/dy：4 个", width=3.4, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT)
        eight = self.card("八方向 dx/dy：8 个 L 形", width=3.6, fill=GREEN, stroke=GREEN_LIGHT, size=20, font=FONT)
        four.next_to(dist_card, DOWN, buff=0.4)
        eight.move_to(four)
        self.play(FadeIn(four), run_time=0.32)
        reuse_note = self.note("队列、访问标记、距离更新全部原样复用，只换了 dx、dy")
        self.play(Transform(four, eight), FadeIn(reuse_note), run_time=0.45)
        self.wait(0.35)
        self.play(FadeOut(four), FadeOut(dist_card), FadeOut(k_tag), FadeOut(t_label),
                  FadeOut(reuse_note), FadeOut(board), run_time=0.3)

        panel = self.code_panel(
            ["int dx[8]={-2,-2,-1,-1,1,1,2,2};",
             "int dy[8]={-1,1,-2,2,-2,2,-1,1};",
             "// 主循环：与四方向完全相同的框架",
             "queue<pair<int,int>> q;  q.push({sx, sy});",
             "vis[sx][sy] = 1;",
             "while (!q.empty()) {",
             "  auto [x, y] = q.front(); q.pop();",
             "  for (int k = 0; k < 8; k++) {",
             "    int nx = x+dx[k], ny = y+dy[k];",
             "    if (nx<0||nx>=7||ny<0||ny>=7) continue;",
             "    if (!vis[nx][ny]) { vis[nx][ny]=1; q.push({nx,ny}); }",
             "  }",
             "}"],
            title="骑士 BFS：八方向数组，框架不变", highlight=2, font_size=16, buff=0.09, width=6.4,
        )
        panel.to_edge(DOWN, buff=0.7)
        self.play(FadeIn(panel, shift=UP * 0.1), run_time=0.6)
        self.wait(0.7)


class BfsStateVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：状态 BFS", "节点可以是数字、字符串或局面，操作负责生成邻居")

        # 镜头 1：初始数字卡片出现，目标状态在远端
        root = self.card("1", width=1.5, fill=PURPLE, stroke=PURPLE_LIGHT, size=28).shift(LEFT * 3.2 + UP * 1.2)
        target_card = self.card("9", width=1.5, fill=GREEN, stroke=GREEN_LIGHT, size=28).shift(RIGHT * 2.9 + UP * 1.2)
        target_name = Text("目标状态", font=FONT, font_size=19, color=GREEN_LIGHT).next_to(target_card, DOWN, buff=0.12)
        self.play(FadeIn(root), run_time=0.32)
        self.play(FadeIn(target_card), FadeIn(target_name), run_time=0.35)
        self.wait(0.35)

        # 镜头 2：操作按钮 +1、-1、×2 生成邻居卡片
        buttons = VGroup(
            self.card("+1", width=1.15, fill=BLUE, stroke=BLUE_LIGHT, size=24),
            self.card("-1", width=1.15, fill=BLUE, stroke=BLUE_LIGHT, size=24),
            self.card("×2", width=1.15, fill=BLUE, stroke=BLUE_LIGHT, size=24),
        ).arrange(RIGHT, buff=0.22).next_to(root, DOWN, buff=0.5)
        self.play(LaggedStart(*[FadeIn(b, shift=UP * 0.12) for b in buttons], lag_ratio=0.14), run_time=0.6)
        self.wait(0.3)

        # 第 1 层卡片：+1 生成 2；×2 也得到 2 → 被 visited 拦截；-1 生成 0
        child2a = self.card("2", width=0.95, height=0.58, fill=GREEN, stroke=GREEN_LIGHT, size=19).move_to([-1.72, -0.65, 0])
        child0 = self.card("0", width=0.95, height=0.58, fill=GREEN, stroke=GREEN_LIGHT, size=19).move_to([-0.68, -0.65, 0])
        arrow_plus = Arrow(buttons[0].get_bottom(), child2a.get_top(), buff=0.08, color=GREEN_LIGHT)
        arrow_minus = Arrow(buttons[1].get_bottom(), child0.get_top(), buff=0.08, color=GREEN_LIGHT)
        self.play(Indicate(buttons[0], color=YELLOW_LIGHT), run_time=0.32)
        self.play(FadeIn(child2a, shift=DOWN * 0.12), Create(arrow_plus), run_time=0.36)
        self.play(Indicate(buttons[2], color=YELLOW_LIGHT), run_time=0.32)
        self.play(child2a[0].animate.set_stroke(RED_LIGHT, width=4), run_time=0.35)
        intercept = Text("×2 也得到 2 → visited 拦截", font=FONT, font_size=18, color=RED_LIGHT)
        intercept.next_to(child2a, DOWN, buff=0.22)
        self.play(FadeIn(intercept), run_time=0.32)
        self.play(FadeOut(intercept), child2a[0].animate.set_stroke(GREEN_LIGHT, width=2.3), run_time=0.25)
        self.play(Indicate(buttons[1], color=YELLOW_LIGHT), FadeIn(child0, shift=DOWN * 0.12), Create(arrow_minus), run_time=0.42)
        self.wait(0.35)

        # 镜头 3：状态按层进入队列，重复状态被集合拦截（逐层入队）
        level_rows = VGroup(child2a, child0)
        queue_panel = None
        layer_seqs = [
            (["3", "4", "-1"], [BLUE, BLUE, "#57534e"], [BLUE_LIGHT, BLUE_LIGHT, MUTED], -1.5, 2),
            (["6", "5", "8", "-2"], ["#0e7490", "#0e7490", "#0e7490", "#57534e"],
             [BLUE_LIGHT, BLUE_LIGHT, BLUE_LIGHT, MUTED], -2.35, 3),
            (["7", "12", "10", "9", "16", "-3"], [GREEN, GREEN, GREEN, GREEN, GREEN, "#57534e"],
             [GREEN_LIGHT, GREEN_LIGHT, GREEN_LIGHT, GREEN_LIGHT, GREEN_LIGHT, MUTED], -3.2, 4),
        ]
        q1 = self.queue_visual(["2", "0"], center=RIGHT * 4.9 + DOWN * 0.5, fills=[BLUE, BLUE],
                               strokes=[BLUE_LIGHT, BLUE_LIGHT], width=0.75, height=0.55, size=16)
        q1_tag = Text("第 1 层", font=FONT, font_size=17, color=YELLOW_LIGHT).next_to(q1, UP, buff=0.1)
        self.play(FadeIn(q1, shift=LEFT * 0.12), FadeIn(q1_tag), run_time=0.35)
        for values, fills, strokes, y_level, level_no in layer_seqs:
            cards = VGroup(*[
                self.card(v, width=0.9, height=0.58, fill=fills[i], stroke=strokes[i], size=19)
                for i, v in enumerate(values)
            ]).arrange(RIGHT, buff=0.14).shift(LEFT * 1.55 + DOWN * (0.65 + (level_no - 1) * 0.85))
            level_rows.add(cards)
            self.play(LaggedStart(*[FadeIn(c, shift=UP * 0.1) for c in cards], lag_ratio=0.12), run_time=0.45)
            self.play(FadeOut(q1), FadeOut(q1_tag), run_time=0.2)
            queue_panel = self.queue_visual(values, center=RIGHT * 4.9 + DOWN * y_level,
                                            fills=fills, strokes=strokes, width=0.75, height=0.55, size=16)
            q_tag = Text(f"第 {level_no} 层", font=FONT, font_size=17, color=YELLOW_LIGHT).next_to(queue_panel, UP, buff=0.1)
            self.play(FadeIn(queue_panel, shift=LEFT * 0.12), FadeIn(q_tag), run_time=0.35)
            q1, q1_tag = queue_panel, q_tag
        self.wait(0.35)

        # 镜头 4：目标第一次出现，步数由当前层确定
        nine_card = level_rows[4][3]
        self.play(nine_card[0].animate.set_stroke(YELLOW_LIGHT, width=4), run_time=0.3)
        target_hit = self.card("9 第一次出现 → 步数 = 4（第 4 层）", width=4.2, fill=GREEN, stroke=YELLOW_LIGHT, size=18, font=FONT)
        target_hit.move_to([2.9, 0.35, 0])
        self.play(FadeIn(target_hit, shift=UP * 0.1), run_time=0.38)
        self.wait(0.35)
        self.play(FadeOut(level_rows), FadeOut(q1), FadeOut(q1_tag), FadeOut(root), FadeOut(target_card),
                  FadeOut(target_name), FadeOut(buttons), FadeOut(target_hit),
                  FadeOut(arrow_plus), FadeOut(arrow_minus), run_time=0.35)

        # 镜头 5：状态范围过大的警告
        chain_cards = VGroup(*[
            self.card(str(v), width=1.0, height=0.58, fill=GRAY, stroke=GRAY_LIGHT, size=20) for v in [1, 2, 4, 8, 16, 32]
        ]).arrange(RIGHT, buff=0.12)
        chain_arrows = VGroup(*[Text("×2", font=MONO_FONT, font_size=18, color=YELLOW_LIGHT)
                                .next_to(chain_cards[i], DOWN, buff=0.06) for i in range(5)])
        warning = self.note("×2 不断翻倍 → 搜索树无界；先估计状态范围再写 BFS", color=RED_LIGHT)
        self.play(FadeIn(chain_cards, shift=UP * 0.1), run_time=0.4)
        self.play(FadeIn(chain_arrows), run_time=0.3)
        self.play(FadeIn(warning), run_time=0.4)
        self.wait(0.35)
        self.play(FadeOut(chain_cards), FadeOut(chain_arrows), FadeOut(warning), run_time=0.25)

        # 代码面板：visited 集合拦截
        panel = self.code_panel(
            ["queue<int> q;  unordered_set<int> vis;",
             "q.push(s);  vis.insert(s);",
             "while (!q.empty()) {",
             "  int u = q.front(); q.pop();",
             "  for (int nx : {u+1, u-1, u*2}) {",
             "    if (vis.count(nx)) continue; // 已访问",
             "    vis.insert(nx); q.push(nx);  // 入队即标记",
             "  }",
             "}"],
            title="状态 BFS：完整状态 + 合法操作 + visited 去重", highlight=5, width=6.4,
        )
        panel.to_edge(DOWN, buff=0.7)
        self.play(FadeIn(panel, shift=UP * 0.1), run_time=0.6)
        self.wait(0.7)


class BfsVsDfsVisualization(BfsScene):
    def construct(self):
        self.intro("广度优先搜索：BFS 与 DFS 对比", "一个按层铺开，一个沿路径深入；目标不同，选择不同")

        rows = cols = 5
        walls = {(0, 1), (0, 2), (3, 4)}
        source, target = (0, 0), (4, 4)
        order9 = [(0, 1), (1, 0), (-1, 0), (0, -1)]

        # 预计算 DFS 路径（右、下、左、上）与 BFS 分层
        dfs_vis = {source}
        dfs_path = []
        stack = [(source, 0)]
        while stack:
            u, di = stack[-1]
            if u == target:
                break
            moved = False
            while di < 4:
                dr, dc = order9[di]
                stack[-1] = (u, di + 1)
                v = (u[0] + dr, u[1] + dc)
                if 0 <= v[0] < rows and 0 <= v[1] < cols and v not in walls and v not in dfs_vis:
                    dfs_vis.add(v)
                    stack.append((v, 0))
                    moved = True
                    break
                di += 1
            if not moved:
                stack.pop()
        dfs_path = [v for v, _ in stack]

        dist = {source: 0}
        dq = deque([source])
        bfs_layers = []
        while dq:
            u = dq.popleft()
            d = dist[u]
            if len(bfs_layers) <= d:
                bfs_layers.append([])
            bfs_layers[d].append(u)
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                v = (u[0] + dr, u[1] + dc)
                if 0 <= v[0] < rows and 0 <= v[1] < cols and v not in walls and v not in dist:
                    dist[v] = d + 1
                    dq.append(v)

        def idx(cell):
            return cell[0] * cols + cell[1]

        # 镜头 1：同一迷宫，DFS 与 BFS 并排
        dfs_grid = self.grid(rows, cols, walls, side=0.62, center=LEFT * 3.3 + UP * 0.7)
        bfs_grid = self.grid(rows, cols, walls, side=0.62, center=RIGHT * 3.3 + UP * 0.7)
        dfs_tag = Text("DFS 深搜", font=FONT, font_size=23, color=PURPLE_LIGHT).next_to(dfs_grid, UP, buff=0.2)
        bfs_tag = Text("BFS 广搜", font=FONT, font_size=23, color=BLUE_LIGHT).next_to(bfs_grid, UP, buff=0.2)
        self.play(FadeIn(dfs_grid), FadeIn(bfs_grid), FadeIn(dfs_tag), FadeIn(bfs_tag), run_time=0.55)
        for g in (dfs_grid, bfs_grid):
            g[idx(source)].set_fill(PURPLE).set_stroke(PURPLE_LIGHT, width=3)
            g[idx(target)].set_fill(GREEN).set_stroke(GREEN_LIGHT, width=3)
        st_labels = VGroup(
            Text("S", font=MONO_FONT, font_size=17, color=PURPLE_LIGHT).move_to(dfs_grid[idx(source)]),
            Text("T", font=MONO_FONT, font_size=17, color=GREEN_LIGHT).move_to(dfs_grid[idx(target)]),
            Text("S", font=MONO_FONT, font_size=17, color=PURPLE_LIGHT).move_to(bfs_grid[idx(source)]),
            Text("T", font=MONO_FONT, font_size=17, color=GREEN_LIGHT).move_to(bfs_grid[idx(target)]),
        )
        self.play(FadeIn(st_labels), run_time=0.3)
        self.wait(0.35)

        # 镜头 2：DFS 沿一条分支走到底，较早找到一条长路径
        dfs_half = len(dfs_path) // 2
        self.play(LaggedStart(*[dfs_grid[idx(c)].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT, width=2.5)
                                for c in dfs_path[1:dfs_half]], lag_ratio=0.08), run_time=0.5)
        self.wait(0.2)
        self.play(LaggedStart(*[dfs_grid[idx(c)].animate.set_fill(PURPLE).set_stroke(PURPLE_LIGHT, width=2.5)
                                for c in dfs_path[dfs_half:]], lag_ratio=0.08), run_time=0.5)
        dfs_result = self.card("找到路径：10 步（未证明最短）", width=4.6, fill=PURPLE, stroke=PURPLE_LIGHT, size=18, font=FONT)
        dfs_result.next_to(dfs_grid, DOWN, buff=0.25)
        self.play(FadeIn(dfs_result), run_time=0.32)
        self.wait(0.35)

        # 镜头 3：BFS 按层到达终点并锁定最少步数
        layer_colors = [BLUE, "#1d4ed8", "#0369a1", "#0e7490", "#0f766e", "#047857", "#166534", GREEN]
        layer_groups = [bfs_layers[1:3], bfs_layers[3:5], bfs_layers[5:7], bfs_layers[7:]]
        for group_index, group in enumerate(layer_groups):
            anims = []
            for layer_index, layer in enumerate(group, start=1 + group_index * 2):
                color = layer_colors[min(layer_index - 1, len(layer_colors) - 1)]
                for c in layer:
                    anims.append(bfs_grid[idx(c)].animate.set_fill(color).set_stroke(BLUE_LIGHT))
            self.play(*anims, run_time=0.32)
            self.wait(0.15)
        bfs_result = self.card("最短：8 步（已锁定）", width=3.9, fill=GREEN, stroke=YELLOW_LIGHT, size=19, font=FONT)
        bfs_result.next_to(bfs_grid, DOWN, buff=0.25)
        self.play(FadeIn(bfs_result), run_time=0.32)
        mid_caption = Text("DFS 先触达但路径更长；BFS 后到但锁定最短", font=FONT, font_size=20, color=MUTED)
        mid_caption.to_edge(DOWN, buff=0.85)
        self.play(FadeIn(mid_caption), run_time=0.35)
        self.wait(0.4)

        # 镜头 4：选择标准卡
        self.play(FadeOut(dfs_grid), FadeOut(bfs_grid), FadeOut(dfs_tag), FadeOut(bfs_tag),
                  FadeOut(dfs_result), FadeOut(bfs_result), FadeOut(st_labels), run_time=0.35)
        to_dfs = VGroup(
            self.card("枚举全部方案", width=3.4, fill=SLATE, stroke=PURPLE_LIGHT, size=20, font=FONT),
            self.card("回溯 / 可行性判断", width=3.4, fill=SLATE, stroke=PURPLE_LIGHT, size=20, font=FONT),
        ).arrange(DOWN, buff=0.2)
        to_dfs_card = self.card("→ DFS", width=1.9, fill=PURPLE, stroke=PURPLE_LIGHT, size=24, font=FONT).next_to(to_dfs, RIGHT, buff=0.3)
        to_bfs = VGroup(
            self.card("无权最短步数", width=3.4, fill=SLATE, stroke=BLUE_LIGHT, size=20, font=FONT),
            self.card("按层访问 / 距离", width=3.4, fill=SLATE, stroke=BLUE_LIGHT, size=20, font=FONT),
        ).arrange(DOWN, buff=0.2).shift(UP * 0.9)
        to_bfs_card = self.card("→ BFS", width=1.9, fill=BLUE, stroke=BLUE_LIGHT, size=24, font=FONT).next_to(to_bfs, RIGHT, buff=0.3)
        group = VGroup(to_dfs, to_dfs_card, to_bfs, to_bfs_card).arrange(DOWN, buff=0.5)
        self.play(LaggedStart(*[FadeIn(item, shift=UP * 0.08) for item in group], lag_ratio=0.12), run_time=0.7)
        self.play(FadeIn(self.note("先看目标：要最短步数选 BFS；要枚举全部方案选 DFS")), run_time=0.45)
        self.wait(0.35)

        # 镜头 5：空间占用对比
        self.play(FadeOut(group), run_time=0.3)
        space = VGroup(
            self.card("DFS：路径栈深度 10", width=3.6, fill=PURPLE, stroke=PURPLE_LIGHT, size=20, font=FONT),
            self.card("BFS：整层队列最宽 4", width=3.6, fill=BLUE, stroke=BLUE_LIGHT, size=20, font=FONT),
        ).arrange(RIGHT, buff=0.45)
        space_title = Text("空间占用对比", font=FONT, font_size=24, color=WHITE).next_to(space, UP, buff=0.3)
        self.play(FadeIn(space_title), LaggedStart(*[FadeIn(c, shift=UP * 0.1) for c in space], lag_ratio=0.18), run_time=0.6)
        self.wait(0.4)
        self.play(FadeOut(space_title), FadeOut(space), FadeOut(mid_caption), run_time=0.25)

        # 代码面板：两种框架
        panel = self.code_panel(
            ["// DFS：递归深入",
             "void dfs(int u) {",
             "  if (vis[u]) return;  vis[u] = 1;",
             "  for (int v : adj[u]) dfs(v);",
             "}",
             "",
             "// BFS：队列分层",
             "queue<int> q;  q.push(s);  vis[s] = 1;",
             "while (!q.empty()) {",
             "  int u = q.front(); q.pop();",
             "  for (int v : adj[u])",
             "    if (!vis[v]) { vis[v] = 1; q.push(v); }",
             "}"],
            title="两种遍历框架对比", highlight=8, font_size=16, buff=0.09, width=6.4,
        )
        panel.to_edge(DOWN, buff=0.7)
        self.play(FadeIn(panel, shift=UP * 0.1), run_time=0.6)
        self.wait(1.0)
