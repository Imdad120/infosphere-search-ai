export type QueryIntent = "code" | "math_logic" | "realtime" | "general";

export function detectQueryIntent(query: string): QueryIntent {
  const q = query.toLowerCase();

  // 1. Check for Coding Intent
  const codeKeywords = [
    "function", "code", "script", "bug", "error", "react", "typescript",
    "python", "javascript", "sql", "html", "css", "api", "component",
    "array", "loop", "regex", "import", "class"
  ];
  if (codeKeywords.some((word) => q.includes(word))) {
    return "code";
  }

  // 2. Check for Math / Logic / Reasoning Intent
  const mathKeywords = [
    "solve", "equation", "proof", "math", "calculate", "derivative",
    "integral", "probability", "theorem", "logic", "matrix"
  ];
  if (mathKeywords.some((word) => q.includes(word)) || /[0-9]+\s*[\+\-\*\/\^=]\s*[0-9]+/.test(q)) {
    return "math_logic";
  }

  // 3. Check for Realtime / Web Search Intent
  const realtimeKeywords = [
    "weather", "today", "date", "time", "latest", "news", "current",
    "prime minister", "president", "ceo", "founder", "creator", "who is",
    "who created", "stock", "price", "election", "score"
  ];
  if (realtimeKeywords.some((word) => q.includes(word))) {
    return "realtime";
  }

  return "general";
}