# testhook-jr API integration context

Reference for developers and AI agents connecting a frontend, backend, or automation to testhook-jr. Derived from the repository on 2026-12-08; the production deployment was not contacted.

## Base URLs

| Environment | Base URL |
| --- | --- |
| Production, documented in `prod.md` | `https://testhook.jrcompliance.com` |
| Local, default configuration | `http://127.0.0.1:7146` |
| Local, using the port in `.env.example` | `http://127.0.0.1:3020` |

Use the actual configured `HOST` and `PORT` locally. Routes are mounted directly at the root; there is no `/api` or `/v1` prefix.

## All application endpoints

| Method | Path | Authentication | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | None | Check application/database health |
| POST | `/corporate` | None | Create a corporate lead |
| POST | `/technical` | None | Create a technical lead |
| POST | `/global` | None | Create a global lead |
| POST | `/lead` | None | Create a Nyife lead |
| POST | `/whatsapp` | None | Record a WhatsApp click/event |
| POST | `/call` | None | Record a phone-link click |
| GET | `/leads` | HTTP Basic Auth | List corporate, technical, and global leads |
| GET | `/nyife/leads` | HTTP Basic Auth | List Nyife leads |
| GET | `/whatsapp` | HTTP Basic Auth | List JR events whose `event_info` is not `call_click` |
| GET | `/nyife/events` | HTTP Basic Auth | List Nyife activity, including form submissions and clicks |
| GET | `/call` | HTTP Basic Auth | List JR events whose `event_info` is `call_click` |

Explicit CORS preflight routes: `OPTIONS /corporate`, `OPTIONS /technical`, `OPTIONS /global`, `OPTIONS /lead`, `OPTIONS /whatsapp`, and `OPTIONS /call`. Allowed preflights return `204` with no response body.

Express also handles HEAD requests for GET routes, with the same authentication requirements and no response body. `/admin-assets/admin.css` is a public stylesheet for the admin pages.

There are no application endpoints for updating or deleting records, fetching individual records by ID, logging in, issuing tokens, or changing `check_with_nyife`.

## Shared request rules

- Every POST requires `Content-Type: application/json` and a JSON object. Form data and URL-encoded bodies are unsupported.
- Maximum JSON body size: 16 KiB, including any metadata.
- All request schemas reject unknown top-level fields. Lead `page_parameters` objects and call `metadata` also reject unknown fields. WhatsApp `metadata` permits arbitrary JSON properties.
- String fields are trimmed. Optional lead strings that become empty after trimming are treated as omitted; omitted optional lead values are stored as SQL NULL and appear as JSON `null` when selected.
- Send phone numbers as strings. Lead phone validation checks length, not a country-specific telephone format.
- Do not send `id`, `lead_type`, `created_at`, `event_time`, or `check_with_nyife` in POST bodies. The server/database sets them.
- Created IDs are returned as strings. Preserve them as strings.
- Public POST routes have no API key, bearer token, or Basic Auth requirement.
- Each successful POST inserts a new record. There is no idempotency-key or deduplication mechanism; retrying a POST can create a duplicate.
- Event endpoints save tracking records. They do not send WhatsApp messages, place calls, or redirect the user; the frontend handles navigation separately.

## Corporate, technical, and global leads

`POST /corporate`, `POST /technical`, and `POST /global` share this payload. The path determines the stored lead type.

| Field | Required | Validation |
| --- | --- | --- |
| `name` | Yes | String, 1–200 characters |
| `email` | Yes | Valid email string, maximum 254 characters |
| `phone` | Yes | String, 5–40 characters |
| `message` | No | String, maximum 5,000 characters |
| `page_name` | No | String, maximum 500 characters |
| `form_name` | No | String, maximum 200 characters |
| `source` | No | String, maximum 2,048 characters |
| `responsible` | No | String, maximum 200 characters |
| `stage` | No | String, maximum 100 characters |
| `page_parameters` | No | Object containing only the optional keys below |
| `page_parameters.utm_source` | No | String, maximum 500 characters |
| `page_parameters.utm_medium` | No | String, maximum 500 characters |
| `page_parameters.utm_campaign` | No | String, maximum 500 characters |

Example request for any of the three paths:

```json
{
  "name": "Example User",
  "email": "user@example.com",
  "phone": "+919876543210",
  "message": "Please contact me about compliance services.",
  "page_name": "Corporate Services",
  "form_name": "Contact Form",
  "source": "https://example.com/corporate",
  "responsible": "Sales",
  "stage": "New",
  "page_parameters": {
    "utm_source": "google",
    "utm_medium": "cpc",
    "utm_campaign": "corporate-services"
  }
}
```

Success: `201 Created`.

```json
{
  "success": true,
  "id": "101",
  "message": "Lead received."
}
```

## Nyife leads

`POST /lead` creates a lead with stored type `nyife`.

| Field | Required | Validation |
| --- | --- | --- |
| `name` | Yes | String, 1–200 characters |
| `email` | Yes | Valid email string, maximum 254 characters |
| `phone` | Yes | String, 5–40 characters |
| `company` | No | String, maximum 500 characters |
| `plan` | No | String, maximum 200 characters |
| `website` | No | Absolute HTTP(S) URL, maximum 2,048 characters; blank accepted |
| `whatsapp_need` | No | One of the four exact use cases below; blank accepted |
| `monthly_customers` | No | Free-text string, maximum 120 characters; not numeric |
| `biggest_challenge` | No | String, 10–2,000 characters when nonblank |
| `demo_date` | No | String, maximum 50 characters |
| `demo_date_end` | No | Real calendar date, `YYYY-MM-DD`, on or after a valid `demo_date`; same-day allowed |
| `demo_time` | No | String, maximum 50 characters; requested local time |
| `demo_timezone` | No | `Asia/Kolkata` when nonblank |
| `cta` | No | String, maximum 500 characters |
| `page_name` | No | String, maximum 500 characters |
| `form_name` | No | String, maximum 200 characters |
| `source` | No | String, maximum 2,048 characters |
| `page_parameters` | No | Object containing only the optional keys below |
| `page_parameters.utm_source` | No | String, maximum 500 characters |
| `page_parameters.utm_medium` | No | String, maximum 500 characters |
| `page_parameters.utm_campaign` | No | String, maximum 500 characters |
| `page_parameters.utm_term` | No | String, maximum 500 characters |
| `page_parameters.utm_content` | No | String, maximum 500 characters |
| `page_parameters.fbclid` | No | String, maximum 1,000 characters |
| `page_parameters.gclid` | No | String, maximum 1,000 characters |

The new fields remain optional for existing callers. Optional blank strings become SQL NULL. Nonblank `whatsapp_need` must be exactly one of:

- `Bulk broadcasts & campaigns`
- `Automated replies & chatbots`
- `Team inbox & customer support`
- `All of the above`

A supplied `demo_date_end` requires a real `YYYY-MM-DD` start date and an end date on or after it. Without an end date, legacy `demo_date`/`demo_time` text validation is preserved. Dates, local time and timezone are stored without UTC conversion and represent a requested demo, not a confirmed booking. Receipt does not recheck whether a requested date is in the past, allowing delayed delivery/retries. The current frontend sends `Asia/Kolkata` and 30-minute slots from `10:00` through `17:30`.

Attribution is preserved as submitted, including the derived top-level `source` and the original UTM source. The Nyife payload still rejects unknown fields and does not accept `message`, `responsible`, or `stage`.

Example request:

```json
{
  "name": "Example User",
  "email": "user@example.com",
  "phone": "+919876543210",
  "company": "Example Company",
  "plan": "Growth",
  "website": "https://example.com/",
  "whatsapp_need": "All of the above",
  "monthly_customers": "About 5,000 customers",
  "biggest_challenge": "We need faster follow-ups and a shared customer inbox.",
  "demo_date": "2026-12-15",
  "demo_date_end": "2026-12-16",
  "demo_time": "11:30",
  "demo_timezone": "Asia/Kolkata",
  "cta": "Header Book a Demo",
  "page_name": "/ad/whatsapp-business-api",
  "form_name": "Nyife Demo Request",
  "source": "Google Ads",
  "page_parameters": {
    "utm_source": "google",
    "utm_medium": "cpc",
    "utm_campaign": "whatsapp-api",
    "utm_term": "business messaging",
    "utm_content": "hero-form",
    "fbclid": "example-fbclid",
    "gclid": "example-gclid"
  }
}
```

Success: `201 Created`.

```json
{
  "success": true,
  "id": "102",
  "message": "Nyife lead received."
}
```

## WhatsApp events

`POST /whatsapp` records an event before the frontend opens WhatsApp.

| Field | Required | Validation |
| --- | --- | --- |
| `event_info` | Yes | String, 1–500 characters; for example `whatsapp_click` |
| `page_name` | Yes | String, 1–500 characters |
| `text` | Yes | String, 1–5,000 characters |
| `metadata` | No | Object with arbitrary JSON properties and values |

Example request:

```json
{
  "event_info": "whatsapp_click",
  "page_name": "Home",
  "text": "Chat with us on WhatsApp",
  "metadata": {
    "button_location": "hero",
    "page_url": "https://example.com/",
    "utm_source": "google"
  }
}
```

Success: `201 Created`.

```json
{
  "success": true,
  "id": "201",
  "message": "WhatsApp event received."
}
```

The schema accepts any nonempty `event_info` up to its length limit. Use `whatsapp_click` consistently for WhatsApp tracking: submitting `call_click` here causes a JR event to appear in `GET /call`. Nyife events appear in `GET /nyife/events`. Reads classify events by their source and `event_info`, not by the POST path.

## Call events

`POST /call` records a phone-link click before the frontend opens a `tel:` link.

| Field | Required | Validation |
| --- | --- | --- |
| `event_info` | Yes | Must equal `call_click` exactly |
| `page_name` | Yes | String, 1–500 characters |
| `text` | Yes | String, 1–5,000 characters |
| `metadata` | Yes | Object containing only the keys below |
| `metadata.button_location` | Yes | Exactly `navbar` or `navbar_mobile` |
| `metadata.page_url` | Yes | String, 1–5,000 characters |
| `metadata.pathname` | Yes | String, 1–2,000 characters |
| `metadata.phone_number` | Yes | String, 1–100 characters |
| `metadata.utm_source` | No | String, 1–500 characters when present |
| `metadata.utm_medium` | No | String, 1–500 characters when present |
| `metadata.utm_campaign` | No | String, 1–500 characters when present |

Omit absent call UTM fields instead of sending empty strings. `page_url` is length-checked, without URL-format validation.

Example request:

```json
{
  "event_info": "call_click",
  "page_name": "Home",
  "text": "+91 98765 43210",
  "metadata": {
    "button_location": "navbar",
    "page_url": "https://example.com/?utm_source=google",
    "pathname": "/",
    "phone_number": "+919876543210",
    "utm_source": "google",
    "utm_medium": "cpc",
    "utm_campaign": "brand"
  }
}
```

Success: `201 Created`.

```json
{
  "success": true,
  "id": "202",
  "message": "Call event received."
}
```

For both event POST routes, the server appends `metadata.request` containing `ip`, `user_agent`, `referrer`, `origin`, and `accept_language`, using `null` where unavailable. This replaces a client-provided WhatsApp `metadata.request`. Cookies and authorization headers are not stored in this metadata.

## Admin authentication and response format

All four protected GET endpoints use the same credentials, configured on the server as `LEADS_ADMIN_USERNAME` and `LEADS_ADMIN_PASSWORD`.

```http
Authorization: Basic <base64(username:password)>
Accept: application/json
```

Keep these credentials in a trusted backend or administrative client. Do not embed them in public frontend code.

Missing or incorrect credentials return `401`:

```json
{
  "success": false,
  "error": "Unauthorized."
}
```

The response includes `WWW-Authenticate: Basic realm="JR Compliance Admin"`.

Use `?format=json` to force JSON. `?format=html` forces an HTML dashboard. Otherwise, normal browser navigation receives HTML when HTML is preferred by its Accept header; clients without an Accept header, or whose Accept header does not contain `text/html`, receive JSON.

Example administrative request; curl prompts for the password:

```bash
curl --user 'your-admin-username' \
  --header 'Accept: application/json' \
  'https://testhook.jrcompliance.com/leads?page=1&limit=20&format=json'
```

Replace `/leads` with `/nyife/leads`, `/nyife/events`, `/whatsapp`, or `/call` to read the other collections.

### Pagination shared by all admin lists

| Query parameter | Default | Behavior |
| --- | --- | --- |
| `page` | `1` | Positive integer expressed using decimal digits |
| `limit` | `20` | Positive integer; values over 100 are capped at 100 |
| `format` | Based on Accept | `json` or `html` explicitly selects the response format |

Invalid, zero, negative, fractional, repeated/array, and unsafe-integer pagination values fall back to their defaults. Unknown query parameters do not add filtering or sorting.

All lists return newest records first, ordered by their timestamp descending and then ID descending. JSON requests beyond the last page return `200` with an empty array and the requested page. HTML requests beyond the last page redirect to the last page with `302`.

### GET /leads

Lists corporate, technical, and global leads; excludes Nyife leads. There is no lead-type filter parameter.

Success: `200 OK`.

```json
{
  "success": true,
  "page": 1,
  "limit": 20,
  "count": 1,
  "total": 1,
  "leads": [
    {
      "id": "101",
      "lead_type": "corporate",
      "name": "Example User",
      "email": "user@example.com",
      "phone": "+919876543210",
      "message": null,
      "page_name": "Corporate Services",
      "form_name": "Contact Form",
      "source": null,
      "responsible": null,
      "stage": null,
      "utm_source": "google",
      "utm_medium": "cpc",
      "utm_campaign": "corporate-services",
      "created_at": "2026-12-08T04:30:00.000Z"
    }
  ]
}
```

`count` is the number of rows on this page; `total` is the total matching rows. UTM values are returned as flat fields, rather than inside `page_parameters`.

### GET /nyife/leads

Lists Nyife leads plus Nyife `form_submit` events with a nonblank string name and a string phone of at least five characters in `metadata.fields`. Event submissions are projected into the same lead shape on read, so existing popup submissions appear without a migration or another POST. Their IDs use `event-<event id>` to distinguish them from lead IDs, `created_at` is the event time, and missing email/optional fields are `null`. Only form submissions appear as leads; other activity remains in Nyife Events. The response uses the same `success`, `page`, `limit`, `count`, `total`, and `leads` envelope as `/leads`, with this row shape:

```json
{
  "id": "102",
  "name": "Example User",
  "email": "user@example.com",
  "phone": "+919876543210",
  "company": "Example Company",
  "plan": "Growth",
  "website": "https://example.com/",
  "whatsapp_need": "All of the above",
  "monthly_customers": "About 5,000 customers",
  "biggest_challenge": "We need faster follow-ups and a shared customer inbox.",
  "demo_date": "2026-12-15",
  "demo_date_end": "2026-12-16",
  "demo_time": "11:30",
  "demo_timezone": "Asia/Kolkata",
  "cta": "Header Book a Demo",
  "page_name": "/ad/whatsapp-business-api",
  "form_name": "Nyife Demo Request",
  "source": "Google Ads",
  "utm_source": "google",
  "utm_medium": "cpc",
  "utm_campaign": "whatsapp-api",
  "utm_term": "business messaging",
  "utm_content": "hero-form",
  "fbclid": "example-fbclid",
  "gclid": "example-gclid",
  "created_at": "2026-12-08T04:30:00.000Z"
}
```

Success: `200 OK`. Optional lead fields can be `null`. The Nyife list does not return `lead_type`, `message`, `responsible`, or `stage`.

### GET /whatsapp, GET /call and GET /nyife/events

All return `200 OK` with the same envelope and event row fields. `/whatsapp` selects JR `event_info != "call_click"`; `/call` selects JR `event_info == "call_click"`. `/nyife/events` selects all Nyife activity. Each route supports the usual authenticated HTML/JSON responses and pagination.

Nyife activity is identified by a `nyife.chat` host (including subdomains) in the first available source: captured request origin, page URL, metadata origin, captured request referrer, or metadata referrer. A form name or event text beginning with the word `Nyife` also identifies legacy/local popup events. Similar-looking domains such as `nyife.chat.example.com` do not match. This classification is applied on read to both existing and future records; POST `/whatsapp` and POST `/call` retain their payloads and response contracts. No migration or frontend change is required.

Example `/whatsapp` response:

```json
{
  "success": true,
  "page": 1,
  "limit": 20,
  "count": 1,
  "total": 1,
  "events": [
    {
      "id": "201",
      "event_info": "whatsapp_click",
      "page_name": "Home",
      "text": "Chat with us on WhatsApp",
      "metadata": {
        "button_location": "hero",
        "request": {
          "ip": "127.0.0.1",
          "user_agent": "Example Client",
          "referrer": null,
          "origin": null,
          "accept_language": null
        }
      },
      "event_time": "2026-12-08T04:30:00.000Z",
      "check_with_nyife": false
    }
  ]
}
```

`GET /call` returns the same structure, with `call_click` events and their stored call metadata. `check_with_nyife` is a stored boolean, defaulting to `false`; this application exposes no route to update it.

## GET /health

No authentication or request body required. Checks PostgreSQL with `SELECT 1`.

Healthy: `200 OK`.

```json
{
  "success": true,
  "service": "jr-leads-webhook",
  "database": "healthy"
}
```

Database unavailable: `503 Service Unavailable`.

```json
{
  "success": false,
  "service": "jr-leads-webhook",
  "database": "unavailable"
}
```

## CORS and rate limits

- CORS is configured on the six public POST paths and their OPTIONS routes.
- Browser origins must exactly match a comma-separated entry in `LEADS_ALLOWED_ORIGINS`, including scheme and any nondefault port. Configure origins without paths. `.env.example` lists `https://jrcompliance.com`, `https://www.jrcompliance.com` and `https://nyife.chat`. Add `http://localhost:3000` for local frontend development; the deployed allowlist may differ.
- Requests without an Origin header, such as typical server-to-server or curl calls, are permitted without an `Access-Control-Allow-Origin` header. An Origin header with a value outside the allowlist causes `403`.
- Allowed CORS methods: `POST, OPTIONS`; allowed request header: `Content-Type`; credentials are disabled; preflight cache duration: 600 seconds.
- Admin GET routes and `/health` have no CORS middleware. Use a backend or same-origin administrative interface for protected reads.
- Default rate limit: 10 requests per IP per 60 seconds, configurable through `LEADS_RATE_LIMIT_MAX` and `LEADS_RATE_LIMIT_WINDOW_MS`.
- `/corporate`, `/technical`, `/global`, and `/lead` share one limiter. `/whatsapp` and `/call` share a separate limiter with the same configuration.
- Limits apply to POST attempts, including attempts that later fail validation. Admin GETs, health checks, and explicit preflights do not use these limiters.
- Rate-limit responses expose standard rate-limit headers and return `429` when exhausted. Follow `Retry-After` when present, accounting for duplicate-insert risk when retrying POSTs.

## Errors

Standard error body:

```json
{
  "success": false,
  "error": "Human-readable error message."
}
```

Validation errors also include `fields`, with the first error message for each field path:

```json
{
  "success": false,
  "error": "Invalid request data.",
  "fields": {
    "email": "Invalid email address.",
    "phone": "This field is required."
  }
}
```

Nested field paths use dots, such as `metadata.button_location`. Object-level errors may use `body`, `metadata`, or `page_parameters`.

| Status | Error message or meaning |
| --- | --- |
| 400 | `Invalid request data.` with `fields` for schema validation failures |
| 400 | `Invalid JSON body.` for malformed JSON or rejected JSON primitives |
| 401 | `Unauthorized.` for missing/invalid admin Basic Auth |
| 403 | `Origin not allowed.` |
| 404 | `Not found.` for unmatched paths/methods |
| 413 | `Request body is too large.` |
| 415 | `Content-Type must be application/json.` |
| 429 | `Too many requests. Please try again later.` |
| 500 | `Internal server error.`; includes unhandled database failures on data routes |
| 503 | Health endpoint reports `database: "unavailable"` |

Every response receives `Cache-Control: no-store`. Admin list responses also use `Vary: Accept`.

## Frontend integration example

Use from a browser origin allowed by the server configuration. Replace the route with another public POST path and supply its matching payload.

```javascript
const API_BASE_URL = 'https://testhook.jrcompliance.com';

async function submitLead(payload) {
  const response = await fetch(`${API_BASE_URL}/corporate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const result = await response.json();

  if (!response.ok) {
    const error = new Error(result.error || 'Lead submission failed.');
    error.status = response.status;
    error.fields = result.fields;
    throw error;
  }

  return result;
}

await submitLead({
  name: 'Example User',
  email: 'user@example.com',
  phone: '+919876543210',
});
```

For event tracking, submit the event using its schema and perform the WhatsApp or `tel:` navigation in the frontend. No redirect URL is returned by these endpoints.

## Configuration and source references

For local hosting, install dependencies with `npm install`, configure `.env`, initialize the PostgreSQL schema/permissions, and run `npm start`. Startup requires a successful database connection.

Required environment variables: `LEADS_DB_HOST`, `LEADS_DB_NAME`, `LEADS_DB_USER`, `LEADS_DB_PASSWORD` (minimum 16 characters), `LEADS_ALLOWED_ORIGINS`, `LEADS_ADMIN_USERNAME` (3–100 characters), and `LEADS_ADMIN_PASSWORD` (16–200 characters). `.env.example` does not include the required admin variables; add them when configuring a new instance.

Optional settings: `NODE_ENV` (default `development`), `PORT` (7146), `HOST` (`127.0.0.1`), `LEADS_DB_PORT` (5432), `LEADS_RATE_LIMIT_MAX` (10), `LEADS_RATE_LIMIT_WINDOW_MS` (60000), and `TRUST_PROXY_HOPS` (1). Configure proxy hops for the actual deployment so client IPs and IP-based limits are accurate.

Implementation sources:

- Routes: `routers/healthRoutes.js`, `routers/leadRoutes.js`, `routers/eventRoutes.js`.
- Request validation: `validations/leadSchema.js`, `validations/eventSchema.js`.
- Responses and persistence: `controllers/`, `services/leadService.js`, `services/eventService.js`.
- Auth, CORS, rate limits, content type, and errors: `middlewares/`.
- Pagination and content negotiation: `utils/admin-view.js`.
- Runtime setup: `app.js`, `server.js`, `configs/env.js`, `configs/db.js`.
- Database setup/migrations: `sql/001_create_leads.sql` through `sql/005_add_nyife_demo_fields.sql`.
- Production URL and migration procedure: `prod.md`.

This reference describes the checked-out implementation. Production configuration, availability, deployed version, and database migrations were not verified.


## Four-step demo contract and local verification

The receiver contract lives in `postman/specs/nyife-lead.openapi.json`. Its generated collection is `postman/collections/Nyife Lead Receiver`; preserve the saved assertions, local URL and fixture credentials if regenerating it with `postman spec generate collection`.

```sh
npm test
postman collection lint 'postman/collections/Nyife Lead Receiver'
postman collection lint 'postman/collections/Nyife Activity Routing'
postman spec lint postman/specs/nyife-lead.openapi.json --issueType=syntax --no-report-events
npm run test:nyife:db
```

`npm test` uses an isolated database stub for HTTP/admin behavior and checks request validation. `test:nyife:db` requires PostgreSQL tools (`initdb`, `pg_ctl`) and Postman CLI on PATH. It starts a temporary PostgreSQL cluster and the real Express app on temporary local ports, applies all migrations, reruns migration 005, verifies existing records are preserved, runs both saved collections (17 requests and 48 assertions), and removes the cluster. Historical event fixtures cover source classification, lookalike hosts, missing/malformed contact fields, popup leads without email, numeric ID ordering, HTML escaping, pagination, Basic Auth and separation from JR activity. It also verifies that reading popup leads does not copy rows into the leads table. It uses the real `jr_leads_writer` role to verify inserts and authenticated reads. It never uses `.env` database connection values or writes live leads.

The saved collection includes a full four-step enquiry, a legacy contact, invalid range validation, browser preflight, and authenticated round-trip reads of all submitted fields. Its default URL and credentials are synthetic local fixtures. Do not run its POST requests against production for verification.

Postman setup is local only (no cloud workspace binding); no cloud resources or docs were published. Organization-wide consumer discovery and governance linting were unavailable because this CLI is signed out. The supplied sender handoff and this repository establish the compatibility scope.

Verification on 9 December 2026: `npm test` passed all 35 checks; the temporary-database Postman run passed all 30 assertions across five requests. Collection lint reported no errors or warnings, and OpenAPI syntax lint passed. The live `OPTIONS /lead` preflight for `https://nyife.chat` returned 204 with the expected origin/method/header/Vary values (one saved Postman assertion passed). Production POST acceptance, database migration and deployment of these changes have not been verified; no live leads were created.

Nyife activity routing verification on 9 December 2026: `npm test` passed all 35 checks; the temporary-database Postman runs passed 48/48 assertions across 17 requests. The new activity collection lint passed with no errors or warnings. Tests ran locally without publishing run events. The installed Postman CLI 1.74.0 lacks `status`, `init --json` failed with a macOS Keychain error, and the CLI is signed out, so organization-wide Context Graph/search and workspace run recording were unavailable. No production deployment or live writes were performed.
