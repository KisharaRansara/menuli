# Motion audit

Written before any change (version 1.0.20 / build 27 plus the unpublished Windows look). "W" = Windows app, "P" = phone app and website.
General state: 53 keyframes and about 15 hand-typed curves. On P nearly everything that opens has *no* closing animation (it is
just switched off), presses are CSS `:active` (late on touch, no velocity), opening animations can't be reversed half-way.

| # | Item | Today | Missing or weak |
|---|---|---|---|
| **A** | **Pressing** | | |
| A1 | Text buttons, pills (Continue, Add a friend, Lock, sheet buttons) | `:active` scale, 7 different amounts | late on touch, no spring back |
| A2 | Icon buttons (header, composer, call, camera) | `:active` .85–.92 | same |
| A3 | Rows (chat list, card rows, starred, bars, menu rows) | background only | no press at all |
| A4 | Cards (games, videos, calendar events, media tiles) | some `:active` | inconsistent; tiles none |
| A5 | Message bubble, held for the menu | `:active` .97 | doesn't build up to the menu |
| A6 | Board cells, chess squares, calendar days, emoji | some | chess none |
| **B** | **Controls changing state** | | |
| B1 | Segmented control (disappearing messages) | colour fade | highlight should slide |
| B2 | Tabs: media, games, YouTube topics | colour fade or none | highlight should slide |
| B3 | Theme swatch | pops, circle reveal | reveal blocks taps for .7 s |
| B4 | Send ↔ microphone | pops in | old one vanishes |
| B5 | Play/pause, mute, camera, star icons | swap at once | should morph |
| B6 | Streak, unread badges, "new messages" count, stats | some rise | badge changes jump |
| B7 | Checkboxes | none | no feedback |
| B8 | View-once, selected thumbnails | fade | flat |
| **C** | **Moving between screens** | | |
| C1 | List → chat, chat → list (P) | chat's parts drop in; going back is instant | no direction, no way back |
| C2 | Person's picture: list → header → card → call | none | should be one picture that travels |
| C3 | Profile card, photos/files/links | slides in; closing instant (P) | no exit, can't be dragged |
| C4 | Games, one game, chess, calendar, YouTube | fade (P), slide (W) | don't come from what was tapped; no exit (P) |
| C5 | Settings panel | slides both ways | can't be dragged shut |
| C6 | Sign-in steps | instant swap | nothing |
| C7 | Lock / unlock | instant | nothing |
| C8 | Calendar months | instant | should slide by direction |
| C9 | YouTube player: chat ↔ full page | jumps | should grow |
| **D** | **Sheets, menus, overlays** | | |
| D1 | Bottom sheet | slides in; closing instant (P) | no exit, can't be dragged |
| D2 | Attach menu | pops; closing instant (P) | items don't follow |
| D3 | Message menu + reactions | pops; closing instant (P) | not from the message |
| D4 | Right-click menu (W) | none | nothing |
| D5 | Emoji suggestions | none | nothing |
| D6 | Secret phrase screen | pops; closing instant | no success moment |
| D7 | Toast | pops | changing text jumps |
| D8 | Photo viewer | zooms from the thumbnail's centre | doesn't morph, can't be dragged away |
| D9 | Photo preview before sending | fade | no exit, switching jumps |
| D10 | Camera | fade | no exit, photo appears at once |
| D11 | Incoming-call bar | none (P) | nothing |
| D12 | Drop files here (W/web) | none | nothing |
| D13 | Chess promotion picker | pops | no exit |
| **E** | **Chat content** | | |
| E1 | New message in / mine sent | rises | no stretch, same for both |
| E2 | Message unsent | shrinks, then the rest jumps | gap should close |
| E3 | Typing dots | rise; vanish at once | no exit |
| E4 | Reaction lands | pops | should fly from the picker |
| E5 | Sent / Seen | pops | fine, old curve |
| E6 | Bars above the chat (game, calendar, pin, update, watch) | pop; vanish | no exit |
| E7 | Reply / edit bar | rises; vanishes (P) | no exit |
| E8 | Search bar and hits | pops; vanishes | no exit |
| E9 | Recording bar | fade; vanishes | no exit |
| E10 | Upload progress | width | no entrance or exit |
| E11 | Daily question | drops in, folds at once | content should follow |
| E12 | Jump-to-newest button | pops both ways | old curve |
| E13 | First messages after opening | stagger | old curve |
| E14 | Keyboard opens / closes (P) | page jumps | message box should ride along |
| E15 | Jump to a message, highlight | flash | fine, old curve |
| **F** | **Lists** | | |
| F1 | Chat list: first appearance | none | should stagger |
| F2 | Chat list: a chat moves to the top | jumps | should travel |
| F3 | Card, menus, sheet lists, calendar dates, game cards | none | should stagger |
| F4 | YouTube cards | stagger | old curve |
| F5 | Queue and preview strip: item removed | jumps | gap should close |
| **G** | **Loading, empty, success, error** | | |
| G1 | App start | dots, logo | old curves |
| G2 | Spinners, loading buttons | spin | appear at once |
| G3 | Photos loading | shimmer, then sharpen | shimmer never stops off screen |
| G4 | Empty chat, no results | rise | old curve |
| G5 | Wrong password or phrase | shake | wrong link doesn't shake |
| G6 | Unlocked, streak day, date added, game won | small or none | key moments, deserve more |
| **H** | **Gestures** | | |
| H1 | Swipe a message to reply | follows, hard stop at 90 px | no resistance, no velocity, no tick |
| H2 | Swipe between photos | only on release | should follow the finger |
| H3 | Hold to record, slide to cancel | follows | snaps away |
| H4 | Floating call | follows | stops dead |
| H5 | Resize the video | follows | toggling jumps |
| H6 | Long press | menu after .45 s | no build-up |
| H7 | Pull to refresh | doesn't exist | everything is live already |
| H8 | Scroll edges | the system's own | – |
| **I** | **Calls** | | |
| I1 | Call screen in / out | fade in, gone at once | no exit |
| I2 | Call ↔ floating bubble | swap | should shrink into it |
| I3 | Buttons appearing, safety emojis | pop | old curve |
| **J** | **Games** | | |
| J1 | Chess moves | piece teleports | should glide |
| J2 | Pieces and cards in the other games | a few drop or flip | most changes jump |
| J3 | Result | text | winner deserves a moment |
| **K** | **Windows only** | | |
| K1 | Icon bar marker, hover, tooltips | springs | old curves |
| K2 | Message tools on hover | pop in | vanish |
| K3 | Chat list resize | follows | – |
| K4 | Photo zoom | follows | no resistance at the limits |
| **L** | **Haptics (Android)** | 9 separate buzzes | no shared levels, none on toggles or thresholds |
| **M** | **Reduce motion** | everything cut to nothing | new JavaScript motion must obey it too |
