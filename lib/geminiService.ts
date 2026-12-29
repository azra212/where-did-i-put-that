// lib/geminiService.ts
import { isLocalBeta } from "@/lib/localBeta";
import { getPhotoBase64 } from "./photoService";
import { entitlementService } from "./entitlements";

export type GeminiItemSuggestion = {
  suggestedName: string;
  suggestedDescription: string;
  suggestedCategory: string;
  suggestedTags: string[];
  multipleObjectsDetected: boolean;
  needsUserReview: boolean;
  rawResponse?: string;
};

const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

const PROMPT_INSTRUCTION = `
You are an expert household inventory assistant for the mobile app Where Is It?.
Analyze the provided photograph of an item.
Respond ONLY with a valid JSON object strictly matching this schema:
{
  "suggestedName": "Concise name of the primary object",
  "suggestedDescription": "Brief physical description, color, or condition",
  "suggestedCategory": "One of: Electronics, Documents, Tools, Clothing, Holiday, Keepsakes, Kitchen, Garage, Supplies, Miscellaneous",
  "suggestedTags": ["tag1", "tag2", "tag3"],
  "multipleObjectsDetected": false,
  "needsUserReview": true
}
Do NOT invent a storage location. Return ONLY the raw JSON without markdown code fences.
`;

/**
 * Validate and sanitize structured response from Gemini.
 */
export function validateGeminiResponse(rawText: string): GeminiItemSuggestion {
  try {
    // Strip possible markdown code fences if present
    const cleaned = rawText
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    return {
      suggestedName: typeof parsed.suggestedName === "string" ? parsed.suggestedName.slice(0, 80) : "Unidentified Item",
      suggestedDescription: typeof parsed.suggestedDescription === "string" ? parsed.suggestedDescription.slice(0, 200) : "",
      suggestedCategory: typeof parsed.suggestedCategory === "string" ? parsed.suggestedCategory : "Miscellaneous",
      suggestedTags: Array.isArray(parsed.suggestedTags)
        ? parsed.suggestedTags.map((t: any) => String(t).slice(0, 30))
        : [],
      multipleObjectsDetected: Boolean(parsed.multipleObjectsDetected),
      needsUserReview: parsed.needsUserReview !== undefined ? Boolean(parsed.needsUserReview) : true,
      rawResponse: rawText,
    };
  } catch (err) {
    return {
      suggestedName: "Item",
      suggestedDescription: "",
      suggestedCategory: "Miscellaneous",
      suggestedTags: [],
      multipleObjectsDetected: false,
      needsUserReview: true,
      rawResponse: rawText,
    };
  }
}

/**
 * Recognize an item from an image file using Gemini Vision.
 */
export async function recognizeItemWithGemini(
  imageUri: string,
  apiKey?: string,
): Promise<GeminiItemSuggestion> {
  if (isLocalBeta) throw new Error("AI recognition is unavailable in the local beta.");
  const key = apiKey || process.env.EXPO_PUBLIC_GEMINI_API_KEY;

  if (!key) {
    throw new Error(
      "Gemini API key is not configured. Please add EXPO_PUBLIC_GEMINI_API_KEY or use manual entry.",
    );
  }

  // Check and deduct AI quota
  const quotaUsed = await entitlementService.getAiQuotaUsed();
  if (quotaUsed >= 100) {
    throw new Error(
      "Your household monthly AI recognition quota (100 requests) has been reached. Manual entry is always unlimited.",
    );
  }

  // Convert image to base64
  const base64Image = await getPhotoBase64(imageUri);
  const mimeType = imageUri.endsWith(".png") ? "image/png" : "image/jpeg";

  const requestBody = {
    contents: [
      {
        parts: [
          { text: PROMPT_INSTRUCTION },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Image,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 500,
      responseMimeType: "application/json",
    },
  };

  const response = await fetch(`${GEMINI_API_URL}?key=${key}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini vision request failed (${response.status}): ${errorText}`);
  }

  const result = await response.json();
  const rawContent =
    result?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

  // Atomically increment quota after successful recognition
  await entitlementService.recordAiUsage();

  return validateGeminiResponse(rawContent);
}
