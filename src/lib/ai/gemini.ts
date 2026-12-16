import { RESPONSE_SCHEMA, SYSTEM_INSTRUCTION } from "./prompt";

/**
 * The Gemini call.
 *
 * Raw REST over fetch rather than the @google/genai SDK. The whole integration
 * is one POST with a JSON body; a dependency to wrap that would be more code
 * to read, not less, and it would hide the two settings that actually matter
 * here (responseSchema and the timeout) behind someone else's defaults.
 *
 * Model choice: Flash Lite, and that was measured rather than assumed.
 *
 * This call happens while a manager sits looking at a half-written review
 * waiting for an answer, so latency matters more than depth of reasoning —
 * the judgement being asked for ("is this sentence specific?") is reading
 * comprehension, not hard reasoning. On the same draft and the same prompt:
 *
 *   gemini-3.6-flash     22.2s  (thinkingLevel: low)
 *   gemini-3.6-flash     24.9s  (thinkingLevel: minimal)
 *   gemini-3.6-flash     27.4s  (default thinking)
 *   gemini-3.1-flash-lite 1.7s
 *
 * Same verdict, same issue count, roughly a fifteenth of the wait. The
 * thinking models spend their time reasoning about a question that does not
 * need it, and capping the thinking level barely moved the number. Nobody
 * waits 22 seconds for feedback on a sentence they already wrote.
 *
 * The model id is an environment variable because Google retires models for
 * newly created keys — gemini-2.5-flash already 404s for recently created
 * ones — so a dead model should be a config change, not a deploy.
 */

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-3.1-flash-lite";

/**
 * Hard ceiling on how long a manager waits.
 *
 * Past about eight seconds they have already decided the tool is broken and
 * clicked submit, so waiting longer buys nothing — the offline guard answers
 * instead and says so.
 */
export const REQUEST_TIMEOUT_MS = 8000;

export class GeminiUnavailable extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "GeminiUnavailable";
  }
}

export function geminiConfigured(): boolean {
  return Boolean(process.env.GOOGLE_API_KEY);
}

interface GeminiCandidate {
  content?: { parts?: Array<{ text?: string }> };
  finishReason?: string;
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: { blockReason?: string };
}

/** Pull the text out of a response, or throw a message worth logging. */
export function extractText(body: GeminiResponse): string {
  if (body.promptFeedback?.blockReason) {
    throw new GeminiUnavailable(
      `Prompt blocked: ${body.promptFeedback.blockReason}`,
    );
  }

  const candidate = body.candidates?.[0];
  if (!candidate) throw new GeminiUnavailable("No candidate returned");

  const text = (candidate.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!text) {
    // MAX_TOKENS here usually means the model spent its budget thinking and
    // never got to the JSON. Worth distinguishing in the log from a safety
    // stop, because the fix is different.
    throw new GeminiUnavailable(
      `Empty candidate (finishReason: ${candidate.finishReason ?? "unknown"})`,
    );
  }

  return text;
}

/** Send one prompt, get raw model text back. */
export async function callGemini(prompt: string): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new GeminiUnavailable("GOOGLE_API_KEY is not set");

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Header, not a ?key= query parameter. Query strings end up in access
        // logs and proxy logs; headers mostly do not.
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          // Low but not zero. This is a judgement call about writing quality,
          // not a lookup; at 0 the model gets stubborn about borderline cases
          // and repeats the same phrasing of an issue every time.
          temperature: 0.2,
          maxOutputTokens: 2048,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new GeminiUnavailable(
        `Gemini returned ${response.status}: ${detail.slice(0, 200)}`,
      );
    }

    return extractText((await response.json()) as GeminiResponse);
  } catch (error) {
    if (error instanceof GeminiUnavailable) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new GeminiUnavailable(
        `No answer within ${REQUEST_TIMEOUT_MS}ms`,
        error,
      );
    }
    throw new GeminiUnavailable("Could not reach Gemini", error);
  } finally {
    clearTimeout(timer);
  }
}
