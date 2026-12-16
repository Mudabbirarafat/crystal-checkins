import { afterEach, describe, expect, it, vi } from "vitest";
import {
  callGemini,
  extractText,
  geminiConfigured,
  GeminiUnavailable,
  REQUEST_TIMEOUT_MS,
} from "@/lib/ai/gemini";

const originalKey = process.env.GOOGLE_API_KEY;

afterEach(() => {
  if (originalKey === undefined) delete process.env.GOOGLE_API_KEY;
  else process.env.GOOGLE_API_KEY = originalKey;
  vi.restoreAllMocks();
});

describe("geminiConfigured", () => {
  it("is false with no key", () => {
    delete process.env.GOOGLE_API_KEY;
    expect(geminiConfigured()).toBe(false);
  });

  it("is false for an empty key", () => {
    process.env.GOOGLE_API_KEY = "";
    expect(geminiConfigured()).toBe(false);
  });

  it("is true once a key is set", () => {
    process.env.GOOGLE_API_KEY = "test-key";
    expect(geminiConfigured()).toBe(true);
  });
});

describe("extractText", () => {
  it("joins the parts of the first candidate", () => {
    expect(
      extractText({
        candidates: [{ content: { parts: [{ text: '{"a":' }, { text: "1}" }] } }],
      }),
    ).toBe('{"a":1}');
  });

  it("throws when the prompt was blocked", () => {
    expect(() =>
      extractText({ promptFeedback: { blockReason: "SAFETY" } }),
    ).toThrow(/SAFETY/);
  });

  it("throws when there are no candidates at all", () => {
    expect(() => extractText({})).toThrow(GeminiUnavailable);
    expect(() => extractText({ candidates: [] })).toThrow(/No candidate/);
  });

  it("throws, and names the finish reason, on an empty candidate", () => {
    // The MAX_TOKENS case: the model spent its budget and never wrote JSON.
    expect(() =>
      extractText({ candidates: [{ content: { parts: [] }, finishReason: "MAX_TOKENS" }] }),
    ).toThrow(/MAX_TOKENS/);
  });

  it("throws on a candidate with no content", () => {
    expect(() => extractText({ candidates: [{ finishReason: "SAFETY" }] })).toThrow(
      GeminiUnavailable,
    );
  });
});

describe("callGemini", () => {
  it("refuses without a key rather than calling out", async () => {
    delete process.env.GOOGLE_API_KEY;
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(callGemini("anything")).rejects.toThrow(/GOOGLE_API_KEY/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends the key as a header, not in the query string", async () => {
    process.env.GOOGLE_API_KEY = "test-key";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }),
        { status: 200 },
      ),
    );

    await callGemini("a prompt");

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("test-key");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "test-key",
    );
  });

  it("asks for JSON constrained by the response schema", async () => {
    process.env.GOOGLE_API_KEY = "test-key";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }),
        { status: 200 },
      ),
    );

    await callGemini("a prompt");

    const body = JSON.parse(
      (fetchSpy.mock.calls[0][1] as RequestInit).body as string,
    );
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseSchema).toBeDefined();
    expect(body.systemInstruction.parts[0].text).toContain(
      "QUALITY OF WRITTEN MANAGER FEEDBACK",
    );
    expect(body.contents[0].parts[0].text).toBe("a prompt");
  });

  it("turns a non-200 into a GeminiUnavailable with the status in it", async () => {
    process.env.GOOGLE_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("quota exceeded", { status: 429 }),
    );

    await expect(callGemini("a prompt")).rejects.toThrow(/429/);
  });

  it("turns a network failure into a GeminiUnavailable", async () => {
    process.env.GOOGLE_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNRESET"));

    await expect(callGemini("a prompt")).rejects.toThrow(GeminiUnavailable);
  });

  it("reports an abort as a timeout, with the budget in the message", async () => {
    process.env.GOOGLE_API_KEY = "test-key";
    const abort = new Error("aborted");
    abort.name = "AbortError";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(abort);

    await expect(callGemini("a prompt")).rejects.toThrow(
      new RegExp(String(REQUEST_TIMEOUT_MS)),
    );
  });

  it("keeps the manager's wait bounded", () => {
    expect(REQUEST_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });
});
