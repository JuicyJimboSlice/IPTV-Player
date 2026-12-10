# IPTV-Player

A live TV web app for iPhone and the web. It plays free, publicly listed channels from the [iptv-org](https://github.com/iptv-org/iptv) project (news, public broadcasters, free ad-supported channels), plus any M3U playlists you add yourself.

The app is one `index.html`. A Cloudflare Worker serves it straight from this repo and also acts as a stream proxy for channels that won't play directly.

## Features
- **Home Screen app**: in Safari, tap Share → Add to Home Screen. It opens full screen with its own icon.
- **Browse** about 10,000 channels by country and category, or search by name. The country filter starts on your own country.
- **★ Favorites** and **Recent** tabs.
- **🏈 US & CA Sports**: one list of every US and Canadian sports channel, with working channels first.
- **📍 Local**: channels that broadcast to one area, picked by state or province.
- **✓ Check channels**: tests every channel in the list you're looking at, marks the dead ones and moves working ones to the top. Tap again to stop.
- **Sync between devices** (optional): favorites, channels you added and your playlists stay the same on every device. See setup step 6.
- **Continue watching**: when the app opens, it offers to play the last channel you watched. You can turn this off in Settings.
- **Cast to TV**: a Chromecast button in Chrome on Android or a computer. On iPhone, use AirPlay.
- **Smart playback**: each channel tries every known source, first directly and then through your Worker, and remembers which one worked. Channels that failed are marked "didn't play" for 3 days, and you can hide them in ⚙︎ Settings.
- **Try another source**, **Retry**, **Open in VLC** and **Copy link** on the player.
- **Prev / Next** to flip channels in the current list. Arrow keys work on a computer, and the lock screen's skip buttons work on iPhone.
- **AirPlay** from the player's controls in Safari.
- **Add a channel**: in ⚙︎ Settings, paste a name and a stream link (an `.m3u8` link works best) and tap **Add & play**. Under More options you can add a logo, a group and a referrer. Your channels show up in the **My channels** tab, are saved on your device, and can be removed in Settings.
- **My playlists**: paste M3U links in ⚙︎ Settings. Referrer and user-agent options in the playlist (`#EXTVLCOPT`) are honored through the Worker.
- **Deep links**: `https://<your-worker>/?ch=<channel id>` opens a channel.
- The channel list is cached on your device and refreshes once a day, or on demand in Settings.

## Setup
1. Create a public GitHub repo named **`IPTV-Player`** and upload `index.html`, `manifest.webmanifest`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `worker.js` and `README.md`.
   If you use a different repo name or account, change `REPO_RAW` at the top of `worker.js` to match.
2. In the Cloudflare dashboard, go to **Workers & Pages → Create → Worker**. Name it something like `iptv`, and deploy.
3. Click **Edit code**, replace the code with the contents of `worker.js`, and deploy again.
4. Open the Worker's address (for example `https://iptv.<you>.workers.dev`) in Safari, then Share → Add to Home Screen.
5. Optional: in ⚙︎ Settings tap **Test Worker** to check it's running.
6. Optional, for **Sync between devices**: in Cloudflare, open your Worker → **Settings → Bindings → Add binding → KV namespace**. Set the variable name to `SYNC`, create a new namespace (any name, like `iptv-sync`), and deploy. Then in the app's ⚙︎ Settings tap **Create a code**, and enter that code on your other devices with **Use this code**.

When `worker.js` changes, paste the new version into Cloudflare again. The app itself (`index.html`) updates on its own.

Use the Worker address, not a GitHub Pages copy, because the stream proxy only works for the page the Worker serves.

## Updates
The Worker always serves the latest files from GitHub. The app checks for a new version each time it opens, and reloads itself when there is one. When you change `index.html`, increase `APP_VERSION` near the top of the script.

## Notes
- Public streams come and go, so some channels will be offline on any given day. Channels marked "geo-blocked" only play in their home country.
- The proxy is only used as a fallback (HTTP-only streams, streams that block browsers, or ones that need a referrer). If lots of channels fail, try **Always play through my Worker** in Settings.
- The Worker's free plan allows 100,000 requests a day. Proxied video uses a request per segment (every few seconds), which is plenty for personal use.
- Adult channels and closed channels are left out.
- Only add playlists you have the right to watch.
