import { type ChatMessage } from "@/lib/openrouter";

export type SearchSession = {
  id: string;
  query: string;
  timestamp: number;
  messages: ChatMessage[];
  sources?: Array<{ title: string; url: string }>;
};

const STORAGE_KEY = "infosphere_search_history";
const MAX_HISTORY_ITEMS = 20; // Maximum saved sessions

// 1. Get all saved search sessions from localStorage
export function getSearchHistory(): SearchSession[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error("Error reading search history:", error);
    return [];
  }
}

// 2. Save or update a search session
export function saveSearchSession(session: Omit<SearchSession, "id" | "timestamp">) {
  try {
    const history = getSearchHistory();

    // Check if session for this query already exists
    const existingIndex = history.findIndex(
      (item) => item.query.toLowerCase() === session.query.toLowerCase()
    );

    const newSession: SearchSession = {
      id: existingIndex !== -1 ? history[existingIndex].id : Date.now().toString(),
      query: session.query,
      timestamp: Date.now(),
      messages: session.messages,
      sources: session.sources || [],
    };

    if (existingIndex !== -1) {
      history[existingIndex] = newSession; // Update existing
    } else {
      history.unshift(newSession); // Add to beginning
    }

    // Limit total items
    const trimmedHistory = history.slice(0, MAX_HISTORY_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmedHistory));
  } catch (error) {
    console.error("Error saving search session:", error);
  }
}

// 3. Clear all search history
export function clearSearchHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Error clearing search history:", error);
  }
}

// 4. Delete a single search item
export function deleteSearchSession(id: string) {
  try {
    const history = getSearchHistory().filter((item) => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch (error) {
    console.error("Error deleting search session:", error);
  }
}