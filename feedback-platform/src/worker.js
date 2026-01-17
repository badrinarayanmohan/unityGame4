/**
 * Feedback Intelligence Platform - Cloudflare Worker
 *
 * This worker provides:
 * - API endpoints for feedback management
 * - AI-powered sentiment analysis using Cloudflare AI
 * - Theme extraction and urgency scoring
 * - Analytics and insights aggregation
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // CORS headers for frontend access
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      let response;

      // Route handling
      if (path === '/api/feedback' && request.method === 'GET') {
        response = await getFeedback(request, env);
      } else if (path === '/api/feedback' && request.method === 'POST') {
        response = await createFeedback(request, env);
      } else if (path.startsWith('/api/feedback/') && request.method === 'GET') {
        const id = path.split('/')[3];
        response = await getFeedbackById(id, env);
      } else if (path === '/api/analytics' && request.method === 'GET') {
        response = await getAnalytics(request, env);
      } else if (path === '/api/insights' && request.method === 'GET') {
        response = await getInsights(env);
      } else if (path === '/api/mock-data' && request.method === 'POST') {
        response = await generateMockData(env);
      } else if (path === '/api/analyze' && request.method === 'POST') {
        response = await analyzeFeedback(request, env);
      } else if (path === '/') {
        response = new Response('Feedback Intelligence API - Running on Cloudflare Workers', {
          headers: { 'Content-Type': 'text/plain' },
        });
      } else {
        response = new Response('Not Found', { status: 404 });
      }

      // Add CORS headers to all responses
      Object.entries(corsHeaders).forEach(([key, value]) => {
        response.headers.set(key, value);
      });

      return response;
    } catch (error) {
      console.error('Worker error:', error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  },
};

/**
 * Get all feedback with filtering and pagination
 */
async function getFeedback(request, env) {
  const url = new URL(request.url);
  const source = url.searchParams.get('source');
  const sentiment = url.searchParams.get('sentiment');
  const limit = parseInt(url.searchParams.get('limit') || '100');
  const offset = parseInt(url.searchParams.get('offset') || '0');

  let query = 'SELECT * FROM feedback WHERE 1=1';
  const params = [];

  if (source) {
    query += ' AND source = ?';
    params.push(source);
  }

  if (sentiment) {
    query += ' AND sentiment = ?';
    params.push(sentiment);
  }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const { results } = await env.DB.prepare(query).bind(...params).all();

  // Get themes for each feedback item
  for (const feedback of results) {
    const themes = await env.DB.prepare(
      'SELECT theme, confidence FROM themes WHERE feedback_id = ?'
    ).bind(feedback.id).all();
    feedback.themes = themes.results;

    // Parse metadata JSON if exists
    if (feedback.metadata) {
      try {
        feedback.metadata = JSON.parse(feedback.metadata);
      } catch (e) {
        feedback.metadata = {};
      }
    }
  }

  return new Response(JSON.stringify({
    data: results,
    count: results.length,
    offset,
    limit
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Get feedback by ID
 */
async function getFeedbackById(id, env) {
  const feedback = await env.DB.prepare(
    'SELECT * FROM feedback WHERE id = ?'
  ).bind(id).first();

  if (!feedback) {
    return new Response(JSON.stringify({ error: 'Feedback not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Get themes
  const themes = await env.DB.prepare(
    'SELECT theme, confidence FROM themes WHERE feedback_id = ?'
  ).bind(id).all();
  feedback.themes = themes.results;

  if (feedback.metadata) {
    try {
      feedback.metadata = JSON.parse(feedback.metadata);
    } catch (e) {
      feedback.metadata = {};
    }
  }

  return new Response(JSON.stringify(feedback), {
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Create new feedback with AI analysis
 */
async function createFeedback(request, env) {
  const data = await request.json();
  const { source, title, content, author, url, metadata } = data;

  if (!source || !title || !content) {
    return new Response(JSON.stringify({
      error: 'Missing required fields: source, title, content'
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Analyze with AI
  const analysis = await analyzeWithAI(content, env);

  // Insert feedback
  const result = await env.DB.prepare(
    `INSERT INTO feedback (source, title, content, author, url, metadata, sentiment, sentiment_score, urgency_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    source,
    title,
    content,
    author || 'Anonymous',
    url || null,
    metadata ? JSON.stringify(metadata) : null,
    analysis.sentiment,
    analysis.sentiment_score,
    analysis.urgency_score
  ).run();

  const feedbackId = result.meta.last_row_id;

  // Insert themes
  for (const theme of analysis.themes) {
    await env.DB.prepare(
      'INSERT INTO themes (feedback_id, theme, confidence) VALUES (?, ?, ?)'
    ).bind(feedbackId, theme.name, theme.confidence).run();
  }

  return new Response(JSON.stringify({
    id: feedbackId,
    ...analysis,
    message: 'Feedback created successfully'
  }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Analyze feedback with Cloudflare AI
 */
async function analyzeWithAI(content, env) {
  try {
    // Use Workers AI for sentiment analysis
    const sentimentPrompt = `Analyze the sentiment of this feedback and respond ONLY with a JSON object in this exact format:
{
  "sentiment": "positive|negative|neutral",
  "score": <number between -1 and 1>,
  "reasoning": "<brief explanation>"
}

Feedback: "${content}"`;

    const sentimentResult = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      prompt: sentimentPrompt,
      max_tokens: 200
    });

    // Extract themes
    const themePrompt = `Extract 2-4 main themes or topics from this feedback. Respond ONLY with a JSON array in this exact format:
[
  {"name": "theme name", "confidence": <number 0-1>}
]

Feedback: "${content}"`;

    const themeResult = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      prompt: themePrompt,
      max_tokens: 200
    });

    // Parse AI responses
    let sentiment = 'neutral';
    let sentimentScore = 0;
    let themes = [];

    try {
      const sentimentData = JSON.parse(sentimentResult.response || '{}');
      sentiment = sentimentData.sentiment || 'neutral';
      sentimentScore = sentimentData.score || 0;
    } catch (e) {
      console.error('Failed to parse sentiment:', e);
    }

    try {
      themes = JSON.parse(themeResult.response || '[]');
      if (!Array.isArray(themes)) themes = [];
    } catch (e) {
      console.error('Failed to parse themes:', e);
      // Fallback: extract keywords
      themes = extractKeywords(content);
    }

    // Calculate urgency score (1-10) based on keywords and sentiment
    const urgencyScore = calculateUrgency(content, sentimentScore);

    return {
      sentiment,
      sentiment_score: sentimentScore,
      urgency_score: urgencyScore,
      themes: themes.slice(0, 4) // Limit to 4 themes
    };
  } catch (error) {
    console.error('AI analysis error:', error);
    // Fallback to rule-based analysis
    return ruleBasedAnalysis(content);
  }
}

/**
 * Fallback rule-based analysis
 */
function ruleBasedAnalysis(content) {
  const lowerContent = content.toLowerCase();

  // Sentiment detection
  const positiveWords = ['great', 'excellent', 'love', 'amazing', 'perfect', 'good', 'helpful'];
  const negativeWords = ['bug', 'issue', 'broken', 'problem', 'error', 'fail', 'crash', 'slow'];

  let score = 0;
  positiveWords.forEach(word => {
    if (lowerContent.includes(word)) score += 0.2;
  });
  negativeWords.forEach(word => {
    if (lowerContent.includes(word)) score -= 0.2;
  });

  score = Math.max(-1, Math.min(1, score));

  const sentiment = score > 0.2 ? 'positive' : score < -0.2 ? 'negative' : 'neutral';

  // Extract themes
  const themes = extractKeywords(content);

  // Urgency
  const urgencyScore = calculateUrgency(content, score);

  return {
    sentiment,
    sentiment_score: score,
    urgency_score: urgencyScore,
    themes
  };
}

/**
 * Extract keywords as themes
 */
function extractKeywords(content) {
  const commonWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'is', 'was', 'are', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'it', 'this', 'that', 'with', 'from', 'be', 'as', 'of']);

  const words = content.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3 && !commonWords.has(w));

  const wordFreq = {};
  words.forEach(word => {
    wordFreq[word] = (wordFreq[word] || 0) + 1;
  });

  return Object.entries(wordFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([word, freq]) => ({
      name: word,
      confidence: Math.min(freq / words.length * 5, 0.95)
    }));
}

/**
 * Calculate urgency score (1-10)
 */
function calculateUrgency(content, sentimentScore) {
  const lowerContent = content.toLowerCase();
  let urgency = 5; // Base urgency

  // High urgency keywords
  const urgentWords = ['critical', 'urgent', 'asap', 'immediately', 'broken', 'crash', 'down', 'security', 'data loss'];
  urgentWords.forEach(word => {
    if (lowerContent.includes(word)) urgency += 2;
  });

  // Negative sentiment increases urgency
  if (sentimentScore < -0.3) urgency += 2;

  // Exclamation marks
  const exclamations = (content.match(/!/g) || []).length;
  urgency += Math.min(exclamations, 2);

  return Math.max(1, Math.min(10, Math.round(urgency)));
}

/**
 * Get analytics dashboard data
 */
async function getAnalytics(request, env) {
  const url = new URL(request.url);
  const days = parseInt(url.searchParams.get('days') || '30');

  // Total feedback count
  const totalResult = await env.DB.prepare('SELECT COUNT(*) as count FROM feedback').first();
  const total = totalResult.count;

  // Sentiment distribution
  const sentimentDist = await env.DB.prepare(
    'SELECT sentiment, COUNT(*) as count FROM feedback GROUP BY sentiment'
  ).all();

  // Source distribution
  const sourceDist = await env.DB.prepare(
    'SELECT source, COUNT(*) as count FROM feedback GROUP BY source ORDER BY count DESC'
  ).all();

  // Urgency distribution
  const urgencyDist = await env.DB.prepare(
    'SELECT urgency_score, COUNT(*) as count FROM feedback GROUP BY urgency_score ORDER BY urgency_score DESC'
  ).all();

  // Top themes
  const topThemes = await env.DB.prepare(
    'SELECT theme, COUNT(*) as count, AVG(confidence) as avg_confidence FROM themes GROUP BY theme ORDER BY count DESC LIMIT 10'
  ).all();

  // Recent high urgency items
  const urgent = await env.DB.prepare(
    'SELECT id, title, source, urgency_score, sentiment FROM feedback WHERE urgency_score >= 8 ORDER BY created_at DESC LIMIT 10'
  ).all();

  // Feedback over time (last N days)
  const timeline = await env.DB.prepare(
    `SELECT DATE(created_at) as date, COUNT(*) as count
     FROM feedback
     WHERE created_at >= datetime('now', '-' || ? || ' days')
     GROUP BY DATE(created_at)
     ORDER BY date ASC`
  ).bind(days).all();

  return new Response(JSON.stringify({
    summary: {
      total,
      timeframe: `${days} days`
    },
    sentiment: sentimentDist.results,
    sources: sourceDist.results,
    urgency: urgencyDist.results,
    top_themes: topThemes.results,
    urgent_items: urgent.results,
    timeline: timeline.results
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Get generated insights
 */
async function getInsights(env) {
  const insights = await env.DB.prepare(
    'SELECT * FROM insights WHERE valid_until > datetime("now") ORDER BY created_at DESC LIMIT 20'
  ).all();

  return new Response(JSON.stringify({ insights: insights.results }), {
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Analyze existing feedback (for batch processing)
 */
async function analyzeFeedback(request, env) {
  const { feedback_id } = await request.json();

  if (!feedback_id) {
    return new Response(JSON.stringify({ error: 'feedback_id required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const feedback = await env.DB.prepare(
    'SELECT * FROM feedback WHERE id = ?'
  ).bind(feedback_id).first();

  if (!feedback) {
    return new Response(JSON.stringify({ error: 'Feedback not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const analysis = await analyzeWithAI(feedback.content, env);

  return new Response(JSON.stringify(analysis), {
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Generate mock data for demonstration
 */
async function generateMockData(env) {
  const mockFeedback = [
    {
      source: 'github',
      title: 'Workers AI response time improvement needed',
      content: 'The AI inference is taking 2-3 seconds for simple sentiment analysis. Can we optimize this? It would be great to get responses under 1 second for better UX.',
      author: 'developer_alex',
      url: 'https://github.com/cloudflare/workers-sdk/issues/1234'
    },
    {
      source: 'discord',
      title: 'D1 database query performance is excellent!',
      content: 'Just migrated from PostgreSQL to D1 and the query performance is amazing. Sub-10ms queries even with complex JOINs. Really impressed with the platform!',
      author: 'cloudflare_fan',
      url: null
    },
    {
      source: 'support',
      title: 'CRITICAL: Pages deployment failing',
      content: 'Our production Pages deployment has been failing for the past 2 hours. Getting 500 errors. This is blocking our release. Need immediate help!',
      author: 'ops_team',
      url: 'https://support.cloudflare.com/ticket/12345'
    },
    {
      source: 'twitter',
      title: 'Love the new Workers pricing model',
      content: 'The new pricing makes it so much easier to predict costs. No more surprise bills. Great move by @cloudflare',
      author: '@webdev_guru',
      url: 'https://twitter.com/webdev_guru/status/123'
    },
    {
      source: 'github',
      title: 'KV consistency issue in multi-region setup',
      content: 'Seeing stale data being served from KV in some regions even after updates. The eventual consistency model might need some tuning for our use case.',
      author: 'backend_dev',
      url: 'https://github.com/cloudflare/workers-sdk/issues/5678'
    },
    {
      source: 'discord',
      title: 'Durable Objects documentation needs examples',
      content: 'The DO docs are hard to follow for beginners. Would love to see more real-world examples and best practices. The basic counter example is not enough.',
      author: 'learning_dev',
      url: null
    },
    {
      source: 'support',
      title: 'R2 upload speed slower than expected',
      content: 'Uploading large files (>100MB) to R2 is slower compared to S3. Is there a recommended approach for chunked uploads or multipart upload?',
      author: 'storage_user',
      url: 'https://support.cloudflare.com/ticket/67890'
    },
    {
      source: 'github',
      title: 'Workers Analytics dashboard is super helpful',
      content: 'The new analytics dashboard gives us exactly the metrics we need. CPU time, requests, errors - all in one place. Makes debugging so much easier!',
      author: 'devops_alice',
      url: 'https://github.com/cloudflare/workers-sdk/discussions/999'
    },
    {
      source: 'twitter',
      title: 'Edge caching is a game changer',
      content: 'Just implemented edge caching with Workers and our API response times dropped from 200ms to 8ms. This is incredible! #cloudflare #performance',
      author: '@perf_engineer',
      url: 'https://twitter.com/perf_engineer/status/456'
    },
    {
      source: 'discord',
      title: 'Wrangler CLI occasionally hangs on deploy',
      content: 'Sometimes wrangler deploy just hangs indefinitely. Have to Ctrl+C and retry. Happens maybe 1 in 10 deploys. Running version 3.22.0 on MacOS.',
      author: 'cli_user',
      url: null
    },
    {
      source: 'support',
      title: 'Need help with CORS configuration for Workers',
      content: 'Getting CORS errors when calling our Worker from the frontend. Tried adding headers but still not working. Can someone help review our setup?',
      author: 'frontend_dev',
      url: 'https://support.cloudflare.com/ticket/11111'
    },
    {
      source: 'github',
      title: 'Vectorize beta access - when is GA?',
      content: 'Really excited about Vectorize for our AI features. Any timeline on when it will be generally available? The beta has been solid so far.',
      author: 'ai_builder',
      url: 'https://github.com/cloudflare/workers-sdk/discussions/2222'
    },
    {
      source: 'twitter',
      title: 'Workers for Platforms enables our entire SaaS',
      content: 'Our multi-tenant SaaS is built entirely on Workers for Platforms. Each customer gets isolated Workers. Scales beautifully. Highly recommend! @cloudflare',
      author: '@saas_founder',
      url: 'https://twitter.com/saas_founder/status/789'
    },
    {
      source: 'discord',
      title: 'Local development with Miniflare is smooth',
      content: 'Props to the team for Miniflare. Local dev experience is really good. Fast feedback loop and accurate simulation of the Workers environment.',
      author: 'happy_dev',
      url: null
    },
    {
      source: 'github',
      title: 'Streaming responses documentation unclear',
      content: 'Trying to implement streaming responses but the docs are confusing. The ReadableStream examples don\'t match what I\'m seeing in practice. Need clarification.',
      author: 'streaming_dev',
      url: 'https://github.com/cloudflare/workers-sdk/issues/3333'
    }
  ];

  let created = 0;
  for (const item of mockFeedback) {
    const analysis = await analyzeWithAI(item.content, env);

    const result = await env.DB.prepare(
      `INSERT INTO feedback (source, title, content, author, url, sentiment, sentiment_score, urgency_score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      item.source,
      item.title,
      item.content,
      item.author,
      item.url,
      analysis.sentiment,
      analysis.sentiment_score,
      analysis.urgency_score
    ).run();

    const feedbackId = result.meta.last_row_id;

    for (const theme of analysis.themes) {
      await env.DB.prepare(
        'INSERT INTO themes (feedback_id, theme, confidence) VALUES (?, ?, ?)'
      ).bind(feedbackId, theme.name, theme.confidence).run();
    }

    created++;
  }

  return new Response(JSON.stringify({
    message: `Successfully created ${created} mock feedback items`,
    count: created
  }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  });
}
