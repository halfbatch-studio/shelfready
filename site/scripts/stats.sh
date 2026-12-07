#!/usr/bin/env bash
# What people do on shelfready.dev, from the anonymous counters (Analytics Engine) and the waitlist (KV).
# Needs: CLOUDFLARE_ACCOUNT_ID, and CLOUDFLARE_API_TOKEN with "Account Analytics: Read" (for the counts).
# The waitlist part uses your `wrangler login`.  Usage: ./scripts/stats.sh [days, default 30]
set -euo pipefail
days="${1:-30}"
sql() {
  curl -fsS "https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}/analytics_engine/sql" \
    -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}" --data "$1 FORMAT PrettyCompact"
}
echo "== Listing checks in the last $days days (worst result, trader status)"
sql "SELECT blob1 AS event, blob2 AS result, blob3 AS trader, SUM(_sample_interval) AS checks FROM shelfready_stats WHERE index1 = 'check' AND timestamp > NOW() - INTERVAL '$days' DAY GROUP BY event, result, trader ORDER BY checks DESC"
echo "== Which checks fail most"
sql "SELECT blob2 AS rule, blob3 AS level, SUM(_sample_interval) AS times FROM shelfready_stats WHERE index1 = 'finding' AND blob3 != 'ok' AND timestamp > NOW() - INTERVAL '$days' DAY GROUP BY rule, level ORDER BY times DESC LIMIT 20"
echo "== Waitlist signups by price answer"
sql "SELECT blob2 AS price, SUM(_sample_interval) AS signups FROM shelfready_stats WHERE index1 = 'waitlist' AND timestamp > NOW() - INTERVAL '$days' DAY GROUP BY price ORDER BY signups DESC"
echo "== Waitlist entries (KV)"
cd "$(dirname "$0")/.." && npx wrangler kv key list --binding WAITLIST --remote | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).length+" addresses"))'
echo "Export them with: npx wrangler kv key get --binding WAITLIST --remote 'waitlist:<email>'"
