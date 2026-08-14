"""桶排序可视化（套 A 数组/排序骨架 + 公共件生产）。

由 algorithm-manim-builder 按 `docs/视频设计/C02-13-桶排序-视频设计.md` 生产。
镜头：开场 → 数组+桶建模 → 分桶 → 桶内插入排序 → 合并 → 代码映射。

布局（设计文档 §3）：
  * 数组 12 格 scale 0.68，横排居中 y=+2.0；下标 DOWN 0.86，指针再下移 0.3。
  * 5 个容器桶横排 y=-1.7，每桶 = 区间标签（上）+ 3 空槽格（下）。
  * 中带文案在数组与桶区之间（y=-0.3），底部状态 DOWN buff 0.38。
  * 代码映射段：数组缩到左上作为 `a` 锚点，桶区退场，代码面板 + 复杂度右侧。
"""
from pathlib import Path
import sys

from manim import *

COMMON_DIR = Path(__file__).resolve().parents[2] / "common"
if str(COMMON_DIR) not in sys.path:
    sys.path.insert(0, str(COMMON_DIR))

from array_widgets import (  # noqa: E402
    color_cell,
    make_array_cell,
    make_indices,
    make_pointer,
    mark_sorted,
    pointer_position,
    reset_cell,
)
from theme import (  # noqa: E402
    BACKGROUND,
    COMPARE_FILL,
    FONT,
    MUTED,
    POINTER_BLUE,
    POINTER_PINK,
    SWAP_FILL,
)
from scene_shell import make_final_caption, show_intro, shrink_title_to_top  # noqa: E402
from stage_bars import make_bottom_status, make_status_note, make_stage_title  # noqa: E402
from code_panel import show_code_panel  # noqa: E402
from bucket_widgets import make_bucket, make_bucket_cell, bucket_slot_center  # noqa: E402

# 布局常量（设计文档 §3）
ARRAY_SCALE = 0.68
ARRAY_Y = 1.5  # 数组中心：1.5 时顶部 1.84，caption 顶 2.47 < 副标题底 2.557，分离
ARRAY_BUFF = 0.13
BUCKET_SCALE = 0.55
BUCKET_SPACING = 2.8
BUCKET_Y = -1.7
# 文案带：放桶区下方（槽格底 y≈-2.37，标签与槽带间距 0.42），
# 避开"数组→桶"飞行动画路径（弧线最低 ≈ -0.65）与桶内上提（元素顶 ≈ -1.48）
EXPLANATION_Y_MID = DOWN * 2.7
# 数组格内数字字号：主过程可读、代码映射段缩小后仍接近下标可读下限
ARRAY_NUMBER_SIZE = 32


class BucketSortVisualization(Scene):
    """桶排序：分桶 → 桶内插入排序 → 合并。"""

    BUCKET_LABELS = ["0-19", "20-39", "40-59", "60-79", "80-99"]

    def construct(self):
        self.camera.background_color = BACKGROUND
        self.values = [42, 7, 51, 99, 13, 28, 63, 5, 71, 34, 88, 26]
        self.bucket_items = [[] for _ in range(5)]
        self.bucket_cells = [[] for _ in range(5)]

        title, subtitle = show_intro(
            self,
            "桶排序 Bucket Sort",
            "按范围分桶，桶内排好，按序倒出",
        )
        shrink_title_to_top(self, VGroup(title, subtitle))

        self.show_model()
        self.show_dividing()
        self.show_bucket_sorting()
        self.show_merging()
        self.show_code_mapping()

    # ---------- 镜头 2：数据建模（数组 + 5 桶） ----------
    def show_model(self):
        cells = [make_array_cell(v) for v in self.values]
        for c in cells:
            c.scale(ARRAY_SCALE)
        array_group = VGroup(*cells).arrange(RIGHT, buff=ARRAY_BUFF).move_to(UP * ARRAY_Y)
        self.array_group = array_group
        self.slot_positions = [c.get_center() for c in cells]

        caption = make_status_note("初始数组：12 个数")
        caption.next_to(array_group, UP, buff=0.25)
        indices = make_indices(self.slot_positions)
        self.play(
            FadeIn(caption, shift=DOWN * 0.2),
            LaggedStart(*[FadeIn(c, shift=UP * 0.2) for c in cells], lag_ratio=0.08),
            FadeIn(indices),
            run_time=1.2,
        )
        self.wait(0.4)

        buckets = [make_bucket(label) for label in self.BUCKET_LABELS]
        for i, bkt in enumerate(buckets):
            bkt.group.move_to(ORIGIN + RIGHT * (i - 2) * BUCKET_SPACING + DOWN * (-BUCKET_Y))
        buckets_group = VGroup(*[b.group for b in buckets])
        bucket_caption = make_status_note("5 个桶：每个桶是一个数值范围")
        bucket_caption.next_to(buckets_group, UP, buff=0.3)
        self.play(
            FadeIn(bucket_caption, shift=DOWN * 0.2),
            LaggedStart(*[FadeIn(b.group, shift=UP * 0.2) for b in buckets], lag_ratio=0.1),
            run_time=1.1,
        )
        self.wait(0.4)
        self.play(FadeOut(bucket_caption), run_time=0.4)

        status = make_bottom_status("第一步：按数值范围把数分进 5 个桶")
        self.play(FadeIn(status, shift=UP * 0.15), run_time=0.6)

        scan_pointer = make_pointer("scan", POINTER_BLUE)
        scan_pointer.move_to(pointer_position(self.slot_positions[0]) + DOWN * 0.3)
        comparison_text = Text("", font=FONT, font_size=30, color=WHITE)
        comparison_text.move_to(EXPLANATION_Y_MID)
        self.play(FadeIn(scan_pointer), run_time=0.4)

        self.cells = cells
        self.buckets = buckets
        self.indices = indices
        self.caption = caption
        self.status = status
        self.scan_pointer = scan_pointer
        self.comparison_text = comparison_text

    # ---------- 镜头 3：分桶（核心动作） ----------
    def show_dividing(self):
        self.play(Transform(self.caption, make_stage_title("分桶")), run_time=0.45)
        for idx, x in enumerate(self.values):
            b = x // 20
            bucket = self.buckets[b]
            slot_index = len(self.bucket_items[b])
            target = bucket_slot_center(bucket, slot_index)

            text = Text(f"把 {x} 放进 {self.BUCKET_LABELS[b]}", font=FONT, font_size=30, color=WHITE)
            text.move_to(EXPLANATION_Y_MID)
            self.play(
                self.scan_pointer.animate.move_to(pointer_position(self.slot_positions[idx]) + DOWN * 0.3),
                color_cell(self.cells[idx], COMPARE_FILL, "#fde68a"),
                Transform(self.comparison_text, text),
                run_time=0.55,
            )
            self.wait(0.15)

            new_cell = make_bucket_cell(x, scale=BUCKET_SCALE)
            new_cell.move_to(self.slot_positions[idx])
            number = self.cells[idx][1]
            self.cells[idx].remove(number)
            self.play(
                FadeOut(number),
                new_cell.animate(path_arc=-PI / 2).move_to(target),
                color_cell(self.cells[idx], SWAP_FILL, "#fed7aa"),
                run_time=0.7,
            )
            self.play(bucket.slots[slot_index].animate.set_opacity(0), run_time=0.2)
            self.bucket_items[b].append(x)
            self.bucket_cells[b].append(new_cell)
            self.play(reset_cell(self.cells[idx]), run_time=0.2)

        summary = make_bottom_status("分桶完成：每个桶里都是同一范围的数")
        self.play(Transform(self.status, summary), run_time=0.4)
        self.wait(0.3)

    # ---------- 镜头 4：桶内插入排序（复用已学） ----------
    def show_bucket_sorting(self):
        self.play(Transform(self.caption, make_stage_title("桶内排序")), run_time=0.45)

        intro = Text("每桶只有 2~3 个，用插入排序很快排好", font=FONT, font_size=30, color=WHITE)
        intro.move_to(EXPLANATION_Y_MID)
        self.play(Transform(self.comparison_text, intro), run_time=0.5)
        self.wait(0.4)

        # 桶0 进桶顺序 [7, 13, 5]：7、13 已有序，插入 5
        b0 = self.buckets[0]
        c7, c13, c5 = self.bucket_cells[0]
        self.play(mark_sorted(c7), mark_sorted(c13), run_time=0.4)
        insert1 = Text("5 比 13 小，往前插", font=FONT, font_size=30, color=WHITE)
        insert1.move_to(EXPLANATION_Y_MID)
        self.play(
            color_cell(c5, SWAP_FILL, "#fed7aa"),
            Transform(self.comparison_text, insert1),
            run_time=0.45,
        )
        self.wait(0.2)
        # 桶0：5 上提（槽带内，buff 0.42 后不碰标签）→ 13、7 右移腾位 → 5 落槽0
        self.play(c5.animate.shift(UP * 0.3), run_time=0.3)
        self.play(c13.animate(path_arc=PI / 2).move_to(bucket_slot_center(b0, 2)), run_time=0.4)
        self.play(c7.animate(path_arc=PI / 2).move_to(bucket_slot_center(b0, 1)), run_time=0.4)
        insert2 = Text("5 比 7 小，再往前插", font=FONT, font_size=30, color=WHITE)
        insert2.move_to(EXPLANATION_Y_MID)
        self.play(Transform(self.comparison_text, insert2), run_time=0.3)
        self.play(c5.animate(path_arc=-PI / 2).shift(DOWN * 0.3).move_to(bucket_slot_center(b0, 0)), run_time=0.4)
        self.play(mark_sorted(c5), run_time=0.3)
        self.bucket_cells[0] = [c5, c7, c13]
        self.bucket_items[0] = [5, 7, 13]

        # 桶1 [28, 34, 26]：26 插入到最前 → [26, 28, 34]
        b1 = self.buckets[1]
        c28, c34, c26 = self.bucket_cells[1]
        self.play(mark_sorted(c28), mark_sorted(c34), run_time=0.3)
        insert_b1 = Text("26 比 34 小，往前插", font=FONT, font_size=30, color=WHITE)
        insert_b1.move_to(EXPLANATION_Y_MID)
        self.play(
            color_cell(c26, SWAP_FILL, "#fed7aa"),
            Transform(self.comparison_text, insert_b1),
            run_time=0.4,
        )
        self.wait(0.15)
        # 桶1：26 上提 → 34、28 右移腾位 → 26 落槽0
        self.play(c26.animate.shift(UP * 0.3), run_time=0.25)
        self.play(c34.animate(path_arc=PI / 2).move_to(bucket_slot_center(b1, 2)), run_time=0.3)
        insert_b1b = Text("26 比 28 小，再往前插", font=FONT, font_size=30, color=WHITE)
        insert_b1b.move_to(EXPLANATION_Y_MID)
        self.play(
            c28.animate(path_arc=PI / 2).move_to(bucket_slot_center(b1, 1)),
            Transform(self.comparison_text, insert_b1b),
            run_time=0.3,
        )
        self.play(c26.animate(path_arc=-PI / 2).shift(DOWN * 0.3).move_to(bucket_slot_center(b1, 0)), run_time=0.35)
        self.play(mark_sorted(c26), run_time=0.25)
        self.bucket_cells[1] = [c26, c28, c34]
        self.bucket_items[1] = [26, 28, 34]

        # 桶2 [42, 51]、桶3 [63, 71]：进桶即有序，直接标已排好
        for b in (2, 3):
            for cell in self.bucket_cells[b]:
                self.play(mark_sorted(cell), run_time=0.15)

        # 桶4 [99, 88]：88 插入到最前 → [88, 99]
        b4 = self.buckets[4]
        c99, c88 = self.bucket_cells[4]
        self.play(mark_sorted(c99), run_time=0.25)
        insert_b4 = Text("88 比 99 小，往前插", font=FONT, font_size=30, color=WHITE)
        insert_b4.move_to(EXPLANATION_Y_MID)
        self.play(
            color_cell(c88, SWAP_FILL, "#fed7aa"),
            Transform(self.comparison_text, insert_b4),
            run_time=0.4,
        )
        self.wait(0.15)
        # 桶4：88 上提 → 99 右移腾位 → 88 落槽0
        self.play(c88.animate.shift(UP * 0.3), run_time=0.25)
        self.play(c99.animate(path_arc=PI / 2).move_to(bucket_slot_center(b4, 1)), run_time=0.3)
        self.play(c88.animate(path_arc=-PI / 2).shift(DOWN * 0.3).move_to(bucket_slot_center(b4, 0)), run_time=0.35)
        self.play(mark_sorted(c88), run_time=0.25)
        self.bucket_cells[4] = [c88, c99]
        self.bucket_items[4] = [88, 99]

        done = Text("每个桶内部已经有序，下一步按序合并", font=FONT, font_size=30, color=WHITE)
        done.move_to(EXPLANATION_Y_MID)
        self.play(Transform(self.comparison_text, done), run_time=0.4)
        self.wait(0.3)

        summary = make_bottom_status("第二步完成：每个桶内部已经有序")
        self.play(Transform(self.status, summary), run_time=0.4)
        self.wait(0.3)

    # ---------- 镜头 5：按桶顺序合并 ----------
    def show_merging(self):
        self.play(Transform(self.caption, make_stage_title("合并")), run_time=0.45)
        self.play(FadeOut(self.scan_pointer), run_time=0.3)
        write_pointer = make_pointer("write", POINTER_PINK)
        write_pointer.move_to(pointer_position(self.slot_positions[0]) + DOWN * 0.3)
        self.play(FadeIn(write_pointer), run_time=0.3)
        self.write_pointer = write_pointer

        status3 = make_bottom_status("第三步：按桶顺序把数倒回数组")
        self.play(Transform(self.status, status3), run_time=0.4)

        k = 0
        for b in range(5):
            for j in range(len(self.bucket_items[b])):
                x = self.bucket_items[b][j]
                cell_in_bucket = self.bucket_cells[b][j]
                text = Text(f"把 {x} 写回第 {k} 格", font=FONT, font_size=30, color=WHITE)
                text.move_to(EXPLANATION_Y_MID)
                self.play(
                    self.write_pointer.animate.move_to(pointer_position(self.slot_positions[k]) + DOWN * 0.3),
                    color_cell(cell_in_bucket, COMPARE_FILL, "#fde68a"),
                    Transform(self.comparison_text, text),
                    run_time=0.35,
                )
                number = self.attach_number(self.cells[k], x)
                self.play(
                    FadeIn(number, shift=UP * 0.15),
                    mark_sorted(self.cells[k]),
                    FadeOut(cell_in_bucket),
                    run_time=0.4,
                )
                k += 1

        # 完成：结果 + 收尾（完整有序结果由数组格展示，中带放短文案避免超屏）
        self.play(FadeOut(self.write_pointer), FadeOut(self.indices), FadeOut(self.status), run_time=0.5)
        final_text = make_final_caption("排序完成", font_size=30)
        final_text.move_to(EXPLANATION_Y_MID)
        self.play(Transform(self.comparison_text, final_text), run_time=0.5)
        self.wait(0.7)

    # ---------- 镜头 6：代码映射 + 复杂度 ----------
    def show_code_mapping(self):
        # 桶区退场（桶内数字已全部倒出，空桶无可读信息）
        buckets_group = VGroup(*[b.group for b in self.buckets])
        # 数组（有序结果）移到顶部居中作锚点；完成文案完成使命后淡出
        self.play(
            FadeOut(buckets_group),
            FadeOut(self.comparison_text),
            run_time=0.5,
        )
        self.play(self.array_group.animate.scale(0.6).move_to(UP * 1.7), run_time=0.7)
        code_lines = [
            "for (int x : a) bucket[x / 20].push_back(x);",
            "for (int i = 0; i < 5; ++i) {",
            "    sort(bucket[i].begin(), bucket[i].end());",
            "}",
            "int k = 0;",
            "for (int i = 0; i < 5; ++i) {",
            "    for (int x : bucket[i]) a[k++] = x;",
            "}",
        ]
        complexity_lines = [
            "平均 O(n + k) · 空间 O(n + k)",
            "最坏：全部挤进一个桶 → O(n²)",
        ]
        show_code_panel(
            self,
            code_lines,
            complexity_lines,
            VGroup(),
            left_layout="preset",
            complexity_anchor="right",
            complexity_size=24,
            complexity_buff=0.4,
            code_size=20,
            code_buff=0.15,
            code_position=DOWN * 0.3,
        )

    # ---------- 工具 ----------
    def attach_number(self, cell, value):
        """给数组格重新填入数字（分桶时已淡出），返回待 FadeIn 的对象。"""
        number = Text(
            str(value),
            font=FONT,
            weight="BOLD",
            font_size=ARRAY_NUMBER_SIZE,
            color=WHITE,
        )
        number.move_to(cell[0].get_center())
        cell.add(number)
        return number
