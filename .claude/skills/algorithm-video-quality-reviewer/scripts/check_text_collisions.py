#!/usr/bin/env python3
"""文字碰撞箱检测：运行 Manim 场景（不写视频、不画像素），在动画采样帧上
检测所有 Text 对象的轴对齐包围盒是否重叠。

取代/补充"纯视觉抽帧 + PIL 像素计数"的布局检验：像素法对半透明色、细文字、
同色系对象无法客观判定碰撞；碰撞箱法直接在对象几何层判定，不受渲染抗锯齿
与合成颜色影响，且能自动覆盖每个对象从出现到淡出的整个生命周期。

用法：
    python check_text_collisions.py <场景文件> <类名> [--mode sparse|full]
                                   [--tolerance 0.03] [--min-frames 3]

检测原理（回应三个细节问题）
----------------------------
1) 出现时间与结束时间：工具在每帧渲染钩子里收集 `scene.mobjects`（静止对象）
   与 `moving_mobjects`（移动对象），只对"当前帧同时可见"的文字两两判定；
   对象淡出/移出后不再参与，生命周期不同的文字不会误报。报告给出碰撞首次/
   末次出现时间与持续采样帧数。

2) 碰撞箱画准：用 mobject 变换后点集的轴对齐包围盒（get_left/right/top/
   bottom）。Text 轮廓由 Cairo 实际渲染生成，缩放(0.72 等)、位移、旋转后的
   投影都纳入，反映学生真正看到的视觉占位，不是代码里的原始坐标。

3) 只检"文字 vs 文字"：递归收集所有 Text（含嵌套在 VGroup / 数组格 / 桶槽 /
   指针中的数字与标签），两个独立文字模块冲突才是布局缺陷；图形格底/描边
   不参与，避免"数字在格子里"这类正常关系误报。

采样模式
--------
sparse（默认）：patch `Scene._get_animation_time_progression`，每个动画只取
   终态单点（Manim 官方 skip 动画就是这么做的），只 interpolate 一次。覆盖
   所有"同时静止显示"的文字共存（标题/数组/桶区/代码/复杂度/终态），即布局
   缺陷的主体。场景 N 个动画 ≈ N 次检测，秒级到一分钟级。
full：逐帧采样（每帧一次 interpolate + 检测）。覆盖移动中间帧的动态穿越，
   但 60s 视频 @15fps ≈ 900 帧，耗时分钟级。

min-frames：sparse 模式下每个动画只有 1 帧，该阈值自动视为 1（按动画个数
   判定持续性）。full 模式下按渲染帧数判定。

退出码：检测到碰撞返回 1，否则返回 0。
"""
from __future__ import annotations

import argparse
import importlib.util
import sys
from collections import defaultdict
from pathlib import Path

from tqdm import tqdm


def load_scene_class(scene_file: str, class_name: str):
    path = Path(scene_file).resolve()
    if not path.exists():
        sys.exit(f"场景文件不存在: {scene_file}")
    spec = importlib.util.spec_from_file_location(path.stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    if not hasattr(module, class_name):
        sys.exit(f"{scene_file} 中找不到类 {class_name}")
    return getattr(module, class_name)


def collect_texts(mobjects):
    """递归收集所有 Text 实例，按 id 去重（同一对象可能出现在多个父组）。"""
    from manim import Text

    seen: set[int] = set()
    result: list[Text] = []
    stack = list(mobjects)
    while stack:
        mob = stack.pop()
        if id(mob) in seen:
            continue
        seen.add(id(mob))
        if isinstance(mob, Text):
            result.append(mob)
        else:
            stack.extend(mob.submobjects)
    return result


def aabb(mob):
    """轴对齐包围盒：(left, right, bottom, top)。

    Text 的字形轮廓是惰性生成的：get_left/right/top/bottom（内部走
    get_edge_center）会触发 Pango 布局并返回**世界坐标**（含缩放/位移），
    这正是学生看到的视觉占位。直接读 mob.points 拿到的是空数组。
    """
    left = mob.get_left()[0]
    right = mob.get_right()[0]
    bottom = mob.get_bottom()[1]
    top = mob.get_top()[1]
    return left, right, bottom, top


def overlap_xy(a, b, tolerance):
    """两个 AABB 在 x/y 同时重合超过 tolerance 才算碰撞。返回 (ox, oy) 或 None。"""
    ox = min(a[1], b[1]) - max(a[0], b[0])
    oy = min(a[3], b[3]) - max(a[2], b[2])
    if ox > tolerance and oy > tolerance:
        return ox, oy
    return None


def main() -> int:
    # Windows GBK 控制台无法打印 ✗ 等非 GBK 字符，强制 UTF-8 输出（report 含场景文字）
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene_file")
    parser.add_argument("class_name")
    parser.add_argument(
        "--mode",
        choices=["sparse", "full"],
        default="sparse",
        help="采样模式：sparse=每动画终态（快，覆盖静止共存）；full=逐帧（慢，含移动中间帧）",
    )
    parser.add_argument("--tolerance", type=float, default=0.03, help="重合边长阈值（manim 单位）")
    parser.add_argument("--min-frames", type=int, default=3, help="重叠持续最少采样点（sparse 下自动视为 1）")
    args = parser.parse_args()

    import manim
    from manim import Scene, Wait, config
    from manim.renderer.cairo_renderer import CairoRenderer

    config.write_to_movie = False   # 只跑动画逻辑，不编码视频
    config.preview = False
    config.fps = 15                 # 与审片版一致
    config.progress_bar = "none"    # 关闭进度条（管道下 tqdm 逐帧重绘是主耗时）
    config.quality = "low_quality"
    config.pixel_height = 480
    config.pixel_width = 854

    SceneClass = load_scene_class(args.scene_file, args.class_name)

    # 每帧碰撞事件：(sample_idx, abs_time, text_a, text_b, bbox_a, bbox_b, ox, oy)
    events: list[tuple] = []
    sample_counter: list[int] = [0]

    # ---- 关闭 play 级开销（hash 计算 / SceneFileWriter 部分电影文件结构）----
    # 碰撞检测只跑动画逻辑不写视频，这些开销占 sparse 模式的绝大部分耗时
    import manim.renderer.cairo_renderer as _cr
    from manim.renderer.cairo_renderer import SceneFileWriter

    _orig_hash = _cr.get_hash_from_play_call
    _orig_beg = SceneFileWriter.begin_animation
    _orig_end = SceneFileWriter.end_animation
    _orig_add = SceneFileWriter.add_partial_movie_file
    _cr.get_hash_from_play_call = lambda *a, **k: "collision_check_const_hash"
    SceneFileWriter.begin_animation = lambda self, *a, **k: None
    SceneFileWriter.end_animation = lambda self, *a, **k: None
    SceneFileWriter.add_partial_movie_file = lambda self, *a, **k: None

    # ---- sparse 模式：每个动画只取终态单点 ----
    if args.mode == "sparse":
        original_tp = Scene._get_animation_time_progression

        def sparse_time_progression(self, animations, duration):
            # Wait 带 stop_condition 时保持原逻辑（会循环等待），其余一律单点终态
            if len(animations) == 1 and isinstance(animations[0], Wait):
                if animations[0].stop_condition is not None:
                    return original_tp(self, animations, duration)
            return tqdm([duration], disable=True)

        Scene._get_animation_time_progression = sparse_time_progression

    original_render = CairoRenderer.render

    def detect_and_render(renderer, scene, time, moving_mobjects=None):
        sample_counter[0] += 1
        # mobject 位置已由 play_internal 的 update_to_time 更新到位
        frame_mobs = list(scene.mobjects)
        if moving_mobjects:
            frame_mobs.extend(moving_mobjects)
        texts = collect_texts(frame_mobs)
        valid = [(t, t.text, aabb(t)) for t in texts if t.text and t.text.strip()]
        for i in range(len(valid)):
            a, ta, ba = valid[i]
            for j in range(i + 1, len(valid)):
                b, tb, bb = valid[j]
                ov = overlap_xy(ba, bb, args.tolerance)
                if ov:
                    events.append((sample_counter[0], time, ta, tb, ba, bb, ov[0], ov[1]))
        # 碰撞判定只用包围盒（update_to_time 已更新到位），跳过 Cairo 像素绘制
        return None

    CairoRenderer.render = detect_and_render

    try:
        scene = SceneClass()
        scene.render()
    except Exception as exc:  # 场景自身渲染错误要暴露给用户，不算"无碰撞"
        print(f"SCENE ERROR: 场景运行失败，无法完成碰撞检测: {exc}")
        import traceback

        traceback.print_exc()
        return 2
    finally:
        CairoRenderer.render = original_render
        if args.mode == "sparse":
            Scene._get_animation_time_progression = original_tp
        _cr.get_hash_from_play_call = _orig_hash
        SceneFileWriter.begin_animation = _orig_beg
        SceneFileWriter.end_animation = _orig_end
        SceneFileWriter.add_partial_movie_file = _orig_add

    total_samples = sample_counter[0]
    # renderer.time 在每次 play 累加 run_time，反映真实总时长；
    # scene.time 在稀疏采样下只累积到部分动画
    duration = scene.renderer.time if hasattr(scene.renderer, "time") else getattr(scene, "time", 0.0)

    # ---- 汇总：按文字对分组 ----
    groups: dict[tuple[str, str], dict] = defaultdict(
        lambda: {"first": None, "last": None, "samples": 0, "max_overlap": (0.0, 0.0), "bbox": None}
    )
    for sample_idx, t, ta, tb, ba, bb, ox, oy in events:
        key = (ta, tb)
        g = groups[key]
        g["samples"] += 1
        g["first"] = t if g["first"] is None else min(g["first"], t)
        g["last"] = t if g["last"] is None else max(g["last"], t)
        if ox * oy > g["max_overlap"][0] * g["max_overlap"][1]:
            g["max_overlap"] = (ox, oy)
            g["bbox"] = (ba, bb)

    # ---- 输出报告 ----
    print(f"场景: {args.class_name}")
    print(f"采样: {args.mode} 模式，共 {total_samples} 个动画/帧采样点  tolerance={args.tolerance}")
    print("=" * 70)

    real_collisions = 0
    min_samples = 1 if args.mode == "sparse" else max(1, args.min_frames)
    for key, g in sorted(groups.items()):
        if g["samples"] < min_samples:
            continue  # 瞬态，忽略
        real_collisions += 1
        ta, tb = key
        ox, oy = g["max_overlap"]
        ba, bb = g["bbox"]
        print(f"[COLLISION] \"{ta}\"  ×  \"{tb}\"")
        print(f"   时间: 首现 {g['first']:.2f}s ~ 末现 {g['last']:.2f}s（{g['samples']} 个采样点）")
        print(f"   最大重叠: {ox:.3f} × {oy:.3f} 单位")
        print(f"   bbox_a(left,right,bottom,top) = {tuple(round(v, 3) for v in ba)}")
        print(f"   bbox_b(left,right,bottom,top) = {tuple(round(v, 3) for v in bb)}")
        print()

    if real_collisions:
        print(f"发现 {real_collisions} 处文字碰撞。")
        return 1
    print("未发现文字碰撞箱重叠。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
