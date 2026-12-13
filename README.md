# Scale Frontier

An original tower-defence game for Android about real system design.
You are the new on-call engineer at Northwind Cloud (a fictional company), coached by your lead, Rao.
Every battle is one real, public outage or scaling story, from the Fail Whale to the CrowdStrike update: 70 real cases plus a training shift.
Requests flow along the cables from users to your service, and every request you fail to serve eats your error budget.

## How it plays
- **Traffic:** traffic spikes, bot floods, retry storms (split when they fail), hot reads (only a cache sees them well), heavy queries, silent failures (invisible until monitoring finds them), bad deploys (appear deep inside your system) and cascading failures (knock components offline).
- **Components:** app server, rate limiter, cache, circuit breaker, read replica, monitoring, message queue, failover region, load balancer (boosts the components it links to) and a traffic switch that drains a whole route. Each has three levels.
- **Every case** gets its own map, waves and a peak-load boss from the real event. Design review questions between waves earn budget and teach what really happened.
- **Live view:** requests served, errors and availability in the corner, a forecast of the next wave, and advice from Rao after each wave.
- **Postmortem:** after a battle you get the impact numbers, what happened in real life, the root cause, what went well and the action items.
- **Help:** three-step hints (nudge, pointer, answer) from the same advisor the test bot uses, a tutorial in the training shift, and a codex.
- **Extras:** 37 achievements, a daily challenge with a twist and a streak, endless mode, stats, an animated architecture title screen, glow and particle effects with three levels, a retro screen option, and settings for sound, music, speed, reduced motion, a colour-blind palette, text size, left-handed layout and vibration. Progress saves on the phone, and a battle can be resumed between waves.

## Project layout
- `www/` the game (plain HTML, CSS and JavaScript, works offline). `js/engine.js` is the battle simulation, `js/render.js` draws it, `js/main.js` runs the screens.
- `www/js/sd1.js`, `sd2.js`, `sd3.js` the case files: real incidents with briefings, questions, root causes and lessons.
- `android/` a small WebView wrapper (landscape, saves progress to the phone).
- `test/bot.js` plays all 71 cases with the strategy bot and a weak bot that only builds app servers (`node test/bot.js`).

## Building the APK
Needs the Android SDK (build-tools, platform android-23), a JDK, `aapt`, `zipalign` and `apksigner`.
Run `tools/build-apk.sh`. It makes a debug signing key on first run and writes `build/ScaleFrontier.apk`.
To play in a browser instead, open `www/index.html`.

All cases are real, public incidents. Northwind Cloud and its people are fictional.

## Licence
MIT, see `LICENSE`.
