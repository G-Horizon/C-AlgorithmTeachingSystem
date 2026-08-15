import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  ClipboardCheck,
  Code2,
  FileTerminal,
  FlaskConical,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Lock,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Wand2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Editor, { type OnMount } from "@monaco-editor/react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Navigate, NavLink, Route, Routes, useLocation, useParams } from "react-router-dom";
import { chapters, findProblem, firstLessonPath, type Chapter, type Lesson, type Problem } from "./data/curriculum";
import { useAppSettings } from "./ThemeContext";
import { MarkdownText } from "./MarkdownText";
import StreamingVideo from "./StreamingVideo";
import { progressKey } from "./accounts";
import { useAccountApi } from "./AccountContext";
import {
  getChapterSummaryQuiz,
  getProblemGuide,
  type ChapterReviewPack,
  type ChapterSummaryQuiz,
  type ProblemGuide,
} from "./data/support";
import {
  createBfsLevelExpansionSpec,
  BFS_LEVEL_EXPANSION_NODES,
  BFS_LEVEL_EXPANSION_EDGES,
  BFS_LEVEL_EXPANSION_START,
} from "./bfsLevelExpansionSpec";
import { createClimbStairsSpec, CLIMB_STAIRS_N } from "./climbStairsSpec";
import { createBubbleSortSpec } from "./bubbleSortSpec";
import { BUBBLE_SORT_DEMO_VALUES } from "./bubbleSortShared";
import { createRecursionSumSpec, RECURSION_SUM_N } from "./recursionSumSpec";
import { createGridBfsSpec } from "./gridBfsSpec";
import { createBigIntAdditionSpec } from "./bigIntAdditionSpec";
import { createActivitySelectionSpec } from "./activitySelectionSpec";

const BubbleSortGuidedExperience = lazy(() => import("./BubbleSortGuidedExperience"));
const SelectionSortGuidedExperience = lazy(() => import("./SelectionSortGuidedExperience"));
const GuidedInteractiveLab = lazy(() => import("./GuidedInteractiveLab"));
const PixiSequenceInteractiveTemplate = lazy(() => import("./PixiSequenceInteractiveTemplate"));
const PixiGraphInteractiveTemplate = lazy(() => import("./PixiGraphInteractiveTemplate"));
const PixiTableInteractiveTemplate = lazy(() => import("./PixiTableInteractiveTemplate"));
const PixiRecursionInteractiveTemplate = lazy(() => import("./PixiRecursionInteractiveTemplate"));
const PixiGridInteractiveTemplate = lazy(() => import("./PixiGridInteractiveTemplate"));
const PixiNumberArrayInteractiveTemplate = lazy(() => import("./PixiNumberArrayInteractiveTemplate"));
const PixiIntervalInteractiveTemplate = lazy(() => import("./PixiIntervalInteractiveTemplate"));
const GenerateAgentPage = lazy(() => import("./GenerateAgentPage"));
const SettingsPage = lazy(() => import("./SettingsPage"));
const TemplateShowcasePage = lazy(() => import("./TemplateShowcasePage"));
const SpecLabPage = lazy(() => import("./SpecLabPage"));
const AgentOutputGalleryPage = lazy(() => import("./AgentOutputGalleryPage"));

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
const DRAFT_PREFIX = "algorithm-learning:draft:";
const HISTORY_PREFIX = "algorithm-learning:history:";
const SIDEBAR_COLLAPSED_KEY = "algorithm-learning:sidebar-collapsed:v1";
const LAST_LESSON_KEY = "algorithm-learning:last-lesson:v1";
const HISTORY_LIMIT = 8;
const DASHBOARD_SUBMISSION_LIMIT = 100;

function normalizeApiBaseUrl(value: string | undefined): string {
  const configured = value?.trim();
  if (!configured) {
    return DEFAULT_API_BASE_URL;
  }
  if (configured === "/") {
    return "";
  }
  return configured.replace(/\/+$/, "");
}

const LESSON_PATH_PATTERN = /^\/chapters\/[^/]+\/lessons\/[^/]+$/;

function saveLastLessonPath(pathname: string) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(LAST_LESSON_KEY, pathname);
  } catch {
    // 忽略存储异常
  }
}

function lastLessonPathOr(fallback: string): string {
  if (typeof window === "undefined") {
    return fallback;
  }
  try {
    const saved = window.localStorage.getItem(LAST_LESSON_KEY);
    if (saved && LESSON_PATH_PATTERN.test(saved)) {
      return saved;
    }
  } catch {
    // 忽略存储异常
  }
  return fallback;
}

const DEMO_STUDENT_PROFILES: DemoStudentProfile[] = [
  { id: "lin", name: "林一航", group: "A 组" },
  { id: "momo", name: "莫小满", group: "A 组" },
  { id: "chen", name: "陈序", group: "B 组" },
  { id: "yue", name: "岳晴", group: "B 组" },
  { id: "anon-1", name: "演示学生 1", group: "体验组" },
  { id: "anon-2", name: "演示学生 2", group: "体验组" },
];

function App() {
  const location = useLocation();
  const isLessonRoute = /^\/chapters\/[^/]+\/lessons\/[^/]+$/.test(location.pathname);
  const { activeAccountId } = useAccountApi();
  const learning = useLearningProgress(activeAccountId);
  const { settings, updateSettings } = useAppSettings();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => settings.sidebarCollapsed);
  const [lessonSidebarExpanded, setLessonSidebarExpanded] = useState(false);
  const sidebarIsCollapsed = isLessonRoute ? !lessonSidebarExpanded : sidebarCollapsed;
  const courseSummary = useMemo(
    () => summarizeCourseProgress(chapters, learning.progress),
    [learning.progress],
  );
  const continuePath = useMemo(
    () => findContinuePath(chapters, learning.progress),
    [learning.progress],
  );

  useEffect(() => {
    setSidebarCollapsed(settings.sidebarCollapsed);
  }, [settings.sidebarCollapsed]);

  useEffect(() => {
    saveSidebarCollapsed(sidebarCollapsed);
  }, [sidebarCollapsed]);

  useEffect(() => {
    setLessonSidebarExpanded(false);
  }, [location.pathname]);

  useEffect(() => {
    if (LESSON_PATH_PATTERN.test(location.pathname)) {
      saveLastLessonPath(location.pathname);
    }
  }, [location.pathname]);

  return (
    <div
      className={`app-shell ${sidebarIsCollapsed ? "sidebar-collapsed" : ""} ${
        isLessonRoute ? "lesson-focus-shell" : ""
      }`}
    >
      <aside className="sidebar" aria-label="课程导航">
        <div className="sidebar-top">
          <div className="brand">
          <div className="brand-mark">C++</div>
          <div>
            <p className="eyebrow">算法可视化</p>
            <h1>学习工作台</h1>
          </div>
          </div>
          <button
            type="button"
            className={`sidebar-toggle ${sidebarIsCollapsed ? "" : "expanded"}`}
            aria-label={sidebarIsCollapsed ? "展开章节导航" : "收起章节导航"}
            aria-expanded={!sidebarIsCollapsed}
            title={sidebarIsCollapsed ? "展开章节导航" : "收起章节导航"}
            onClick={() =>
              isLessonRoute
                ? setLessonSidebarExpanded((current) => !current)
                : setSidebarCollapsed((current) => {
                    const next = !current;
                    updateSettings({ sidebarCollapsed: next });
                    return next;
                  })
            }
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <section className="learning-overview" aria-label="学习进度">
          <div className="learning-overview-head">
            <span>学习进度</span>
            <strong>{courseSummary.percent}%</strong>
          </div>
          <div className="progress-meter" aria-hidden="true">
            <span style={{ width: `${courseSummary.percent}%` }} />
          </div>
          <p>
            {courseSummary.completedLessons}/{courseSummary.totalLessons} 课时 ·{" "}
            {courseSummary.acceptedProblems}/{courseSummary.totalProblems} 题已通过
          </p>
          <NavLink className="continue-learning-link" to={continuePath}>
            <PlayCircle size={16} />
            继续学习
          </NavLink>
        </section>

        <nav className="utility-nav" aria-label="工作台导航">
          <NavLink
            to="/generate"
            title="动画生成控制台"
            aria-label="动画生成控制台"
            className={({ isActive }) => `chapter-link utility-link ${isActive ? "active" : ""}`}
          >
            <Wand2 size={18} />
            <span>
              <strong>动画生成</strong>
              <small>Agent 实时生成互动实验</small>
            </span>
          </NavLink>
          <NavLink
            to="/settings"
            title="工作台设置"
            aria-label="工作台设置"
            className={({ isActive }) => `chapter-link utility-link ${isActive ? "active" : ""}`}
          >
            <Settings size={18} />
            <span>
              <strong>设置</strong>
              <small>主题、侧栏和演示偏好</small>
            </span>
          </NavLink>
        </nav>

        <nav className="chapter-nav" aria-label="章节导航">
          {chapters.map((chapter) => {
            const Icon = chapter.icon;
            const lesson = chapter.lessons[0];
            const chapterSummary = summarizeChapterProgress(chapter, learning.progress);
            const to = lesson
              ? `/chapters/${chapter.id}/lessons/${lesson.id}`
              : `/chapters/${chapter.id}`;

            return (
              <NavLink
                key={chapter.id}
                to={to}
                title={`${chapter.order}. ${chapter.title}`}
                aria-label={`${chapter.order}. ${chapter.title}`}
                className={({ isActive }) =>
                  `chapter-link ${isActive ? "active" : ""} ${chapter.status}`
                }
              >
                <Icon size={18} />
                <span>
                  <strong>
                    {chapter.order}. {chapter.title}
                  </strong>
                  <small>{chapter.subtitle}</small>
                  <span className="chapter-progress-mini" aria-hidden="true">
                    <span style={{ width: `${chapterSummary.percent}%` }} />
                  </span>
                  <small className="chapter-progress-text">
                    {chapterSummary.completedLessons}/{chapterSummary.totalLessons} 课时 ·{" "}
                    {chapterSummary.acceptedProblems}/{chapterSummary.totalProblems} 题
                  </small>
                </span>
              </NavLink>
            );
          })}
        </nav>
      </aside>

            <main className="workspace">
        <Suspense
          fallback={
            <div className="route-loading" role="status">
              <Code2 size={26} />
              <strong>正在加载页面…</strong>
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Navigate to={lastLessonPathOr(firstLessonPath)} replace />} />
            <Route path="/generate" element={<GenerateAgentPage />} />
            <Route path="/stats" element={<StatsDashboard />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/interactive/sequence-demo" element={<SequenceDemoPage />} />
            <Route path="/interactive/recursion-demo" element={<RecursionDemoPage />} />
            <Route path="/interactive/grid-demo" element={<GridDemoPage />} />
            <Route path="/interactive/bigint-demo" element={<BigIntDemoPage />} />
            <Route path="/interactive/interval-demo" element={<IntervalDemoPage />} />
            <Route path="/interactive/showcase" element={<TemplateShowcasePage />} />
            <Route path="/interactive/spec-lab" element={<SpecLabPage />} />
            <Route path="/interactive/agent-output" element={<AgentOutputGalleryPage />} />
            <Route path="/chapters/:chapterId" element={<ChapterPlaceholder />} />
            <Route
              path="/chapters/:chapterId/lessons/:lessonId"
              element={
                <LessonPage
                  progress={learning.progress}
                  onSetLessonComplete={learning.setLessonComplete}
                  onUpdateLessonSections={learning.updateLessonSections}
                />
              }
            />
            <Route
              path="/problems/:problemId"
              element={
                <ProblemPage
                  progress={learning.progress}
                  onProblemAccepted={learning.markProblemAccepted}
                />
              }
            />
            <Route
              path="/problems/:problemId/submissions/:submissionId"
              element={<SubmissionDetailPage />}
            />
            <Route path="*" element={<Navigate to={lastLessonPathOr(firstLessonPath)} replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

function SequenceDemoPage() {
  const spec = useMemo(
    () => createBubbleSortSpec(BUBBLE_SORT_DEMO_VALUES),
    [],
  );
  return (
    <main className="demo-view">
      <PixiSequenceInteractiveTemplate spec={spec} regenerateSpec={createBubbleSortSpec} />
    </main>
  );
}

function RecursionDemoPage() {
  const spec = useMemo(() => createRecursionSumSpec(RECURSION_SUM_N), []);
  return (
    <main className="demo-view">
      <PixiRecursionInteractiveTemplate spec={spec} />
    </main>
  );
}

function GridDemoPage() {
  const spec = useMemo(() => createGridBfsSpec(), []);
  return (
    <main className="demo-view">
      <PixiGridInteractiveTemplate spec={spec} />
    </main>
  );
}

function BigIntDemoPage() {
  const spec = useMemo(() => createBigIntAdditionSpec(), []);
  return (
    <main className="demo-view">
      <PixiNumberArrayInteractiveTemplate spec={spec} />
    </main>
  );
}

function IntervalDemoPage() {
  const spec = useMemo(() => createActivitySelectionSpec(), []);
  return (
    <main className="demo-view">
      <PixiIntervalInteractiveTemplate spec={spec} />
    </main>
  );
}

function ChapterPlaceholder() {
  const { chapterId } = useParams();
  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[0];
  const Icon = chapter.icon;

  return (
    <section className="placeholder-view">
      <Icon size={34} />
      <p className="eyebrow">第 {chapter.order} 章</p>
      <h2>{chapter.title}</h2>
      <p>{chapter.subtitle}</p>
      <div className="next-strip">
        <CircleDot size={18} />
        <span>该章节的视频、讲义与练习将在排序章节样板完成后继续补齐。</span>
      </div>
    </section>
  );
}


type LessonSectionId = "media" | "video" | "handout" | "practice" | "quiz" | "challenge" | "next";

const LESSON_SECTION_IDS: readonly LessonSectionId[] = ["media", "video", "handout", "practice", "quiz", "challenge", "next"];

type LessonSectionsState = {
  active: LessonSectionId;
  passed: LessonSectionId[];
};

/** Return the stored section state only when it is valid for this lesson's section list. */
function validStoredSections(
  stored: LessonSectionsState | undefined,
  sectionList: LessonSectionId[],
): LessonSectionsState | null {
  if (!stored || !sectionList.includes(stored.active)) {
    return null;
  }
  return {
    active: stored.active,
    passed: stored.passed.filter((id) => sectionList.includes(id)),
  };
}

const LESSON_SECTION_META: Record<LessonSectionId, { title: string; icon: LucideIcon }> = {
  media: { title: "演示与互动", icon: FlaskConical },
  video: { title: "视频讲解", icon: PlayCircle },
  handout: { title: "讲义与代码", icon: BookOpen },
  practice: { title: "章节练习", icon: ListChecks },
  quiz: { title: "收束小测", icon: ClipboardCheck },
  challenge: { title: "实战演练", icon: Target },
  next: { title: "下一课", icon: ArrowRight },
};

type LessonPageProps = {
  progress: LearningProgress;
  onSetLessonComplete: (lessonId: string, complete: boolean) => void;
  onUpdateLessonSections: (lessonId: string, state: LessonSectionsState) => void;
};

﻿function LessonCodeBlock({ code }: { code: string }) {
  const { settings } = useAppSettings();
  const normalized = useMemo(
    () => code.replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, ""),
    [code],
  );
  const lineCount = useMemo(() => normalized.split("\n").length, [normalized]);
  const editorHeight = useMemo(() => Math.min(30 + lineCount * 22, 460), [lineCount]);
  return (
    <div className="code-block-monaco">
      <Editor
        height={editorHeight}
        language="cpp"
        theme={settings.theme === "dark" ? "bubble-dark" : "bubble-light"}
        value={normalized}
        loading={<div className="editor-loading">代码加载中...</div>}
        options={{
          automaticLayout: true,
          fontFamily: 'Consolas, "Cascadia Code", monospace',
          fontSize: 13,
          lineHeight: 22,
          insertSpaces: true,
          lineNumbers: "on",
          minimap: { enabled: false },
          readOnly: true,
          renderLineHighlight: "none",
          scrollBeyondLastLine: false,
          scrollbar: { vertical: "hidden", horizontal: "auto" },
          tabSize: 4,
          wordWrap: "off",
        }}
      />
    </div>
  );
}

function LessonPage({
  progress,
  onSetLessonComplete,
  onUpdateLessonSections,
}: LessonPageProps) {
  const { settings } = useAppSettings();
  const { chapterId, lessonId } = useParams();
  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[1];
  const lesson = chapter.lessons.find((item) => item.id === lessonId) ?? chapter.lessons[0];
  const hasInteractiveLab =
    lesson.id === "bubble-sort" ||
    lesson.id === "selection-sort" ||
    lesson.id === "bfs-level-expansion" ||
    lesson.id === "recurrence-climb-stairs" ||
    lesson.id === "recursion-call-stack" ||
    lesson.id === "bfs-grid" ||
    lesson.id === "big-integer-addition" ||
    lesson.id === "greedy-activity-selection";
  const firstSection: LessonSectionId = hasInteractiveLab ? "media" : "video";
  const sectionList = useMemo<LessonSectionId[]>(() => {
    const base: LessonSectionId[] = [firstSection, "handout", "practice", "quiz"];
    const hasChallenge = (lesson.challengeProblems?.length ?? 0) > 0;
    return hasChallenge ? [...base, "challenge", "next"] : [...base, "next"];
  }, [firstSection, lesson.challengeProblems]);
  const graphSpec = useMemo(
    () =>
      createBfsLevelExpansionSpec(
        BFS_LEVEL_EXPANSION_NODES,
        BFS_LEVEL_EXPANSION_EDGES,
        BFS_LEVEL_EXPANSION_START,
      ),
    [],
  );
  const tableSpec = useMemo(() => createClimbStairsSpec(CLIMB_STAIRS_N), []);
  const recursionSpec = useMemo(() => createRecursionSumSpec(RECURSION_SUM_N), []);
  const gridSpec = useMemo(() => createGridBfsSpec(), []);
  const bigIntSpec = useMemo(() => createBigIntAdditionSpec(), []);
  const intervalSpec = useMemo(() => createActivitySelectionSpec(), []);
  const sectionContentRef = useRef<HTMLDivElement>(null);

  // Keep the latest progress handy so switching lessons restores the saved
  // section state without re-running on every progress update.
  const progressRef = useRef(progress);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const restoredSections = validStoredSections(progress.lessonSections?.[lesson.id], sectionList);

  const [lessonPickerOpen, setLessonPickerOpen] = useState(false);
  const [lessonPickerClosing, setLessonPickerClosing] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const closeLessonPicker = useCallback(() => {
    if (!lessonPickerOpen) {
      return;
    }
    setLessonPickerClosing(true);
    window.setTimeout(() => {
      setLessonPickerOpen(false);
      setLessonPickerClosing(false);
    }, 150);
  }, [lessonPickerOpen]);

  const toggleLessonPicker = useCallback(() => {
    if (lessonPickerOpen) {
      closeLessonPicker();
    } else {
      setLessonPickerClosing(false);
      setLessonPickerOpen(true);
    }
  }, [lessonPickerOpen, closeLessonPicker]);

  useEffect(() => {
    if (!lessonPickerOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      const el = pickerRef.current;
      if (el && !el.contains(event.target as Node)) {
        closeLessonPicker();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [lessonPickerOpen, closeLessonPicker]);

  const [activeSection, setActiveSection] = useState<LessonSectionId>(
    () => restoredSections?.active ?? firstSection,
  );
  const [passedSections, setPassedSections] = useState<Set<LessonSectionId>>(
    () => new Set(restoredSections?.passed ?? []),
  );

  // When switching lessons in place, restore that lesson's saved section state.
  useEffect(() => {
    setLessonPickerOpen(false);
    setLessonPickerClosing(false);
    const stored = validStoredSections(progressRef.current.lessonSections?.[lesson.id], sectionList);
    setActiveSection(stored?.active ?? firstSection);
    setPassedSections(new Set(stored?.passed ?? []));
  }, [chapterId, lessonId, firstSection, sectionList, lesson.id]);

  // Persist active section + passed sections so returning from a problem
  // does not reset the learning path and force re-watching the video.
  useEffect(() => {
    onUpdateLessonSections(lesson.id, {
      active: activeSection,
      passed: Array.from(passedSections),
    });
  }, [lesson.id, activeSection, passedSections, onUpdateLessonSections]);

  const lessonProgress = summarizeLessonProgress(lesson, progress);
  const challengeProblems = useMemo(() => lesson.challengeProblems ?? [], [lesson.challengeProblems]);
  const hasChallenge = challengeProblems.length > 0;
  const challengeProgress = useMemo(
    () => ({
      totalProblems: challengeProblems.length,
      acceptedProblems: challengeProblems.filter((problem) => progress.acceptedProblems[problem.id]).length,
    }),
    [challengeProblems, progress.acceptedProblems],
  );
  const nextLessonPath = findNextLessonPath(chapter.id, lesson.id);
  const chapterQuiz = getChapterSummaryQuiz(chapter.id);
  const chapterProblemById = useMemo(() => {
    const next = new Map<string, { id: string; title: string }>();
    chapter.lessons.forEach((lesson) => {
      lesson.problems.forEach((problem) => {
        if (!next.has(problem.id)) {
          next.set(problem.id, { id: problem.id, title: problem.title });
        }
      });
    });
    return next;
  }, [chapter]);
  const recommendedProblem = lesson.problems.find((problem) => !progress.acceptedProblems[problem.id]);
  const recommendedPath = recommendedProblem
    ? `/problems/${recommendedProblem.id}`
    : nextLessonPath ?? "/stats";
  const recommendedLabel = recommendedProblem
    ? "继续练习"
    : nextLessonPath
      ? "进入下一课"
      : "查看统计看板";
  const isInteractiveFocus = activeSection === "media" && hasInteractiveLab;
  const isLessonFocus = true;

  const nextLesson = useMemo(() => {
    if (!nextLessonPath) {
      return null;
    }
    const match = nextLessonPath.match(/\/chapters\/([^/]+)\/lessons\/([^/]+)/);
    if (!match) {
      return null;
    }
    const targetChapter = chapters.find((item) => item.id === match[1]);
    return targetChapter?.lessons.find((item) => item.id === match[2]) ?? null;
  }, [nextLessonPath]);

  const markSectionPassed = useCallback((id: LessonSectionId) => {
    setPassedSections((current) => {
      if (current.has(id)) {
        return current;
      }
      const next = new Set(current);
      next.add(id);
      return next;
    });
  }, []);

  const isSectionPassed = useCallback(
    (id: LessonSectionId): boolean => {
      if (lessonProgress.completed) {
        return true;
      }
      if (passedSections.has(id)) {
        return true;
      }
      if (id === "practice") {
        return lessonProgress.acceptedProblems > 0;
      }
      if (id === "challenge") {
        return challengeProblems.length === 0 || challengeProgress.acceptedProblems > 0;
      }
      return false;
    },
    [challengeProblems, challengeProgress.acceptedProblems, lessonProgress.acceptedProblems, lessonProgress.completed, passedSections],
  );

  const isSectionUnlocked = useCallback(
    (id: LessonSectionId): boolean => {
      if (id === activeSection) {
        return true;
      }
      const idIndex = sectionList.indexOf(id);
      if (idIndex < 0) {
        return false;
      }
      for (let index = 0; index < idIndex; index += 1) {
        if (!isSectionPassed(sectionList[index])) {
          return false;
        }
      }
      return true;
    },
    [activeSection, isSectionPassed, sectionList],
  );

  const goToSection = useCallback((id: LessonSectionId) => {
    setActiveSection(id);
    requestAnimationFrame(() => {
      sectionContentRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const handleMediaComplete = useCallback(() => {
    markSectionPassed(hasInteractiveLab ? "media" : "video");
  }, [hasInteractiveLab, markSectionPassed]);

  const handleVideoEnded = useCallback(() => {
    markSectionPassed("video");
  }, [markSectionPassed]);

  const handleHandoutDone = useCallback(() => {
    markSectionPassed("handout");
    goToSection("practice");
  }, [goToSection, markSectionPassed]);

  const handleQuizComplete = useCallback(() => {
    markSectionPassed("quiz");
  }, [markSectionPassed]);

  if (!lesson) {
    return <Navigate to={firstLessonPath} replace />;
  }

  const activeIndex = sectionList.indexOf(activeSection);
  const nextSection =
    activeIndex >= 0 && activeIndex < sectionList.length - 1 ? sectionList[activeIndex + 1] : null;
  const activeSectionPassed = isSectionPassed(activeSection);
  const showGuidance = activeSection !== "next" && activeSectionPassed && nextSection !== null;

  const lessonSwitches = chapter.lessons.map((item) => {
    const itemProgress = summarizeLessonProgress(item, progress);
    return (
      <NavLink
        className={({ isActive }) =>
          `lesson-switch ${isActive ? "active" : ""} ${itemProgress.completed ? "completed" : ""}`
        }
        key={item.id}
        to={`/chapters/${chapter.id}/lessons/${item.id}`}
      >
        <span>{item.title}</span>
        <span className="switch-meta">
          {itemProgress.completed && <CheckCircle2 size={15} />}
          <ChevronRight size={16} />
        </span>
      </NavLink>
    );
  });

  const lessonSupport = (
    <>
      <section className="notes-grid">
        <article>
          <div className="section-title">
            <BookOpen size={18} />
            <h3>理解路径</h3>
          </div>
          <ol className="steps">
            {lesson.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <section className="concept-band" aria-label="核心概念">
            {lesson.concepts.map((concept) => (
              <span key={concept}>{concept}</span>
            ))}
          </section>
        </article>

        <article>
          <div className="section-title">
            <Code2 size={18} />
            <h3>C++ 代码</h3>
          </div>
          <LessonCodeBlock code={lesson.code} />
        </article>
      </section>
    </>
  );

  const problemCards = lesson.problems.map((problem) => {
    const accepted = Boolean(progress.acceptedProblems[problem.id]);
    return (
      <article className={`problem-card ${accepted ? "accepted" : ""}`} key={problem.id}>
        <div>
          <div className="problem-card-topline">
            <span className={`difficulty ${problem.difficulty}`}>{problem.difficulty}</span>
            <span className={`problem-state ${accepted ? "accepted" : ""}`}>
              {accepted ? "已通过" : "待练习"}
            </span>
          </div>
          <h4>{problem.title}</h4>
          <p>{problem.focus}</p>
        </div>
        <NavLink className={`problem-action ${accepted ? "accepted" : ""}`} to={`/problems/${problem.id}`}>
          {accepted ? <CheckCircle2 size={16} /> : <FlaskConical size={16} />}
          {accepted ? "查看题目" : "开始练习"}
        </NavLink>
      </article>
    );
  });

  const challengeProblemCards = challengeProblems.map((problem) => {
    const accepted = Boolean(progress.acceptedProblems[problem.id]);
    return (
      <article className={`problem-card ${accepted ? "accepted" : ""}`} key={problem.id}>
        <div>
          <div className="problem-card-topline">
            <span className={`difficulty ${problem.difficulty}`}>{problem.difficulty}</span>
            <span className={`problem-state ${accepted ? "accepted" : ""}`}>
              {accepted ? "已通过" : "待挑战"}
            </span>
          </div>
          <h4>{problem.title}</h4>
          <p>{problem.focus}</p>
        </div>
        <NavLink
          className={`problem-action ${accepted ? "accepted" : ""}`}
          to={`/problems/${problem.id}`}
        >
          {accepted ? <CheckCircle2 size={16} /> : <Trophy size={16} />}
          {accepted ? "查看题目" : "开始挑战"}
        </NavLink>
      </article>
    );
  });
  return (
    <div
      className={`lesson-layout ${isLessonFocus ? "lesson-layout--lesson-focus" : ""} ${
        isInteractiveFocus ? "lesson-layout--focus" : ""
      }`}
    >
      <section className="lesson-main">
        {isLessonFocus && (
          <div ref={pickerRef} className="lesson-focus-toolbar">
            <button
              type="button"
              className="lesson-focus-picker-toggle"
              aria-controls="lesson-focus-picker"
              aria-expanded={lessonPickerOpen}
              onClick={toggleLessonPicker}
            >
              <BookOpen size={17} />
              <span>课时目录</span>
              <small>{chapter.lessons.length} 个小节</small>
              <ChevronRight
                size={17}
                className={`lesson-focus-picker-chevron ${lessonPickerOpen ? "open" : ""}`}
              />
            </button>
            {lessonPickerOpen && (
              <div
                id="lesson-focus-picker"
                className={`lesson-focus-picker ${lessonPickerClosing ? "closing" : ""}`}
              >
                <div className="lesson-focus-picker-head">
                  <strong>{chapter.title} · 小节</strong>
                  <span>点击即可切换课时</span>
                </div>
                <nav className="lesson-switch-list" aria-label="本章小节">
                  {lessonSwitches}
                </nav>
              </div>
            )}
          </div>
        )}

        <div className="lesson-heading">
          <div>
            <p className="eyebrow">
              第 {chapter.order} 章 / {chapter.title}
            </p>
            <h2>{lesson.title}</h2>
            <p>{lesson.summary}</p>
          </div>
          <div className="lesson-heading-actions">
            <div className="duration-pill">
              <Timer size={16} />
              {lesson.duration}
            </div>
            <button
              type="button"
              className={`complete-button ${lessonProgress.completed ? "done" : ""}`}
              onClick={() => onSetLessonComplete(lesson.id, !lessonProgress.completed)}
            >
              <CheckCircle2 size={16} />
              {lessonProgress.completed ? "已完成" : "标记完成"}
            </button>
          </div>
        </div>



        <nav className="lesson-path" aria-label="本节学习路径">
          {sectionList.map((sectionId, index) => {
            const meta = LESSON_SECTION_META[sectionId];
            const SectionIcon = meta.icon;
            const passed = isSectionPassed(sectionId);
            const isActive = activeSection === sectionId;
            const unlocked = isSectionUnlocked(sectionId);
            const previousTitle = index > 0 ? LESSON_SECTION_META[sectionList[index - 1]].title : "";
            return (
              <button
                type="button"
                key={sectionId}
                className={`lesson-path-item ${isActive ? "active" : ""} ${passed ? "passed" : ""} ${
                  unlocked ? "" : "locked"
                }`}
                disabled={!unlocked}
                aria-current={isActive ? "step" : undefined}
                title={unlocked ? `前往：${meta.title}` : `完成「${previousTitle}」后解锁`}
                onClick={() => goToSection(sectionId)}
              >
                <span className="lesson-path-icon">
                  {passed ? (
                    <CheckCircle2 size={18} />
                  ) : unlocked ? (
                    <SectionIcon size={18} />
                  ) : (
                    <Lock size={15} />
                  )}
                </span>
                <span className="lesson-path-label">{meta.title}</span>
                <span className="lesson-path-index">{index + 1}</span>
              </button>
            );
          })}
        </nav>

        {showGuidance && nextSection && (
          <div className="lesson-path-guidance" role="status">
            <Sparkles size={18} />
            <span>
              已完成「{LESSON_SECTION_META[activeSection].title}」，接下来：「
              {LESSON_SECTION_META[nextSection].title}」
            </span>
            <button type="button" onClick={() => goToSection(nextSection)}>
              进入下一部分
              <ArrowRight size={16} />
            </button>
          </div>
        )}

        <div ref={sectionContentRef} className="lesson-section-content">
          {activeSection === "media" ? (
            <Suspense
              fallback={
                <div className="interactive-lab-loading" role="status">
                  <FlaskConical size={26} />
                  <strong>正在启动 PixiJS 互动实验…</strong>
                </div>
              }
            >
              {lesson.id === "selection-sort" ? (
                <SelectionSortGuidedExperience
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                  onComplete={handleMediaComplete}
                />
              ) : lesson.id === "bfs-level-expansion" ? (
                <GuidedInteractiveLab
                  title={lesson.title}
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                >
                  <PixiGraphInteractiveTemplate spec={graphSpec} onComplete={handleMediaComplete} />
                </GuidedInteractiveLab>
              ) : lesson.id === "recurrence-climb-stairs" ? (
                <GuidedInteractiveLab
                  title={lesson.title}
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                >
                  <PixiTableInteractiveTemplate spec={tableSpec} onComplete={handleMediaComplete} />
                </GuidedInteractiveLab>
              ) : lesson.id === "recursion-call-stack" ? (
                <GuidedInteractiveLab
                  title={lesson.title}
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                >
                  <PixiRecursionInteractiveTemplate spec={recursionSpec} onComplete={handleMediaComplete} />
                </GuidedInteractiveLab>
              ) : lesson.id === "bfs-grid" ? (
                <GuidedInteractiveLab
                  title={lesson.title}
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                >
                  <PixiGridInteractiveTemplate spec={gridSpec} onComplete={handleMediaComplete} />
                </GuidedInteractiveLab>
              ) : lesson.id === "big-integer-addition" ? (
                <GuidedInteractiveLab
                  title={lesson.title}
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                >
                  <PixiNumberArrayInteractiveTemplate spec={bigIntSpec} onComplete={handleMediaComplete} />
                </GuidedInteractiveLab>
              ) : lesson.id === "greedy-activity-selection" ? (
                <GuidedInteractiveLab
                  title={lesson.title}
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                >
                  <PixiIntervalInteractiveTemplate spec={intervalSpec} onComplete={handleMediaComplete} />
                </GuidedInteractiveLab>
              ) : (
                <BubbleSortGuidedExperience
                  videoUrl={lesson.videoUrl}
                  previewImage={lesson.previewImage}
                  onComplete={handleMediaComplete}
                />
              )}
            </Suspense>
          ) : activeSection === "video" ? (
            <div className="video-panel">
              {lesson.videoUrl ? (
                <StreamingVideo
                  controls
                  preload="metadata"
                  autoPlay={settings.autoplayVideo}
                  muted={settings.autoplayVideo}
                  poster={lesson.previewImage}
                  src={lesson.videoUrl}
                  onEnded={handleVideoEnded}
                />
              ) : (
                <div className="video-production-placeholder" role="status">
                  <PlayCircle size={42} />
                  <strong>可视化视频正在制作</strong>
                  <span>本课讲义、C++ 示例和练习已可学习，成片后将在此自动接入。</span>
                </div>
              )}
            </div>
          ) : activeSection === "handout" ? (
            <>
              {lessonSupport}
              <div className="lesson-section-actions">
                <button type="button" className="lesson-section-primary" onClick={handleHandoutDone}>
                  完成本部分，进入章节练习
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : activeSection === "practice" ? (
            <>
              <div className="lesson-practice-head">
                <div>
                  <h3>章节练习</h3>
                  <p>在题目编辑器里完成并提交，获得 Accepted 后自动计入进度。</p>
                </div>
                <div className="lesson-practice-stats">
                  <span>
                    已通过
                    <strong>
                      {lessonProgress.acceptedProblems}/{lessonProgress.totalProblems}
                    </strong>
                  </span>
                </div>
              </div>
              <div className="problem-list">{problemCards}</div>
              {chapterQuiz && chapterQuiz.reviewPlan.length > 0 && (
                <ReviewPackList
                  reviewPlan={chapterQuiz.reviewPlan}
                  problemById={chapterProblemById}
                  title="回刷题包 · 基础巩固"
                  note="比章节练习更简单，先回刷基础题建立信心"
                />
              )}
              <div className="lesson-section-actions">
                {lessonProgress.acceptedProblems > 0 ? (
                  <button
                    type="button"
                    className="lesson-section-primary"
                    onClick={() => goToSection("quiz")}
                  >
                    进入收束小测
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <span className="lesson-section-hint">先通过至少一道练习，再进入收束小测。</span>
                )}
              </div>
            </>
          ) : activeSection === "quiz" ? (
            <>
              {chapterQuiz ? (
                <ChapterSummaryQuizPanel
                  quiz={chapterQuiz}
                  chapter={chapter}
                  progress={progress}
                  onAllAnswered={handleQuizComplete}
                />
              ) : null}
              <div className="lesson-section-actions">
                {isSectionPassed("quiz") ? (
                  <button
                    type="button"
                    className="lesson-section-primary"
                    onClick={() => goToSection(hasChallenge ? "challenge" : "next")}
                  >
                    {hasChallenge ? "进入实战演练" : "进入下一课"}
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <span className="lesson-section-hint">
                    {hasChallenge ? "答完全部小测题目后，即可进入实战演练。" : "答完全部小测题目后，即可进入下一课。"}
                  </span>
                )}
              </div>
            </>
          ) : activeSection === "challenge" ? (
            <>
              <div className="lesson-practice-head lesson-challenge-head">
                <div>
                  <div className="lesson-challenge-title">
                    <Trophy size={20} />
                    <h3>实战演练</h3>
                  </div>
                  <p>难度略高的竞赛进阶题，通过任意一题即可解锁「下一课」。</p>
                </div>
                <div className="lesson-practice-stats">
                  <span>
                    已通过
                    <strong>
                      {challengeProgress.acceptedProblems}/{challengeProgress.totalProblems}
                    </strong>
                  </span>
                </div>
              </div>
              <div className="problem-list">{challengeProblemCards}</div>
              <div className="lesson-section-actions">
                {isSectionPassed("challenge") ? (
                  <button
                    type="button"
                    className="lesson-section-primary"
                    onClick={() => goToSection("next")}
                  >
                    进入下一课
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <span className="lesson-section-hint">通过至少一道实战演练题后，即可进入下一课。</span>
                )}
              </div>
            </>
          ) : (
            <section className="lesson-next-card" aria-label="下一部分">
              <div className="lesson-next-card-icon">
                <Trophy size={28} />
              </div>
              <p className="eyebrow">本课学习完成</p>
              <h3>{nextLesson ? `下一课：${nextLesson.title}` : "看看你的学习成果"}</h3>
              <p>
                {nextLesson
                  ? `你已经完成了「${lesson.title}」，可以继续学习「${nextLesson.title}」。`
                  : "本课是当前课程的最后一课，去统计看板回顾全部进度。"}
              </p>
              <NavLink className="lesson-next-link" to={recommendedPath}>
                {recommendedLabel}
                <ArrowRight size={18} />
              </NavLink>
            </section>
          )}
        </div>
      </section>

      <aside className={`practice-panel ${isLessonFocus ? "practice-panel--focus-hidden" : ""}`}>
        <div className="section-title">
          <BookOpen size={18} />
          <h3>课时</h3>
        </div>

        <div className="lesson-switch-list">{lessonSwitches}</div>

        <div className="section-title">
          <ListChecks size={18} />
          <h3>练习</h3>
        </div>

        <div className="problem-list">{problemCards}</div>

        <div className="progress-box">
          <div>
            <CheckCircle2 size={18} />
            <strong>本课进度</strong>
          </div>
          <div className="lesson-progress-grid">
            <span>
              课时状态
              <strong>{lessonProgress.completed ? "已完成" : "进行中"}</strong>
            </span>
            <span>
              练习通过
              <strong>
                {lessonProgress.acceptedProblems}/{lessonProgress.totalProblems}
              </strong>
            </span>
          </div>
          <p>看完视频和讲义后可以手动标记课时；题目获得 Accepted 后会自动计入进度。</p>
          <NavLink className="inline-action" to={recommendedPath}>
            <PlayCircle size={16} />
            {recommendedLabel}
            <ChevronRight size={16} />
          </NavLink>
        </div>
      </aside>
    </div>
  );
}

function ReviewPackList({
  reviewPlan,
  problemById,
  title = "回刷题包",
  note,
}: {
  reviewPlan: ChapterReviewPack[];
  problemById: Map<string, { id: string; title: string }>;
  title?: string;
  note?: string;
}) {
  const totalProblems = reviewPlan.reduce((sum, pack) => sum + pack.problemIds.length, 0);
  return (
    <section className="review-pack-list" aria-label={title}>
      <div className="review-pack-head">
        <div>
          <h3>{title}</h3>
          {note && <p>{note}</p>}
        </div>
        <div className="lesson-practice-stats">
          <span>
            共
            <strong>{totalProblems}</strong>
            题
          </span>
        </div>
      </div>
      <div className="review-packs">
        {reviewPlan.map((pack) => (
          <article className="review-pack" key={pack.title}>
            <div>
              <h4>{pack.title}</h4>
              <p>{pack.description}</p>
            </div>
            <div className="review-links">
              {pack.problemIds.map((problemId) => {
                const problem = problemById.get(problemId);
                return (
                  <NavLink className="review-link" to={`/problems/${problemId}`} key={problemId}>
                    {problem?.title ?? problemId}
                  </NavLink>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
function ChapterSummaryQuizPanel({
  quiz,
  chapter,
  progress,
  onAllAnswered,
}: {
  quiz: ChapterSummaryQuiz;
  chapter: Chapter;
  progress: LearningProgress;
  onAllAnswered?: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const chapterSummary = summarizeChapterProgress(chapter, progress);
  const answeredCount = quiz.questions.filter((question) => answers[question.id]).length;
  const correctCount = quiz.questions.filter((question) => answers[question.id] === question.answer).length;
  const currentQuestion = quiz.questions[currentIndex] ?? null;
  const currentAnswered = Boolean(currentQuestion && answers[currentQuestion.id]);
  const isLastQuestion = Boolean(currentQuestion && currentIndex === quiz.questions.length - 1);
  const lastAnsweredCorrect = Boolean(
    currentQuestion && isLastQuestion && answers[currentQuestion.id] === currentQuestion.answer,
  );
  const allAnswered = answeredCount === quiz.questions.length && quiz.questions.length > 0;
  const quizComplete = allAnswered && confirmed;

  const completionFiredRef = useRef(false);
  useEffect(() => {
    const complete = allAnswered && confirmed;
    if (complete) {
      if (!completionFiredRef.current) {
        completionFiredRef.current = true;
        onAllAnswered?.();
      }
    } else {
      completionFiredRef.current = false;
    }
  }, [allAnswered, confirmed, onAllAnswered]);

  return (
    <section className="chapter-summary-panel" aria-label={quiz.title}>
      {quizComplete && (
        <>
          <div className="section-title">
            <ClipboardCheck size={18} />
            <h3>章节总结</h3>
          </div>
          <p className="chapter-summary-copy">{quiz.summary}</p>

          <div className="chapter-summary-score">
            <span>
              章节进度
              <strong>{chapterSummary.percent}%</strong>
            </span>
            <span>
              小测结果
              <strong>
                {correctCount}/{quiz.questions.length}
              </strong>
            </span>
          </div>

          <div className="chapter-checklist">
            {quiz.checklist.map((item) => (
              <div key={item}>
                <CheckCircle2 size={15} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="summary-quiz">
        {!quizComplete && (
          <>
            <div className="summary-quiz-head">
              <strong>收束测验</strong>
              <span>
                第 {currentIndex + 1} / {quiz.questions.length} 题
              </span>
            </div>

            {currentQuestion && (
              <div className="quiz-question" key={currentQuestion.id}>
                <p>
                  {currentIndex + 1}. {currentQuestion.prompt}
                </p>
                <div className="quiz-options">
                  {currentQuestion.options.map((option) => {
                    const selected = answers[currentQuestion.id];
                    const isSelected = selected === option.id;
                    const isCorrectChoice = Boolean(selected) && option.id === currentQuestion.answer;
                    const isWrongSelected = isSelected && selected !== currentQuestion.answer;
                    return (
                      <button
                        type="button"
                        className={`quiz-option ${isSelected ? "selected" : ""} ${
                          isCorrectChoice ? "correct" : ""
                        } ${isWrongSelected ? "wrong" : ""}`}
                        key={option.id}
                        onClick={() =>
                          setAnswers((current) => ({ ...current, [currentQuestion.id]: option.id }))
                        }
                      >
                        <strong>{option.id}</strong>
                        <span>{option.text}</span>
                      </button>
                    );
                  })}
                </div>
                {answers[currentQuestion.id] && (
                  <div className="quiz-explanation">
                    <HelpCircle size={15} />
                    <span>{currentQuestion.explanation}</span>
                  </div>
                )}
              </div>
            )}

            <div className="quiz-nav">
              <button
                type="button"
                className="quiz-nav-button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((current) => current - 1)}
              >
                上一题
              </button>
              <div className="quiz-progress-dots" aria-label="答题进度">
                {quiz.questions.map((question, index) => (
                  <span
                    key={question.id}
                    className={`quiz-dot ${index === currentIndex ? "active" : ""} ${
                      answers[question.id] ? "answered" : ""
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
              {currentAnswered && !allAnswered ? (
                <button
                  type="button"
                  className="quiz-nav-button primary"
                  onClick={() => setCurrentIndex((current) => current + 1)}
                >
                  下一题
                </button>
              ) : isLastQuestion && lastAnsweredCorrect && !quizComplete ? (
                <button
                  type="button"
                  className="quiz-nav-button primary"
                  onClick={() => setConfirmed(true)}
                >
                  <CheckCircle2 size={15} />
                  确认进入总结
                </button>
              ) : isLastQuestion && currentAnswered && !lastAnsweredCorrect ? (
                <span className="quiz-nav-hint">答错了，请重新选择</span>
              ) : (
                <span className="quiz-nav-placeholder" />
              )}
            </div>

          </>
        )}

        {quizComplete && (
          <div className="quiz-complete-banner">
            <Trophy size={18} />
            <span>
              全部答完！小测结果：{correctCount}/{quiz.questions.length} 题正确。
            </span>
            <button
              type="button"
              className="quiz-retry"
              onClick={() => {
                setAnswers({});
                setCurrentIndex(0);
                setConfirmed(false);
              }}
            >
              <RotateCcw size={14} />
              重新作答
            </button>
          </div>
        )}
      </div>

    </section>
  );
}

type ProblemPageProps = {
  progress: LearningProgress;
  onProblemAccepted: (problemId: string) => void;
};

function ProblemPage({ progress, onProblemAccepted }: ProblemPageProps) {
  const { settings } = useAppSettings();
  const { problemId = "" } = useParams();
  const context = useMemo(() => findProblem(problemId), [problemId]);
  const [sourceCode, setSourceCode] = useState(() =>
    context ? loadDraft(context.problem.id, context.problem.starterCode) : "",
  );
  const [draftProblemId, setDraftProblemId] = useState(context?.problem.id ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [judgeInfo, setJudgeInfo] = useState<JudgeInfo | null>(null);
  const [history, setHistory] = useState<SubmissionHistoryItem[]>(() =>
    context ? loadSubmissionHistory(context.problem.id) : [],
  );
  const [resultTab, setResultTab] = useState<"result" | "history">("result");
  const [activeSubmissionId, setActiveSubmissionId] = useState<string | null>(null);
  const submitRef = useRef<() => void>(() => {});
  const codeEditorRef = useRef<MonacoCodeEditor | null>(null);
  const codeMonacoRef = useRef<MonacoApi | null>(null);
  const blankDecorationIds = useRef<string[]>([]);
  const [editorReady, setEditorReady] = useState(false);

  useEffect(() => {
    if (!context) {
      return;
    }

    setSourceCode(loadDraft(context.problem.id, context.problem.starterCode));
    setDraftProblemId(context.problem.id);
    setHistory(loadSubmissionHistory(context.problem.id));
    setResult(null);
    setError(null);
    setActiveSubmissionId(null);

    let cancelled = false;
    const activeProblemId = context.problem.id;

    async function loadServerHistory() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/submissions?problem_id=${encodeURIComponent(activeProblemId)}&limit=${HISTORY_LIMIT}`,
        );

        if (!response.ok) {
          return;
        }

        const records = (await response.json()) as SubmissionRecord[];
        const next = records.map(recordToHistoryItem);
        if (!cancelled) {
          setHistory(next);
          saveSubmissionHistory(activeProblemId, next);
          if (next.some((item) => item.status === "Accepted")) {
            onProblemAccepted(activeProblemId);
          }
        }
      } catch {
        // Keep the local history fallback when the MVP backend is not running.
      }
    }

    void loadServerHistory();

    return () => {
      cancelled = true;
    };
  }, [context, onProblemAccepted]);

  useEffect(() => {
    if (!context) {
      return;
    }

    if (history.some((item) => item.status === "Accepted")) {
      onProblemAccepted(context.problem.id);
    }
  }, [context, history, onProblemAccepted]);

  useEffect(() => {
    let cancelled = false;

    async function loadJudgeInfo() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/judge`);
        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as JudgeInfo;
        if (!cancelled) {
          setJudgeInfo(payload);
        }
      } catch {
        if (!cancelled) {
          setJudgeInfo(null);
        }
      }
    }

    void loadJudgeInfo();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!context) {
      return;
    }

    if (draftProblemId !== context.problem.id) {
      return;
    }

    saveDraft(context.problem.id, sourceCode);
  }, [context, draftProblemId, sourceCode]);

  useEffect(() => {
    submitRef.current = () => {
      void submitCode();
    };
  });

  useEffect(() => {
    const editor = codeEditorRef.current;
    const monaco = codeMonacoRef.current;
    if (!editor || !monaco) {
      return;
    }
    const ranges: Array<{
      startLineNumber: number;
      startColumn: number;
      endLineNumber: number;
      endColumn: number;
    }> = [];
    sourceCode.split("\n").forEach((line, index) => {
      let cursor = line.indexOf("____");
      while (cursor !== -1) {
        ranges.push({
          startLineNumber: index + 1,
          startColumn: cursor + 1,
          endLineNumber: index + 1,
          endColumn: cursor + 5,
        });
        cursor = line.indexOf("____", cursor + 4);
      }
    });
    blankDecorationIds.current = editor.deltaDecorations(
      blankDecorationIds.current,
      ranges.map((range) => ({
        range,
        options: {
          inlineClassName: "blank-token",
          className: "blank-line",
        },
      })),
    );
  }, [sourceCode, editorReady]);

  if (!context) {
    return <Navigate to={firstLessonPath} replace />;
  }

  const { chapter, lesson, problem } = context;
  const problemGuide = getProblemGuide(problem.id);
  const difficultyClass = problem.difficulty === "入门" ? "easy" : problem.difficulty === "基础" ? "medium" : "hard";
  const passedCases = result?.cases.filter((caseResult) => caseResult.status === "Accepted").length ?? 0;

  function resetCode() {
    setSourceCode(problem.starterCode);
    setResult(null);
    setError(null);
  }

  async function submitCode() {
    if (sourceCode.includes("____")) {
      setError("还有 ____ 填空未完成，请先把所有下划线替换成正确的代码。");
      setResultTab("result");
      return;
    }
    setSubmitting(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problem_id: problem.id,
          language: "cpp",
          source_code: sourceCode,
        }),
      });

      const payload = (await response.json()) as SubmissionResult | { detail?: string };
      if (!response.ok) {
        throw new Error("detail" in payload && payload.detail ? payload.detail : "提交失败");
      }

      const judged = payload as SubmissionResult;
      setResult(judged);
      setResultTab("result");
      const record = createHistoryItem(judged, sourceCode);
      setActiveSubmissionId(record.id);
      setHistory((current) => {
        const next = [record, ...current].slice(0, HISTORY_LIMIT);
        saveSubmissionHistory(problem.id, next);
        return next;
      });
      if (judged.status === "Accepted") {
        onProblemAccepted(problem.id);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "提交失败，请确认后端服务已启动。");
      setResultTab("result");
    } finally {
      setSubmitting(false);
    }
  }

  const handleEditorMount: OnMount = (editor, monaco) => {
    codeEditorRef.current = editor;
    codeMonacoRef.current = monaco;
    setEditorReady(true);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      submitRef.current();
    });
  };

  return (
    <div className="problem-layout">
      <section className="problem-workbench">
        <div className="lesson-heading">
          <div>
            <p className="eyebrow">
              {chapter.title} / {lesson.title}
            </p>
            <h2>
              {problem.title}
              <span className={`difficulty-badge difficulty-${difficultyClass}`}>{problem.difficulty}</span>
            </h2>
            <p className="problem-focus">{problem.focus}</p>
          </div>
          <div className="lesson-heading-actions">
            {progress.acceptedProblems[problem.id] && (
              <span className="accepted-badge">
                <CheckCircle2 size={16} />
                已通过
              </span>
            )}
            <NavLink className="inline-link" to={`/chapters/${chapter.id}/lessons/${lesson.id}`}>
              <PlayCircle size={16} />
              回到课程
            </NavLink>
          </div>
        </div>

        <ProblemStatementPanel problem={problem} />

        <div className="editor-shell">
          <div className="editor-toolbar">
            <div>
              <FileTerminal size={18} />
              <strong>C++17 · 自动保存</strong>
            </div>
            <div className="toolbar-actions">
              <button type="button" className="secondary-button" onClick={resetCode}>
                <RotateCcw size={16} />
                重置
              </button>
              <span className="toolbar-divider" aria-hidden="true" />
              <span className="submit-shortcut">Ctrl + Enter 提交</span>
              <button type="button" className="primary-button" onClick={submitCode} disabled={submitting}>
                <Send size={16} />
                {submitting ? "提交中" : "提交"}
              </button>
            </div>
          </div>
          {sourceCode.includes("____") && (
            <div className="blank-hint">
              <Sparkles size={14} />
              本题是填空练习：把下划线 ____ 替换成正确的代码后提交。
            </div>
          )}
          <div className="monaco-host">
            <Editor
              height="560px"
              language="cpp"
              theme={settings.theme === "dark" ? "bubble-dark" : "bubble-light"}
              value={sourceCode}
              onMount={handleEditorMount}
              loading={<div className="editor-loading">编辑器加载中...</div>}
              options={{
                automaticLayout: true,
                fontFamily: 'Consolas, "Cascadia Code", monospace',
                fontSize: 14,
                insertSpaces: true,
                lineNumbers: "on",
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                tabSize: 4,
                wordWrap: "on",
              }}
              onChange={(value) => setSourceCode(value ?? "")}
            />
          </div>
        </div>

      </section>

      <aside className="problem-side">
        {problemGuide && <ProblemGuidePanel guide={problemGuide} problemId={problem.id} />}

        <div className="result-panel">
        <div className="result-tabs" role="tablist" aria-label="练习反馈">
          <button
            type="button"
            role="tab"
            aria-selected={resultTab === "result"}
            className={`result-tab ${resultTab === "result" ? "active" : ""}`}
            onClick={() => setResultTab("result")}
          >
            <ListChecks size={16} />
            判题结果
            {result ? <span className="result-tab-dot" aria-hidden="true" /> : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={resultTab === "history"}
            className={`result-tab ${resultTab === "history" ? "active" : ""}`}
            onClick={() => setResultTab("history")}
          >
            <Timer size={16} />
            提交记录
            <span className="result-tab-count">{history.length}</span>
          </button>
        </div>

        {resultTab === "result" ? (
          <div className="result-tab-content" role="tabpanel">
            {judgeInfo && (
              <div className="judge-info-box">
                <strong>{judgeInfo.display_name}</strong>
                <span>{judgeInfo.isolation}</span>
              </div>
            )}

            <div className={`problem-progress-note ${progress.acceptedProblems[problem.id] ? "accepted" : ""}`}>
              <CheckCircle2 size={18} />
              <span>
                {progress.acceptedProblems[problem.id]
                  ? "本题已计入学习进度。"
                  : "获得一次 Accepted 后，本题会自动点亮。"}
              </span>
            </div>

            {error && <div className="error-box">{error}</div>}

            {!error && !result && (
              <div className="empty-result">
                <CircleDot size={18} />
                <p>后端默认地址：{API_BASE_URL}。提交后会保存记录并显示测试点反馈。</p>
              </div>
            )}

            {result && (
              <div className="submission-result">
                <div className={`status-banner ${statusClass(result.status)}`}>
                  <strong>{result.status}</strong>
                  <span>
                    {passedCases}/{result.cases.length} 个测试点通过
                  </span>
                </div>

                {result.compile_output && <pre className="judge-output">{result.compile_output}</pre>}
                {result.message && <p className="judge-message">{result.message}</p>}

                <ResultCaseBlocks
                  result={result}
                  submissionId={activeSubmissionId}
                  problemId={problem.id}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="history-tab-content" role="tabpanel">
            <div className="section-title">
              <Timer size={18} />
              <h3>最近提交</h3>
              {history.length > 0 && <span className="history-count">{history.length}</span>}
            </div>

            {history.length === 0 ? (
              <p className="muted-text">本题还没有提交记录。</p>
            ) : (
              <div className="history-blocks">
                {history.map((item) => (
                  <HistoryBlock key={item.id} item={item} problemId={problem.id} />
                ))}
              </div>
            )}
          </div>
        )}
        </div>
      </aside>
    </div>
  );
}

type SubmissionCase = SubmissionResult["cases"][number];
type MonacoCodeEditor = Parameters<OnMount>[0];
type MonacoApi = Parameters<OnMount>[1];

function ResultCaseBlocks({
  result,
  submissionId,
  problemId,
}: {
  result: SubmissionResult;
  submissionId: string | null;
  problemId: string;
}) {
  return (
    <div className="result-case-blocks" aria-label="测试点结果">
      {result.cases.map((caseResult) => (
        <ResultCaseBlock
          key={caseResult.index}
          caseResult={caseResult}
          submissionId={submissionId}
          problemId={problemId}
        />
      ))}
    </div>
  );
}

function ResultCaseBlock({
  caseResult,
  submissionId,
  problemId,
}: {
  caseResult: SubmissionCase;
  submissionId: string | null;
  problemId: string;
}) {
  const [hovered, setHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const detailUrl = submissionId ? `/problems/${problemId}/submissions/${submissionId}` : null;
  const glyph = <span className="result-case-glyph">{caseResult.index}</span>;
  const label = `测试点 ${caseResult.index}：${caseResult.status}`;
  const block = detailUrl ? (
    <NavLink
      className={`result-case-block ${statusClass(caseResult.status)}`}
      to={detailUrl}
      aria-label={`${label}，点击查看详情`}
    >
      {glyph}
    </NavLink>
  ) : (
    <span className={`result-case-block ${statusClass(caseResult.status)}`} aria-label={label}>
      {glyph}
    </span>
  );

  const showTooltip = () => {
    const el = wrapRef.current;
    if (el) {
      setAnchorRect(el.getBoundingClientRect());
      setHovered(true);
    }
  };

  return (
    <div
      ref={wrapRef}
      className="result-case-block-wrap"
      onMouseEnter={showTooltip}
      onMouseLeave={() => setHovered(false)}
    >
      {block}
      {hovered && anchorRect && (
        <FloatingTooltip anchor={anchorRect}>
          <strong>
            测试点 {caseResult.index} · {caseResult.status}
          </strong>
          {caseResult.hidden ? (
            <span>隐藏测试点</span>
          ) : (
            <>
              <span>输入：{caseResult.input ?? "—"}</span>
              <span>期望：{caseResult.expected_output ?? "—"}</span>
              <span>你的：{caseResult.actual_output ?? "—"}</span>
            </>
          )}
          {caseResult.run_time_ms != null && <span>用时 {caseResult.run_time_ms} ms</span>}
          {caseResult.message && <span>{caseResult.message}</span>}
        </FloatingTooltip>
      )}
    </div>
  );
}

function FloatingTooltip({ anchor, children }: { anchor: DOMRect; children: ReactNode }) {
  const tipRef = useRef<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = 8;
    let left = anchor.left + anchor.width / 2 - rect.width / 2;
    let top = anchor.top - rect.height - margin;
    left = Math.max(margin, Math.min(left, viewportWidth - rect.width - margin));
    if (top < margin) {
      top = anchor.bottom + margin;
    }
    top = Math.max(margin, Math.min(top, viewportHeight - rect.height - margin));
    setStyle({ left, top });
  }, [anchor]);

  return createPortal(
    <div ref={tipRef} className="floating-tooltip" style={style} role="tooltip">
      {children}
    </div>,
    document.body,
  );
}

function HistoryBlock({ item, problemId }: { item: SubmissionHistoryItem; problemId: string }) {
  const [hovered, setHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const accepted = item.status === "Accepted";

  const showTooltip = () => {
    const el = wrapRef.current;
    if (el) {
      setAnchorRect(el.getBoundingClientRect());
      setHovered(true);
    }
  };

  return (
    <div
      ref={wrapRef}
      className="history-block-wrap"
      onMouseEnter={showTooltip}
      onMouseLeave={() => setHovered(false)}
    >
      <NavLink
        className={`history-block ${statusClass(item.status)}`}
        to={`/problems/${problemId}/submissions/${item.id}`}
        aria-label={`${item.status}，${formatDateTime(item.submittedAt)}，通过 ${item.passedCases}/${item.totalCases} 个测试点`}
      >
        <span className="history-block-glyph" aria-hidden="true">
          {accepted ? "✓" : "✕"}
        </span>
      </NavLink>
      {hovered && anchorRect && (
        <FloatingTooltip anchor={anchorRect}>
          <strong>{item.status}</strong>
          <span>{formatDateTime(item.submittedAt)}</span>
          <span>正确 {item.passedCases}/{item.totalCases} 个测试点</span>
        </FloatingTooltip>
      )}
    </div>
  );
}

function TestCaseCards({ result }: { result: SubmissionResult }) {
  return (
    <div className="case-list">
      {result.cases.map((caseResult) => (
        <article className="case-card" key={caseResult.index}>
          <div className="case-card-header">
            <strong>测试点 {caseResult.index}</strong>
            <span className={statusClass(caseResult.status)}>{caseResult.status}</span>
          </div>
          <p className="case-meta">
            {caseResult.hidden ? "隐藏测试点" : "样例/公开测试点"}
            {caseResult.run_time_ms != null ? ` · ${caseResult.run_time_ms} ms` : ""}
          </p>
          {!caseResult.hidden && (
            <div className="case-io-grid">
              <CaseOutput label="输入" value={caseResult.input} />
              <CaseOutput label="期望输出" value={caseResult.expected_output} />
              <CaseOutput label="你的输出" value={caseResult.actual_output} />
            </div>
          )}
          {caseResult.message && <p className="judge-message">{caseResult.message}</p>}
        </article>
      ))}
    </div>
  );
}

function SubmissionDetailPage() {
  const { settings } = useAppSettings();
  const { problemId = "", submissionId = "" } = useParams();
  const context = useMemo(() => findProblem(problemId), [problemId]);
  const [item, setItem] = useState<SubmissionHistoryItem | null>(null);

  useEffect(() => {
    if (!context) {
      setItem(null);
      return;
    }
    const found = loadSubmissionHistory(context.problem.id).find((entry) => entry.id === submissionId) ?? null;
    setItem(found);
  }, [context, submissionId]);

  if (!context) {
    return <Navigate to={firstLessonPath} replace />;
  }

  const { chapter, lesson, problem } = context;

  return (
    <div className="submission-detail">
      <div className="lesson-heading">
        <div>
          <p className="eyebrow">
            {chapter.title} / {lesson.title}
          </p>
          <h2>提交详情</h2>
          <p className="problem-focus">{problem.title}</p>
        </div>
        <div className="lesson-heading-actions">
          <NavLink className="inline-link" to={`/problems/${problem.id}`}>
            <ArrowLeft size={16} />
            返回题目
          </NavLink>
        </div>
      </div>

      {!item ? (
        <div className="empty-result">
          <CircleDot size={18} />
          <p>没有找到这条提交记录，可能已被清除。</p>
        </div>
      ) : (
        <div className="submission-detail-grid">
          <section className="submission-detail-main">
            <div className={`status-banner ${statusClass(item.status)}`}>
              <strong>{item.status}</strong>
              <span>
                {item.passedCases}/{item.totalCases} 个测试点通过
              </span>
            </div>

            <div className="submission-meta">
              <span>提交时间：{formatDateTime(item.submittedAt)}</span>
              <span>通过 {item.passedCases}/{item.totalCases} 个测试点</span>
            </div>

            {item.result.compile_output && <pre className="judge-output">{item.result.compile_output}</pre>}
            {item.result.message && <p className="judge-message">{item.result.message}</p>}

            <TestCaseCards result={item.result} />
          </section>

          <aside className="submission-detail-code">
            <div className="section-title">
              <Code2 size={18} />
              <h3>提交代码</h3>
            </div>
            <div className="monaco-host">
              <Editor
                height="480px"
                language="cpp"
                theme={settings.theme === "dark" ? "bubble-dark" : "bubble-light"}
                value={item.sourceCode}
                loading={<div className="editor-loading">加载代码中...</div>}
                options={{
                  automaticLayout: true,
                  fontFamily: 'Consolas, "Cascadia Code", monospace',
                  fontSize: 14,
                  insertSpaces: true,
                  lineNumbers: "on",
                  minimap: { enabled: false },
                  readOnly: true,
                  scrollBeyondLastLine: false,
                  tabSize: 4,
                  wordWrap: "on",
                }}
              />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function ProblemStatementPanel({ problem }: { problem: Problem }) {
  const samples = problem.samples ?? [];
  return (
    <div className="problem-statement">
      {problem.statement && (
        <section className="statement-block">
          <h3>题目描述</h3>
          <p>{problem.statement}</p>
        </section>
      )}
      {problem.inputFormat && (
        <section className="statement-block">
          <h3>输入格式</h3>
          <p>{problem.inputFormat}</p>
        </section>
      )}
      {problem.outputFormat && (
        <section className="statement-block">
          <h3>输出格式</h3>
          <p>{problem.outputFormat}</p>
        </section>
      )}
      {samples.length > 0 && (
        <section className="statement-block">
          <h3>样例</h3>
          <div className="sample-list">
            {samples.map((sample, index) => (
              <div className="sample-item" key={index}>
                <div className="sample-cols">
                  <div className="sample-col">
                    <div className="sample-caption">样例输入 {index + 1}</div>
                    <pre>{sample.input.replace(/\n$/, "")}</pre>
                  </div>
                  <div className="sample-col">
                    <div className="sample-caption">样例输出 {index + 1}</div>
                    <pre>{sample.output.replace(/\n$/, "")}</pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {problem.constraints && (
        <section className="statement-block">
          <h3>说明 / 数据范围</h3>
          <p>{problem.constraints}</p>
        </section>
      )}
    </div>
  );
}
function ProblemGuidePanel({ guide, problemId }: { guide: ProblemGuide; problemId: string }) {
  const [visibleHints, setVisibleHints] = useState(() => Math.min(1, guide.hints.length));

  useEffect(() => {
    setVisibleHints(Math.min(1, guide.hints.length));
  }, [guide, problemId]);

  const shownHints = guide.hints.slice(0, visibleHints);

  return (
    <section className="problem-guide-panel" aria-label="题目提示与题解">
      <div className="section-title">
        <Lightbulb size={18} />
        <h3>提示阶梯</h3>
      </div>

      <div className="guide-hint-list">
        {shownHints.map((hint, index) => (
          <div className="guide-hint" key={hint}>
            <span>{index + 1}</span>
            <MarkdownText>{hint}</MarkdownText>
          </div>
        ))}
      </div>

      {visibleHints < guide.hints.length && (
        <button
          type="button"
          className="guide-reveal-button"
          onClick={() => setVisibleHints((current) => Math.min(current + 1, guide.hints.length))}
        >
          <Lightbulb size={16} />
          显示下一条提示
        </button>
      )}

      <details className="guide-details">
        <summary>题解要点</summary>
        <ol>
          {guide.solution.map((item) => (
            <li key={item}>
              <MarkdownText>{item}</MarkdownText>
            </li>
          ))}
        </ol>
      </details>

      <details className="guide-details">
        <summary>常见坑</summary>
        <ul>
          {guide.pitfalls.map((item) => (
            <li key={item}>
              <MarkdownText>{item}</MarkdownText>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function StatsDashboard() {
  const [stats, setStats] = useState<SubmissionStatsSummary | null>(null);
  const [recentSubmissions, setRecentSubmissions] = useState<SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshIndex, setRefreshIndex] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  /** 把最近提交同步到飞书多维表格「学习记录」表（融合面③ IP-07，未配置时后端降级返回）。 */
  async function syncToFeishu() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/feishu/sync-learning`, { method: "POST" });
      const payload = (await response.json()) as { ok?: boolean; created?: number; reason?: string };
      if (payload.ok) {
        setSyncMsg(`已同步 ${payload.created ?? 0} 条到飞书学习记录表`);
      } else {
        setSyncMsg(`未同步：${payload.reason ?? "后端未配置飞书"}（需开通 bitable:app 权限）`);
      }
    } catch {
      setSyncMsg("同步失败：无法连接后端");
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`${API_BASE_URL}/api/stats/submissions`);
        if (!response.ok) {
          throw new Error("统计接口返回异常");
        }

        const payload = (await response.json()) as SubmissionStatsSummary;
        let submissionPayload: SubmissionRecord[] = [];

        try {
          const submissionsResponse = await fetch(
            `${API_BASE_URL}/api/submissions?limit=${DASHBOARD_SUBMISSION_LIMIT}`,
          );
          if (submissionsResponse.ok) {
            submissionPayload = (await submissionsResponse.json()) as SubmissionRecord[];
          }
        } catch {
          submissionPayload = [];
        }

        if (!cancelled) {
          setStats(payload);
          setRecentSubmissions(submissionPayload);
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "无法读取提交统计，请确认后端服务已启动。");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadStats();

    return () => {
      cancelled = true;
    };
  }, [refreshIndex]);

  const teacherInsight = useMemo(() => {
    if (!stats) {
      return null;
    }

    return buildTeacherDashboardInsight(stats, recentSubmissions);
  }, [stats, recentSubmissions]);

  const mostSubmitted = useMemo(() => {
    if (!stats) {
      return null;
    }

    return stats.problems.reduce<ProblemSubmissionStats | null>((best, item) => {
      if (!best || item.total_submissions > best.total_submissions) {
        return item;
      }
      return best;
    }, null);
  }, [stats]);

  const latestAccepted = useMemo(() => {
    if (!stats) {
      return null;
    }

    return stats.problems.reduce<ProblemSubmissionStats | null>((best, item) => {
      if (!item.last_accepted_at) {
        return best;
      }
      if (!best?.last_accepted_at || item.last_accepted_at > best.last_accepted_at) {
        return item;
      }
      return best;
    }, null);
  }, [stats]);

  return (
    <div className="stats-page">
      <section className="stats-header">
        <div>
          <p className="eyebrow">临时 OJ 数据</p>
          <h2>提交统计看板</h2>
          <p>观察练习热度、通过情况和错误分布，帮助后续按学生反馈调整讲解与练习梯度。</p>
        </div>
        <button
          type="button"
          className="inline-link dashboard-refresh"
          onClick={() => setRefreshIndex((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={16} />
          刷新
        </button>
        <button
          type="button"
          className="inline-link dashboard-refresh"
          onClick={syncToFeishu}
          disabled={syncing}
          title="把最近提交写入飞书多维表格「学习记录」表（融合面③，需开通 bitable:app 权限）"
        >
          <Send size={16} />
          {syncing ? "同步中" : "同步到飞书"}
        </button>
      </section>
      {syncMsg && (
        <div className="stats-error" style={{ marginTop: 8 }}>
          {syncMsg}
        </div>
      )}

      {loading && !stats && (
        <div className="stats-state">
          <CircleDot size={18} />
          <span>正在读取提交统计...</span>
        </div>
      )}

      {error && <div className="error-box stats-error">{error}</div>}

      {stats && (
        <>
          <section className="stats-grid" aria-label="提交总览">
            <article className="stat-card">
              <Activity size={20} />
              <span>总提交</span>
              <strong>{stats.total_submissions}</strong>
              <small>所有题目累计</small>
            </article>
            <article className="stat-card">
              <CheckCircle2 size={20} />
              <span>通过提交</span>
              <strong>{stats.accepted_submissions}</strong>
              <small>Accepted 数量</small>
            </article>
            <article className="stat-card">
              <Target size={20} />
              <span>总通过率</span>
              <strong>{formatRate(stats.acceptance_rate)}</strong>
              <small>通过 / 提交</small>
            </article>
            <article className="stat-card">
              <BookOpen size={20} />
              <span>活跃题目</span>
              <strong>
                {stats.active_problems}/{stats.problems.length}
              </strong>
              <small>已有提交记录</small>
            </article>
            <article className="stat-card">
              <Timer size={20} />
              <span>最近提交</span>
              <strong>{formatDateTime(stats.latest_submitted_at)}</strong>
              <small>按提交时间统计</small>
            </article>
          </section>

          <section className="insight-strip" aria-label="提交洞察">
            <div>
              <Trophy size={20} />
              <span>
                <strong>
                  {mostSubmitted && mostSubmitted.total_submissions > 0 ? mostSubmitted.title : "暂无提交"}
                </strong>
                <small>
                  {mostSubmitted && mostSubmitted.total_submissions > 0
                    ? `最活跃题目，${mostSubmitted.total_submissions} 次提交`
                    : "完成一次练习后会自动更新"}
                </small>
              </span>
            </div>
            <div>
              <CheckCircle2 size={20} />
              <span>
                <strong>{latestAccepted ? latestAccepted.title : "暂无通过记录"}</strong>
                <small>
                  {latestAccepted
                    ? `最近通过：${formatDateTime(latestAccepted.last_accepted_at)}`
                    : "学生通过题目后会显示最近通过时间"}
                </small>
              </span>
            </div>
          </section>

          {teacherInsight && (
            <section className="teacher-dashboard" aria-label="教师视角看板">
              <div className="teacher-dashboard-head">
                <div className="section-title">
                  <ListChecks size={18} />
                  <h3>教师视角诊断</h3>
                </div>
                <p>基于当前 OJ 提交聚合生成班级反馈；演示学生来自 seed 数据标记，后续可替换为真实账号。</p>
              </div>

              <div className="teacher-metrics" aria-label="班级概览">
                <article className="teacher-metric-card">
                  <span>练习覆盖</span>
                  <strong>{formatRate(teacherInsight.coverageRate)}</strong>
                  <small>已有提交题目 / 全部题目</small>
                </article>
                <article className="teacher-metric-card">
                  <span>需讲解题</span>
                  <strong>{teacherInsight.attentionProblemCount}</strong>
                  <small>低通过率或错误密集</small>
                </article>
                <article className="teacher-metric-card">
                  <span>平均尝试</span>
                  <strong>{formatAttempts(teacherInsight.averageAttemptsPerSolved)}</strong>
                  <small>提交数 / 通过数</small>
                </article>
                <article className="teacher-metric-card">
                  <span>高频错误</span>
                  <strong>{teacherInsight.topIssueLabel}</strong>
                  <small>{teacherInsight.topIssueCount > 0 ? `${teacherInsight.topIssueCount} 次` : "暂无错误"}</small>
                </article>
              </div>

              <div className="teacher-dashboard-grid">
                <article className="teacher-panel weak-panel">
                  <div className="teacher-panel-title">
                    <Target size={18} />
                    <h4>薄弱题目排行</h4>
                  </div>
                  {teacherInsight.weakProblems.length === 0 ? (
                    <p className="empty-hint">暂无明显薄弱题；可以继续收集提交样本。</p>
                  ) : (
                    <div className="weak-problem-list">
                      {teacherInsight.weakProblems.map((problem, index) => (
                        <div className="weak-problem-row" key={problem.problem_id}>
                          <span className="rank-number">{index + 1}</span>
                          <div>
                            <NavLink className="stats-problem-link" to={`/problems/${problem.problem_id}`}>
                              {problem.title}
                            </NavLink>
                            <small>
                              {problem.mainIssue} · {problem.total_submissions} 次提交 ·{" "}
                              {formatRate(problem.acceptance_rate)} 通过率
                            </small>
                            <p>{problem.recommendation}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>

                <article className="teacher-panel">
                  <div className="teacher-panel-title">
                    <BarChart3 size={18} />
                    <h4>错误类型分布</h4>
                  </div>
                  {teacherInsight.statusDistribution.length === 0 ? (
                    <p className="empty-hint">暂无提交状态数据。</p>
                  ) : (
                    <div className="status-bar-list">
                      {teacherInsight.statusDistribution.map((item) => (
                        <div className="status-bar-row" key={item.status}>
                          <div>
                            <span>{formatStatus(item.status)}</span>
                            <strong>{item.count}</strong>
                          </div>
                          <span className="status-bar-track" aria-hidden="true">
                            <span
                              className={`status-bar-fill ${statusClass(item.status)}`}
                              style={{ width: `${Math.max(item.rate * 100, 4)}%` }}
                            />
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>

                <article className="teacher-panel student-panel">
                  <div className="teacher-panel-title">
                    <BookOpen size={18} />
                    <h4>学生练习观察</h4>
                  </div>
                  {teacherInsight.students.length === 0 ? (
                    <p className="empty-hint">暂无最近提交，运行演示种子数据后会显示学生观察。</p>
                  ) : (
                    <div className="student-table-scroll">
                      <table className="student-table">
                        <thead>
                          <tr>
                            <th>学生</th>
                            <th>提交</th>
                            <th>通过题</th>
                            <th>通过率</th>
                            <th>关注点</th>
                            <th>最近</th>
                          </tr>
                        </thead>
                        <tbody>
                          {teacherInsight.students.map((student) => (
                            <tr key={student.id}>
                              <td>
                                <strong>{student.name}</strong>
                                <small>{student.group}</small>
                              </td>
                              <td>{student.submissions}</td>
                              <td>{student.solvedProblems}</td>
                              <td>{formatRate(student.acceptanceRate)}</td>
                              <td>{student.focus}</td>
                              <td>{formatDateTime(student.latestAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </article>

                <article className="teacher-panel">
                  <div className="teacher-panel-title">
                    <FlaskConical size={18} />
                    <h4>下一次课建议</h4>
                  </div>
                  <ol className="teacher-action-list">
                    {teacherInsight.recommendedActions.map((action) => (
                      <li key={action}>{action}</li>
                    ))}
                  </ol>
                </article>
              </div>
            </section>
          )}

          <section className="stats-table-panel">
            <div className="section-title">
              <BarChart3 size={18} />
              <h3>题目提交明细</h3>
            </div>

            <div className="stats-table-scroll">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>题目</th>
                    <th>难度</th>
                    <th>提交</th>
                    <th>通过</th>
                    <th>通过率</th>
                    <th>最近提交</th>
                    <th>最近通过</th>
                    <th>状态分布</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.problems.map((problem) => (
                    <tr key={problem.problem_id} className={problem.total_submissions === 0 ? "empty-row" : ""}>
                      <td>
                        <NavLink className="stats-problem-link" to={`/problems/${problem.problem_id}`}>
                          {problem.title}
                        </NavLink>
                        <small>{problem.problem_id}</small>
                      </td>
                      <td>
                        <span className={`difficulty ${problem.difficulty}`}>{problem.difficulty}</span>
                      </td>
                      <td>{problem.total_submissions}</td>
                      <td>{problem.accepted_submissions}</td>
                      <td>
                        <span className="rate-cell">{formatRate(problem.acceptance_rate)}</span>
                      </td>
                      <td>{formatDateTime(problem.last_submitted_at)}</td>
                      <td>{formatDateTime(problem.last_accepted_at)}</td>
                      <td>
                        <div className="status-chip-list">
                          {problem.status_counts.length === 0 ? (
                            <span className="muted-text compact">暂无</span>
                          ) : (
                            problem.status_counts.map((item) => (
                              <span className={`status-chip ${statusClass(item.status)}`} key={item.status}>
                                {formatStatus(item.status)} {item.count}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function CaseOutput({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="case-output">
      <strong>{label}</strong>
      <pre>{value && value.length > 0 ? value : "（空）"}</pre>
    </div>
  );
}

type LearningProgress = {
  completedLessons: Record<string, string>;
  acceptedProblems: Record<string, string>;
  lessonSections: Record<string, LessonSectionsState>;
  updatedAt?: string;
};

type ProgressSummary = {
  totalLessons: number;
  completedLessons: number;
  totalProblems: number;
  acceptedProblems: number;
  percent: number;
};

type LessonProgressSummary = {
  completed: boolean;
  totalProblems: number;
  acceptedProblems: number;
};

type SubmissionResult = {
  submission_id?: string | null;
  submitted_at?: string | null;
  status: string;
  problem_id: string;
  language: string;
  compile_output: string;
  cases: Array<{
    index: number;
    status: string;
    hidden: boolean;
    input?: string | null;
    expected_output?: string | null;
    actual_output?: string | null;
    run_time_ms?: number | null;
    message?: string | null;
  }>;
  message?: string | null;
};

type SubmissionHistoryItem = {
  id: string;
  status: string;
  submittedAt: string;
  passedCases: number;
  totalCases: number;
  sourceCode: string;
  result: SubmissionResult;
};

type JudgeInfo = {
  name: string;
  display_name: string;
  isolation: string;
  languages: string[];
  supports_hidden_tests: boolean;
  notes: string[];
};

type DemoStudentProfile = {
  id: string;
  name: string;
  group: string;
};

type SubmissionRecord = {
  id: string;
  problem_id: string;
  language: string;
  source_code: string;
  status: string;
  passed_cases: number;
  total_cases: number;
  submitted_at: string;
  result: SubmissionResult;
};

type TeacherProblemInsight = ProblemSubmissionStats & {
  wrongSubmissions: number;
  mainIssue: string;
  recommendation: string;
  attentionScore: number;
};

type TeacherStatusInsight = {
  status: string;
  count: number;
  rate: number;
};

type TeacherStudentInsight = {
  id: string;
  name: string;
  group: string;
  submissions: number;
  accepted: number;
  acceptanceRate: number;
  solvedProblems: number;
  latestAt?: string | null;
  focus: string;
};

type TeacherDashboardInsight = {
  coverageRate: number;
  attentionProblemCount: number;
  averageAttemptsPerSolved: number;
  topIssueLabel: string;
  topIssueCount: number;
  weakProblems: TeacherProblemInsight[];
  statusDistribution: TeacherStatusInsight[];
  students: TeacherStudentInsight[];
  recommendedActions: string[];
};

type StatusCount = {
  status: string;
  count: number;
};

type ProblemSubmissionStats = {
  problem_id: string;
  title: string;
  difficulty: string;
  total_submissions: number;
  accepted_submissions: number;
  acceptance_rate: number;
  last_submitted_at?: string | null;
  last_accepted_at?: string | null;
  status_counts: StatusCount[];
};

type SubmissionStatsSummary = {
  total_submissions: number;
  accepted_submissions: number;
  acceptance_rate: number;
  active_problems: number;
  latest_submitted_at?: string | null;
  problems: ProblemSubmissionStats[];
};

function buildTeacherDashboardInsight(
  stats: SubmissionStatsSummary,
  submissions: SubmissionRecord[],
): TeacherDashboardInsight {
  const weakCandidates = stats.problems
    .map(toTeacherProblemInsight)
    .filter((problem) => problem.total_submissions > 0 && problem.attentionScore > 0)
    .sort((left, right) => right.attentionScore - left.attentionScore);
  const statusDistribution = buildStatusDistribution(stats.problems);
  const topIssue = statusDistribution.find((item) => item.status !== "Accepted");
  const students = buildTeacherStudentInsights(submissions);
  const acceptedProblems = stats.problems.filter((problem) => problem.accepted_submissions > 0).length;
  const averageAttemptsPerSolved =
    stats.accepted_submissions > 0 ? stats.total_submissions / stats.accepted_submissions : 0;

  return {
    coverageRate: stats.problems.length > 0 ? stats.active_problems / stats.problems.length : 0,
    attentionProblemCount: weakCandidates.length,
    averageAttemptsPerSolved,
    topIssueLabel: topIssue ? formatStatus(topIssue.status) : "暂无",
    topIssueCount: topIssue?.count ?? 0,
    weakProblems: weakCandidates.slice(0, 5),
    statusDistribution,
    students,
    recommendedActions: buildTeacherActions({
      weakProblems: weakCandidates,
      topIssue,
      students,
      acceptedProblems,
      totalProblems: stats.problems.length,
    }),
  };
}

function toTeacherProblemInsight(problem: ProblemSubmissionStats): TeacherProblemInsight {
  const wrongSubmissions = Math.max(problem.total_submissions - problem.accepted_submissions, 0);
  const topIssue = topNonAcceptedStatus(problem.status_counts);
  const lowPassRate = problem.total_submissions >= 2 && problem.acceptance_rate < 0.65;
  const noAccepted = problem.total_submissions > 0 && problem.accepted_submissions === 0;
  const repeatedWrong = wrongSubmissions >= 2;
  const attentionScore =
    (lowPassRate ? (0.65 - problem.acceptance_rate) * 12 : 0) +
    (noAccepted ? 6 : 0) +
    (repeatedWrong ? wrongSubmissions * 1.6 : 0) +
    (problem.total_submissions >= 4 ? 1.5 : 0);

  return {
    ...problem,
    wrongSubmissions,
    mainIssue: topIssue ? formatStatus(topIssue.status) : "暂无明显错误",
    recommendation: recommendationForProblem(problem, topIssue?.status),
    attentionScore,
  };
}

function buildStatusDistribution(problems: ProblemSubmissionStats[]): TeacherStatusInsight[] {
  const counts = new Map<string, number>();
  let total = 0;

  problems.forEach((problem) => {
    problem.status_counts.forEach((item) => {
      counts.set(item.status, (counts.get(item.status) ?? 0) + item.count);
      total += item.count;
    });
  });

  return Array.from(counts.entries())
    .map(([status, count]) => ({
      status,
      count,
      rate: total > 0 ? count / total : 0,
    }))
    .sort((left, right) => right.count - left.count);
}

function buildTeacherStudentInsights(submissions: SubmissionRecord[]): TeacherStudentInsight[] {
  const demoSubmissions = submissions.filter((submission) => demoStudentIdForSubmission(submission));
  const sourceSubmissions = demoSubmissions.length > 0 ? demoSubmissions : submissions;
  const students = new Map<
    string,
    {
      profile: DemoStudentProfile;
      submissions: number;
      accepted: number;
      solvedProblems: Set<string>;
      statusCounts: Map<string, number>;
      latestAt?: string | null;
    }
  >();

  sourceSubmissions.forEach((submission, index) => {
    const profile = profileForSubmission(submission, index);
    const current =
      students.get(profile.id) ??
      {
        profile,
        submissions: 0,
        accepted: 0,
        solvedProblems: new Set<string>(),
        statusCounts: new Map<string, number>(),
        latestAt: null,
      };

    current.submissions += 1;
    current.statusCounts.set(submission.status, (current.statusCounts.get(submission.status) ?? 0) + 1);

    if (submission.status === "Accepted") {
      current.accepted += 1;
      current.solvedProblems.add(submission.problem_id);
    }

    if (!current.latestAt || submission.submitted_at > current.latestAt) {
      current.latestAt = submission.submitted_at;
    }

    students.set(profile.id, current);
  });

  return Array.from(students.values())
    .map((student) => ({
      id: student.profile.id,
      name: student.profile.name,
      group: student.profile.group,
      submissions: student.submissions,
      accepted: student.accepted,
      acceptanceRate: student.submissions > 0 ? student.accepted / student.submissions : 0,
      solvedProblems: student.solvedProblems.size,
      latestAt: student.latestAt,
      focus: focusForStudent(student.statusCounts, student.submissions, student.accepted),
    }))
    .sort((left, right) => {
      if (left.acceptanceRate !== right.acceptanceRate) {
        return left.acceptanceRate - right.acceptanceRate;
      }
      return right.submissions - left.submissions;
    })
    .slice(0, 8);
}

function buildTeacherActions({
  weakProblems,
  topIssue,
  students,
  acceptedProblems,
  totalProblems,
}: {
  weakProblems: TeacherProblemInsight[];
  topIssue?: TeacherStatusInsight;
  students: TeacherStudentInsight[];
  acceptedProblems: number;
  totalProblems: number;
}) {
  const actions: string[] = [];
  const firstWeak = weakProblems[0];
  const supportStudents = students.filter((student) => student.submissions >= 2 && student.acceptanceRate < 0.5);

  if (firstWeak) {
    actions.push(`先复盘《${firstWeak.title}》，用样例追踪定位 ${firstWeak.mainIssue} 的产生位置。`);
  }

  if (topIssue?.status === "Compile Error") {
    actions.push("课前安排 5 分钟 C++ 模板与常见编译错误检查，降低语法型挫败感。");
  } else if (topIssue?.status === "Wrong Answer") {
    actions.push("下一次讲解优先让学生口述边界条件、下标含义和样例推演过程。");
  } else if (topIssue?.status === "Runtime Error") {
    actions.push("补一段数组越界、除零和空输入的防错演示，再进入练习。");
  } else {
    actions.push("保留一次短讲短练节奏：讲 8 分钟核心模型，再做 12 分钟同类变式。");
  }

  if (supportStudents.length > 0) {
    actions.push(`给 ${supportStudents.map((student) => student.name).join("、")} 安排一次小组助教检查。`);
  } else {
    actions.push("当前学生通过情况较均衡，可以增加一道挑战题观察迁移能力。");
  }

  if (totalProblems > 0 && acceptedProblems / totalProblems < 0.25) {
    actions.push("章节练习覆盖还偏早期，演示时可先补充 2 到 3 条 Accepted 数据让趋势更明显。");
  }

  return actions.slice(0, 4);
}

function topNonAcceptedStatus(statusCounts: StatusCount[]) {
  return statusCounts
    .filter((item) => item.status !== "Accepted")
    .sort((left, right) => right.count - left.count)[0];
}

function recommendationForProblem(problem: ProblemSubmissionStats, issue?: string) {
  if (issue === "Compile Error") {
    return "建议先检查模板、头文件和分号，再让学生重跑最小样例。";
  }
  if (issue === "Runtime Error") {
    return "建议用数组边界和极小输入做一次现场排查。";
  }
  if (issue === "Time Limit Exceeded") {
    return "建议对比朴素写法与优化写法，明确复杂度瓶颈。";
  }
  if (issue === "Wrong Answer") {
    return "建议用一组样例逐位追踪变量变化，重点查边界与进位/状态转移。";
  }
  if (problem.accepted_submissions === 0) {
    return "建议先补一道引导题，确认学生理解题意和输入输出格式。";
  }
  return "建议保持当前练习节奏，再加入一道相邻变式巩固。";
}

function profileForSubmission(submission: SubmissionRecord, index: number): DemoStudentProfile {
  const demoStudent = demoStudentIdForSubmission(submission);
  const profile =
    DEMO_STUDENT_PROFILES.find((student) => student.id === demoStudent) ??
    DEMO_STUDENT_PROFILES[stableIndex(submission.id || `${submission.problem_id}-${index}`, DEMO_STUDENT_PROFILES.length)];

  return profile;
}

function demoStudentIdForSubmission(submission: SubmissionRecord) {
  return submission.source_code.match(/demo-seed:\s*student=([a-z0-9_-]+)/i)?.[1];
}

function stableIndex(value: string, modulo: number) {
  if (modulo <= 0) {
    return 0;
  }

  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash % modulo;
}

function focusForStudent(statusCounts: Map<string, number>, submissions: number, accepted: number) {
  if (submissions === 0) {
    return "等待首次提交";
  }
  if (accepted === submissions) {
    return "可尝试挑战题";
  }

  const topIssue = Array.from(statusCounts.entries())
    .filter(([status]) => status !== "Accepted")
    .sort((left, right) => right[1] - left[1])[0]?.[0];

  if (topIssue === "Compile Error") {
    return "先查语法模板";
  }
  if (topIssue === "Runtime Error") {
    return "关注越界与空输入";
  }
  if (topIssue === "Time Limit Exceeded") {
    return "复盘复杂度";
  }
  if (topIssue === "Wrong Answer") {
    return "重走样例和边界";
  }
  if (accepted / submissions < 0.5) {
    return "需要同伴讲解";
  }
  return "巩固同类变式";
}

function statusClass(status: string) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function useLearningProgress(accountId: string) {
  const [progress, setProgress] = useState<LearningProgress>(() => loadLearningProgress(accountId));

  useEffect(() => {
    setProgress(loadLearningProgress(accountId));
  }, [accountId]);

  useEffect(() => {
    saveLearningProgress(accountId, progress);
  }, [accountId, progress]);

  const setLessonComplete = useCallback((lessonId: string, complete: boolean) => {
    setProgress((current) => {
      const timestamp = new Date().toISOString();
      const completedLessons = { ...current.completedLessons };

      if (complete) {
        completedLessons[lessonId] = timestamp;
      } else {
        delete completedLessons[lessonId];
      }

      return {
        ...current,
        completedLessons,
        updatedAt: timestamp,
      };
    });
  }, []);

  const markProblemAccepted = useCallback((problemId: string) => {
    setProgress((current) => {
      if (current.acceptedProblems[problemId]) {
        return current;
      }

      const timestamp = new Date().toISOString();
      return {
        ...current,
        acceptedProblems: {
          ...current.acceptedProblems,
          [problemId]: timestamp,
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const updateLessonSections = useCallback((lessonId: string, state: LessonSectionsState) => {
    setProgress((current) => {
      const currentEntry = current.lessonSections[lessonId];
      if (
        currentEntry &&
        currentEntry.active === state.active &&
        currentEntry.passed.length === state.passed.length &&
        currentEntry.passed.every((id, index) => id === state.passed[index])
      ) {
        return current;
      }
      return {
        ...current,
        lessonSections: {
          ...current.lessonSections,
          [lessonId]: {
            active: state.active,
            passed: [...state.passed],
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  return { progress, setLessonComplete, markProblemAccepted, updateLessonSections };
}

function createEmptyProgress(): LearningProgress {
  return {
    completedLessons: {},
    acceptedProblems: {},
    lessonSections: {},
  };
}

function loadLearningProgress(accountId: string): LearningProgress {
  if (typeof window === "undefined" || !accountId) {
    return createEmptyProgress();
  }

  try {
    const raw = window.localStorage.getItem(progressKey(accountId));
    return raw ? normalizeLearningProgress(JSON.parse(raw) as unknown) : createEmptyProgress();
  } catch {
    return createEmptyProgress();
  }
}

function saveLearningProgress(accountId: string, progress: LearningProgress) {
  if (typeof window === "undefined" || !accountId) {
    return;
  }

  window.localStorage.setItem(progressKey(accountId), JSON.stringify(progress));
}

function loadSidebarCollapsed() {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function saveSidebarCollapsed(collapsed: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
  } catch {
    // The layout still works if persistence is unavailable.
  }
}

function normalizeLearningProgress(value: unknown): LearningProgress {
  if (!value || typeof value !== "object") {
    return createEmptyProgress();
  }

  const record = value as Record<string, unknown>;
  return {
    completedLessons: normalizeTimestampRecord(record.completedLessons),
    acceptedProblems: normalizeTimestampRecord(record.acceptedProblems),
    lessonSections: normalizeLessonSections(record.lessonSections),
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : undefined,
  };
}

function normalizeLessonSections(value: unknown): Record<string, LessonSectionsState> {
  if (!value || typeof value !== "object") {
    return {};
  }
  const record = value as Record<string, unknown>;
  const result: Record<string, LessonSectionsState> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (!key || !entry || typeof entry !== "object") {
      continue;
    }
    const candidate = entry as Record<string, unknown>;
    const active =
      typeof candidate.active === "string" ? (candidate.active as LessonSectionId) : null;
    if (!active || !(LESSON_SECTION_IDS as readonly string[]).includes(active)) {
      continue;
    }
    const passed = Array.isArray(candidate.passed)
      ? candidate.passed.filter(
          (id): id is LessonSectionId =>
            typeof id === "string" && (LESSON_SECTION_IDS as readonly string[]).includes(id),
        )
      : [];
    result[key] = { active, passed };
  }
  return result;
}

function normalizeTimestampRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      ([key, timestamp]) => key.length > 0 && typeof timestamp === "string",
    ),
  ) as Record<string, string>;
}

function summarizeLessonProgress(lesson: Lesson, progress: LearningProgress): LessonProgressSummary {
  return {
    completed: Boolean(progress.completedLessons[lesson.id]),
    totalProblems: lesson.problems.length,
    acceptedProblems: lesson.problems.filter((problem) => progress.acceptedProblems[problem.id]).length,
  };
}

function summarizeChapterProgress(chapter: Chapter, progress: LearningProgress): ProgressSummary {
  const completedLessons = chapter.lessons.filter((lesson) => progress.completedLessons[lesson.id]).length;
  const totalProblems = chapter.lessons.reduce((sum, lesson) => sum + lesson.problems.length, 0);
  const acceptedProblems = chapter.lessons.reduce(
    (sum, lesson) => sum + lesson.problems.filter((problem) => progress.acceptedProblems[problem.id]).length,
    0,
  );

  return {
    totalLessons: chapter.lessons.length,
    completedLessons,
    totalProblems,
    acceptedProblems,
    percent: progressPercent(completedLessons + acceptedProblems, chapter.lessons.length + totalProblems),
  };
}

function summarizeCourseProgress(courseChapters: Chapter[], progress: LearningProgress): ProgressSummary {
  return courseChapters.reduce<ProgressSummary>(
    (summary, chapter) => {
      const chapterSummary = summarizeChapterProgress(chapter, progress);
      const completedUnits = summary.completedLessons + chapterSummary.completedLessons;
      const acceptedUnits = summary.acceptedProblems + chapterSummary.acceptedProblems;
      const totalLessons = summary.totalLessons + chapterSummary.totalLessons;
      const totalProblems = summary.totalProblems + chapterSummary.totalProblems;

      return {
        totalLessons,
        completedLessons: completedUnits,
        totalProblems,
        acceptedProblems: acceptedUnits,
        percent: progressPercent(completedUnits + acceptedUnits, totalLessons + totalProblems),
      };
    },
    {
      totalLessons: 0,
      completedLessons: 0,
      totalProblems: 0,
      acceptedProblems: 0,
      percent: 0,
    },
  );
}

function progressPercent(done: number, total: number) {
  if (total <= 0) {
    return 0;
  }

  return Math.min(100, Math.round((done / total) * 100));
}

function lessonPath(chapterId: string, lessonId: string) {
  return `/chapters/${chapterId}/lessons/${lessonId}`;
}

function findContinuePath(courseChapters: Chapter[], progress: LearningProgress) {
  for (const chapter of courseChapters) {
    for (const lesson of chapter.lessons) {
      if (!progress.completedLessons[lesson.id]) {
        return lessonPath(chapter.id, lesson.id);
      }

      const nextProblem = lesson.problems.find((problem) => !progress.acceptedProblems[problem.id]);
      if (nextProblem) {
        return `/problems/${nextProblem.id}`;
      }
    }
  }

  return firstLessonPath;
}

function findNextLessonPath(chapterId: string, lessonId: string) {
  let foundCurrent = false;

  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      if (foundCurrent) {
        return lessonPath(chapter.id, lesson.id);
      }

      if (chapter.id === chapterId && lesson.id === lessonId) {
        foundCurrent = true;
      }
    }
  }

  return null;
}

function draftKey(problemId: string) {
  return `${DRAFT_PREFIX}${problemId}`;
}

function historyKey(problemId: string) {
  return `${HISTORY_PREFIX}${problemId}`;
}

function loadDraft(problemId: string, fallback: string) {
  if (typeof window === "undefined") {
    return fallback;
  }

  return window.localStorage.getItem(draftKey(problemId)) ?? fallback;
}

function saveDraft(problemId: string, sourceCode: string) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(draftKey(problemId), sourceCode);
}

function loadSubmissionHistory(problemId: string): SubmissionHistoryItem[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(historyKey(problemId));
    return raw ? (JSON.parse(raw) as SubmissionHistoryItem[]) : [];
  } catch {
    return [];
  }
}

function saveSubmissionHistory(problemId: string, history: SubmissionHistoryItem[]) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(historyKey(problemId), JSON.stringify(history));
}

function createHistoryItem(result: SubmissionResult, sourceCode: string): SubmissionHistoryItem {
  return {
    id: result.submission_id ?? `${result.problem_id}-${Date.now()}`,
    status: result.status,
    submittedAt: result.submitted_at ?? new Date().toISOString(),
    passedCases: result.cases.filter((caseResult) => caseResult.status === "Accepted").length,
    totalCases: result.cases.length,
    sourceCode,
    result,
  };
}

function recordToHistoryItem(record: SubmissionRecord): SubmissionHistoryItem {
  return {
    id: record.id,
    status: record.status,
    submittedAt: record.submitted_at,
    passedCases: record.passed_cases,
    totalCases: record.total_cases,
    sourceCode: record.source_code,
    result: record.result,
  };
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "未知时间";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function formatDateTime(value?: string | null) {
  if (!value) {
    return "暂无";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "暂无";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatRate(rate: number) {
  if (rate <= 0) {
    return "0%";
  }
  if (rate >= 1) {
    return "100%";
  }
  return `${(rate * 100).toFixed(1)}%`;
}

function formatAttempts(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return "0";
  }
  return value.toFixed(value >= 10 ? 0 : 1);
}

function formatStatus(status: string) {
  const labels: Record<string, string> = {
    Accepted: "通过",
    "Wrong Answer": "答案错误",
    "Compile Error": "编译错误",
    "Runtime Error": "运行错误",
    "Time Limit Exceeded": "超时",
    "System Error": "系统错误",
  };

  return labels[status] ?? status;
}

export default App;
