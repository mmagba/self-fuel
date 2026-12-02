# Self Fuel

**Self Fuel** is a personal vault of motivation built with Next.js (App Router), Tailwind CSS v4, and Supabase. Save inspiring quotes, images, and videos, tag them by mood or context, and surface them with a weighted feed where items you like appear more frequently.

## Features

- **Weighted Motivation Deck** — Like (`→`) to surface items more often, Dislike (`←`) to see them less, or Skip (`Space`) without changing the score. Uses bounded scores (`1–100`), median initial scoring, and a recent-history window so cards don't repeat back-to-back.
- **Quotes, Images & Videos** — Add quotes with optional author attribution, paste image URLs or upload images directly from your device, and embed YouTube links (`watch`, `shorts`, `youtu.be`, `m.`, `music.`, `live`) via `youtube-nocookie.com` with live previews.
- **Tags, Search & Organization** — Filter the deck by mood/tag, search across content/authors/tags, filter by type, sort by date or score, click any item to view it immediately, edit items in place, and undo accidental deletions.
- **Local-First + Cloud Sync** — Use immediately in local browser storage without signing up, or sign in with Supabase to sync across devices—with one-click migration of local items into your account plus JSON export/import backups.
- **Accessible Light & Dark Mode** — Full light/dark theming with zero-flash preference persistence and accessible modal dialogs.

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables** *(optional — the app works in Local Mode without Supabase)*

   Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:

   ```bash
   cp .env.example .env.local
   ```

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-public-anon-key
   ```

3. **Set up the Supabase database & storage**

   Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. It creates/upgrades the `items` table (`id`, `user_id`, `type`, `content`, `author`, `tags`, `score`, `created_at`), enables Row Level Security (RLS) policies, and configures the optional `motivation-images` Storage bucket for direct image uploads.

   > **Note:** In Supabase **Authentication → URL Configuration**, add `http://localhost:3000/reset-password` (and your production `/reset-password` URL) to **Redirect URLs** so password reset links work seamlessly.

4. **Run the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build for production
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint
- `npm test` — Run unit tests with Vitest
- `npm run test:watch` — Run Vitest in watch mode
