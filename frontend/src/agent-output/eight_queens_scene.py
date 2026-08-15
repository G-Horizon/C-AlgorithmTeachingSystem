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

from scene_shell import show_intro, shrink_title_to_top  # noqa: E402
from code_panel import show_code_panel  # noqa: E402
from theme import (  # noqa: E402
    BACKGROUND,
    CELL_FILL,
    CELL_STROKE,
    FONT,
    MONO_FONT,
    MUTED,
    POINTER_BLUE,
    SORTED_FILL,
    SWAP_FILL,
)

CELL = 0.5
GAP = 0.06
N = 8
DETAIL_END = 46


def _search_events():
    """按学生可见 C++ 同构的逐行回溯：每行按列试放，冲突跳过，
    整行失败则撤回上一行换列。返回 (kind, r, c) 事件序列。"""
    board = [[0] * N for _ in range(N)]
    col = [False] * N
    diag1 = [False] * (2 * N - 1)
    diag2 = [False] * (2 * N - 1)
    events = []

    def safe(r, c):
        return not col[c] and not diag1[r + c] and not diag2[r - c + N - 1]

    def place(r, c):
        board[r][c] = 1
        col[c] = True
        diag1[r + c] = True
        diag2[r - c + N - 1] = True

    def unplace(r, c):
        board[r][c] = 0
        col[c] = False
        diag1[r + c] = False
        diag2[r - c + N - 1] = False

    def solve(r):
        if r == N:
            return True
        for c in range(N):
            if not safe(r, c):
                events.append(("conflict", r, c))
                continue
            events.append(("place", r, c))
            place(r, c)
            if solve(r + 1):
                return True
            events.append(("backtrack", r, c))
            unplace(r, c)
        return False

    solve(0)
    return events


EVENTS = _search_events()


class EightQueensVisualization(Scene):
    """八皇后问题求解：逐行试放皇后 + 冲突检测 + 回溯，最终找到第 1 个解。"""

    def construct(self):
        self.camera.background_color = BACKGROUND

        title, subtitle = self.show_intro()
        shrink_title_to_top(self, VGroup(title, subtitle))

        grid, cells, row_cells, explanation, counter = self.show_model()
        self.show_process(cells, row_cells, explanation, counter)
        self.show_code_mapping(cells)

    def show_intro(self):
        title, subtitle = show_intro(
            self,
            "八皇后问题 Eight Queens",
            "8 个皇后摆进棋盘，同行同列斜线不打架",
            title_size=47,
        )
        return title, subtitle

    def show_model(self):
        squares = [Square(side_length=CELL, stroke_width=2.5, stroke_color=CELL_STROKE,
                          fill_color=CELL_FILL, fill_opacity=1) for _ in range(N * N)]
        grid = VGroup(*squares)
        grid.arrange_in_grid(rows=N, cols=N, buff=GAP)
        grid.move_to(ORIGIN).shift(DOWN * 0.3)

        cells = [[squares[r * N + c] for c in range(N)] for r in range(N)]
        row_cells = [VGroup(*squares[r * N:(r + 1) * N]) for r in range(N)]

        explanation = Text("目标：每行放一个皇后，斜线也不冲突",
                           font=FONT, font_size=30, color=WHITE)
        explanation.move_to(grid.get_top() + UP * 0.55)

        counter = self._counter_text(0, 0)

        self.play(LaggedStart(*[FadeIn(sq, shift=UP * 0.2) for sq in squares], lag_ratio=0.04),
                  run_time=1.2)
        self.play(FadeIn(explanation, shift=UP * 0.2), FadeIn(counter), run_time=0.6)
        self.wait(0.4)
        return grid, cells, row_cells, explanation, counter

    def show_process(self, cells, row_cells, explanation, counter):
        explanation_pos = cells[0][0].get_top() + UP * 0.55

        queens = [[None] * N for _ in range(N)]
        current_row = -1
        queens_on_board = 0

        for idx, (kind, r, c) in enumerate(EVENTS):
            detail = idx < DETAIL_END

            anims = []
            if r != current_row:
                if current_row >= 0:
                    anims += [cell.animate.set_stroke(CELL_STROKE, width=2.0)
                              for cell in row_cells[current_row]]
                anims += [cell.animate.set_stroke(POINTER_BLUE, width=3.0)
                          for cell in row_cells[r]]
                current_row = r

            cell = cells[r][c]

            if kind == "conflict":
                if not detail:
                    continue
                next_ev = EVENTS[idx + 1] if idx + 1 < len(EVENTS) else None
                if next_ev is not None and next_ev[0] == "backtrack":
                    msg = f"第 {r+1} 行 8 个位置全冲突！撤回重试"
                else:
                    msg = f"第 {r+1} 行第 {c+1} 列：与皇后冲突"
                new_expl = Text(msg, font=FONT, font_size=30, color=WHITE)
                new_expl.move_to(explanation_pos)
                self.play(*anims,
                          cell.animate.set_fill(SWAP_FILL, opacity=1).set_stroke("#fed7aa", width=3.5),
                          Transform(explanation, new_expl),
                          Transform(counter, self._counter_text(idx + 1, queens_on_board)),
                          run_time=0.35)
                self.play(cell.animate.set_fill(CELL_FILL, opacity=1).set_stroke(CELL_STROKE, width=2.0),
                          run_time=0.2)
                continue

            if kind == "place":
                queen = Circle(radius=0.17, fill_color=WHITE, fill_opacity=1, stroke_width=0)
                queen.move_to(cell.get_center())
                cell.add(queen)
                queens[r][c] = queen
                queens_on_board += 1
                speed = 0.7 if detail else 0.14
                if detail:
                    new_expl = Text(f"第 {r+1} 行第 {c+1} 列：安全，放皇后",
                                    font=FONT, font_size=30, color=WHITE)
                    new_expl.move_to(explanation_pos)
                    self.play(*anims,
                              cell.animate.set_fill(SORTED_FILL, opacity=1).set_stroke("#bbf7d0", width=3.0),
                              FadeIn(queen, scale=0.4),
                              Transform(explanation, new_expl),
                              Transform(counter, self._counter_text(idx + 1, queens_on_board)),
                              run_time=speed)
                else:
                    self.play(*anims,
                              cell.animate.set_fill(SORTED_FILL, opacity=1).set_stroke("#bbf7d0", width=3.0),
                              FadeIn(queen, scale=0.4),
                              Transform(counter, self._counter_text(idx + 1, queens_on_board)),
                              run_time=speed)
                continue

            queen = queens[r][c]
            queens[r][c] = None
            if queen is not None:
                queens_on_board -= 1
            speed = 0.6 if detail else 0.14
            if detail:
                new_expl = Text(f"第 {r+1} 行走不通，撤回皇后换列再试",
                                font=FONT, font_size=30, color=WHITE)
                new_expl.move_to(explanation_pos)
                self.play(*anims,
                          cell.animate.set_fill(CELL_FILL, opacity=1).set_stroke(CELL_STROKE, width=2.0),
                          FadeOut(queen),
                          Transform(explanation, new_expl),
                          Transform(counter, self._counter_text(idx + 1, queens_on_board)),
                          run_time=speed)
            else:
                self.play(*anims,
                          cell.animate.set_fill(CELL_FILL, opacity=1).set_stroke(CELL_STROKE, width=2.0),
                          FadeOut(queen),
                          Transform(counter, self._counter_text(idx + 1, queens_on_board)),
                          run_time=speed)
            if idx == 23:
                self.wait(0.5)

        self.play(*[cell.animate.set_stroke(CELL_STROKE, width=2.0) for cell in row_cells[current_row]],
                  run_time=0.3)
        caption = Text("找到第 1 个解！8 个皇后互不攻击", font=FONT, font_size=34, color="#bbf7d0")
        caption.move_to(explanation_pos)
        self.play(FadeIn(caption, shift=UP * 0.2), run_time=0.6)
        self.wait(2.0)
        return caption

    def show_code_mapping(self, cells):
        board_group = VGroup(*[cells[r][c] for r in range(N) for c in range(N)])

        code_lines = [
            "bool solve(int r) {",
            "    if (r == 8) return true;",
            "    for (int c = 0; c < 8; ++c) {",
            "        if (!safe(r, c)) continue;",
            "        board[r][c] = 1;",
            "        if (solve(r + 1)) return true;",
            "        board[r][c] = 0;",
            "    }",
            "    return false;",
            "}",
        ]
        complexity_lines = [
            "safe()：同列斜线有皇后",
            "回溯：试放→撤回→换列再试",
            "8 皇后共有 92 个解",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            board_group,
            code_size=20,
            complexity_size=24,
            complexity_anchor="left",
            left_scale=0.66,
            left_buff=0.9,
            right_buff=0.95,
            panel_shift=UP * 0.1,
        )

    def _counter_text(self, step, queens_count):
        return (Text(f"步数 {step} · 皇后 {queens_count}", font=FONT, font_size=26, color=MUTED)
                .to_edge(DOWN, buff=0.38).to_edge(LEFT, buff=0.7))
