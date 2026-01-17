# Quick Start Guide

Get the Feedback Intelligence Platform running in 10 minutes.

## Prerequisites
- Node.js 18+
- npm or yarn
- Cloudflare account (free tier works)

## Step 1: Install Wrangler
```bash
npm install -g wrangler
wrangler login
```

## Step 2: Create D1 Database
```bash
# Create the database
wrangler d1 create feedback-db
```

Copy the `database_id` from the output and update `wrangler.toml`:
```toml
[[d1_databases]]
binding = "DB"
database_name = "feedback-db"
database_id = "YOUR_DATABASE_ID_HERE"  # Paste here
```

## Step 3: Initialize Database
```bash
# For production
wrangler d1 execute feedback-db --remote --file=./schema.sql
```

## Step 4: Deploy Worker
```bash
wrangler deploy
```

You'll get a URL like: `https://feedback-intelligence.YOUR-SUBDOMAIN.workers.dev`

## Step 5: Update Frontend
Edit `public/app.js` and update `API_BASE_URL`:
```javascript
const API_BASE_URL = 'https://feedback-intelligence.YOUR-SUBDOMAIN.workers.dev';
```

## Step 6: Deploy Frontend to Pages
```bash
wrangler pages deploy public --project-name=feedback-intelligence
```

## Step 7: Test It
1. Visit your Pages URL
2. Click "Generate Mock Data"
3. Explore the dashboard!

## Local Development (Optional)
```bash
# Install dependencies
npm install

# Initialize local D1
npm run db:init

# Start dev server
npm run dev

# Visit http://localhost:8787
```

## Troubleshooting

### Error: "D1_ERROR: no such table: feedback"
**Solution**: Run `npm run db:init:remote` to initialize the database.

### Error: "CORS policy: No 'Access-Control-Allow-Origin'"
**Solution**: Make sure the Worker is deployed and the API_BASE_URL is correct.

### Error: "AI model not available"
**Solution**: Workers AI is only available on the Workers paid plan. The app will fall back to rule-based analysis.

## Need Help?
- Check the [README.md](README.md) for full documentation
- Review the [PRODUCT_CRITIQUE.md](PRODUCT_CRITIQUE.md) for known issues
- Open an issue on GitHub
