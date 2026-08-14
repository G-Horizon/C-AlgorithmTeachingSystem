#!/usr/bin/env python3
"""静态自检场景文件：套骨架 / 引公共件 / 合法 C++ code_lines。

用法：
    python .claude/skills/algorithm-manim-builder/scripts/check_scene_skeleton.py \
        manim/scenes/sorting/selection_sort_v2_scene.py

任意一项失败返回非 0。检查项：
  1. 场景可被 Python 解析（语法合法）。
  2. 场景类名符合 `<Topic>Visualization` 且含 `construct` 方法。
  3. 场景至少 import 一个公共件（scene_shell / code_panel / stage_bars /
     array_widgets / theme）；骨架库（skeletons/）下的骨架豁免此条。
  4. 学生可见 `code_lines` 块合法（3~10 行、C++ 语法标记）——
     复用 algorithm-video-quality-reviewer 的 check_student_code.py；
     该脚本缺失时跳过第 4 项并提示。
"""
from __future__ import annotations

import argparse
import ast
import subprocess
import sys
from pathlib import Path

# skill 位于 .claude/skills/algorithm-manim-builder/scripts/，
# 仓库根是它的第 5 级父目录（scripts → …builder → skills → .claude → 仓库根）
ROOT = Path(__file__).resolve().parents[4]
COMMON_WIDGETS = ("scene_shell", "code_panel", "stage_bars", "array_widgets", "theme")
REVIEWER_SCRIPT = ROOT / ".claude" / "skills" / "algorithm-video-quality-reviewer" / "scripts" / "check_student_code.py"

# 公共件导出的合法符号（防止 `from theme import WHITE` 这类反复踩的坑）
THEME_SYMBOLS = {
    "FONT", "MONO_FONT", "BACKGROUND", "CELL_FILL", "CELL_STROKE",
    "COMPARE_FILL", "SWAP_FILL", "SORTED_FILL", "POINTER_BLUE", "POINTER_PINK",
    "LARGEST_FILL", "LARGEST_STROKE", "MUTED",
}
ARRAY_WIDGETS_SYMBOLS = {
    "make_array_cell", "make_indices", "make_pointer", "pointer_position",
    "place_pointer", "color_cell", "reset_cell", "mark_sorted",
}


def inspect_scene(path: Path) -> list[str]:
    issues: list[str] = []
    try:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    except (OSError, SyntaxError) as error:
        return [f"{path}: cannot parse scene: {error}"]

    scene_classes = [
        node
        for node in tree.body
        if isinstance(node, ast.ClassDef)
        and ("Visualization" in node.name or "Skeleton" in node.name)
    ]
    if not scene_classes:
        issues.append(f"{path}: no class containing *Visualization or *Skeleton")
    else:
        for cls in scene_classes:
            if not any(isinstance(n, ast.FunctionDef) and n.name == "construct" for n in cls.body):
                issues.append(f"{path}: class {cls.name} missing construct method")

    imported: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                imported.add(node.module)
    used_widgets = imported & set(COMMON_WIDGETS)
    is_skeleton = path.resolve().parent.name == "skeletons"
    if not used_widgets and not is_skeleton:
        issues.append(f"{path}: scene does not import any common widget {COMMON_WIDGETS}")

    # 校验 from theme / from array_widgets 导入的符号是否真实存在
    for node in ast.walk(tree):
        if not isinstance(node, ast.ImportFrom) or node.module not in ("theme", "array_widgets"):
            continue
        valid = THEME_SYMBOLS if node.module == "theme" else ARRAY_WIDGETS_SYMBOLS
        for alias in node.names:
            if alias.name != "*" and alias.name not in valid:
                issues.append(
                    f"{path}: import from {node.module} has undefined symbol {alias.name!r} "
                    f"(valid: {sorted(valid)})"
                )

    return issues


def check_student_code(path: Path) -> list[str]:
    if not REVIEWER_SCRIPT.exists():
        return [f"{path}: reviewer check_student_code.py not found, skipping code_lines check"]
    result = subprocess.run(
        [sys.executable, str(REVIEWER_SCRIPT), str(path)],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        return [f"{path}: student code check FAILED:\n{result.stdout}"]
    return []


def main() -> int:
    parser = argparse.ArgumentParser(description="Static-check a scene file against skeleton/widget conventions.")
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()

    all_issues: list[str] = []
    for path in args.files:
        all_issues.extend(inspect_scene(path))
        all_issues.extend(check_student_code(path))

    if all_issues:
        print("SCENE SKELETON CHECK: FAIL")
        print("\n".join(all_issues))
        return 1
    print(f"SCENE SKELETON CHECK: PASS ({len(args.files)} scene files)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
