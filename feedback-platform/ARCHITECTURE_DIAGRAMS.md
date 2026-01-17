# Feedback Intelligence Platform - Architecture Diagrams

## 1. High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          FEEDBACK SOURCES (Input)                            │
│                                                                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐     │
│  │  GitHub  │  │ Discord  │  │ Twitter  │  │ Support  │  │  Forums  │     │
│  │  Issues  │  │ Messages │  │  Posts   │  │ Tickets  │  │  Posts   │     │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘     │
│       │             │              │             │              │            │
│       └─────────────┴──────────────┴─────────────┴──────────────┘            │
│                                    │                                         │
└────────────────────────────────────┼─────────────────────────────────────────┘
                                     │
                                     │ POST /api/feedback
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    CLOUDFLARE GLOBAL EDGE NETWORK                            │
│                    (310+ Cities, 120+ Countries)                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │
                     ┌───────────────┴───────────────┐
                     │                               │
                     ▼                               ▼
        ┌────────────────────────┐      ┌────────────────────────┐
        │  CLOUDFLARE WORKERS    │      │   CLOUDFLARE PAGES     │
        │    (API Backend)       │◄─────┤   (Frontend UI)        │
        │                        │      │                        │
        │ • RESTful API          │      │ • Dashboard            │
        │ • Business Logic       │      │ • Visualizations       │
        │ • AI Integration       │      │ • Filtering UI         │
        │ • Analytics Engine     │      │ • Real-time Updates    │
        └───────┬────────────────┘      └────────────────────────┘
                │
                │ Reads/Writes
                │
        ┌───────┴────────────────────────────────────────┐
        │                                                 │
        ▼                                                 ▼
┌──────────────────┐                          ┌──────────────────┐
│  CLOUDFLARE D1   │                          │ CLOUDFLARE AI    │
│  (SQL Database)  │                          │ (Workers AI)     │
│                  │                          │                  │
│ • Feedback Data  │                          │ • Sentiment      │
│ • Themes         │                          │ • Theme Extract  │
│ • Insights       │                          │ • LLM Inference  │
│ • Analytics      │                          │ • Llama 3.1-8B   │
└──────────────────┘                          └──────────────────┘

        ┌─────────────────┐
        │ CLOUDFLARE KV   │
        │   (Optional)    │
        │                 │
        │ • Cache Layer   │
        │ • Rate Limits   │
        └─────────────────┘
```

---

## 2. Detailed Data Flow - Feedback Ingestion

```
┌──────────────┐
│ User Creates │
│  Feedback    │
└──────┬───────┘
       │
       │ POST /api/feedback
       │ {
       │   "source": "github",
       │   "title": "Bug: App crashes",
       │   "content": "Application crashes when..."
       │ }
       │
       ▼
┌────────────────────────────────────────────────────────────┐
│              CLOUDFLARE WORKER (Edge Server)               │
│                                                            │
│  1. RECEIVE REQUEST                                        │
│     ┌──────────────────────────────────────┐             │
│     │ • Validate input data                │             │
│     │ • Extract: source, title, content    │             │
│     │ • Check required fields              │             │
│     └──────────┬───────────────────────────┘             │
│                │                                          │
│                ▼                                          │
│  2. AI ANALYSIS PIPELINE                                  │
│     ┌──────────────────────────────────────┐             │
│     │  Send to Workers AI                  │             │
│     │  ┌────────────────────────────────┐  │             │
│     │  │ Prompt 1: Sentiment Analysis   │  │             │
│     │  │ "Analyze sentiment and return  │  │             │
│     │  │  JSON: {sentiment, score}"     │  │             │
│     │  └────────┬───────────────────────┘  │             │
│     │           │                           │             │
│     │           ▼                           │             │
│     │  ┌────────────────────────────────┐  │             │
│     │  │ Model: Llama 3.1-8B Instruct   │  │             │
│     │  │ Returns: {                     │  │             │
│     │  │   "sentiment": "negative",     │  │             │
│     │  │   "score": -0.7                │  │             │
│     │  │ }                              │  │             │
│     │  └────────┬───────────────────────┘  │             │
│     │           │                           │             │
│     │           ▼                           │             │
│     │  ┌────────────────────────────────┐  │             │
│     │  │ Prompt 2: Theme Extraction     │  │             │
│     │  │ "Extract main themes/topics"   │  │             │
│     │  └────────┬───────────────────────┘  │             │
│     │           │                           │             │
│     │           ▼                           │             │
│     │  ┌────────────────────────────────┐  │             │
│     │  │ Returns: [                     │  │             │
│     │  │   {name: "crash", conf: 0.9},  │  │             │
│     │  │   {name: "startup", conf: 0.8} │  │             │
│     │  │ ]                              │  │             │
│     │  └────────────────────────────────┘  │             │
│     └──────────┬───────────────────────────┘             │
│                │                                          │
│                ▼                                          │
│  3. URGENCY CALCULATION                                   │
│     ┌──────────────────────────────────────┐             │
│     │ Calculate urgency (1-10) based on:  │             │
│     │ • Negative sentiment (+2)            │             │
│     │ • Keywords: "crash", "critical" (+2) │             │
│     │ • Exclamation marks (+1)             │             │
│     │ Result: urgency_score = 8            │             │
│     └──────────┬───────────────────────────┘             │
│                │                                          │
│                ▼                                          │
│  4. DATABASE STORAGE                                      │
│     ┌──────────────────────────────────────┐             │
│     │ INSERT INTO feedback                 │             │
│     │ INSERT INTO themes (per theme)       │             │
│     └──────────┬───────────────────────────┘             │
│                │                                          │
│                ▼                                          │
│  5. RETURN RESPONSE                                       │
│     ┌──────────────────────────────────────┐             │
│     │ {                                    │             │
│     │   "id": 123,                         │             │
│     │   "sentiment": "negative",           │             │
│     │   "sentiment_score": -0.7,           │             │
│     │   "urgency_score": 8,                │             │
│     │   "themes": [...]                    │             │
│     │ }                                    │             │
│     └──────────────────────────────────────┘             │
└────────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                       CLOUDFLARE D1 DATABASE                     │
│                                                                  │
│  ┌───────────────────────────────────────────────────────┐     │
│  │                    FEEDBACK TABLE                      │     │
│  ├───────────────────────────────────────────────────────┤     │
│  │ id (PK)              │ INTEGER  │ Auto-increment       │     │
│  │ source               │ TEXT     │ 'github', 'discord'  │     │
│  │ title                │ TEXT     │ Feedback title       │     │
│  │ content              │ TEXT     │ Full feedback text   │     │
│  │ author               │ TEXT     │ Username/email       │     │
│  │ created_at           │ DATETIME │ Timestamp            │     │
│  │ sentiment            │ TEXT     │ pos/neg/neutral      │     │
│  │ sentiment_score      │ REAL     │ -1.0 to 1.0          │     │
│  │ urgency_score        │ INTEGER  │ 1-10 scale           │     │
│  │ status               │ TEXT     │ new/reviewed/actioned│     │
│  │ url                  │ TEXT     │ Source URL (optional)│     │
│  │ metadata             │ TEXT     │ JSON blob            │     │
│  └───────────────────────────────────────────────────────┘     │
│                              │                                   │
│                              │ 1:N relationship                  │
│                              ▼                                   │
│  ┌───────────────────────────────────────────────────────┐     │
│  │                     THEMES TABLE                       │     │
│  ├───────────────────────────────────────────────────────┤     │
│  │ id (PK)              │ INTEGER  │ Auto-increment       │     │
│  │ feedback_id (FK)     │ INTEGER  │ References feedback  │     │
│  │ theme                │ TEXT     │ Theme name           │     │
│  │ confidence           │ REAL     │ 0.0 to 1.0           │     │
│  └───────────────────────────────────────────────────────┘     │
│                                                                  │
│  ┌───────────────────────────────────────────────────────┐     │
│  │                    INSIGHTS TABLE                      │     │
│  ├───────────────────────────────────────────────────────┤     │
│  │ id (PK)              │ INTEGER  │ Auto-increment       │     │
│  │ insight_type         │ TEXT     │ 'trending_theme'     │     │
│  │ title                │ TEXT     │ Insight title        │     │
│  │ description          │ TEXT     │ Details              │     │
│  │ data                 │ TEXT     │ JSON data            │     │
│  │ created_at           │ DATETIME │ Timestamp            │     │
│  │ valid_until          │ DATETIME │ Cache expiry         │     │
│  └───────────────────────────────────────────────────────┘     │
│                                                                  │
│  INDEXES:                                                        │
│  • idx_feedback_source (source)                                 │
│  • idx_feedback_created (created_at)                            │
│  • idx_feedback_sentiment (sentiment)                           │
│  • idx_feedback_urgency (urgency_score)                         │
│  • idx_themes_feedback (feedback_id)                            │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Analytics Engine Flow

```
┌──────────────────┐
│ Frontend Requests│
│ GET /api/analytics
└────────┬─────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────┐
│              CLOUDFLARE WORKER - ANALYTICS                  │
│                                                             │
│  STEP 1: Aggregate Sentiment                                │
│  ┌────────────────────────────────────────────┐            │
│  │ SELECT sentiment, COUNT(*) as count        │            │
│  │ FROM feedback                              │            │
│  │ GROUP BY sentiment                         │            │
│  │                                            │            │
│  │ Result:                                    │            │
│  │ positive: 45, negative: 30, neutral: 25    │            │
│  └────────────────────────────────────────────┘            │
│                                                             │
│  STEP 2: Aggregate by Source                                │
│  ┌────────────────────────────────────────────┐            │
│  │ SELECT source, COUNT(*) as count           │            │
│  │ FROM feedback                              │            │
│  │ GROUP BY source                            │            │
│  │ ORDER BY count DESC                        │            │
│  │                                            │            │
│  │ Result:                                    │            │
│  │ github: 40, discord: 35, twitter: 25       │            │
│  └────────────────────────────────────────────┘            │
│                                                             │
│  STEP 3: Top Themes                                         │
│  ┌────────────────────────────────────────────┐            │
│  │ SELECT theme, COUNT(*) as count,           │            │
│  │        AVG(confidence) as avg_conf         │            │
│  │ FROM themes                                │            │
│  │ GROUP BY theme                             │            │
│  │ ORDER BY count DESC                        │            │
│  │ LIMIT 10                                   │            │
│  │                                            │            │
│  │ Result:                                    │            │
│  │ performance: 47, docs: 32, pricing: 28     │            │
│  └────────────────────────────────────────────┘            │
│                                                             │
│  STEP 4: High Urgency Items                                 │
│  ┌────────────────────────────────────────────┐            │
│  │ SELECT id, title, source, urgency_score    │            │
│  │ FROM feedback                              │            │
│  │ WHERE urgency_score >= 8                   │            │
│  │ ORDER BY created_at DESC                   │            │
│  │ LIMIT 10                                   │            │
│  └────────────────────────────────────────────┘            │
│                                                             │
│  STEP 5: Timeline Data                                      │
│  ┌────────────────────────────────────────────┐            │
│  │ SELECT DATE(created_at) as date,           │            │
│  │        COUNT(*) as count                   │            │
│  │ FROM feedback                              │            │
│  │ WHERE created_at >= datetime('now','-30d') │            │
│  │ GROUP BY DATE(created_at)                  │            │
│  │ ORDER BY date ASC                          │            │
│  └────────────────────────────────────────────┘            │
│                                                             │
│  STEP 6: Combine & Return JSON                              │
│  ┌────────────────────────────────────────────┐            │
│  │ {                                          │            │
│  │   "summary": {...},                        │            │
│  │   "sentiment": [...],                      │            │
│  │   "sources": [...],                        │            │
│  │   "top_themes": [...],                     │            │
│  │   "urgent_items": [...],                   │            │
│  │   "timeline": [...]                        │            │
│  │ }                                          │            │
│  └────────────────────────────────────────────┘            │
└─────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────┐
│              FRONTEND VISUALIZATION                         │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │  Sentiment   │  │   Source     │  │     Top      │    │
│  │ Distribution │  │ Breakdown    │  │   Themes     │    │
│  │              │  │              │  │              │    │
│  │  ████ 45%    │  │  Github: 40  │  │  Perf: 47    │    │
│  │  ███  30%    │  │  Discord: 35 │  │  Docs: 32    │    │
│  │  ██   25%    │  │  Twitter: 25 │  │  Price: 28   │    │
│  └──────────────┘  └──────────────┘  └──────────────┘    │
│                                                             │
│  ┌───────────────────────────────────────────────────┐    │
│  │         URGENT ITEMS ALERT                        │    │
│  │  🚨 CRITICAL: Pages deployment failing (10/10)    │    │
│  │  ⚠️  Workers AI slow response time (8/10)         │    │
│  └───────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

---

## 5. AI Analysis Pipeline (Detailed)

```
┌────────────────────────────────────────────────────────────────┐
│                    FEEDBACK CONTENT INPUT                       │
│  "The AI inference is taking 2-3 seconds for simple sentiment  │
│   analysis. This is critical for our production app!"          │
└───────────────────────────┬────────────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────────────┐
│              CLOUDFLARE WORKERS AI PROCESSING                  │
│                                                                │
│  TASK 1: Sentiment Analysis                                    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Prompt Engineering:                                  │    │
│  │ ─────────────────────────────────────────────────    │    │
│  │ "Analyze the sentiment of this feedback and         │    │
│  │  respond ONLY with JSON:                            │    │
│  │  {                                                   │    │
│  │    "sentiment": "positive|negative|neutral",        │    │
│  │    "score": <-1 to 1>,                              │    │
│  │    "reasoning": "<brief>"                           │    │
│  │  }                                                   │    │
│  │                                                      │    │
│  │  Feedback: [content]"                               │    │
│  └──────────────────┬───────────────────────────────────┘    │
│                     │                                         │
│                     ▼                                         │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Model: @cf/meta/llama-3.1-8b-instruct                │    │
│  │ Max Tokens: 200                                      │    │
│  │ Temperature: 0.7                                     │    │
│  │                                                      │    │
│  │ Processing Time: ~1-2 seconds                        │    │
│  │                                                      │    │
│  │ Response:                                            │    │
│  │ {                                                    │    │
│  │   "sentiment": "negative",                           │    │
│  │   "score": -0.6,                                     │    │
│  │   "reasoning": "User reporting critical performance" │    │
│  │ }                                                    │    │
│  └──────────────────┬───────────────────────────────────┘    │
│                     │                                         │
│                     ▼                                         │
│  TASK 2: Theme Extraction                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Prompt Engineering:                                  │    │
│  │ ─────────────────────────────────────────────────    │    │
│  │ "Extract 2-4 main themes from this feedback.        │    │
│  │  Respond ONLY with JSON array:                      │    │
│  │  [                                                   │    │
│  │    {"name": "theme", "confidence": 0-1}             │    │
│  │  ]                                                   │    │
│  │                                                      │    │
│  │  Feedback: [content]"                               │    │
│  └──────────────────┬───────────────────────────────────┘    │
│                     │                                         │
│                     ▼                                         │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Model: @cf/meta/llama-3.1-8b-instruct                │    │
│  │ Max Tokens: 200                                      │    │
│  │                                                      │    │
│  │ Processing Time: ~1-2 seconds                        │    │
│  │                                                      │    │
│  │ Response:                                            │    │
│  │ [                                                    │    │
│  │   {"name": "performance", "confidence": 0.95},       │    │
│  │   {"name": "ai-inference", "confidence": 0.90},      │    │
│  │   {"name": "latency", "confidence": 0.85}            │    │
│  │ ]                                                    │    │
│  └──────────────────┬───────────────────────────────────┘    │
│                     │                                         │
└─────────────────────┼─────────────────────────────────────────┘
                      │
                      ▼
┌────────────────────────────────────────────────────────────────┐
│              RULE-BASED URGENCY CALCULATION                    │
│                                                                │
│  Base Score: 5/10                                              │
│  + Keywords detected:                                          │
│    • "critical" → +2                                           │
│    • "slow" → +1                                               │
│  + Sentiment impact:                                           │
│    • Score < -0.3 → +2                                         │
│  + Punctuation:                                                │
│    • "!" detected → +1                                         │
│                                                                │
│  Final Urgency Score: 5 + 2 + 1 + 2 + 1 = 11 → capped at 10   │
└────────────────────────────┬───────────────────────────────────┘
                             │
                             ▼
┌────────────────────────────────────────────────────────────────┐
│                    COMBINED RESULT                             │
│  {                                                             │
│    "sentiment": "negative",                                    │
│    "sentiment_score": -0.6,                                    │
│    "urgency_score": 10,                                        │
│    "themes": [                                                 │
│      {"name": "performance", "confidence": 0.95},              │
│      {"name": "ai-inference", "confidence": 0.90},             │
│      {"name": "latency", "confidence": 0.85}                   │
│    ]                                                           │
│  }                                                             │
│                                                                │
│  Total Processing Time: ~2-4 seconds                           │
└────────────────────────────────────────────────────────────────┘
```

---

## 6. Deployment Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      DEVELOPMENT WORKFLOW                        │
└─────────────────────────────────────────────────────────────────┘

    LOCAL DEVELOPMENT                    PRODUCTION DEPLOYMENT
    ─────────────────                    ─────────────────────

┌──────────────────┐                  ┌──────────────────┐
│  Developer's PC  │                  │   Git Repository │
│                  │                  │     (GitHub)     │
│  wrangler dev    │                  └────────┬─────────┘
│  localhost:8787  │                           │
└────────┬─────────┘                           │
         │                                     │
         │ Local D1 DB                         │ git push
         │ (.wrangler/)                        │
         │                                     ▼
         │                        ┌────────────────────────┐
         │                        │  wrangler deploy       │
         │                        │  (or CI/CD pipeline)   │
         │                        └────────┬───────────────┘
         │                                 │
         │                                 │
         ▼                                 ▼
┌──────────────────┐      ┌──────────────────────────────────────┐
│ Local Testing    │      │    CLOUDFLARE GLOBAL NETWORK         │
└──────────────────┘      │                                      │
                          │  ┌────────────────────────────────┐  │
                          │  │  WORKER (300+ Edge Locations)  │  │
                          │  │  feedback-intelligence.        │  │
                          │  │  YOUR-NAME.workers.dev         │  │
                          │  └────────────────────────────────┘  │
                          │                                      │
                          │  ┌────────────────────────────────┐  │
                          │  │  D1 DATABASE (Edge-Replicated) │  │
                          │  │  Automatically synced globally │  │
                          │  └────────────────────────────────┘  │
                          │                                      │
                          │  ┌────────────────────────────────┐  │
                          │  │  PAGES (Static Hosting)        │  │
                          │  │  feedback-intelligence.        │  │
                          │  │  pages.dev                     │  │
                          │  └────────────────────────────────┘  │
                          └──────────────────────────────────────┘
                                          │
                                          │ Served to users
                                          ▼
                          ┌──────────────────────────────────────┐
                          │         GLOBAL USERS                 │
                          │  🌍 Singapore: <50ms latency         │
                          │  🌎 New York: <50ms latency          │
                          │  🌏 London: <50ms latency            │
                          └──────────────────────────────────────┘
```

---

## 7. Request Flow with Caching Strategy

```
┌─────────────┐
│    USER     │
└──────┬──────┘
       │
       │ 1. GET /api/analytics
       ▼
┌─────────────────────────────────────────────────────────┐
│           CLOUDFLARE EDGE (Nearest PoP)                 │
│                                                         │
│  Check KV Cache (Optional):                             │
│  ┌────────────────────────────────────────┐            │
│  │ Key: "analytics:last_5min"             │            │
│  │ Cached? ────► YES ──► Return cached   │───────┐    │
│  │         └──► NO  ──► Continue         │       │    │
│  └────────────────────────────────────────┘       │    │
│                    │                              │    │
│                    ▼                              │    │
│  Execute Worker:                                  │    │
│  ┌────────────────────────────────────────┐      │    │
│  │ 1. Query D1 (local to edge)            │      │    │
│  │    • Sentiment aggregation: ~5ms       │      │    │
│  │    • Source counts: ~3ms               │      │    │
│  │    • Top themes: ~8ms                  │      │    │
│  │    • Urgent items: ~4ms                │      │    │
│  │                                        │      │    │
│  │ 2. Combine results                     │      │    │
│  │ 3. Format JSON response                │      │    │
│  │ 4. Store in KV cache (5 min TTL)       │      │    │
│  │ 5. Return to user                      │      │    │
│  └────────────────────────────────────────┘      │    │
│                    │                              │    │
└────────────────────┼──────────────────────────────┼────┘
                     │                              │
                     └──────────────┬───────────────┘
                                    │
                                    ▼
                          ┌──────────────────┐
                          │  Response JSON   │
                          │  Total Time:     │
                          │  ~20-50ms        │
                          └──────────────────┘
```

---

## 8. Scalability & Performance Characteristics

```
┌─────────────────────────────────────────────────────────────────┐
│                    PERFORMANCE METRICS                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Edge Response Times (P95):                                      │
│  ┌────────────────────────────────────────────────────┐         │
│  │ API Endpoint          │ No Cache │ With Cache       │         │
│  ├───────────────────────┼──────────┼──────────────────┤         │
│  │ GET /api/feedback     │   20ms   │   5ms            │         │
│  │ POST /api/feedback    │  2000ms  │  N/A (AI call)   │         │
│  │ GET /api/analytics    │   50ms   │   8ms            │         │
│  │ Frontend (Pages)      │   10ms   │   3ms (CDN)      │         │
│  └───────────────────────┴──────────┴──────────────────┘         │
│                                                                  │
│  Database Performance (D1):                                      │
│  ┌────────────────────────────────────────────────────┐         │
│  │ Simple SELECT: 5-10ms                              │         │
│  │ JOIN query: 10-15ms                                │         │
│  │ Aggregation (COUNT, GROUP BY): 15-25ms             │         │
│  │ Complex analytics: 30-50ms                         │         │
│  └────────────────────────────────────────────────────┘         │
│                                                                  │
│  AI Processing (Workers AI):                                     │
│  ┌────────────────────────────────────────────────────┐         │
│  │ Sentiment analysis: 1000-2000ms                    │         │
│  │ Theme extraction: 1000-2000ms                      │         │
│  │ Total per feedback: 2000-4000ms                    │         │
│  │ ⚠️  Bottleneck for batch processing                │         │
│  └────────────────────────────────────────────────────┘         │
│                                                                  │
│  Scalability Limits:                                             │
│  ┌────────────────────────────────────────────────────┐         │
│  │ Workers: 10M+ requests/day (free tier)             │         │
│  │ D1: 5GB storage (free tier)                        │         │
│  │ AI: 10,000 neurons/day (free tier)                 │         │
│  │ Pages: Unlimited bandwidth                         │         │
│  │                                                    │         │
│  │ Production estimate:                               │         │
│  │ • 1000 feedback items/day                          │         │
│  │ • 50,000 dashboard views/day                       │         │
│  │ • Total cost: ~$5-10/month                         │         │
│  └────────────────────────────────────────────────────┘         │
└─────────────────────────────────────────────────────────────────┘
```

---

## 9. Security & Authentication Architecture (Future)

```
┌────────────────────────────────────────────────────────────────┐
│              PRODUCTION SECURITY LAYERS                        │
│                                                                │
│  Layer 1: Cloudflare WAF                                       │
│  ┌──────────────────────────────────────────────────┐         │
│  │ • DDoS protection                                │         │
│  │ • Bot detection                                  │         │
│  │ • IP reputation filtering                        │         │
│  └──────────────────┬───────────────────────────────┘         │
│                     │                                          │
│                     ▼                                          │
│  Layer 2: Cloudflare Access (OAuth)                            │
│  ┌──────────────────────────────────────────────────┐         │
│  │ • GitHub/Google SSO                              │         │
│  │ • JWT token validation                           │         │
│  │ • Role-based access control                      │         │
│  └──────────────────┬───────────────────────────────┘         │
│                     │                                          │
│                     ▼                                          │
│  Layer 3: API Rate Limiting (Worker)                           │
│  ┌──────────────────────────────────────────────────┐         │
│  │ • Per-IP: 100 requests/minute                    │         │
│  │ • Per-user: 1000 requests/hour                   │         │
│  │ • AI endpoints: 10 requests/minute               │         │
│  └──────────────────┬───────────────────────────────┘         │
│                     │                                          │
│                     ▼                                          │
│  Layer 4: Data Validation (Worker)                             │
│  ┌──────────────────────────────────────────────────┐         │
│  │ • Input sanitization                             │         │
│  │ • SQL injection prevention (prepared statements) │         │
│  │ • XSS protection                                 │         │
│  │ • Content length limits                          │         │
│  └──────────────────────────────────────────────────┘         │
└────────────────────────────────────────────────────────────────┘
```

---

## 10. Future: Real-Time WebSocket Architecture

```
┌────────────────────────────────────────────────────────────────┐
│         REAL-TIME UPDATES WITH DURABLE OBJECTS                 │
│                                                                │
│  Frontend (Browser)                                            │
│  ┌──────────────────────────────────────┐                     │
│  │ const ws = new WebSocket(            │                     │
│  │   'wss://api.../subscribe'           │                     │
│  │ );                                   │                     │
│  └──────────────┬───────────────────────┘                     │
│                 │                                              │
│                 │ WebSocket connection                         │
│                 ▼                                              │
│  ┌──────────────────────────────────────────────┐             │
│  │      Cloudflare Durable Object               │             │
│  │      (Stateful WebSocket Handler)            │             │
│  │                                              │             │
│  │  • Maintains WebSocket connections           │             │
│  │  • Broadcasts updates to subscribers         │             │
│  │  • Filters by user preferences               │             │
│  └────────┬────────────────────────────────────┘             │
│           │                                                   │
│           │ Triggered by:                                     │
│           │                                                   │
│  ┌────────▼──────────────────────────────────────┐           │
│  │ D1 Database Change Detection                  │           │
│  │ (via Worker scheduled job)                    │           │
│  │                                               │           │
│  │ Every 5 seconds:                              │           │
│  │ 1. Check for new high-urgency feedback        │           │
│  │ 2. Detect sentiment shifts                    │           │
│  │ 3. Find trending themes                       │           │
│  │ 4. Notify Durable Object                      │           │
│  └───────────────────────────────────────────────┘           │
│                                                               │
│  User receives:                                               │
│  {                                                            │
│    "type": "urgent_feedback",                                 │
│    "data": {                                                  │
│      "id": 456,                                               │
│      "title": "Production outage!",                           │
│      "urgency": 10                                            │
│    }                                                          │
│  }                                                            │
└────────────────────────────────────────────────────────────────┘
```

---

**Summary**: This architecture solves the feedback chaos problem by:

1. **Aggregating** all sources into one D1 database
2. **Analyzing** with AI for sentiment, themes, and urgency
3. **Visualizing** through a real-time dashboard
4. **Prioritizing** urgent items automatically
5. **Scaling** globally with edge computing

The beauty is that it's all on one platform (Cloudflare), with consistent performance worldwide and minimal operational overhead.
