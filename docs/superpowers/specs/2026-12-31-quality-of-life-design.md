# Quality of life, first batch

Why: two people use Menuli every day; small annoyances add up. All three versions, everything free.

- **Preview before sending.** Picked, pasted or dropped photos and videos open in a preview: caption per item, remove, send. Closing sends nothing.
- **Save** in the big photo view: phone gallery (Menuli album), file on a computer. Never for view-once photos.
- **New messages line** above the first message that came in since you last looked. It goes away when you send something or leave.
- **Windows notification click** opens the chat it came from.
- **Mute** a chat for 8 hours, a week or always. Unread still counts, calls still ring, the other person isn't told.
- **Hold the mic** to record, let go to send, slide left to cancel. Tapping still works.
- **Up arrow** in an empty box edits your last message (15 minutes, as before).

Approaches for mute: (1) the push sender checks it, which needs a Cloudflare update by hand; (2) the *sending* app
sees `meta/state.mute` and doesn't ask for a push. Chosen: 2, no server or rules change. The other app's code can see
the setting; its screen never shows it.

Not in this batch: reading and searching past the newest 400 messages.
