# Windrow: judges' demonstration (about 5 minutes)

## Before you start

- Run `npm run dev` and open `http://localhost:5174/login`. The opening animation plays on every load
  while signed out. (`?nointro` skips it.)
- Use a laptop screen at 1440 px wide or more, browser zoom 100%.
- Sign-in: `admin@demo.windrow.app` / `Windrow2026` in demo mode, or your own Supabase admin account.
- Leave the simulation speed at 2 min/s. Close other tabs; the map loads live City of Mississauga data.

## 1. Opening (20 s)

Let the snowplow animation play. Say: *"A plow clears the street and leaves a windrow, the ridge of
snow along the curb. Windrow decides which streets to clear first, and in what order."*
Then sign in as the admin.

## 2. The problem on one screen (40 s)

- Point at the map: City of Mississauga street centrelines for the Downtown Core (pick any Mississauga neighbourhood from the top bar), a live Open-Meteo forecast
  in the top bar, MiWay bus stops and nearby hospitals, schools and fire stations.
- Click **Priority** under the map. Roads turn wine, orange, yellow and blue by priority tier.
- Click a wine (critical) road. The inspector shows *why*: distance to a hospital, bus routes on it,
  road class, school access, each with its weight. *"No black box: every score is explained."*

## 3. The plan (45 s)

- Click **Plow routes**. Each plow has its own colour; dashed lines are travel with the blade up.
- In the Fleet panel, click **Plow 01**: its segments in clearing order and its finish time.
- Bottom panel: every segment assigned, estimated clear time, priority coverage.
- **Cost savings**: against a priority-only dispatch on the same roads and fleet, Windrow cuts
  plow-hours, diesel and CO₂ by roughly 60%. Open **Assumptions** to show the rates are stated, not invented.

## 4. Run the storm (60 s)

- Press **Start**. Plows move; cleared roads turn green; the metrics switch to simulated progress.
- After a few seconds, press **Pause** to talk over it.

## 5. Things go wrong (90 s)

Do these in order; each one replans from the current minute and keeps the work already done.

1. **A plow breaks down.** In Fleet → Snowplows, click **Available** next to Plow 02. A banner over the
   map explains what happened: its remaining segments are split between the other plows, and the new
   finish time is shown.
2. **A road closes.** In Incidents, search a road, then **Close road and replan**. The closed road is
   drawn dashed red and no plow is routed onto it.
3. **The storm gets worse.** Press **+** on Snowfall twice. Plows slow down and the finish time moves.
4. **A hospital needs access.** **Prioritize an area on the map**, then click near the hospital.
   Roads within 400 m jump to critical.

Scroll to **Plan changes**: every revision, with the reason. Press **Resume** and let it finish.

## 6. Hand it to the crews (30 s)

**Download route maps (PDF)**: one page per plow in the style of the City's own route maps,
with the run order marked.

## 7. Built for a team (20 s)

Open the avatar menu → **Team and roles**: admins, coordinators and viewers, with an invite code.
Viewers get a read-only map. Data is separated per organization by database row-level security.

## 8. Close (10 s)

*"Real City data, an explainable priority score, routes that adapt in seconds when the storm
changes, and maps the crews can take with them."*

## If something fails on stage

- **Map tiles blank**: switch the basemap in **Map layers**; the roads and plan still work.
- **City road service down**: the map offers **Load roads from OpenStreetMap**.
- **Forecast unavailable**: open **Storm conditions** in Setup and set the snowfall by hand.
- **Phone or tablet**: the app switches to Map / Setup / Fleet / Analytics tabs at the bottom.
