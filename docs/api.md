# NEPO API reference

JSON in and out. Errors are `{ "error": { "code", "message" } }` with an HTTP status; codes are defined in
`src/lib/errors.ts`. People always appear as a `PersonCard`:
`{ netid, name, first_name, college, year, image_url, is_user }`.

## App API (session cookie)

`401 unauthenticated` without a session.

| Method and path | Purpose |
|---|---|
| `GET /api/me` | Current user, onboarding state, settings, LinkedIn status, counts |
| `PATCH /api/me` | `preferred_name`, `allow_as_connector`, `share_connections`, `visibility`, `onboarding_done` |
| `DELETE /api/me` | Delete the account; the person stays hidden |
| `GET /api/directory/search?q=` | `{ results: [{ person, friendship }] }`, 30 per minute |
| `GET /api/friends` | `{ friends, incoming, outgoing }` (each a PersonCard plus `friendship_id`) |
| `POST /api/friends` | `{ netid }` → `{ friendship_id, status, person, invite_url }` |
| `POST /api/friends/{id}/accept`, `/decline` | Addressee only |
| `DELETE /api/friends/{id}` | Either side |
| `GET /api/friends/suggestions` | People you may know |
| `GET /api/clubs?q=&category=` | Clubs with visible member counts |
| `GET /api/clubs/{slug}` | Club, board, members, `my_paths_preview` |
| `GET /api/memberships` | My memberships with status, source and evidence |
| `POST /api/memberships` | `{ club_id \| club_name, role, title?, start_year?, end_year? }` |
| `PATCH /api/memberships/{id}`, `DELETE` | Owner only |
| `POST /api/linkedin/url` | `{ url }` |
| `POST /api/linkedin/pdf` | multipart, field `file`, one PDF, max 5 MB |
| `GET /api/linkedin/status` | `{ status, found, needs_confirmation, profile_name, reason }` |
| `POST /api/linkedin/confirm` | `{ confirm }` |
| `POST /api/paths` | `{ club_id \| club_text, limit? }` → `{ search_id, club, results, pending_research, empty_reason }` |
| `GET /api/paths/{searchId}` | The search, re-ranked |
| `POST /api/paths/{searchId}/share` | `{ share_token, expires_at }` |
| `POST /api/intros/draft` | `{ search_id, connector_netid, tone?, note? }` → `{ message }`: the drafted ask, for the requester to edit and send themselves |
| `POST /api/intros` | `{ search_id, connector_netid, target_netid?, message }` → `{ intro }` |
| `GET /api/intros?box=incoming\|outgoing` | `{ intros }` |
| `GET /api/intros/{id}` | `{ intro, events }`, requester or connector only |
| `PATCH /api/intros/{id}` | `{ message }` while drafted, or `{ action: mark_sent \| cancel \| complete }` |
| `POST /api/intros/{id}/respond` | `{ decision: accept \| decline, note? }`, connector only |
| `GET /api/intros/by-token/{token}` | For `/i/{token}`; the signed-in NetID must be the connector |

Admin (NetIDs in `ADMIN_NETIDS`): `GET /api/admin/jobs`, `POST /api/admin/jobs/{id}/retry`,
`GET /api/admin/agent-runs?job_id=`, `GET /api/admin/overview`, `POST /api/admin/clubs/{id}/crawl`,
`POST /api/admin/clubs/crawl-all`, `PATCH /api/admin/clubs/{id}` (edit, or approve with `status: "active"`),
`POST /api/admin/clubs/{id}/reject`, `POST /api/admin/clubs/{id}/merge` (`{ into_id }`), `POST /api/admin/roster-names/{id}/resolve`.

## Graph endpoint (share token)

`GET /api/public/graph/{share_token}` →
`{ nodes: [{ id, label, kind: requester | connector | target | club, role? }], edges: [{ from, to, kind: friend | member | board }] }`.
Labels are first name and last initial. CORS allows `WEBSITE_ORIGIN` only. Tokens expire after 24 hours.

## Internal

`POST /api/internal/jobs/tick` with `Authorization: Bearer {CRON_SECRET}` drains up to 5 jobs.

There is no Bot API. The `/api/bot/*` routes went with the text bot in December 2026.
