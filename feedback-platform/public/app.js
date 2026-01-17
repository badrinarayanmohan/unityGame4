/**
 * Feedback Intelligence Platform - Frontend Application
 * Connects to Cloudflare Workers API and renders analytics dashboard
 */

// Configuration
const API_BASE_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:8787'
    : 'https://feedback-intelligence.YOUR-SUBDOMAIN.workers.dev';

// State
let feedbackData = [];
let analyticsData = null;

// DOM Elements
const loadDataBtn = document.getElementById('loadDataBtn');
const generateMockBtn = document.getElementById('generateMockBtn');
const refreshAnalyticsBtn = document.getElementById('refreshAnalyticsBtn');
const sourceFilter = document.getElementById('sourceFilter');
const sentimentFilter = document.getElementById('sentimentFilter');
const statusMessage = document.getElementById('statusMessage');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    // Auto-load data on startup
    loadFeedback();
    loadAnalytics();
});

/**
 * Setup event listeners
 */
function setupEventListeners() {
    loadDataBtn.addEventListener('click', loadFeedback);
    generateMockBtn.addEventListener('click', generateMockData);
    refreshAnalyticsBtn.addEventListener('click', loadAnalytics);
    sourceFilter.addEventListener('change', applyFilters);
    sentimentFilter.addEventListener('change', applyFilters);
}

/**
 * Show status message
 */
function showStatus(message, type = 'info') {
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    setTimeout(() => {
        statusMessage.classList.add('hidden');
    }, 5000);
}

/**
 * Load feedback from API
 */
async function loadFeedback() {
    try {
        showStatus('Loading feedback...', 'info');
        loadDataBtn.disabled = true;
        loadDataBtn.innerHTML = '<span class="loading"></span> Loading...';

        const source = sourceFilter.value;
        const sentiment = sentimentFilter.value;
        const params = new URLSearchParams();
        if (source) params.append('source', source);
        if (sentiment) params.append('sentiment', sentiment);
        params.append('limit', '100');

        const response = await fetch(`${API_BASE_URL}/api/feedback?${params}`);

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        feedbackData = data.data || [];

        renderFeedbackList();
        showStatus(`Loaded ${feedbackData.length} feedback items`, 'success');
    } catch (error) {
        console.error('Error loading feedback:', error);
        showStatus('Error loading feedback. Using demo data.', 'error');
        loadDemoData();
    } finally {
        loadDataBtn.disabled = false;
        loadDataBtn.textContent = '🔄 Load Feedback';
    }
}

/**
 * Load analytics from API
 */
async function loadAnalytics() {
    try {
        refreshAnalyticsBtn.disabled = true;
        refreshAnalyticsBtn.innerHTML = '<span class="loading"></span> Loading...';

        const response = await fetch(`${API_BASE_URL}/api/analytics`);

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        analyticsData = await response.json();

        renderAnalytics();
        showStatus('Analytics updated', 'success');
    } catch (error) {
        console.error('Error loading analytics:', error);
        showStatus('Error loading analytics. Using demo data.', 'error');
        loadDemoAnalytics();
    } finally {
        refreshAnalyticsBtn.disabled = false;
        refreshAnalyticsBtn.textContent = '📈 Refresh Analytics';
    }
}

/**
 * Generate mock data
 */
async function generateMockData() {
    try {
        showStatus('Generating mock data...', 'info');
        generateMockBtn.disabled = true;
        generateMockBtn.innerHTML = '<span class="loading"></span> Generating...';

        const response = await fetch(`${API_BASE_URL}/api/mock-data`, {
            method: 'POST'
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();
        showStatus(result.message, 'success');

        // Reload data
        await loadFeedback();
        await loadAnalytics();
    } catch (error) {
        console.error('Error generating mock data:', error);
        showStatus('Error generating mock data', 'error');
    } finally {
        generateMockBtn.disabled = false;
        generateMockBtn.textContent = '✨ Generate Mock Data';
    }
}

/**
 * Apply filters
 */
function applyFilters() {
    loadFeedback();
}

/**
 * Render feedback list
 */
function renderFeedbackList() {
    const feedbackList = document.getElementById('feedbackList');

    if (feedbackData.length === 0) {
        feedbackList.innerHTML = '<p class="empty-state">No feedback found</p>';
        return;
    }

    feedbackList.innerHTML = feedbackData.map(item => `
        <div class="feedback-item">
            <div class="feedback-header">
                <div class="feedback-title">${escapeHtml(item.title)}</div>
                <div class="feedback-badges">
                    <span class="feedback-badge source">${escapeHtml(item.source)}</span>
                    <span class="feedback-badge ${item.sentiment}">${escapeHtml(item.sentiment || 'unknown')}</span>
                    ${item.urgency_score >= 8 ? '<span class="feedback-badge urgent">🚨 URGENT</span>' : ''}
                </div>
            </div>
            <div class="feedback-content">${escapeHtml(item.content)}</div>
            <div class="feedback-meta">
                <span>👤 ${escapeHtml(item.author || 'Anonymous')}</span>
                <span>📅 ${formatDate(item.created_at)}</span>
                <span>⚡ Urgency: ${item.urgency_score}/10</span>
                ${item.sentiment_score ? `<span>💯 Sentiment: ${(item.sentiment_score * 100).toFixed(0)}%</span>` : ''}
            </div>
            ${item.themes && item.themes.length > 0 ? `
                <div class="feedback-themes">
                    ${item.themes.map(theme => `<span class="theme-tag">${escapeHtml(theme.theme)}</span>`).join('')}
                </div>
            ` : ''}
        </div>
    `).join('');
}

/**
 * Render analytics dashboard
 */
function renderAnalytics() {
    if (!analyticsData) return;

    // Summary stats
    document.getElementById('totalFeedback').textContent = analyticsData.summary?.total || 0;

    const sentimentCounts = {
        positive: 0,
        negative: 0,
        neutral: 0
    };

    analyticsData.sentiment?.forEach(item => {
        sentimentCounts[item.sentiment] = item.count;
    });

    document.getElementById('positiveFeedback').textContent = sentimentCounts.positive;
    document.getElementById('negativeFeedback').textContent = sentimentCounts.negative;
    document.getElementById('urgentItems').textContent = analyticsData.urgent_items?.length || 0;

    // Sentiment chart
    renderSentimentChart(analyticsData.sentiment || []);

    // Source chart
    renderSourceChart(analyticsData.sources || []);

    // Themes chart
    renderThemesChart(analyticsData.top_themes || []);

    // Urgent items list
    renderUrgentItems(analyticsData.urgent_items || []);
}

/**
 * Render sentiment chart
 */
function renderSentimentChart(data) {
    const chartDiv = document.getElementById('sentimentChart');

    if (data.length === 0) {
        chartDiv.innerHTML = '<p class="empty-state">No sentiment data</p>';
        return;
    }

    const total = data.reduce((sum, item) => sum + item.count, 0);

    chartDiv.innerHTML = data.map(item => {
        const percentage = (item.count / total * 100).toFixed(1);
        return `
            <div class="chart-bar">
                <div class="chart-label">${capitalizeFirst(item.sentiment)}</div>
                <div class="chart-bar-container">
                    <div class="chart-bar-fill ${item.sentiment}" style="width: ${percentage}%">
                        ${item.count}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Render source chart
 */
function renderSourceChart(data) {
    const chartDiv = document.getElementById('sourceChart');

    if (data.length === 0) {
        chartDiv.innerHTML = '<p class="empty-state">No source data</p>';
        return;
    }

    const maxCount = Math.max(...data.map(item => item.count));

    chartDiv.innerHTML = data.map(item => {
        const percentage = (item.count / maxCount * 100).toFixed(1);
        return `
            <div class="chart-bar">
                <div class="chart-label">${capitalizeFirst(item.source)}</div>
                <div class="chart-bar-container">
                    <div class="chart-bar-fill" style="width: ${percentage}%">
                        ${item.count}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Render themes chart
 */
function renderThemesChart(data) {
    const chartDiv = document.getElementById('themesChart');

    if (data.length === 0) {
        chartDiv.innerHTML = '<p class="empty-state">No themes data</p>';
        return;
    }

    const maxCount = Math.max(...data.map(item => item.count));

    chartDiv.innerHTML = data.slice(0, 8).map(item => {
        const percentage = (item.count / maxCount * 100).toFixed(1);
        return `
            <div class="chart-bar">
                <div class="chart-label">${escapeHtml(item.theme)}</div>
                <div class="chart-bar-container">
                    <div class="chart-bar-fill" style="width: ${percentage}%">
                        ${item.count}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Render urgent items
 */
function renderUrgentItems(items) {
    const urgentList = document.getElementById('urgentList');

    if (items.length === 0) {
        urgentList.innerHTML = '<p class="empty-state">No urgent items</p>';
        return;
    }

    urgentList.innerHTML = items.map(item => `
        <div class="urgent-item">
            <div class="urgent-item-title">${escapeHtml(item.title)}</div>
            <div class="urgent-item-meta">
                ${escapeHtml(item.source)} • Urgency: ${item.urgency_score}/10 • ${escapeHtml(item.sentiment)}
            </div>
        </div>
    `).join('');
}

/**
 * Load demo data (fallback)
 */
function loadDemoData() {
    feedbackData = [
        {
            id: 1,
            source: 'github',
            title: 'Workers AI response time improvement needed',
            content: 'The AI inference is taking 2-3 seconds for simple sentiment analysis. Can we optimize this?',
            author: 'developer_alex',
            created_at: new Date().toISOString(),
            sentiment: 'neutral',
            sentiment_score: 0.1,
            urgency_score: 6,
            themes: [{ theme: 'performance' }, { theme: 'ai' }]
        },
        {
            id: 2,
            source: 'discord',
            title: 'D1 database query performance is excellent!',
            content: 'Just migrated from PostgreSQL to D1 and the query performance is amazing.',
            author: 'cloudflare_fan',
            created_at: new Date(Date.now() - 3600000).toISOString(),
            sentiment: 'positive',
            sentiment_score: 0.9,
            urgency_score: 2,
            themes: [{ theme: 'database' }, { theme: 'performance' }]
        },
        {
            id: 3,
            source: 'support',
            title: 'CRITICAL: Pages deployment failing',
            content: 'Our production Pages deployment has been failing for the past 2 hours. Getting 500 errors.',
            author: 'ops_team',
            created_at: new Date(Date.now() - 7200000).toISOString(),
            sentiment: 'negative',
            sentiment_score: -0.8,
            urgency_score: 10,
            themes: [{ theme: 'deployment' }, { theme: 'critical' }]
        }
    ];

    renderFeedbackList();
}

/**
 * Load demo analytics (fallback)
 */
function loadDemoAnalytics() {
    analyticsData = {
        summary: { total: 15 },
        sentiment: [
            { sentiment: 'positive', count: 6 },
            { sentiment: 'neutral', count: 4 },
            { sentiment: 'negative', count: 5 }
        ],
        sources: [
            { source: 'github', count: 5 },
            { source: 'discord', count: 4 },
            { source: 'support', count: 3 },
            { source: 'twitter', count: 3 }
        ],
        top_themes: [
            { theme: 'performance', count: 8 },
            { theme: 'documentation', count: 5 },
            { theme: 'pricing', count: 4 },
            { theme: 'deployment', count: 3 }
        ],
        urgent_items: [
            {
                id: 3,
                title: 'CRITICAL: Pages deployment failing',
                source: 'support',
                urgency_score: 10,
                sentiment: 'negative'
            }
        ]
    };

    renderAnalytics();
}

/**
 * Utility: Escape HTML
 */
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Utility: Format date
 */
function formatDate(dateString) {
    if (!dateString) return 'Unknown';
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
}

/**
 * Utility: Capitalize first letter
 */
function capitalizeFirst(text) {
    if (!text) return '';
    return text.charAt(0).toUpperCase() + text.slice(1);
}

// Load demo data on initial load if API is not available
setTimeout(() => {
    if (feedbackData.length === 0) {
        console.log('Loading demo data as fallback...');
        loadDemoData();
        loadDemoAnalytics();
    }
}, 2000);
