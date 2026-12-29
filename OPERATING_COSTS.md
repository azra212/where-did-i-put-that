# Operating Cost Analysis & Infrastructure Projections

This document outlines Where Is It?'s projected operational expenditures, pricing sources, infrastructure assumptions, and financial break-even projections across user scales.

---

## 1. Verified Provider Pricing Sources

| Component | Provider | Quota / Pricing Basis | Official Rate |
|---|---|---|---|
| **Cloud Firestore** | Firebase | Stored Data & Document Reads/Writes | $0.18 / GB; $0.06 / 100k reads; $0.18 / 100k writes (Free tier: 1GB, 50k reads/day) |
| **Cloud Storage** | Firebase | Photo Storage & Network Egress | $0.026 / GB-month; $0.12 / GB egress (Free tier: 5GB, 1GB/day egress) |
| **Cloud Functions** | Firebase | Invocations & Compute Time | Free tier: 2M invocations/mo; $0.40 / million thereafter |
| **Gemini AI Vision** | Google AI | Gemini 1.5 Flash Multimodal Input | $0.075 / 1M input tokens + $0.00002 / image; negligible per-request cost (~$0.0002 per recognition) |
| **In-App Purchases** | RevenueCat | Subscription & Purchase Infrastructure | Free tier up to $2,500 Monthly Tracked Revenue (MTR); 1% thereafter |
| **App Store Fee** | Google Play | Subscription & IAP processing | 15% for first $1M/yr via Google Play reduced service fee tier |

---

## 2. Infrastructure & User Usage Assumptions

- **Tier Distribution**:
  - 85% Free users (ad-supported)
  - 10% Ad-Free Lifetime buyers ($1.99 one-time)
  - 5% Where Is It? Pro subscribers ($3.99/month)
- **Active Pro Usage**:
  - Average Pro user stores 150 items and 80 photographs (compressed to ~150KB each = ~12MB storage per user).
  - Average of 15 Gemini AI visual recognition requests per month (well under the 100/mo limit).
- **Free Tier Ad Revenue**:
  - Anchored adaptive banner: 8 impressions per daily active session.
  - Estimated banner eCPM: $1.80 (standard US/EU blended banner rate).

---

## 3. Scale Scenarios

### Scenario A: 100 Active Users
- **Free Users**: 85 (generates ~$3.50/mo in AdMob revenue)
- **Ad-Free Users**: 10 (one-time revenue: $19.90 gross, $16.91 net after Play 15%)
- **Pro Subscribers**: 5 ($19.95/mo gross, $16.95 net after Play 15%)
- **Monthly Infrastructure Costs**:
  - Firebase Firestore & Storage: **$0.00** (completely within free tier)
  - Firebase Cloud Functions: **$0.00** (within free tier)
  - Gemini AI (5 users × 15 calls = 75 calls): **$0.02**
  - RevenueCat: **$0.00** (within free tier)
- **Total Monthly Operational Cost**: **~$0.02**
- **Net Monthly Profit**: **+$20.43/mo**

---

### Scenario B: 1,000 Active Users
- **Free Users**: 850 (generates ~$36.00/mo in AdMob revenue)
- **Ad-Free Users**: 100 ($199.00 cumulative one-time)
- **Pro Subscribers**: 50 ($199.50/mo gross, $169.57 net)
- **Monthly Infrastructure Costs**:
  - Firebase Storage (50 users × 12MB = ~0.6 GB): **$0.00** (within 5GB free tier)
  - Firestore Reads/Writes: **$0.40**
  - Cloud Functions: **$0.00** (under 2M invocations)
  - Gemini AI (50 users × 20 calls = 1,000 calls): **$0.25**
  - RevenueCat: **$0.00**
- **Total Monthly Operational Cost**: **~$0.65**
- **Net Monthly Profit**: **+$204.92/mo**

---

### Scenario C: 10,000 Active Users
- **Free Users**: 8,500 (generates ~$360.00/mo in AdMob revenue)
- **Ad-Free Users**: 1,000 ($1,990 cumulative one-time)
- **Pro Subscribers**: 500 ($1,995.00/mo gross, $1,695.75 net)
- **Monthly Infrastructure Costs**:
  - Firebase Storage (500 users × 12MB = 6 GB storage + 20 GB egress): **$2.60**
  - Cloud Firestore Reads & Writes: **$6.50**
  - Cloud Functions: **$1.80**
  - Gemini AI (500 users × 25 calls = 12,500 calls): **$3.12**
  - RevenueCat: **$0.00** (MTR under $2,500 threshold)
- **Total Monthly Operational Cost**: **~$14.02**
- **Net Monthly Profit**: **+$2,041.73/mo**

---

## 4. Cost Control Mechanisms Implemented in Code

1. **Client-side Image Compression**:
   - `lib/photoService.ts` ensures images are compressed prior to local storage, cloud upload, and AI submission.
2. **Strict Storage Security Limits**:
   - `storage.rules` rejects any photo upload greater than 10MB.
3. **Atomic AI Quotas**:
   - Hard cap of 100 requests/month enforced server-side. Users cannot exceed their allowance.
4. **Offline First Architecture**:
   - All standard queries and searches hit local SQLite, avoiding continuous billable read operations to Firestore.
