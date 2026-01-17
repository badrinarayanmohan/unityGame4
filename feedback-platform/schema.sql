-- Feedback Intelligence Platform Database Schema

-- Main feedback table
CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,           -- e.g., 'github', 'discord', 'twitter', 'support'
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    author TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    sentiment TEXT,                 -- 'positive', 'negative', 'neutral'
    sentiment_score REAL,           -- -1.0 to 1.0
    urgency_score INTEGER,          -- 1-10 scale
    status TEXT DEFAULT 'new',      -- 'new', 'reviewed', 'actioned', 'archived'
    url TEXT,
    metadata TEXT                   -- JSON for additional data
);

-- Themes/topics extracted from feedback
CREATE TABLE IF NOT EXISTS themes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    feedback_id INTEGER NOT NULL,
    theme TEXT NOT NULL,
    confidence REAL,
    FOREIGN KEY (feedback_id) REFERENCES feedback(id) ON DELETE CASCADE
);

-- Aggregated insights (cached analysis results)
CREATE TABLE IF NOT EXISTS insights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    insight_type TEXT NOT NULL,     -- 'trending_theme', 'sentiment_shift', 'urgent_issue'
    title TEXT NOT NULL,
    description TEXT,
    data TEXT,                      -- JSON data
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    valid_until DATETIME
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_feedback_source ON feedback(source);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_sentiment ON feedback(sentiment);
CREATE INDEX IF NOT EXISTS idx_feedback_urgency ON feedback(urgency_score);
CREATE INDEX IF NOT EXISTS idx_themes_feedback ON themes(feedback_id);
