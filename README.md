# EmbedPeek

Design Discord embeds in your browser — live preview, character limits, presets, and copy-paste JSON or discord.py code. No sign-up, no server, nothing you type ever leaves your machine.

![EmbedPeek — the welcome preset, live preview on the right](screenshot.png)

## Why I built this

I kept sending test embeds to a private channel, tweaking one thing, sending again, deleting the mess. It was slow and it spammed my own server. So I made the preview live here instead — what you see is what Discord shows, no test messages needed.

## Use it

No build step, no install. Either:

- Open `index.html` straight in your browser, or
- Serve the folder and visit it:

```bash
git clone https://github.com/codewithkrrish/embedpeek.git
cd embedpeek
python3 -m http.server 8000
# open http://localhost:8000
```

## What it does

- **Live preview** — styled after Discord's dark theme: same background, font sizes, spacing, and field layout, so the embed you see is the embed your members see.
- **The whole embed** — title (with an optional link), description, accent colour with swatches, author, thumbnail, large image, up to 25 fields (inline or full-width), footer, and timestamp (none, now, or a custom date).
- **Character limits, live** — per-field counters plus a total meter against Discord's 6,000-character cap. Go over and it tells you exactly which part is too long, before Discord rejects the whole thing.
- **Presets** — Welcome message, Server rules, Announcement, and Giveaway. One click fills the form; tweak from there.
- **Copy it out** — JSON for webhooks and APIs, or a ready-to-paste `discord.py` snippet. Download the JSON as a file if you'd rather keep it.
- **Import** — paste an embed JSON (or drop a `.json` file) to load it back into the editor and keep working on it.
- **Draft autosave** — your work is saved in your browser's local storage as you type, so a refresh doesn't lose it. Reset wipes it.

## Example output

Build a welcome embed, hit the JSON tab, and you get something like this:

```json
{
  "title": "Welcome to the server!",
  "description": "Hey there, and welcome aboard. Take a minute to look around — we're glad you're here.",
  "color": 5763719,
  "author": {
    "name": "Server Bot"
  },
  "timestamp": "2026-12-07T03:48:45.713Z",
  "fields": [
    {
      "name": "Get started",
      "value": "Head to #introductions and say hi.",
      "inline": true
    }
  ],
  "footer": {
    "text": "Thanks for joining us"
  }
}
```

The discord.py tab gives you the same embed as code you can drop straight into a bot:

```python
import discord
from datetime import datetime

embed = discord.Embed(
    title="Welcome to the server!",
    description="Hey there, and welcome aboard. Take a minute to look around — we're glad you're here.",
    colour=discord.Colour(0x57f287),
    timestamp=datetime.fromisoformat("2026-12-07T03:48:45.713Z"),
)
embed.set_author(name="Server Bot")
embed.add_field(name="Get started", value="Head to #introductions and say hi.", inline=True)
embed.set_footer(text="Thanks for joining us")

await channel.send(embed=embed)
```

For a webhook, wrap the JSON as `{"embeds": [ … ]}` and POST it to your webhook URL.

## Discord's embed limits

These are enforced in the editor so you find out here, not from a failed API call:

| Part | Limit |
| --- | --- |
| Title | 256 characters |
| Description | 4,096 characters |
| Fields | 25 per embed; name 256 chars, value 1,024 chars |
| Footer text | 2,048 characters |
| Author name | 256 characters |
| Total | 6,000 characters |
| Embeds per message | 10 |

## Project structure

```
embedpeek/
├── index.html    # the page: editor form, live preview, output, FAQ
├── style.css     # all styling, Discord-dark, responsive
├── app.js        # all behaviour: state, preview, counters, import/export
├── tests/
│   └── app.test.js  # jsdom tests driving the real page
├── screenshot.png
├── package.json
└── LICENSE
```

There are no dependencies to run it — just the three files. The tests need Node and jsdom (dev only):

```bash
npm install
npm test
```

## Limitations

- It doesn't send the embed for you — that's your bot's job, and the code tab gives you exactly what to paste.
- It can't preview how an embed looks on mobile (the layout is the same, just narrower), and it trusts the image URLs you give it — if a link is dead, Discord shows nothing there either.
- The preview matches Discord's dark theme. Light theme uses the same layout with lighter colours, so if it looks right here it looks right there.
- Image URLs need to be direct links (ending in `.png`, `.jpg`, `.gif`, `.webp`). Discord won't load a page link as an image.

## License

MIT — see [LICENSE](LICENSE).

## Author

Built by [Krrish](https://github.com/codewithkrrish). Not affiliated with Discord Inc.
