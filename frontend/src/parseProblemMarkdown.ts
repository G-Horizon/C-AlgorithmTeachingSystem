/**
 * 把用户粘贴的 Markdown 题目解析成 ProblemStatement 结构。
 *
 * 支持常见 OJ / Markdown 题目格式：用标题（## 题目描述 / ## 输入格式 / ## 输出格式 /
 * ## 样例 / ## 数据范围）切分各字段；样例输入/输出成对解析。解析失败时兜底为整体 statement。
 */

export type ParsedMarkdownProblem = {
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  samples: Array<{ input: string; output: string }>;
};

/** 常见标题别名 → 归一化字段名。 */
const SECTION_ALIASES: Record<string, string> = {
  题目描述: "statement",
  题目: "statement",
  description: "statement",
  问题描述: "statement",
  背景: "statement",
  输入格式: "inputFormat",
  输入: "inputFormat",
  input: "inputFormat",
  输出格式: "outputFormat",
  输出: "outputFormat",
  output: "outputFormat",
  数据范围: "constraints",
  约束: "constraints",
  限制: "constraints",
  范围: "constraints",
  说明: "constraints",
  constraints: "constraints",
};

const SAMPLE_IN_ALIASES = ["样例输入", "样例输入1", "sample input", "sample input 1"];
const SAMPLE_OUT_ALIASES = ["样例输出", "样例输出1", "sample output", "sample output 1"];

function normalizeHeading(text: string): string {
  return text
    .trim()
    .replace(/^#+\s*/, "")
    .replace(/[：:].*$/, "")
    .trim()
    .toLowerCase();
}

/**
 * 按 Markdown 标题（## xxx）切分内容。
 * 返回 [{ heading, content }]，content 为该标题后到下一个标题前的原始文本。
 */
function splitByHeadings(md: string): Array<{ heading: string; content: string }> {
  const lines = md.split(/\r?\n/);
  const sections: Array<{ heading: string; content: string }> = [];
  let current: { heading: string; content: string[] } | null = null;
  for (const line of lines) {
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      if (current) sections.push({ heading: current.heading, content: current.content.join("\n") });
      current = { heading: headingMatch[2].trim(), content: [] };
    } else if (current) {
      current.content.push(line);
    }
  }
  if (current) sections.push({ heading: current.heading, content: current.content.join("\n") });
  return sections;
}

/** 判断标题是否为"样例输入/输出"型。 */
function classifyHeading(heading: string): "sampleIn" | "sampleOut" | string | null {
  const h = normalizeHeading(heading);
  if (SAMPLE_IN_ALIASES.some((a) => h === a.toLowerCase())) return "sampleIn";
  if (SAMPLE_OUT_ALIASES.some((a) => h === a.toLowerCase())) return "sampleOut";
  // 支持"样例输入 2"这种编号形式
  const inMatch = /^样例输入\s*(\d+)$/.exec(h) ?? /^sample\s*input\s*(\d+)$/.exec(h);
  if (inMatch) return `sampleIn:${inMatch[1]}`;
  const outMatch = /^样例输出\s*(\d+)$/.exec(h) ?? /^sample\s*output\s*(\d+)$/.exec(h);
  if (outMatch) return `sampleOut:${outMatch[1]}`;
  return null;
}

/** 从内容里提取代码块文本（```xxx ... ```），无代码块则取原文 trim。 */
function extractCodeOrText(content: string): string {
  const codeBlock = /```[\s\S]*?```/g.exec(content);
  if (codeBlock) {
    // 取第一个代码块并去掉围栏
    return codeBlock[0].replace(/^```[^\n]*\n/, "").replace(/```$/, "").trim();
  }
  return content.trim();
}

/**
 * 解析 Markdown 题目。返回 null 表示无法解析（内容太短或格式不识别）。
 */
export function parseProblemMarkdown(md: string): ParsedMarkdownProblem | null {
  const text = (md ?? "").trim();
  if (!text || text.length < 20) return null;

  const sections = splitByHeadings(text);

  // 没有标题结构：整段当 statement
  if (sections.length <= 1) {
    return {
      statement: text,
      inputFormat: "",
      outputFormat: "",
      constraints: "",
      samples: [],
    };
  }

  const result: ParsedMarkdownProblem = {
    statement: "",
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    samples: [],
  };

  // 样例按编号配对
  const sampleInByKey = new Map<string, string>();
  const sampleOutByKey = new Map<string, string>();

  for (const { heading, content } of sections) {
    const normalized = normalizeHeading(heading);
    const classified = classifyHeading(heading);

    if (classified === "sampleIn" || (typeof classified === "string" && classified.startsWith("sampleIn:"))) {
      const key = typeof classified === "string" && classified.includes(":") ? classified.split(":")[1] : "1";
      sampleInByKey.set(key, extractCodeOrText(content));
      continue;
    }
    if (classified === "sampleOut" || (typeof classified === "string" && classified.startsWith("sampleOut:"))) {
      const key = typeof classified === "string" && classified.includes(":") ? classified.split(":")[1] : "1";
      sampleOutByKey.set(key, extractCodeOrText(content));
      continue;
    }

    const field = SECTION_ALIASES[normalized] ?? SECTION_ALIASES[heading.trim().toLowerCase()];
    if (!field) continue;
    if (field === "statement") {
      // 合并所有题目描述段（背景 + 描述）
      result.statement = result.statement ? `${result.statement}\n${content.trim()}` : content.trim();
    } else if (field === "inputFormat") {
      result.inputFormat = content.trim();
    } else if (field === "outputFormat") {
      result.outputFormat = content.trim();
    } else if (field === "constraints") {
      result.constraints = content.trim();
    }
  }

  // 配对样例
  const keys = [...new Set([...sampleInByKey.keys(), ...sampleOutByKey.keys()])].sort(
    (a, b) => Number(a) - Number(b),
  );
  for (const key of keys) {
    const input = sampleInByKey.get(key) ?? "";
    const output = sampleOutByKey.get(key) ?? "";
    if (input || output) {
      result.samples.push({ input, output });
    }
  }

  if (!result.statement && !result.inputFormat && !result.outputFormat) {
    return null;
  }
  return result;
}
