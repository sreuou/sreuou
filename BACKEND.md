# sreuou Portfolio Backend

## Architecture

- Static portfolio: index.html
- Serverless API: Vercel Functions under api/
- Data provider: GitHub REST API, public read-only data
- Runtime: Node.js (the linked Vercel project uses Node.js 22.x)
- No database or always-on server is needed for the current read-only portfolio features.

## API routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/health | Backend health |
| GET | /api/docs | API documentation |
| GET | /api/github/overview | Profile, public repos, public activity and totals |
| GET | /api/github/profile | Public profile |
| GET | /api/github/repositories | Public repositories owned by sreuou |
| GET | /api/github/activity | Recent public GitHub events |
| GET | /api/github/commits?repo=REPOSITORY | Latest commits in a public repo owned by sreuou |

## Live refresh behavior

The browser requests /api/github/overview on load, polls every 30 seconds while the tab is visible, and has a manual Refresh button.

The API's shared cache is adaptive:
- With a server-side GITHUB_TOKEN: 10-second overview cache.
- Without a token: 180-second overview cache to avoid exhausting GitHub's unauthenticated rate limit.

Therefore, the browser checks frequently, but the upstream GitHub data may update only after the cache interval. This is near-real-time polling, not a WebSocket push stream.

## Automatic site deployments

The Vercel project is already connected to sreuou/sreuou. Vercel's Git integration automatically builds a deployment when changes are pushed to the configured production branch. Other branches create Preview Deployments when Git integration is enabled.

The included GitHub Actions workflow runs syntax checks and API smoke tests. It does not contain deployment credentials and does not replace Vercel's native deployment integration.

## Optional GitHub token

Unauthenticated public GitHub requests have a lower rate limit. To enable the short cache window:

1. Create a GitHub fine-grained token with read-only access only to the public information this backend needs.
2. Add it as GITHUB_TOKEN in Vercel Project Settings > Environment Variables.
3. Apply it to Preview and Production.
4. Redeploy after saving the variable.

Never put this token in index.html, commit it, or share it in chat.

## Local development

Run npm install, install the Vercel CLI, then run vercel dev from the project root. Open http://localhost:3000.
