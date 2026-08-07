from __future__ import annotations

import argparse
import ast
from pathlib import Path
import sys


FORBIDDEN_TOKENS = ("range(", "def ", "elif ", "lambda ", "None", "True", "False")


def extract_code_lines(tree: ast.AST) -> list[tuple[int, list[str]]]:
    blocks: list[tuple[int, list[str]]] = []
    for node in ast.walk(tree):
        targets: list[ast.expr] = []
        if isinstance(node, ast.Assign):
            targets = node.targets
            value = node.value
        elif isinstance(node, ast.AnnAssign):
            targets = [node.target]
            value = node.value
        else:
            continue

        if not any(isinstance(target, ast.Name) and target.id == "code_lines" for target in targets):
            continue
        if not isinstance(value, (ast.List, ast.Tuple)):
            continue
        lines = [item.value for item in value.elts if isinstance(item, ast.Constant) and isinstance(item.value, str)]
        blocks.append((node.lineno, lines))
    return blocks


def inspect_file(path: Path) -> list[str]:
    try:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    except (OSError, SyntaxError) as error:
        return [f"{path}: cannot parse scene: {error}"]

    blocks = extract_code_lines(tree)
    if not blocks:
        return [f"{path}: no code_lines block found"]

    issues: list[str] = []
    for line_number, lines in blocks:
        if not 3 <= len(lines) <= 10:
            issues.append(f"{path}:{line_number}: code_lines has {len(lines)} lines; expected 3-10")
        for index, line in enumerate(lines, start=1):
            if any(token in line for token in FORBIDDEN_TOKENS):
                issues.append(f"{path}:{line_number}+{index}: Python-only token in student code: {line!r}")
            stripped = line.strip()
            if (stripped.startswith("for ") and not stripped.startswith("for (")) or (
                stripped.startswith("while ") and not stripped.startswith("while (")
            ) or (stripped.startswith("if ") and not stripped.startswith("if (")):
                issues.append(f"{path}:{line_number}+{index}: control statement lacks C++ parentheses: {line!r}")
            if stripped.startswith("print("):
                issues.append(f"{path}:{line_number}+{index}: Python-style statement in student code: {line!r}")
    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description="Check student-visible Manim code_lines blocks for C++ syntax markers.")
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()

    issues: list[str] = []
    for path in args.files:
        issues.extend(inspect_file(path))

    if issues:
        print("VIDEO CODE CHECK: FAIL")
        print("\n".join(issues))
        return 1

    print(f"VIDEO CODE CHECK: PASS ({len(args.files)} scene files)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
