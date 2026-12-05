# Sign-in, profiles and roles

Windrow signs users in with **Supabase Auth**. When Supabase isn't configured, it runs in a
clearly labelled **demo mode** so the app can be explored without an account service.

## Architecture

```
main.tsx
 └─ AuthProvider (src/auth/AuthProvider.tsx)   session + profile for the whole app
     ├─ backend: SupabaseAuthBackend            Supabase Auth + Postgres (RLS)
     │       or  DemoAuthBackend                localStorage, demo only
     └─ Root (src/Root.tsx)                     routes and redirects
         ├─ /login, /register, /forgot-password  signed-out only
         ├─ /reset-password                      from the reset email
         ├─ /account (?tab=security|team)        signed in
         └─ /                                    the operations dashboard (App)
```

- **One interface, two backends.** `AuthBackend` (`src/auth/backend.ts`) covers sign-in,
  sign-up, sign-out, session, password reset, profiles, team listing, roles and invite codes.
  `readAuthConfig` picks Supabase when `VITE_SUPABASE_URL` and a public key are set, and demo
  mode otherwise. The Supabase client library is loaded only in Supabase mode.
- **Sessions persist.** Supabase stores its session in `localStorage` (`windrow.auth`) and
  refreshes tokens automatically, so a page refresh keeps you signed in. Demo mode keeps a
  session key in `localStorage`.
- **Protected routes.** Every path except the sign-in screens needs a session. A signed-out
  visit redirects to `/login?next=<path>` and returns there after signing in. Only same-site
  paths are accepted as `next`. Signing out goes to `/login`.
- **Profiles, organizations, roles.** Each user has one profile in one organization, with one
  role. The database migration (`supabase/migrations/…_auth_profiles.sql`) creates the tables,
  the sign-up trigger, row level security and three admin functions.
- **Roles.** The interface follows `src/auth/permissions.ts`:

  | | Administrator | Coordinator | Viewer |
  |---|:-:|:-:|:-:|
  | See map, plan, simulation, analytics; export PDF maps | ✓ | ✓ | ✓ |
  | Run the simulation (start, pause, reset, speed) | ✓ | ✓ | ✓ |
  | Change setup: fleet, depots, weights, weather, special instructions | ✓ | ✓ | view only |
  | Mid-run incidents and plow availability | ✓ | ✓ | – |
  | Team page: invite code, change roles | ✓ | – | – |

  Interface checks shape what people see. The **database** is what enforces access to stored
  data: users can read only their own organization, edit only their own name, title and photo,
  and can never change their own role or organization. Role changes go through
  `set_member_role()`, which checks that the caller is an admin of the same organization and
  won't remove the last admin.
- **Joining an organization.** Signing up with an organization name creates it and makes
  you its administrator. Signing up with an admin's invite code joins that organization as a
  viewer. Admins can rotate the code at any time.

### What is and isn't stored per organization

Profiles, roles and organizations are stored and separated by organization. Operation setups
(fleet, depots, weights, instructions) and plans are **not stored on a server yet**: they live
in the browser session as before, so there is no operational data to leak between
organizations. If setups are saved to Supabase later, give each table an `organization_id`
column and the same `my_organization_id()` policy pattern.

## Environment variables

| Variable | Needed for | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase mode | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase mode | `sb_publishable_…`. Public by design. |
| `VITE_SUPABASE_ANON_KEY` | Supabase mode (legacy) | Use instead of the publishable key on older projects. Supabase plans to retire anon keys in 2027. |
| `VITE_AUTH_MODE` | optional | `demo` forces demo mode. |

Never put a `service_role` or `sb_secret_…` key in any `VITE_` variable: Vite copies those into
the JavaScript every visitor downloads. Windrow refuses to start Supabase mode with one and
falls back to demo mode.

## Setting up Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard) (the free plan is fine).
2. **SQL Editor → New query**: paste and run `supabase/migrations/20261205000000_auth_profiles.sql`.
   (With the Supabase CLI: `supabase link` then `supabase db push`.)
3. **Project Settings → API Keys**: copy the Project URL and the publishable key into `.env`:
   ```
   VITE_SUPABASE_URL=https://abcd1234.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
4. **Authentication → URL Configuration**:
   - Site URL: where Windrow runs, for example `http://localhost:5173` in development.
   - Redirect URLs: add `http://localhost:5173/reset-password` and `http://localhost:5173/login`
     (and the same paths on your production domain).
5. **Authentication → Providers → Email**: leave "Confirm email" on for real use. Supabase's
   built-in email sender is rate limited and meant for testing; set up custom SMTP
   (Authentication → Emails → SMTP) before inviting a real team.
6. Restart `npm run dev`. The demo banner disappears when Supabase mode is active.

If the app is deployed to a static host, rewrite all paths to `/index.html` so `/login`,
`/account` and `/reset-password` load the app.

## The first administrator

Register with **Create new** and your organization's name. The sign-up trigger makes the
first person in a new organization its administrator. Share the invite code from
**Account → Team and roles**; colleagues who sign up with it join as viewers, and you can make
them coordinators or administrators there.

To promote someone by hand (for example if the only admin leaves), run in the SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'person@city.ca';
```

## Demo mode

Run with no Supabase variables (or `VITE_AUTH_MODE=demo`) and `npm run dev`. The sign-in
screen lists three sample accounts, one per role, all with the password `Windrow2026`:
`admin@demo.windrow.app`, `coordinator@demo.windrow.app`, `viewer@demo.windrow.app`.
You can also register new organizations.

Demo mode is **not secure**: accounts live in this browser's `localStorage`, passwords are
salted and hashed with SHA-256 only so they aren't stored as typed, nothing is checked by a
server, and anyone with the browser can read or change the data. Password reset shows the
link on screen instead of emailing it. A yellow banner on every sign-in and account screen
says so.

## Tests

| What | How | Against |
|---|---|---|
| Validation, permissions, config, safe redirects | Vitest | code |
| Registration, login, wrong password, session persistence, logout, reset links (one-time, 1 h expiry), profile edits, org separation, invite codes, role rules | Vitest, `DemoAuthBackend` | demo backend |
| Supabase calls and error messages | Vitest, mocked Supabase client | **mock**, not a live project |
| Sign-up trigger, RLS separation, column privileges, role and invite functions | Vitest, the real migration on PGlite (PostgreSQL in WebAssembly) with a stub `auth` schema | PostgreSQL, **not** a live Supabase project |
| End to end in a browser: redirects, validation, errors, register, refresh, logout, profile, viewer restrictions, invite join, reset, team separation, existing app features | Playwright, demo mode | demo mode |

Not yet tested: anything against a live Supabase project (real email confirmation and
password-reset emails, token refresh, the `auth.users` trigger inside Supabase itself).
Run through "Setting up Supabase" and the checklist below once a project exists.

Live-project checklist: register (creates org, admin), confirm email, sign in, refresh,
sign out, wrong password, forgot password email → `/reset-password`, profile edit, second
user with invite code (viewer), admin changes role, a user in another organization can't see
the first organization's members.

## Not included

- Single sign-on (Microsoft Entra ID / Google Workspace) and multi-factor authentication.
  Supabase supports both; they need provider setup.
- Removing members from an organization, and moving a user between organizations
  (SQL only for now).
- Saving operation setups or plans per organization (see above).
- Avatar files in Supabase Storage: photos are resized to 160 px and stored on the profile.
