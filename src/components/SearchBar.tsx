import { Search, Mic, MicOff } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";

export function SearchBar({
  autoFocus,
  defaultValue = "",
  size = "lg",
}: {
  autoFocus?: boolean;
  defaultValue?: string;
  size?: "lg" | "md";
}) {
  const [value, setValue] = useState(defaultValue);
  const navigate = useNavigate();

  const { listening, startListening } = useSpeechRecognition((text) => {
    setValue(text);

    navigate({
      to: "/search",
      search: {
        q: text,
        category: undefined,
        page: 1,
      },
    });
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    if (!q) return;

    navigate({
      to: "/search",
      search: {
        q,
        category: undefined,
        page: 1,
      },
    });
  };

  return (
    <form onSubmit={onSubmit} className="w-full">
      <div
        className={`shine-border rounded-2xl bg-card/60 backdrop-blur-xl ${
          size === "lg" ? "p-1.5" : "p-1"
        }`}
      >
        <div className="flex items-center gap-2 rounded-[calc(theme(borderRadius.2xl)-4px)]">
          {/* Search Icon */}
          <div className="pl-4 text-muted-foreground">
            <Search className={size === "lg" ? "h-5 w-5" : "h-4 w-4"} />
          </div>

          {/* Input */}
          <input
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ask anything — knowledge, code, science, ideas…"
            className={`flex-1 bg-transparent outline-none placeholder:text-muted-foreground ${
              size === "lg" ? "py-4 text-base" : "py-2.5 text-sm"
            }`}
          />

          {/* Microphone Button */}
          <button
            type="button"
            onClick={startListening}
            className="rounded-xl border border-border p-3 transition hover:bg-accent"
          >
            {listening ? (
              <MicOff className="h-5 w-5 text-red-500 animate-pulse" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>

          {/* Search Button */}
          <button
            type="submit"
            className={`rounded-xl bg-gradient-brand font-medium text-white transition hover:opacity-90 ${
              size === "lg" ? "px-5 py-3 text-sm" : "px-4 py-2 text-sm"
            }`}
          >
            Search
          </button>
        </div>

        {/* Listening Text */}
        {listening && (
          <p className="mt-2 text-center text-sm text-primary animate-pulse">
            🎤 Listening...
          </p>
        )}
      </div>
    </form>
  );
}