# PlaylistMaker Music Discovery API

This folder contains a Cloudflare Worker backend for the web app's music discovery features.

## Capabilities

- `GET /api/health`: service health.
- `GET /api/search?q=...`: search track metadata through Deezer and Apple/iTunes catalog endpoints.
- `GET /api/lyrics?q=...`: search lyric/catalog matches through LRCLIB.
- `POST /api/recognize`: identify an uploaded audio sample with ACRCloud (requires account credentials).

The API returns metadata and preview URLs where providers expose them. A preview is not a full song. It does **not** bypass Spotify/Apple Music/Deezer access controls or extract copyrighted full tracks. Full-length audio can be added to PlaylistMaker from a user-owned file or a direct URL the user is authorized to use.

## Deploy

1. Install Wrangler on a development machine: `npm install -g wrangler`.
2. From this directory run `wrangler login`.
3. Set ACRCloud credentials if recognition is required:
   `wrangler secret put ACRCLOUD_ACCESS_KEY`
   `wrangler secret put ACRCLOUD_ACCESS_SECRET`
   `wrangler secret put ACRCLOUD_HOST` (for example `identify-eu-west-1.acrcloud.com`).
4. Deploy with `wrangler deploy`.
5. Copy the Worker URL into PlaylistMaker's Music Discovery panel under **API address**.

No ACRCloud credentials are required for text or lyrics search. Keep secrets in Worker secrets, never in the browser.

## API examples

```http
GET /api/search?q=Mohsen%20Yeganeh
GET /api/lyrics?q=بهت%20قول%20میدم
POST /api/recognize
Content-Type: multipart/form-data
file=<audio file>
```

## Limitations

- Deezer and iTunes catalog responses are metadata/preview discovery, not a guarantee of full-track download rights.
- Lyric results depend on LRCLIB availability and catalog coverage.
- Audio recognition requires an ACRCloud account and configured secrets. Browser-only recognition is intentionally not attempted.
- Apply rate limits and review provider terms before public production use.
