from __future__ import annotations

import os
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

TEST_ORIGIN = "http://127.0.0.1:5199"
os.environ["APP_CORS_ORIGINS"] = TEST_ORIGIN

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def main() -> None:
    with TestClient(app) as client:
        health = client.get("/api/health", headers={"Origin": TEST_ORIGIN})
        assert health.status_code == 200, health.text
        assert health.json() == {"status": "ok"}
        assert health.headers.get("access-control-allow-origin") == TEST_ORIGIN

        judge = client.get("/api/judge")
        assert judge.status_code == 200, judge.text
        assert judge.json().get("name")

        problems = client.get("/api/problems")
        assert problems.status_code == 200, problems.text
        problem_list = problems.json()
        assert problem_list, "Problem list is empty."

        problem_id = problem_list[0]["id"]
        detail = client.get(f"/api/problems/{problem_id}")
        assert detail.status_code == 200, detail.text
        assert detail.json()["id"] == problem_id

        stats = client.get("/api/stats/submissions")
        assert stats.status_code == 200, stats.text
        assert "total_submissions" in stats.json()

    print(f"API smoke test passed: problems={len(problem_list)}, cors={TEST_ORIGIN}")


if __name__ == "__main__":
    main()
