"""C 类骨架：树/递归/分治场景（接口 + 最小可运行示例）。

状态：接口 + 示例。核心镜头接口已经定好（下表），最小示例只演示
“递归树展开 + 调用栈帧 + 代码映射”，等待用真实递归课时提炼完整版
（递归展开/回收动画、重复计算同色标记、栈帧弹出等）。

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

NODE_FILL = "#1e293b"
ACTIVE_FILL = "#0f766e"
ACTIVE_STROKE = "#5eead4"
EXPAND_STROKE = "#bbf7d0"
FRAME_FILL = "#172554"
FRAME_STROKE = "#93c5fd"
CODE_HIGHLIGHT = "#fef3c7"


class TreeRecursionSkeleton(Scene):
    """树/递归场景骨架。

    镜头接口（完整版应实现的镜头，顺序即分镜顺序）：
      show_intro()          —— 标题 + 一句话规则
      show_model()          —— 递归树 / 调用栈建模
      show_process()        —— 展开 / 回收 / 重复计算标记
      show_code_mapping()   —— 递归函数 + 复杂度
    下方最小示例只实现 show_intro / 一个最小展开 / show_code_mapping。
    """

    def construct(self):
        self.camera.background_color = BACKGROUND

        title, subtitle = show_intro(
            self,
            "递归 Recursion",
            "函数调用自己，规模不断变小",
            title_size=47,
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

        # ---------- 最小示例：递归树展开 ----------
        root = self.make_node("solve(n)")
        left = self.make_node("solve(n-1)")
        right = self.make_node("solve(n-2)")
        left.move_to(UP * 0.1 + LEFT * 2.2)
        right.move_to(UP * 0.1 + RIGHT * 2.2)
        edge_l = Line(root.get_bottom(), left.get_top(), stroke_color=CELL_STROKE, stroke_width=2)
        edge_r = Line(root.get_bottom(), right.get_top(), stroke_color=CELL_STROKE, stroke_width=2)

        frame = self.make_stack_frame("当前调用：solve(n)")
        frame.to_edge(DOWN, buff=0.5)

        self.play(FadeIn(root, shift=UP * 0.15), run_time=0.6)
        self.play(Create(edge_l), Create(edge_r), FadeIn(left, shift=UP * 0.1), FadeIn(right, shift=UP * 0.1), run_time=0.8)
        self.play(
            root[0].animate.set_fill(ACTIVE_FILL, opacity=1).set_stroke(ACTIVE_STROKE, width=3),
            FadeIn(frame, shift=UP * 0.12),
            run_time=0.5,
        )
        self.wait(0.5)

        # ---------- 代码映射 ----------
        code_lines = [
            "void solve(int n) {",
            "    if (n <= 1) return;",
            "    solve(n - 1);",
            "    solve(n - 2);",
            "}",
        ]
        complexity_lines = [
            "要点：每次调用规模变小，必须有出口",
            "常见坑：无出口会导致调用栈爆掉",
        ]
        tree_group = VGroup(root, left, right, edge_l, edge_r)
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            VGroup(tree_group, frame),
            code_size=22,
            left_scale=0.72,
            left_buff=0.42,
            right_buff=0.5,
            panel_shift=UP * 0.15,
            complexity_anchor="right",
        )

    # ------------------------------------------------------------------
    # 小部件（供完整版复用）
    # ------------------------------------------------------------------

    def make_node(self, text):
        box = RoundedRectangle(
            width=2.2,
            height=0.7,
            corner_radius=0.1,
            stroke_width=2.5,
            stroke_color=EXPAND_STROKE,
            fill_color=NODE_FILL,
            fill_opacity=1,
        )
        label = Text(text, font=MONO_FONT, weight="BOLD", font_size=22, color=WHITE)
        label.move_to(box.get_center())
        return VGroup(box, label)

    def make_stack_frame(self, text):
        box = RoundedRectangle(
            width=4.2,
            height=0.6,
            corner_radius=0.09,
            stroke_width=2.5,
            stroke_color=FRAME_STROKE,
            fill_color=FRAME_FILL,
            fill_opacity=0.98,
        )
        label = Text(text, font=MONO_FONT, font_size=20, color=WHITE)
        label.move_to(box.get_center())
        return VGroup(box, label)
