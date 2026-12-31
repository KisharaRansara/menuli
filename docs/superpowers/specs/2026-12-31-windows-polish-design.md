# Windows: one polished PC app

Why: the chat looks good, the other screens were still phone screens in a big window. Windows only; phones and the
website stay as they are. Approved in chat: soft glow, and all six parts.

1. **One window.** Games, a game, chess, calendar and YouTube open beside the icon bar, which marks where you are.
   Moving between them slides in the direction of the icon.
2. **Use the space.** Games fill the width, "Playing now" is bigger and on top. Calendar: month left, dates right.
3. **Soft glow.** Two or three soft patches of the theme's colour behind everything, drifting slowly. No live blur, a
   few steps a second, and still while the window isn't in use, so a laptop stays cool.
4. **No title bar.** Windows' own buttons sit on top of the app; the top strip still drags the window.
5. **Calls.** Large photo, the background filled with its colours.
6. **Calmer chat.** The time shows when you point at a message, under the newest one, and before a gap of 15 minutes.
   Each added friend has a colour of their own.

Approaches for the glow: (a) an animated canvas: prettier, constant work for the graphics card; (b) a photo: personal,
hurts readability; (c) CSS gradients moved in small steps. Chosen: c.

Must not break: small windows (500 px wide), light themes, reduced motion, Windows' "transparency off", calls and
photos under the window buttons. Also fixes: the YouTube player was hidden behind the YouTube screen on Windows.
