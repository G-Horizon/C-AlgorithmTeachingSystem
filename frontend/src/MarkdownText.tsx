import { memo } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

/**
 * 轻量 Markdown + KaTeX 渲染（借鉴 Cherry Studio 的
 * react-markdown + remark-math + rehype-katex 方案）。
 * - 行内公式：$O(n^2)$
 * - 块级公式：$$O(n \log n)$$
 */
export const MarkdownText = memo(function MarkdownText({
  children,
  className = "markdown-text",
}: {
  children: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
        {children}
      </ReactMarkdown>
    </div>
  );
});
