# Google Gemini AI Integration & Quota Architecture

Where Is It? integrates Google Gemini Vision models to provide fast, automated data entry assistance when users photograph physical belongings.

---

## 1. Model Selection

- **Primary Model**: `gemini-1.5-flash`
- **Why Gemini 1.5 Flash?**:
  - Sub-second multimodal vision inference.
  - Highly economical pricing ($0.00002 per image input, substantially lower than alternative commercial vision APIs).
  - Native support for structured JSON generation (`responseMimeType: "application/json"`).
  - Excellent object recognition across household tools, clothing, cables, documents, and holiday decor.

---

## 2. API Credentials & Configuration

### For Local Development Testing
1. Visit [Google AI Studio](https://aistudio.google.com/).
2. Click **Get API key** and create a project key.
3. Add the key to your `.env` file:
   ```env
   EXPO_PUBLIC_GEMINI_API_KEY=AIzaSy...
   ```
4. The client service in `lib/geminiService.ts` reads this variable when invoking visual recognition.

### For Production Publication
To prevent raw billable API keys from being extracted from mobile app bundles, production deployments should route requests through the deployed Cloud Function (`functions/src/index.ts: recognizeItemVision`):
- Store API key in Google Cloud Secret Manager / Firebase Functions secrets:
  ```bash
  firebase functions:secrets:set GEMINI_API_KEY
  ```
- Protect the callable function with Firebase App Check (Play Integrity on Android).

---

## 3. Strict Structured Output Schema

The prompt enforces a rigid JSON schema:
```json
{
  "suggestedName": "string",
  "suggestedDescription": "string",
  "suggestedCategory": "string",
  "suggestedTags": ["string"],
  "multipleObjectsDetected": false,
  "needsUserReview": true
}
```

### Safety & Guardrails
- **No Fabricated Confidence Scores**: The app does not display artificial percentage scores to the user.
- **Never Guesses Locations**: Storage locations are never hallucinated from photo content; the user explicitly chooses where an item is kept.
- **Sanitization**: `validateGeminiResponse` in `lib/geminiService.ts` cleans markdown code blocks, validates array types, and truncates overly verbose responses.

---

## 4. Quota Enforcement & Rate Limiting

- **Monthly Allowance**: Up to **100 AI recognition requests per household per month**.
- **Atomic Deduction**: Quota is tracked against the household identifier (`ai_quotas/{householdId}_{YYYY-MM}`).
- **Quota Exceeded Fallback**: If the monthly quota is exhausted, users are presented with a friendly message indicating quota has been reached, while unlimited manual entry remains fully available.
- **Failure Handling**: Failed network requests do not penalize the user's quota.

---

## 5. Cost Optimization & Privacy Policies

- **Image Downscaling**: Photographs are downscaled before submission to a maximum 1024px dimension and JPEG 80% compression, reducing payload sizes from ~5MB to ~150KB.
- **Data Minimization & Zero Retention**:
  - User photos submitted to the Gemini API are processed in-flight and not stored or retained by Where Is It? on AI servers.
  - Google Gemini API enterprise terms specify customer prompts and uploaded media are not used to train Google models.
