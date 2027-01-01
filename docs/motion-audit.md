# Motion audit

**Status: every item worked through.** "done" means it was seen working in the running app (simulated phone with touch, real Windows shell).
Nothing here has been tried on a real phone or PC yet.

Written before any change (version 1.0.20 / build 27 plus the unpublished Windows look). "W" = Windows app, "P" = phone app and website.
General state: 53 keyframes and about 15 hand-typed curves. On P nearly everything that opens has *no* closing animation (it is
just switched off), presses are CSS `:active` (late on touch, no velocity), opening animations can't be reversed half-way.

| # | Item | Today | Missing or weak | Now |
|---|---|---|---|---|
| **A** | **Pressing** | | | |
| A1 | Text buttons, pills (Continue, Add a friend, Lock, sheet buttons) | `:active` scale, 7 different amounts | late on touch, no spring back | done |
| A2 | Icon buttons (header, composer, call, camera) | `:active` .85–.92 | same | done |
| A3 | Rows (chat list, card rows, starred, bars, menu rows) | background only | no press at all | done |
| A4 | Cards (games, videos, calendar events, media tiles) | some `:active` | inconsistent; tiles none | done |
| A5 | Message bubble, held for the menu | `:active` .97 | doesn't build up to the menu | done: sinks in, then bounces as the menu opens (phone) |
| A6 | Board cells, chess squares, calendar days, emoji | some | chess none | done |
| **B** | **Controls changing state** | | | |
| B1 | Segmented control (disappearing messages) | colour fade | highlight should slide | done: slides |
| B2 | Tabs: media, games, YouTube topics | colour fade or none | highlight should slide | done: slides |
| B3 | Theme swatch | pops, circle reveal | reveal blocks taps for .7 s | done: taps work meanwhile |
| B4 | Send ↔ microphone | pops in | old one vanishes | done |
| B5 | Play/pause, mute, camera, star icons | swap at once | should morph | done: play/pause and mute morph. Camera on/off and star: **skipped**, they change colour, not icon |
| B6 | Streak, unread badges, "new messages" count, stats | some rise | badge changes jump | done |
| B7 | Checkboxes | none | no feedback | done |
| B8 | View-once, selected thumbnails | fade | flat | done |
| **C** | **Moving between screens** | | | |
| C1 | List → chat, chat → list (P) | chat's parts drop in; going back is instant | no direction, no way back | done |
| C2 | Person's picture: list → header → card → call | none | should be one picture that travels | done |
| C3 | Profile card, photos/files/links | slides in; closing instant (P) | no exit, can't be dragged | done |
| C4 | Games, one game, chess, calendar, YouTube | fade (P), slide (W) | don't come from what was tapped; no exit (P) | done |
| C5 | Settings panel | slides both ways | can't be dragged shut | done |
| C6 | Sign-in steps | instant swap | nothing | done: the next step slides in; the old one goes at once, they share one place |
| C7 | Lock / unlock | instant | nothing | done |
| C8 | Calendar months | instant | should slide by direction | done |
| C9 | YouTube player: chat ↔ full page | jumps | should grow | done, seen with the player frame; **not tested** with a real YouTube video (blocked here) |
| **D** | **Sheets, menus, overlays** | | | |
| D1 | Bottom sheet | slides in; closing instant (P) | no exit, can't be dragged | done |
| D2 | Attach menu | pops; closing instant (P) | items don't follow | done |
| D3 | Message menu + reactions | pops; closing instant (P) | not from the message | done |
| D4 | Right-click menu (W) | none | nothing | done |
| D5 | Emoji suggestions | none | nothing | done |
| D6 | Secret phrase screen | pops; closing instant | no success moment | done |
| D7 | Toast | pops | changing text jumps | done |
| D8 | Photo viewer | zooms from the thumbnail's centre | doesn't morph, can't be dragged away | done |
| D9 | Photo preview before sending | fade | no exit, switching jumps | done |
| D10 | Camera | fade | no exit, photo appears at once | done with a simulated camera |
| D11 | Incoming-call bar | none (P) | nothing | done |
| D12 | Drop files here (W/web) | none | nothing | done; the overlay was switched on by the test, not by dragging a real file |
| D13 | Chess promotion picker | pops | no exit | done; shown by the test, not reached by playing a pawn to the end |
| **E** | **Chat content** | | | |
| E1 | New message in / mine sent | rises | no stretch, same for both | done |
| E2 | Message unsent | shrinks, then the rest jumps | gap should close | done |
| E3 | Typing dots | rise; vanish at once | no exit | done |
| E4 | Reaction lands | pops | should fly from the picker | done |
| E5 | Sent / Seen | pops | fine, old curve | done |
| E6 | Bars above the chat (game, calendar, pin, update, watch) | pop; vanish | no exit | done |
| E7 | Reply / edit bar | rises; vanishes (P) | no exit | done |
| E8 | Search bar and hits | pops; vanishes | no exit | done |
| E9 | Recording bar | fade; vanishes | no exit | done |
| E10 | Upload progress | width | no entrance or exit | done |
| E11 | Daily question | drops in, folds at once | content should follow | done |
| E12 | Jump-to-newest button | pops both ways | old curve | done |
| E13 | First messages after opening | stagger | old curve | done |
| E14 | Keyboard opens / closes (P) | page jumps | message box should ride along | done with a simulated keyboard; **not tested** on a real phone |
| E15 | Jump to a message, highlight | flash | fine, old curve | done |
| **F** | **Lists** | | | |
| F1 | Chat list: first appearance | none | should stagger | done |
| F2 | Chat list: a chat moves to the top | jumps | should travel | done |
| F3 | Card, menus, sheet lists, calendar dates, game cards | none | should stagger | done: the first rows; what is off screen doesn't animate |
| F4 | YouTube cards | stagger | old curve | done |
| F5 | Queue and preview strip: item removed | jumps | gap should close | done for the preview strip; the video queue is built but **not tested** |
| **G** | **Loading, empty, success, error** | | | |
| G1 | App start | dots, logo | old curves | done |
| G2 | Spinners, loading buttons | spin | appear at once | done for loading lists; button spinners unchanged (**skipped**: already immediate) |
| G3 | Photos loading | shimmer, then sharpen | shimmer never stops off screen | done |
| G4 | Empty chat, no results | rise | old curve | done |
| G5 | Wrong password or phrase | shake | wrong link doesn't shake | done |
| G6 | Unlocked, streak day, date added, game won | small or none | key moments, deserve more | done |
| **H** | **Gestures** | | | |
| H1 | Swipe a message to reply | follows, hard stop at 90 px | no resistance, no velocity, no tick | done |
| H2 | Swipe between photos | only on release | should follow the finger | done |
| H3 | Hold to record, slide to cancel | follows | snaps away | done |
| H4 | Floating call | follows | stops dead | done |
| H5 | Resize the video | follows | toggling jumps | done |
| H6 | Long press | menu after .45 s | no build-up | done |
| H7 | Pull to refresh | doesn't exist | everything is live already | **skipped**: there is nothing to refresh |
| H8 | Scroll edges | the system's own | – | **skipped**: Android and Windows do this themselves |
| **I** | **Calls** | | | |
| I1 | Call screen in / out | fade in, gone at once | no exit | done |
| I2 | Call ↔ floating bubble | swap | should shrink into it | done |
| I3 | Buttons appearing, safety emojis | pop | old curve | done |
| **J** | **Games** | | | |
| J1 | Chess moves | piece teleports | should glide | done |
| J2 | Pieces and cards in the other games | a few drop or flip | most changes jump | done for boards made of squares (seen in tic-tac-toe); cards and dice keep their own flips, on the new presets |
| J3 | Result | text | winner deserves a moment | done |
| **K** | **Windows only** | | | |
| K1 | Icon bar marker, hover, tooltips | springs | old curves | done |
| K2 | Message tools on hover | pop in | vanish | done arriving; leaving **skipped** on purpose: it happens every time the mouse moves |
| K3 | Chat list resize | follows | – | **skipped**: follows the mouse exactly, nothing to add |
| K4 | Photo zoom | follows | no resistance at the limits | done |
| **L** | **Haptics (Android)** | 9 separate buzzes | no shared levels, none on toggles or thresholds | done: one table of levels. Seen being sent; **not tested** how it feels on a real phone |
| **M** | **Reduce motion** | everything cut to nothing | new JavaScript motion must obey it too | done |

## The system

`web/springs.js` sets four springs, the only place they are defined: press (.2 s, no bounce), pop (.35 s, .25), screen (.45 s, .15),
joy (.6 s, .35). `web/motion.css` uses them for everything that opens, closes or arrives; `web/motion.js` for what follows a finger,
keeps its speed or has to know where it came from. Press depth by size: small round buttons .90, normal ones .96, wide rows .98.

## Performance, before → after

Same machine, old and new in turn. Phone: simulated, processor slowed 6× (4× for start-up). "Before" is the version without the new motion.

| | Before | After |
|---|---|---|
| Phone memory after heavy use (12 big photos, 18 rounds through every screen) | 839 and 856 MB | 275 and 307 MB |
| The same once the browser drops its caches | 344 MB | 200 MB |
| The same, long run (60 rounds before, 160 after) | stays at 855–862 MB | moves between 500 and 720 MB; the browser clears it by itself |
| Leaks (page elements, listeners, script memory over those rounds) | none | none |
| Work while the chat is just open | 86–91 ms per second | 0.6–0.7 ms per second |
| Dropped frames: profile card | 20–21 % | 5–11 % |
| Dropped frames: list ↔ chat | 22–25 % | 16–23 %: about the same |
| Dropped frames: games | 10–12 % | 5–11 %: about the same |
| Dropped frames: scrolling a chat | 3–6 % | 3–5 %: the same |
| Start to usable list (4× slowed), medians of all runs | 267–328 ms | 315–387 ms: **slower**, by 20–90 ms |
| First thing on screen at start (4× slowed) | 156–176 ms | 236–284 ms: **slower** |
| Windows memory after 12 rounds | 1178 MB | 1055 MB |
| Windows processor use when idle | 5.3 % | 5.5 % |

Start-up is slower because the sliding screens make the browser work out styles more often (about 45 → 93 ms of that work, 4× slowed).

Not measured: a real Moto E40, a real Windows PC (so no Windows frame rate: this machine has no graphics card), battery, the packaged
release builds (this is the same code in a desktop Chromium and in the unpackaged Windows shell).
