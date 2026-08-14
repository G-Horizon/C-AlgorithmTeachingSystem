import { memo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { Check, Copy } from "lucide-react";

/**
 * Markdown 渲染（借鉴 Cherry Studio 代码层方案：
 * react-markdown + remark-gfm + remark-breaks + remark-math + rehype-katex，
 * 组件层覆盖 code/a；react-markdown 默认过滤原始 HTML，天然防注入）。
 * - GFM：表格 / 删除线 / 任务列表 / 自动链接
 * - 数学：$O(n^2)$ 行内、$$…$$ 块级
 * - 代码块：语言标签 + 复制按钮（Cherry Studio 风格），行内代码底色区分
 */

/** Cherry Studio 风格代码块：头部（语言 + 复制）+ pre。 */
function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // 剪贴板不可用（非 https / 无权限）时静默失败，不影响展示
    }
  };
  return (
    <div className="md-code-block">
      <div className="md-code-header">
        <span className="md-code-lang">{language || "code"}</span>
        <button className="md-code-copy" type="button" onClick={copy} title="复制代码">
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <pre>
        <code className={language ? `language-${language}` : undefined}>{code}</code>
      </pre>
    </div>
  );
}

const components: Components = {
  // 块级代码由 code 组件整体替换（含 header + 复制），pre 直接透传避免多余包裹
  pre({ children }) {
    return <>{children}</>;
  },
  code({ className, children }) {
    const match = /language-(\w+)/.exec(className ?? "");
    const text = String(children).replace(/\n$/, "");
    // 带语言标注或多行 → 块级代码块；否则行内代码
    if (match || text.includes("\n")) {
      return <CodeBlock language={match?.[1] ?? ""} code={text} />;
    }
    return <code className="md-inline-code">{children}</code>;
  },
  // 外部链接新窗口打开（与 Cherry Studio 一致）
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
};

export const MarkdownText = memo(function MarkdownText({
  children,
  className = "markdown-text",
}: {
  children: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
});
