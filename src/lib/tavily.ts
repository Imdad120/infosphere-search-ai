import { createServerFn } from '@tanstack/react-start';

export const searchTavily = createServerFn({ method: 'POST' })

  .validator((query: string) => query)
  .handler(async ({ data: query }) => {
    // 1. Get key from server env
    const apiKey = process.env.TAVILY_API_KEY || process.env.VITE_TAVILY_API_KEY;

    if (!apiKey) {
      console.error("TAVILY ERROR: Missing API key");
      return { results: [], error: "Missing API Key" };
    }

    try {
      const response = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          api_key: apiKey,
          query: query,
          max_results: 5,
          include_answer: "advanced", 
        }),
      });

      const result = await response.json();
      console.log("TAVILY API RAW RESPONSE:", result);
      return result;
    } catch (err) {
      console.error("TAVILY FETCH FAILED:", err);
      return { results: [] };
    }
  });