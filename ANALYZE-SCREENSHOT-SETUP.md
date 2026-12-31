# Screenshot reading setup (one time)

The "Analyze PUBG Screenshot" page now reads the match result from the screenshot
(placement, player name, eliminations, assists, damage, survived time and rating).
It uses a Supabase edge function called `analyze-screenshot` with the Gemini API.

## 1. Database

Supabase Dashboard -> **SQL Editor** -> New query -> paste `supabase/submission-match.sql` -> **Run**.

This adds the match details (tournament, session, total matches, read results) to screenshot submissions.

## 2. API key

Get a free key at https://aistudio.google.com/apikey

Then run this once on your computer (inside the project folder):

```bash
supabase secrets set GEMINI_API_KEY=your_key_here
```

## 3. Deploy the function

```bash
supabase functions deploy analyze-screenshot
```

That is all. Players can now pick a match from the schedule, enter the total
matches, upload screenshots, check the read numbers and submit.
