"""C++ 代码面板与复杂度卡（代码映射段）。

从冒泡 / 选择 / 计数 / 爬楼梯场景的代码映射段提炼，消灭 ~60 行/场景的重复：
把左侧主对象缩放留位 → 右侧展示 C++ 代码面板 → 逐行 Write 并高亮 →
在左侧结果或右侧代码下方展示复杂度/结论文案。

用法（配合骨架模板）：
    from code_panel import show_code_panel
    show_code_panel(
        self,
        code_lines=["for (int i=0; i<n-1; ++i) {", ...],
        complexity_lines=["时间复杂度：平均 / 最坏 O(n²)", "空间复杂度：O(1)"],
        left_group=VGroup(*cells, caption),
    )
"""
from manim import (
    DOWN,
    FadeIn,
    LEFT,
    LaggedStart,
    RIGHT,
    Text,
    UP,
    VGroup,
    WHITE,
    Write,
)

from theme import FONT, MONO_FONT, MUTED


def show_code_panel(
    scene,
    code_lines,
    complexity_lines,
    left_group,
    code_title_text="核心 C++ 代码",
    code_title_size=32,
    code_size=24,
    code_buff=0.18,
    indent_step=0.09,
    highlight_color="#fef3c7",
    mute_color=MUTED,
    complexity_size=28,
    left_scale=0.78,
    left_buff=0.85,
    right_buff=0.95,
    panel_shift=UP * 0.15,
    write_run_time=1.4,
    write_lag_ratio=0.18,
    highlight_run_time=0.18,
    highlight_wait=0.12,
    complexity_anchor="left",
    complexity_buff=0.5,
    left_layout="scale_to_edge",
    code_position=None,
):
    """播放完整的"代码映射"段。

    参数
    ----
    scene : Scene
    code_lines : list[str]
        学生可见的 C++ 代码行（保留缩进，逐行对齐到左侧）。
    complexity_lines : list[str]
        复杂度 / 结论 / 特点文案，每行一条。
    left_group : VGroup
        需要缩放到左侧保留的主对象（结果数组、表格等）。
    complexity_anchor : "left" | "right"
        "left"：复杂度挂在左侧主对象下方（冒泡基准）；
        "right"：复杂度挂在右侧代码组下方（计数基准）。
    left_layout : "scale_to_edge" | "preset"
        "scale_to_edge"：默认。把 left_group 整体缩放到左缘留位。
        "preset"：调用方已自行布局左侧（多个主对象需不同缩放时用），
        本函数不触碰 left_group，只渲染代码面板与复杂度。
    code_position : Vector3D | None
        None：代码面板 to_edge(RIGHT)（默认，冒泡/计数/选择基准）。
        非 None：代码面板整体 move_to(code_position)（纵向分层布局用，
        如桶排序把代码放中央、主对象放顶部）。

    返回左侧缩放后的 VGroup 与代码面板 VGroup（`(left, code_group)`，
    便于后续淡出或继续操作）。
    """
    left = left_group if isinstance(left_group, VGroup) else VGroup(left_group)
    if left_layout == "scale_to_edge":
        scene.play(left.animate.scale(left_scale).to_edge(LEFT, buff=left_buff), run_time=0.8)

    code_title = Text(code_title_text, font=FONT, font_size=code_title_size, color=WHITE)
    # 行首空格不会被 Manim Text 渲染，缩进通过逐行 shift 实现
    code = VGroup(
        *[Text(line.lstrip(), font=MONO_FONT, font_size=code_size, color=mute_color) for line in code_lines]
    )
    code.arrange(DOWN, aligned_edge=LEFT, buff=code_buff)
    for line_obj, line in zip(code, code_lines):
        indent = len(line) - len(line.lstrip())
        if indent:
            line_obj.shift(RIGHT * indent * indent_step)
    code_group = VGroup(code_title, code).arrange(DOWN, aligned_edge=LEFT, buff=0.28)
    if code_position is not None:
        code_group.move_to(code_position)
    else:
        code_group.to_edge(RIGHT, buff=right_buff).shift(panel_shift)

    scene.play(FadeIn(code_title, shift=LEFT * 0.2), run_time=0.5)
    scene.play(LaggedStart(*[Write(line) for line in code], lag_ratio=write_lag_ratio), run_time=write_run_time)

    for line in code:
        scene.play(line.animate.set_color(highlight_color), run_time=highlight_run_time)
        scene.wait(highlight_wait)
        scene.play(line.animate.set_color(mute_color), run_time=highlight_run_time)

    complexity = VGroup(
        *[Text(line, font=FONT, font_size=complexity_size, color=WHITE) for line in complexity_lines]
    ).arrange(DOWN, aligned_edge=LEFT, buff=0.24)

    if complexity_anchor == "right":
        complexity.next_to(code_group, DOWN, buff=complexity_buff, aligned_edge=LEFT)
    else:
        complexity.next_to(left, DOWN, buff=complexity_buff, aligned_edge=LEFT)
    # 复杂度卡挂入 code_group，便于调用方一次淡出代码面板时连复杂度一起清理
    code_group.add(complexity)

    scene.play(FadeIn(complexity, shift=UP * 0.2), run_time=0.8)
    scene.wait(2.0)
    return left, code_group
