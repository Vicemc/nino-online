# Nino — Anime Feed Tracker

A personal anime tracker: search AniList, organize anime into queues, mark
episodes watched, build tier lists, and see your stats. Every user signs in with
Google and has their own private data.

## Architecture (v3 — online)

- **Frontend**: React + Vite (static site, deploys for free on Vercel/Netlify)
- **Backend**: [Supabase](https://supabase.com) — Postgres + Auth + Row Level Security
- **External API**: AniList GraphQL, called directly from the browser

There is **no custom server** anymore. The old `server/` folder (Express +
SQLite) is kept only for reference and is no longer used.

---

## One-time setup

### 1. Create a Supabase project (free)

1. Go to <https://supabase.com>, sign up, and create a new project.
2. In the dashboard, open **SQL Editor → New query**, paste the contents of
   [`supabase/schema.sql`](supabase/schema.sql), and run it. This creates all
   tables and the Row Level Security policies that keep each user's data private.

   **Already have a project?** Run only the new files in
   [`supabase/migrations`](supabase/migrations), in order, before deploying the
   frontend that uses them.

### 2. Enable Google sign-in

In the Supabase dashboard: **Authentication → Providers**.

- **Google**: enable it, then create an OAuth client at
  <https://console.cloud.google.com> (APIs & Services → Credentials → OAuth
  client ID, type *Web application*). Add the redirect URL that Supabase shows
  you on the provider page. Paste the client ID/secret back into Supabase.

In **Authentication → URL Configuration**, set the **Site URL** to your
deployed site URL (and add `http://localhost:5173` to *Redirect URLs* for local
dev).

### 3. Configure the frontend

```bash
cd client
cp .env.example .env.local
```

Fill `.env.local` with your project's values from **Project Settings → API**:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

The anon key is safe to ship in the browser — Row Level Security is what
protects the data.

### 4. AniList sync (optional)

1. Open <https://anilist.co/settings/developer> and click **Create New Client**.
2. **Redirect URL**: your site address, e.g. `https://your-site.vercel.app/`.
   A client has a single redirect URL, so local dev needs its own client with
   `http://localhost:5173/`.
3. Copy the **Client ID** (the number) into `VITE_ANILIST_CLIENT_ID`. The client
   secret is not used: never put it in the frontend.
4. Redeploy, then connect in **Ajustes → AniList**.

Changes to status, episode and score are sent as you make them. Changes made on
AniList come in through **Comparar com o AniList**, where you pick which side to
keep. Deleting in Nino does not delete on AniList. "Vi por cima" stays only in
Nino, since AniList has no such status.

---

## Run locally

```bash
npm run install:all
npm run dev
```

Open **http://localhost:5173**

---

## Deploy for free (Vercel)

1. Push this repo to GitHub.
2. On <https://vercel.com>, import the repo.
3. Set **Root Directory** to `client`.
4. Build command `npm run build`, output directory `dist`.
5. Add the env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and, for
   AniList sync, `VITE_ANILIST_CLIENT_ID`) in the
   Vercel project settings.
6. Deploy. Then put the resulting URL into Supabase **Authentication → URL
   Configuration → Site URL**.

Netlify works the same way (base directory `client`, publish `client/dist`).

### Cost

Supabase free tier + Vercel/Netlify free tier are enough for a personal project
or a small community. You pay nothing as long as you stay within those limits.

---

## Features

- **AniList search** — find and add anime in one click, cover + metadata included
- **Full info modal** — synopsis, studio, staff, tags, score, popularity
- **Horizontal queues** with scrolling, fully customizable
- **Manage queues** — create, rename, set season/year, delete
- **Watch button** — opens the link AND auto-increments the episode
- **Episode grid** — click each dot to mark an episode watched
- **Multiple tier lists** — named, with drag & drop
- **Statistics** — hours, genres, per queue
- **Dated episode log**, filled in by a database trigger
- **Dashboard** with streak, yearly goal and shelves you can arrange
- **Smart queues** built from rules
- **Franchises** with missing seasons
- **Diary** with notes per episode and hidden spoilers
- **Detailed score** in seven criteria
- **AniList sync**, both ways
- **JSON backup** — export and import everything, all or nothing

## Project structure

```
nino/
  supabase/
    schema.sql       # Postgres tables + RLS — run once in Supabase
  client/
    .env.example     # copy to .env.local with your Supabase keys
    src/
      supabase.js    # Supabase client
      api.js         # All data access (queues, anime, tierlists, stats, backup)
      anilist.js     # AniList GraphQL, called from the browser
      anilistAuth.js # AniList login
      sync.js        # Two-way AniList sync
      lib.js         # Rules with no network: progress, smart queues, franchises
      store.jsx      # Shared state and actions
      App.jsx        # Main app + auth gate
      components/
        Login.jsx              # Google sign-in screen
        AnimeCard.jsx
        ItemModal.jsx          # Progress, score, diary and franchise of a title
        SmartQueueModal.jsx
        ui.jsx, Icon.jsx       # Shared pieces
        AnimeFormModal.jsx
        AnilistSearchModal.jsx
        AnilistInfoModal.jsx
        QueueManagerModal.jsx
      pages/
        DashboardPage.jsx, LibraryPage.jsx, FranchisesPage.jsx, DiaryPage.jsx
        TierlistPage.jsx, StatsPage.jsx, SettingsPage.jsx
  server/            # DEPRECATED — old Express + SQLite, no longer used
```
