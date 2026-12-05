# Replanning

Rolling-horizon replanning during a simulated run (`replan.ts`).

An incident is any change to closures, plow availability, simulated snowfall,
or road and area priorities while a run is active (`incidents.ts` compares the
config before and after). At the current minute Windrow:

1. keeps every step that already finished, unchanged;
2. lets each plow finish the block it is on, except a plow taken out of
   service, which stops where it is;
3. puts every uncleared, open, required segment back in the pool with its
   new priority;
4. rebuilds routes for the plows still in service, each starting where its
   current block ends (`planRoutes` with `starts`);
5. compares the old and new plans and explains the change in plain language.

The operation is never reset. Heavier snowfall also slows plows
(`snowSpeedFactor`): a planning assumption, not a measurement.
