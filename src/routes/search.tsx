import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { z } from "zod";
import { SearchBar } from "@/components/SearchBar";
import { DocumentCard } from "@/components/DocumentCard";
import { EmptyState } from "@/components/EmptyState";
import { CATEGORIES } from "@/lib/categories";
import { getBookmarkIds, logSearch, searchDocuments, SEARCH_PAGE_SIZE } from "@/lib/queries";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { 
  generateSummaryStream, 
  streamChatCompletion, 
  AVAILABLE_MODELS, 
  type ChatMessage 
} from "@/lib/openrouter";
import { searchTavily } from "@/lib/tavily";
import { AiResponseFormatter } from "@/components/AiResponseFormatter";

// 📁 Import search history utilities
import {
  saveSearchSession,
  getSearchHistory,
  clearSearchHistory,
  deleteSearchSession,
  type SearchSession,
} from "@/lib/searchHistory";

const searchSchema = z.object({
  q: z.string().catch(""),
  category: z.string().optional(),
  page: z.number().int().min(1).catch(1),
});

export const Route = createFileRoute("/search")({
  ssr: false,
  validateSearch: searchSchema,
  head: ({ match }) => ({
    meta: [
      {
        title: match.search.q ? `${match.search.q} — InfoSphere AI` : "Search — InfoSphere AI",
      },
      { name: "description", content: "Search results across curated knowledge on InfoSphere AI." },
    ],
  }),
  component: SearchPage,
});

// 🎯 Search Focus Mode type and config
type SearchMode = "general" | "academic" | "code" | "concise" | "eli5";

const FOCUS_MODES: Array<{ id: SearchMode; label: string; icon: string }> = [
  { id: "general", label: "General", icon: "🔍" },
  { id: "academic", label: "Academic", icon: "🎓" },
  { id: "code", label: "Code & Dev", icon: "💻" },
  { id: "concise", label: "Concise (TL;DR)", icon: "⚡" },
  { id: "eli5", label: "ELI5", icon: "🎈" },
];

function SearchPage() {
  const { q, category, page } = Route.useSearch();
  const navigate = useNavigate();

  const [selectedModel, setSelectedModel] = useState<string>(AVAILABLE_MODELS[0].id);
  const [streamedSummary, setStreamedSummary] = useState<string>("");
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [sources, setSources] = useState<Array<{ title: string; url: string }>>([]);

  // 🎯 Focus Mode State
  const [searchMode, setSearchMode] = useState<SearchMode>("general");

  // 💬 Follow-up Thread State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [followUpInput, setFollowUpInput] = useState<string>("");

  // 📁 Recent Searches History State
  const [recentHistory, setRecentHistory] = useState<SearchSession[]>([]);

  // 📋 Copy feedback state
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Load history on mount
  useEffect(() => {
    setRecentHistory(getSearchHistory());
  }, []);

  const realtimeKeywords = [
    "weather", "today", "date", "time", "latest", "news", "current",
    "prime minister", "president", "ceo", "founder", "creator",
    "who is", "who created", "stock", "price", "election", "score",
  ];

  // Handle streaming AI summary via useEffect
  useEffect(() => {
    if (!q.trim()) {
      setStreamedSummary("");
      setSources([]);
      setMessages([]);
      return;
    }

    let isMounted = true;

    async function streamResponse() {
      setIsStreaming(true);
      setStreamedSummary("");
      setSources([]);
      setMessages([]);

      const lowerQ = q.toLowerCase();

      const isSelfIdentityQuery =
        lowerQ.includes("infosphere") &&
        (lowerQ.includes("founder") ||
          lowerQ.includes("creator") ||
          lowerQ.includes("who built") ||
          lowerQ.includes("who made") ||
          lowerQ.includes("who created") ||
          lowerQ.includes("developer"));

      let prompt = q;

      if (isSelfIdentityQuery) {
        prompt = `The user is asking: "${q}". Explain clearly and directly that InfoSphere AI was created and developed by Rachit Sharma as an advanced AI-powered search engine and knowledge platform.`;
      } else {
        const isRealtimeQuery = realtimeKeywords.some((word) =>
          lowerQ.includes(word)
        );

        if (isRealtimeQuery) {
          const now = new Date();
          const currentDateString = now.toLocaleDateString("en-IN", {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
            timeZone: "Asia/Kolkata",
          });

          const response = await searchTavily({ data: q });

          const webContext = response?.results
            ?.map((item: { content: string }) => item.content)
            .join("\n\n");

          const fetchedSources =
            response?.results?.map((item: { title: string; url: string }) => ({
              title: item.title,
              url: item.url,
            })) || [];

          if (isMounted) {
            setSources(fetchedSources);
          }

          prompt = `Today's current real-world date is ${currentDateString}. 
Provide a clear, direct, and exact answer to the user's query: "${q}". 

Use the following search context if helpful, but prioritize today's actual date (${currentDateString}) over any outdated dates mentioned in web snippets.

Web Search Context:
${webContext || "None"}`;
        } else {
          prompt = `Explain "${q}" accurately and clearly using clean formatting, paragraphs, and code blocks if applicable.`;
        }
      }

      // 🎯 Append Focus Mode formatting instruction
      let modeInstruction = "";
      switch (searchMode) {
        case "academic":
          modeInstruction = "Format response as an academic paper summary: include a formal breakdown, methodologies, and core theoretical principles.";
          break;
        case "code":
          modeInstruction = "Format response for software developers: prioritize clean, well-commented code snippets, technical logic, and implementation details.";
          break;
        case "concise":
          modeInstruction = "Provide an ultra-concise TL;DR answer in 2-3 precise sentences max.";
          break;
        case "eli5":
          modeInstruction = "Explain this concept in extremely simple language using everyday relatable analogies suitable for a beginner.";
          break;
        default:
          modeInstruction = "Provide an accurate, well-formatted explanation with clear paragraphs.";
      }

      prompt = `${prompt}\n\n[Formatting Rule: ${modeInstruction}]`;

      const fullResult = await generateSummaryStream(
        prompt,
        (currentText) => {
          if (isMounted) {
            setStreamedSummary(currentText);
          }
        },
        selectedModel
      );

      if (isMounted) {
        setIsStreaming(false);

        if (fullResult) {
          const initialMessages: ChatMessage[] = [
            { role: "user", content: q },
            { role: "assistant", content: fullResult },
          ];
          setMessages(initialMessages);

          // 📁 Save Session to Local Storage
          saveSearchSession({
            query: q,
            messages: initialMessages,
            sources: sources,
          });
          setRecentHistory(getSearchHistory());
        }
      }
    }

    streamResponse();

    return () => {
      isMounted = false;
    };
  }, [q, selectedModel, searchMode]);

  // 💬 Handler for submitting Follow-up questions
  const handleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpInput.trim() || isStreaming) return;

    const userFollowUp = followUpInput.trim();
    setFollowUpInput("");
    setIsStreaming(true);

    const updatedMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: userFollowUp },
    ];
    setMessages(updatedMessages);

    let finalAssistantText = "";

    await streamChatCompletion(
      updatedMessages,
      (partialText) => {
        finalAssistantText = partialText;
        setMessages([
          ...updatedMessages,
          { role: "assistant", content: partialText },
        ]);
      },
      selectedModel
    );

    setIsStreaming(false);

    // 📁 Save updated chat thread to Local Storage
    const fullConversation = [
      ...updatedMessages,
      { role: "assistant" as const, content: finalAssistantText },
    ];

    saveSearchSession({
      query: q,
      messages: fullConversation,
      sources: sources,
    });
    setRecentHistory(getSearchHistory());
  };

  // 📋 Copy response text to clipboard
  const handleCopy = async () => {
    if (!streamedSummary) return;

    const textToCopy = messages.length > 0
      ? messages.map((m) => `${m.role === "user" ? "Q: " : "A: "}${m.content}`).join("\n\n")
      : streamedSummary;

    await navigator.clipboard.writeText(textToCopy);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // 📥 Export summary & thread as Markdown file
  const handleExportMarkdown = () => {
    if (!streamedSummary) return;

    let mdContent = `# InfoSphere AI Search Report\n\n`;
    mdContent += `**Query:** ${q}\n`;
    mdContent += `**Focus Mode:** ${searchMode.toUpperCase()}\n`;
    mdContent += `**Date:** ${new Date().toLocaleDateString()}\n\n`;
    mdContent += `---\n\n`;

    if (messages.length > 0) {
      messages.forEach((m) => {
        mdContent += `### ${m.role === "user" ? "User Query" : "InfoSphere AI Response"}\n\n${m.content}\n\n`;
      });
    } else {
      mdContent += `${streamedSummary}\n\n`;
    }

    if (sources.length > 0) {
      mdContent += `### Sources & Citations\n\n`;
      sources.forEach((s) => {
        mdContent += `- [${s.title || "Web Source"}](${s.url})\n`;
      });
    }

    const blob = new Blob([mdContent], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `InfoSphere_${q.replace(/[^a-z0-9]/gi, "_").toLowerCase()}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 📁 Handler to clear history
  const handleClearHistory = () => {
    clearSearchHistory();
    setRecentHistory([]);
  };

  // 📁 Handler to delete a single history item
  const handleDeleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteSearchSession(id);
    setRecentHistory(getSearchHistory());
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["search", q, category, page],
    queryFn: () => searchDocuments({ q, category, page }),
  });

  const { data: bookmarkIds } = useQuery({
    queryKey: ["bookmark-ids"],
    queryFn: getBookmarkIds,
  });

  useEffect(() => {
    if (!q.trim()) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) logSearch(q);
    });
  }, [q]);

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / SEARCH_PAGE_SIZE));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <SearchBar defaultValue={q} size="lg" />

        {/* 🎯 Search Focus Modes Selector Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground mr-1">Focus Mode:</span>
          {FOCUS_MODES.map((mode) => (
            <button
              key={mode.id}
              onClick={() => setSearchMode(mode.id)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                searchMode === mode.id
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{mode.icon}</span>
              <span>{mode.label}</span>
            </button>
          ))}
        </div>

        {/* Categories & Model Switcher Toolbar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => navigate({ to: "/search", search: { q, category: undefined, page: 1 } })}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                !category
                  ? "border-primary bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.slug}
                onClick={() => navigate({ to: "/search", search: { q, category: c.slug, page: 1 } })}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  category === c.slug
                    ? "border-primary bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Model Selector Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Model:</span>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="rounded-lg border border-border/80 bg-card px-2.5 py-1 text-xs font-medium text-foreground outline-none focus:border-primary transition"
            >
              {AVAILABLE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.badge})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mt-10">
        {/* 1. Loading Skeleton when streaming starts before first token arrives */}
        {isStreaming && !streamedSummary && (
          <div className="mb-6 rounded-xl border bg-card p-4 shadow-sm animate-pulse">
            <div className="flex items-center gap-2 mb-3">
              <Skeleton className="h-4 w-24 rounded" />
              <span className="text-xs text-muted-foreground animate-spin">⚡</span>
            </div>
            <Skeleton className="h-4 w-full mb-2" />
            <Skeleton className="h-4 w-5/6 mb-2" />
            <Skeleton className="h-4 w-4/6" />
          </div>
        )}

        {/* 2. Live Streamed AI Overview & Follow-up Thread Card */}
        {streamedSummary && (
          <div className="mb-6 rounded-xl border bg-card p-5 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-primary flex items-center gap-2">
                <span>✨</span> AI Search Overview
                {isStreaming && (
                  <span className="animate-pulse text-xs text-muted-foreground font-normal">
                    (generating...)
                  </span>
                )}
              </h3>

              {/* 📋 Copy & Export Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="rounded-md border border-border/60 bg-muted/50 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition flex items-center gap-1"
                  title="Copy response to clipboard"
                >
                  {isCopied ? "✓ Copied" : "📋 Copy"}
                </button>

                <button
                  onClick={handleExportMarkdown}
                  className="rounded-md border border-border/60 bg-muted/50 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition flex items-center gap-1"
                  title="Export response as Markdown file"
                >
                  📥 Export .md
                </button>

                <span className="rounded-md bg-muted px-2 py-1 text-[10px] font-mono text-muted-foreground">
                  {AVAILABLE_MODELS.find((m) => m.id === selectedModel)?.name}
                </span>
              </div>
            </div>

            {/* Display Initial Response or Threaded Conversation */}
            {messages.length <= 2 ? (
              <AiResponseFormatter content={streamedSummary} />
            ) : (
              <div className="space-y-4 divide-y divide-border/40">
                {messages.map((msg, index) => (
                  <div key={index} className={index > 0 ? "pt-4" : ""}>
                    <div className="mb-1.5 text-xs font-semibold text-muted-foreground">
                      {msg.role === "user" ? "💬 Follow-up question:" : "🤖 InfoSphere AI:"}
                    </div>
                    <AiResponseFormatter content={msg.content} />
                  </div>
                ))}
              </div>
            )}

            {/* Clickable Citation Badges */}
            {sources && sources.length > 0 && (
              <div className="pt-3 border-t border-border/40">
                <span className="text-xs font-medium text-muted-foreground block mb-2">
                  Sources:
                </span>
                <div className="flex flex-wrap gap-2">
                  {sources.map((source: { title: string; url: string }, index: number) => (
                    <a
                      key={index}
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-primary/10 hover:text-primary transition"
                    >
                      <span>🌐</span>
                      <span className="max-w-[180px] truncate">
                        {source.title || "Web Source"}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive Follow-up Bar */}
            <form onSubmit={handleFollowUpSubmit} className="pt-3 border-t border-border/40 flex items-center gap-2">
              <input
                type="text"
                value={followUpInput}
                onChange={(e) => setFollowUpInput(e.target.value)}
                placeholder="Ask a follow-up question..."
                disabled={isStreaming}
                className="flex-1 rounded-lg border border-border bg-background/50 px-3.5 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition"
              />
              <button
                type="submit"
                disabled={isStreaming || !followUpInput.trim()}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition"
              >
                {isStreaming ? "Thinking..." : "Send"}
              </button>
            </form>
          </div>
        )}

        {/* 📁 3. Recent Searches History Chips Bar */}
        {recentHistory.length > 0 && (
          <div className="mb-8 rounded-xl border border-border/50 bg-card/40 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <span>🕒</span> Recent Searches
              </span>
              <button
                onClick={handleClearHistory}
                className="text-[11px] font-medium text-muted-foreground hover:text-destructive transition"
              >
                Clear All
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentHistory.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate({ to: "/search", search: { q: item.query, page: 1 } })}
                  className="group inline-flex items-center gap-2 rounded-lg border border-border/60 bg-card px-3 py-1.5 text-xs text-foreground hover:border-primary hover:text-primary cursor-pointer transition shadow-xs"
                >
                  <span className="truncate max-w-[200px]">{item.query}</span>
                  <button
                    onClick={(e) => handleDeleteHistoryItem(item.id, e)}
                    className="text-muted-foreground hover:text-destructive opacity-60 group-hover:opacity-100 transition text-xs"
                    title="Delete item"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Database Search Results or Skeletons */}
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border bg-card p-5">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="mt-4 h-6 w-3/4" />
                <Skeleton className="mt-2 h-4 w-full" />
                <Skeleton className="mt-2 h-4 w-5/6" />
                <Skeleton className="mt-6 h-20 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : data && data.items.length > 0 ? (
          <>
            <div className="mb-6 flex flex-col gap-2 rounded-xl border border-border/40 bg-card/50 p-3.5 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center justify-center rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                  {data.total.toLocaleString()}
                </span>
                <span>
                  result{data.total === 1 ? "" : "s"}
                  {q && (
                    <>
                      {" "}
                      for <span className="font-medium text-foreground">“{q}”</span>
                    </>
                  )}
                </span>
              </div>

              {isFetching && (
                <div className="flex items-center gap-2 text-xs font-medium text-primary">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75"></span>
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-primary"></span>
                  </span>
                  <span>Refreshing…</span>
                </div>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((d) => (
                <DocumentCard key={d.id} doc={d} bookmarked={bookmarkIds?.has(d.id)} />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-1">
                {Array.from({ length: totalPages }).map((_, i) => {
                  const p = i + 1;
                  const active = p === page;
                  return (
                    <button
                      key={p}
                      onClick={() => navigate({ to: "/search", search: { q, category, page: p } })}
                      className={`min-w-9 rounded-md px-3 py-1.5 text-sm transition ${
                        active
                          ? "bg-gradient-brand text-white"
                          : "border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : !streamedSummary && !isStreaming ? (
          <EmptyState
            title="No results found"
            description={
              q
                ? `We couldn't find anything for "${q}". Try a different keyword or clear the category filter.`
                : "Start by typing a query above."
            }
          />
        ) : null}
      </div>
    </div>
  );
}