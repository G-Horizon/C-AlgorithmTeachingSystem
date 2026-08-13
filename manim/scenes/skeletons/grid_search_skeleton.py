"""D 类骨架：网格/搜索/BFS 场景（接口 + 最小可运行示例）。

状态：接口 + 示例。核心镜头接口已经定好（下表），最小示例只演示
“网格建模 + 方向箭头 + 访问标记 + 代码映射”，等待用真实搜索课时提炼
完整版（迷宫墙、队列层序、多源扩散、路径还原等）。

生产时复制本文件，按下方“镜头接口”实现每个方法；接口顺序 = 分镜顺序。

导入约定：公共件用顶层导入（`from scene_shell import ...`），
不要写 `from manim.common....`。
"""
from pathlib import Path
import sys

from manim import *

COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from theme import BACKGROUND, CELL_STROKE, FONT, MONO_FONT, MUTED, POINTER_BLUE  # noqa: E402
from scene_shell import show_intro, shrink_title_to_top  # noqa: E402
from code_panel import show_code_panel  # noqa: E402

CELL_FILL = "#1e293b"
VISITED_FILL = "#475569"
VISITED_STROKE = "#94a3b8"
ACTIVE_FILL = "#0ea5e9"
ACTIVE_STROKE = "#7dd3fc"
PATH_FILL = "#16a34a"
PATH_STROKE = "#bbf7d0"


class GridSearchSkeleton(Scene):
    """网格/搜索场景骨架。

    镜头接口（完整版应实现的镜头，顺序即分镜顺序）：
      show_intro()          —— 标题 + 一句话规则
      show_model()          —— 网格 / 迷宫建模（含墙、起点、终点）
      show_process()        —— 方向扩展 / 队列层序 / 访问标记
      show_code_mapping()   —— DFS / BFS 模板 + 复杂度
    下方最小示例只实现 show_intro / 一个最小方向扩展 / show_code_mapping。
    """

    def construct(self):
        self.camera.background_color = BACKGROUND

        title, subtitle = show_intro(
            self,
            "网格搜索 Grid Search",
            "从起点向四个方向扩展，标记已访问",
            title_size=47,
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

        # ---------- 最小示例：网格建模 + 方向扩展 ----------
        grid = VGroup(*[self.make_cell() for _ in range(9)]).arrange_in_grid(rows=3, cols=3, buff=0.12)
        grid.move_to(ORIGIN)
        center = grid[4]
        center[0].set_fill(ACTIVE_FILL, opacity=1).set_stroke(ACTIVE_STROKE, width=3)

        directions = VGroup(
            Arrow(center.get_center(), grid[1].get_center(), buff=0.18, color=POINTER_BLUE, stroke_width=3),
            Arrow(center.get_center(), grid[7].get_center(), buff=0.18, color=POINTER_BLUE, stroke_width=3),
            Arrow(center.get_center(), grid[3].get_center(), buff=0.18, color=POINTER_BLUE, stroke_width=3),
            Arrow(center.get_center(), grid[5].get_center(), buff=0.18, color=POINTER_BLUE, stroke_width=3),
        )
        note = Text("当前格向四个方向尝试", font=FONT, font_size=28, color=WHITE)
        note.to_edge(DOWN, buff=0.5)

        self.play(FadeIn(grid, shift=UP * 0.1), run_time=0.8)
        self.play(Create(directions), FadeIn(note, shift=UP * 0.1), run_time=0.8)
        self.play(
            *[g[0].animate.set_fill(VISITED_FILL, opacity=1).set_stroke(VISITED_STROKE, width=2.5)
              for g in [grid[1], grid[7], grid[3], grid[5]]],
            run_time=0.6,
        )
        self.wait(0.5)

        # ---------- 代码映射 ----------
        code_lines = [
            "int dx[4] = {-1, 1, 0, 0};",
            "int dy[4] = {0, 0, -1, 1};",
            "for (int k = 0; k < 4; ++k) {",
            "    int nx = x + dx[k], ny = y + dy[k];",
            "    if (valid(nx, ny) && !vis[nx][ny]) dfs(nx, ny);",
            "}",
        ]
        complexity_lines = [
            "时间：O(rows × cols)（每个格至多访问一次）",
            "要点：越界 / 墙 / 已访问都要剪掉",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            VGroup(grid, note),
            code_size=21,
            left_scale=0.72,
            left_buff=0.42,
            right_buff=0.4,
            panel_shift=UP * 0.1,
            complexity_anchor="right",
        )

    # ------------------------------------------------------------------
    # 小部件（供完整版复用）
    # ------------------------------------------------------------------

    def make_cell(self):
        box = RoundedRectangle(
            width=1.1,
            height=1.1,
            corner_radius=0.09,
            stroke_width=2.5,
            stroke_color=CELL_STROKE,
            fill_color=CELL_FILL,
            fill_opacity=1,
        )
        return VGroup(box)
