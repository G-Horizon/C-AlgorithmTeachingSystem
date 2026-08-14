"""场景外壳：开场、收尾、画面分区常量。

从冒泡排序 / 选择排序 / 计数排序 / 爬楼梯等场景的开场与收尾提炼。
目标：新场景的开场/收尾不手写重复动画，画面分区参数集中一处，保证全站统一。

用法（配合骨架模板）：
    from scene_shell import EXPLANATION_Y, show_intro, shrink_title_to_top
    title, subtitle = show_intro(self, "冒泡排序 Bubble Sort", "相邻比较，必要时交换")
    shrink_title_to_top(self, VGroup(title, subtitle))
"""
from manim import DOWN, FadeIn, FadeOut, Text, UP, VGroup, WHITE, Write

from theme import FONT, MUTED

# ---------------------------------------------------------------------------
# 画面分区常量（与冒泡排序基准保持一致）
# ---------------------------------------------------------------------------

# 数组/主对象上方的一次性解释文案带（比较、更新、结论的短文案落点）
EXPLANATION_Y = UP * 1.72
# 底部状态总结到画面底边的安全距离
BOTTOM_BUFF = 0.38
# 标题缩放到顶部后的留白
TOP_TITLE_BUFF = 0.25
# 进入主过程后标题的缩放比例
TITLE_SHRINK_SCALE = 0.72
# 代码映射阶段：左侧主对象缩放到左边缘的留白
CODE_LEFT_BUFF = 0.85


# ---------------------------------------------------------------------------
# 开场
# ---------------------------------------------------------------------------

def show_intro(scene, title_text, subtitle_text, title_size=56, subtitle_size=28):
    """播放开场：标题上移淡入 + 副标题书写，随后停留。

    返回 `(title, subtitle)`，调用方随后用 `shrink_title_to_top()` 缩放到顶部。
    参数可覆盖字号以适配长标题（如爬楼梯 47 号）。
    """
    title = Text(title_text, font=FONT, weight="BOLD", font_size=title_size, color=WHITE)
    subtitle = Text(subtitle_text, font=FONT, font_size=subtitle_size, color=MUTED)
    subtitle.next_to(title, DOWN, buff=0.25)
    scene.play(FadeIn(title, shift=UP * 0.2), Write(subtitle), run_time=1.3)
    scene.wait(0.6)
    return title, subtitle


def shrink_title_to_top(scene, title_group, scale=TITLE_SHRINK_SCALE, buff=TOP_TITLE_BUFF, run_time=0.8):
    """把标题组缩放到顶部，进入主过程（数组/主对象开始出现）。"""
    scene.play(title_group.animate.to_edge(UP, buff=buff).scale(scale), run_time=run_time)


# ---------------------------------------------------------------------------
# 收尾辅助
# ---------------------------------------------------------------------------

def make_final_caption(text, color="#bbf7d0", font_size=34):
    """完成文案（如“排序完成：[1, 2, 4, 5, 8]”）。"""
    return Text(text, font=FONT, font_size=font_size, color=color)


def fade_out_many(scene, *groups, run_time=0.8):
    """收尾时统一淡出多个对象（指针、下标、状态、标签等）。"""
    scene.play(FadeOut(VGroup(*[g for g in groups if g is not None])), run_time=run_time)
