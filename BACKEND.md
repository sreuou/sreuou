# sreuou Portfolio Platform

## Stack

- Static portfolio: `index.html`
- Private dashboard: `/admin/`
- Vercel Functions: Node.js 22
- PostgreSQL: Neon, PostgreSQL 18, EU region (`aws-eu-central-1`)
- Cache and distributed rate limits: Upstash Redis (`eu-central-1`)
- Live data: Neon Realtime subscriptions over WebSocket
- CI: GitHub Actions syntax checks and smoke tests

## API v1

| Method | Route | Description |
|---|---|---|
| GET | `/api/v1/docs` | API specification |
| GET | `/api/v1/github/overview` | Profile, public repos, activity and counts |
| GET | `/api/v1/github/profile` | Public profile |
| GET | `/api/v1/github/repositories?page=1&limit=12` | Paginated public repositories |
| GET | `/api/v1/github/activity?page=1&limit=10` | Paginated public GitHub activity |
| GET | `/api/v1/github/commits?repo=REPOSITORY&page=1&limit=5` | Commits from a public repository owned by sreuou |
| GET | `/api/v1/projects?page=1&limit=12` | Published projects |
| GET | `/api/v1/events?page=1&limit=10` | GitHub webhook events |
| GET | `/api/v1/live` | Short-lived sealed Realtime queries |

Public read endpoints are rate-limited through Upstash. Pagination arguments are validated; malformed values return HTTP 400. Cached GitHub responses are stored in Redis so browser refreshes do not make a new upstream request every time.

## GitHub webhook

Endpoint: `POST /api/github/webhook`

1. In GitHub repository Settings → Webhooks, add this endpoint.
2. Select JSON content type.
3. Configure the secret from `GITHUB_WEBHOOK_SECRET` (stored as an encrypted Vercel environment variable).
4. Subscribe to `Push`, `Pull requests`, `Releases`, `Issues`, `Create`, and `Delete`.
5. Deliveries are validated using `X-Hub-Signature-256` over the raw body.
6. Only public, non-fork repositories owned by `GITHUB_OWNER` are retained. The webhook stores a reduced payload, not full commit messages or private repository data.
7. GitHub delivery IDs are unique in PostgreSQL, making retries idempotent.

The webhook route is ready in the application, but a repository webhook must be added from GitHub Settings before real push events begin to arrive.

## Database

Tables:
- `site_projects`: portfolio projects, with active/draft/archived states.
- `github_events`: sanitized public webhook activity.
- `webhook_deliveries`: unique GitHub delivery tracking.
- `api_metrics`: aggregate API request health (route, status, duration only).

No visitor profiling, fingerprinting, or personal browsing history is collected.

## Admin dashboard

Open `/admin/`. The login is backed by an encrypted Vercel environment password and an HMAC-signed, HttpOnly, Secure, SameSite=Strict cookie. Sessions expire after eight hours. Login requests are rate limited. The API checks the signature on every admin action.

The dashboard can create, publish, unpublish and archive projects, view webhook events and see aggregate API metrics. Project changes are reflected in the public page through Neon Realtime.

## Realtime

The public page subscribes to published projects and sanitized GitHub events using Neon Realtime. The admin page subscribes to the full project list and recent events after it has authenticated. Sealed queries expire, so the clients renew them before expiration. The browser receives only short-lived sealed query capabilities; the Realtime signing secret remains server-side.

## Deployment and configuration

All application secrets are Vercel Environment Variables, not committed to the repository. The Vercel project remains connected to GitHub. Pushing this feature branch triggers a Preview deployment; merging into the production branch is a separate action.

Use `.env.example` as a variable-name reference. Do not copy real credentials into source files, commits, issues, or chat messages.
