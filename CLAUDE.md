Mundie
What this is
Mundie is a social media platform for students and creators. The name means "of your world" or "your world welcomed." It launches with Ghanaian universities first, then senior high schools later. The long-term vision is an all-in-one platform, but we start with one core loop and add features only after it works.
Core loop: a student posts something from their world, classmates react or comment, the poster gets notified, and they come back.
Vocabulary
Users are called Mundians (singular: Mundian).
Verified creators are Mundian Creators.
The relationship model is followers (like Instagram/TikTok), not friends.
The like action is called a "love" in UI copy. It uses the Mundie logo icon instead of a heart. Use a plain placeholder icon until the final SVGs are added.
Tech stack
Web first, mobile (React Native + Expo) later. The API must be reusable by mobile.
Next.js (App Router) with TypeScript
Tailwind CSS and shadcn/ui
PostgreSQL with Drizzle
Redis only when needed (feed cache, rate limiting). Not at the start.
Media storage: Cloudflare R2 or S3-compatible. Never store uploads on local disk because Railway containers are ephemeral.
Hosting: Railway (web app, Postgres, later Redis)
Architecture rules
Build a modular monolith. Do not use microservices.
Keep modules separated in code: auth, profiles, graph (follows), posts, media, feed, reactions, comments, notifications, safety.
Each module owns its own routes, services, and tables.
Keep business logic out of UI components so the same API serves the mobile app later.
Keep design tokens (colors, spacing, logo variants) in one shared place.
Auth requirements
Sign up and log in with a mobile number or email, plus a password.
Collect both email and phone where possible.
Do NOT build email verification, SMS verification, or password reset by email/SMS yet.
Add email_verified and phone_verified boolean fields (default false) and put verification behind feature flags.
Build an admin action to reset a user's password manually.
Later integrations: Brevo for email, Nedhub Ghana for SMS. Design so they can be plugged in without migrating data.
Add rate limiting on sign-up and login.
Hash passwords with argon2 or bcrypt.

## Auth implementation decisions
- Password hashing: argon2 (`lib/auth/service.ts`)
- Sessions: PostgreSQL `sessions` table with SHA-256-hashed tokens (`token_hash`), 7-day TTL. Argon2 is for passwords only; session tokens are high-entropy random values.
- Session cookie: `mundie_session`, httpOnly, Secure (production), SameSite=Lax, Path=/
- Mobile API reuse: Bearer token accepted via `Authorization: Bearer <token>` header
- Rate limiting: PostgreSQL `rate_limits` table (no Redis yet). Strict per account: 5 attempts/15 min. Looser per IP: 20 attempts/15 min (students share campus networks). IP is read from `X-Real-IP`, which Railway's HTTP edge sets and overwrites (caller copies are replaced); `X-Forwarded-For` is client-supplied and is never trusted for rate limiting.
- `must_change_password`: middleware (`middleware.ts`) enforces that a user with `must_change_password=true` can only use change-password, logout, and me; every other API route returns 403.
- Health: `GET /api/health` returns 503 when the database is unreachable, 200 when reachable.
- Email normalization: lowercase. Ghana phone normalization: to `+233...` format
- Verification: `email_verified` and `phone_verified` fields exist (default false), behind `ENABLE_EMAIL_VERIFICATION` / `ENABLE_PHONE_VERIFICATION` feature flags (both OFF by default). No verification flow built yet.
- Admin password reset: `POST /api/admin/reset-password` (admin-only), generates temporary password shown once, ends all user sessions, sets `must_change_password=true`
- Change password: `POST /api/auth/change-password` validates current password, sets new one, clears `must_change_password`
- Tests: Vitest, `TEST_DATABASE_URL` only (never `DATABASE_URL`). Test files in `tests/auth/`.
- Admin promotion: `scripts/make-admin.ts <email-or-phone>` sets `role='admin'`

Build order (MVP)
Work through these in order. Finish and deploy each before starting the next.
Setup: Next.js, TypeScript, Tailwind, shadcn/ui, Postgres on Railway, migrations, design tokens, deploy an empty app.
Auth: sign up, log in, log out, sessions, verification fields and flags, admin password reset.
Profiles and universities: display name, @username, avatar, bio, university. Seed a list of Ghanaian universities. Profile page with post and follower counts.
Posting: text and image posts. Compress images on upload. Store in R2/S3.
Follow system: follow/unfollow, followers and following lists, "people at your university" suggestions.
Feed: an all-users feed as the default home tab, plus a following feed and a campus feed for the user's university. Tab order: All, Following, Campus. Skeleton loaders and infinite scroll.
Love and comments: love button (placeholder icon first), comments with at most one level of replies.
Notifications: in-app for follows, loves, and comments.
Safety: report post, report user, block, and a simple admin review page.
Do NOT build yet
Direct messages, video, stories, groups, creator monetization, SMS/email verification, advanced search, the mobile app, and microservices.
Data model (starting point)
users, profiles, universities, follows, posts, media, comments, reactions, notifications, reports, blocks.
Keep the social graph in PostgreSQL. Index follows on (follower_id) and (following_id).
UI and design direction
Very modern, clean, fast. Near-black and off-white base with one strong brand accent (orange).
Rounded cards, generous spacing, subtle motion only on interactions.
Dark mode from launch.
Mobile-first responsive layout, since most students use phones.
Lightweight pages and compressed images because mobile data is expensive in Ghana.
Accessibility: all buttons have labels, tap targets are at least 44x44px.

Brand colors (sampled from public/brand/mundieapplogo.png; icon-only mark)
- Orange primary: #FD830D (HSL 26 98% 53%)
- Coral secondary: #FCAC88 (HSL 15 96% 79%)
- Blue supporting accent: #7FC1ED (HSL 204 76% 68%) — token is `--blue` / `brand-blue`
- White/near-white: #F0E0C0 cream highlights; light-mode background #FAFAFA, near-black text #0A0A0A for dark mode.
Token placement: globals.css (`--brand-orange`, `--brand-coral`/`--secondary`, `--brand-blue`/`--blue`, foregrounds). Text on orange/coral/blue buttons uses near-black for WCAG AA.

Logo and favicon
- Icon-only mark: public/brand/mundieapplogo.png (1254x1254, transparent).
- Trimmed mark: public/brand/mundieapplogo-trimmed.png (604x613, content-cropped). Pages serve this via next/image for lighter mobile payloads.
- Favicon/app icon sizes in public/brand/: favicon-16x16.png, favicon-32x32.png, apple-touch-icon.png (180), icon-192.png, icon-512.png. Site manifest: public/brand/site.webmanifest. Referenced in app/layout.tsx metadata.
- No SVG love icons (mundie-love-default/active) exist; do not invent or redraw the logo.
Logo like button
Use only the Mundie icon mark, never the wordmark.
Two states: outline (unloved) and filled orange (loved), same silhouette.
Files: mundie-love-default.svg and mundie-love-active.svg in /public/icons.
Use currentColor for the default state. Animate the toggle in under 300ms.
Button needs aria-label and aria-pressed.
## Posting UI

- Composer (`components/composer.tsx`, `/compose`): mobile-first form with a
  `textarea` capped at 500 characters with a live character count, an image
  input with client-side preview/remove, upload ("Posting…") state, and client
  + server error messages. Submits `multipart/form-data` to `POST /api/posts`,
  then opens `/p/[id]`. Linked from the home page as "New post" when logged in;
  `/compose` is middleware-protected (`middleware.ts:13`).
- Post card (`components/post-card.tsx`): author avatar, name, date, content,
  and a lazy-loaded image that reserves its space via stored `width`/`height`
  (`loading="lazy"`, `unoptimized` for external R2 URLs; `loading="eager"` on
  first card and on `/p/[id]`).
- `/p/[id]` (`app/p/[id]/page.tsx`): single post page with author, content, and
  reserved-space image; 404 via `notFound()` when missing.
- `/u/[username]` (`app/u/[username]/page.tsx`): lists the profile's posts
  (cursor pagination, "Load more") alongside the real post count already in
  `getProfileByUsername` (`lib/profiles/service.ts:134`).
- `PostMedia` (`lib/posts/service.ts`) carries stored `width`/`height` from the
  `media` table for image space reservation.

## Follow UI

- Follow button (`components/follow-button.tsx`): Follow/Following toggle with
  `aria-pressed`, 44px min tap target, optimistic toggle, loading state
  ("Following…"/"Unfollowing…", disabled), and error state with `role="alert"`
  plus automatic rollback. Never renders on the viewer's own profile.
- Follow list item (`components/follow-list-item.tsx`): avatar+name link with a
  follow button placed outside the link.
- Profile page (`app/u/[username]/page.tsx`): shows the Follow button only for
  other users (Edit profile for self). Follower/following counts link to the
  list pages.
- Followers page (`app/u/[username]/followers/page.tsx`) and Following page
  (`app/u/[username]/following/page.tsx`): paginated cursor lists ("Load more")
  with a follow button on each row.
- Home page (`app/page.tsx`): "People at your university" section for logged-in
  users with a university: up to 10 people excluding the viewer and people they
  already follow, each with a follow button, plus a paginated "See more" link.
  Users without a university are prompted to add one via `/profile/edit`.
- Graph service (`lib/graph/service.ts`): `getFollowingStatus` returns the
  subset of ids the viewer follows; `getPeopleAtUniversity` returns paginated
  university peers excluding the viewer and followed users.
- API: `GET /api/people/university` (auth required) serves `getPeopleAtUniversity`.

## Feed

- API (logged-in only, no email/phone in responses): `GET /api/feed/following`
  returns the viewer's own posts plus posts from people they follow; `GET
  /api/feed/campus` returns all posts from the viewer's university (including the
  viewer). Both are newest-first by `(created_at, id)`, default 10 per page
  (max 100), with a cursor on `(created_at, id)` so nothing repeats or is
  skipped (including close timestamps). Each response includes the post author
  (display name, username, avatar URL) resolved in one batched profiles query;
  no query per post, no Redis.
- Service: `lib/feed/service.ts` (`listFollowingFeed`, `listCampusFeed`).
  Indexes: `posts(author_id, created_at desc, id desc)` and
  `profiles(university_id)` (migration `0009_lyrical_jocasta.sql`).
- Home page (`app/page.tsx`, logged-in): chronological feed with `Following` and
  `Campus` tabs, reusing `PostCard`. Skeleton loaders, IntersectionObserver
  infinite scroll with a "Load more" fallback, and empty/error/retry states.
  Following-empty shows "People at your university"; Campus with no university
  prompts to add one. Tabs and "New post" sit in a bottom bar for phone
  reachability; the active tab is kept in the URL (`?tab=`) so back restores tab
  and scroll position. Images are lazy-loaded with reserved space (PostCard).
- Default tab: `All`. Tab order is `All`, `Following`, `Campus`. The `All` feed
  (`GET /api/feed/all`, `listAllFeed` in `lib/feed/service.ts`) returns posts
  from every user, newest first by `(created_at, id)`, with the same cursor
  pagination, batched author resolution, and no email/phone in responses as the
  other feeds. It excludes nothing — no follow or university filter — so the
  viewer's own posts and every other user's posts appear.

Working style
Explain your plan before large changes.
Keep changes small and commit per feature.
Write simple tests for auth, posting, and follow logic.
Ask before adding new dependencies or features not listed above.

## Verification
- `npm run lint` — eslint (0 errors required; warnings acceptable)
- `npm test` — Vitest against `TEST_DATABASE_URL` only (never `DATABASE_URL`).
  Test files in `tests/auth/`, `tests/profiles/`, `tests/graph/`,
  `tests/posts/`, and `tests/feed/`.
- `npm run build` — Next.js production build (includes TypeScript check)
- `npm run db:migrate` — drizzle-kit migrate; must apply cleanly against the live/test database
- Production start: `npm run start` runs `db:migrate` then `next start` (see `package.json`), so migrations apply on each Railway boot against `DATABASE_URL`
Tests run against a remote test database (argon2 hashing + migrations), so `vitest.config.ts` uses `testTimeout`/`hookTimeout` of 300000ms.

Built with Kilo Code.