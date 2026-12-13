Playlist Maker (PWA)

Files: index.html, manifest.webmanifest, sw.js, icon-*.png  (keep them in the same folder)

GitHub Pages
 1. Create a public repository and upload ALL files in this folder (not the zip itself).
 2. Settings > Pages > Branch: main, folder: / (root) > Save.
 3. Open https://USERNAME.github.io/REPO/ on your phone and install it:
    Android Chrome: menu > Install app | iPhone Safari: Share > Add to Home Screen.

Any other static host (Netlify Drop, Cloudflare Pages, cPanel...): upload the same files. HTTPS is required for installing.

Updating: after you change index.html, edit sw.js and change 'playlists-v1' to 'playlists-v2' so phones fetch the new version.
Your songs and playlists are stored in each user's own browser (uploaded audio files stay on that device).
