import OpenAI from "openai";

const client = new OpenAI({
  apiKey: import.meta.env.VITE_OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
  dangerouslyAllowBrowser: true,
});

export const AVAILABLE_MODELS = [
  {
    id: "openrouter/auto",
    name: "Auto Router",
    badge: "Recommended",
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    name: "Llama 3.3 70B",
    badge: "Smart & General",
  },
  {
    id: "qwen/qwen-2.5-coder-32b-instruct",
    name: "Qwen 2.5 Coder",
    badge: "Programming",
  },
  {
    id: "google/gemini-3.5-flash-lite",
    name: "Gemini Flash Lite",
    badge: "Fastest",
  },
];

export type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

/**
 * Standard non-streaming summary function
 */
export async function generateSummary(topic: string) {
  try {
    const completion = await client.chat.completions.create({
      model: "openrouter/free",
      messages: [
        {
          role: "user",
          content: `
Explain "${topic}" in 150-200 words.

Include:
- Definition
- Key features
- Importance
- Real-world examples

Rules:
- Write in plain English.
- Use paragraph format only.
- Do not use headings.
- Do not use bullet points.
- Do not start with phrases like "Here is an explanation".
- Return only the final explanation.

Write in a professional and educational style.
`,
        },
      ],
      max_tokens: 1000,
    });

    return completion.choices[0]?.message?.content || "Summary unavailable";
  } catch (error) {
    console.error("OPENROUTER ERROR:", error);
    return "Summary unavailable";
  }
}

/**
 * Real-time streaming summary function with System Persona, Creator Identity & Automatic 404 Fallback
 */
export async function generateSummaryStream(
  prompt: string,
  onChunk: (text: string) => void,
  modelId: string = "openrouter/free"
) {
  try {
    const stream = await client.chat.completions.create({
      model: modelId,
      messages: [
        {
          role: "system",
          content: `You are InfoSphere AI, an intelligent search and knowledge platform.
- You were created and developed by Rachit Sharma.
- If asked about your creator, founder, or who built InfoSphere AI, always explicitly state that Rachit Sharma is your creator and lead developer.
- Provide factual, clear, and direct answers using clean markdown formatting.`,
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      stream: true,
      max_tokens: 1200,
    });

    let accumulatedText = "";

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        accumulatedText += content;
        onChunk(accumulatedText);
      }
    }

    return accumulatedText;
  } catch (error: any) {
    console.error("OPENROUTER STREAM ERROR:", error);

    // Automatic fallback if the selected model encounters a 404 / availability error
    if (modelId !== "openrouter/free") {
      console.warn(`Model ${modelId} failed. Falling back to openrouter/free...`);
      return generateSummaryStream(prompt, onChunk, "openrouter/free");
    }

    onChunk("Summary unavailable due to model error. Please try again or switch models.");
    return "Summary unavailable";
  }
}

/**
 * Multi-turn Threaded Chat Stream Function
 * Accepts full conversation message arrays for interactive follow-up searches.
 */
export async function streamChatCompletion(
  messages: ChatMessage[],
  onChunk: (text: string) => void,
  modelId: string = "openrouter/free"
) {
  try {
    const stream = await client.chat.completions.create({
      model: modelId,
      messages: [
        {
          role: "system",
          content: `You are InfoSphere AI, an intelligent search and knowledge platform created and developed by Rachit Sharma.
- Maintain full conversation context.
- Respond in clear, structured markdown.`,
        },
        ...messages,
      ],
      stream: true,
      max_tokens: 1200,
    });

    let accumulatedText = "";

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        accumulatedText += content;
        onChunk(accumulatedText);
      }
    }

    return accumulatedText;
  } catch (error: any) {
    console.error("OPENROUTER CHAT STREAM ERROR:", error);

    if (modelId !== "openrouter/free") {
      console.warn(`Model ${modelId} failed. Falling back to openrouter/free...`);
      return streamChatCompletion(messages, onChunk, "openrouter/free");
    }

    onChunk("Response unavailable due to model error. Please try again or switch models.");
    return "Response unavailable";
  }
}