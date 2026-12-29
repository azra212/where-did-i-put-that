import { validateGeminiResponse } from "../lib/geminiService";

describe("Gemini AI Structured Response Validation", () => {
  test("validates clean structured JSON", () => {
    const raw = JSON.stringify({
      suggestedName: "Sony Wireless Headphones",
      suggestedDescription: "Black over-ear noise-canceling headphones with travel case",
      suggestedCategory: "Electronics",
      suggestedTags: ["audio", "bluetooth", "sony"],
      multipleObjectsDetected: false,
      needsUserReview: true,
    });

    const parsed = validateGeminiResponse(raw);
    expect(parsed.suggestedName).toBe("Sony Wireless Headphones");
    expect(parsed.suggestedCategory).toBe("Electronics");
    expect(parsed.suggestedTags).toEqual(["audio", "bluetooth", "sony"]);
    expect(parsed.multipleObjectsDetected).toBe(false);
  });

  test("strips markdown code blocks commonly returned by LLMs", () => {
    const raw = `\`\`\`json
{
  "suggestedName": "Screwdriver Set",
  "suggestedDescription": "Multi-bit precision screwdriver in plastic case",
  "suggestedCategory": "Tools",
  "suggestedTags": ["diy", "hardware"],
  "multipleObjectsDetected": false,
  "needsUserReview": false
}
\`\`\``;

    const parsed = validateGeminiResponse(raw);
    expect(parsed.suggestedName).toBe("Screwdriver Set");
    expect(parsed.suggestedCategory).toBe("Tools");
  });

  test("handles malformed or truncated model output safely", () => {
    const raw = `I am not sure what this is, but it looks like a cable`;
    const parsed = validateGeminiResponse(raw);

    expect(parsed.suggestedName).toBe("Item");
    expect(parsed.suggestedCategory).toBe("Miscellaneous");
    expect(parsed.needsUserReview).toBe(true);
  });

  test("truncates excessively long model fields", () => {
    const longName = "A".repeat(150);
    const raw = JSON.stringify({
      suggestedName: longName,
      suggestedDescription: "Test",
    });

    const parsed = validateGeminiResponse(raw);
    expect(parsed.suggestedName.length).toBeLessThanOrEqual(80);
  });
});
