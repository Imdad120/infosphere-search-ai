import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { useState } from "react";

interface Props {
  content: string;
}

export function AiResponseFormatter({ content }: Props) {
  return (
    <div className="prose prose-invert max-w-none text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          // Prevent invalid <p><div></div></p> nesting by rendering paragraphs as <div> wrappers
          p({ children }) {
            return <div className="mb-3 last:mb-0">{children}</div>;
          },
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || "");
            const codeString = String(children).replace(/\n$/, "");

            if (!inline) {
              return <CodeBlock language={match ? match[1] : ""} value={codeString} />;
            }
            return (
              <code
                className="rounded bg-muted/60 px-1.5 py-0.5 text-xs font-mono text-primary"
                {...props}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function CodeBlock({ language, value }: { language: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      // Safe check for HTTP vs HTTPS environment
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        // Fallback for HTTP IP addresses
        const textArea = document.createElement("textarea");
        textArea.value = value;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy code: ", err);
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-border/60 bg-muted/30">
      <div className="flex items-center justify-between border-b border-border/40 bg-muted/50 px-4 py-1.5 text-xs text-muted-foreground">
        <span className="font-mono text-xs uppercase">{language || "code"}</span>
        <button
          onClick={handleCopy}
          className="rounded px-2 py-0.5 text-xs font-medium hover:bg-background/80 transition"
        >
          {copied ? "✓ Copied" : "Copy code"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs text-foreground">
        <code>{value}</code>
      </pre>
    </div>
  );
}