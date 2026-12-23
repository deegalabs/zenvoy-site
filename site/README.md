# Local site

Run these commands from this directory with Node 24.

- `node build.mjs` rebuilds `dist/` from the templates, assets and configuration.
- `node check.mjs` checks the generated site, rebuilds with different names and restores the configured build. Layout checks run in headless Firefox using local files. Set `FIREFOX_BIN` to the executable if Firefox is outside the Playwright cache and PATH.
- For optional local preview with Python 3, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist`. Open `http://127.0.0.1:8000/`. View the error page at `/404.html`.

Edit `config.json` to change the family name. Both product names follow it. An empty base URL uses site-root links. A null checkout URL hides its link. Set `noindex` to false to omit the robots tag.

The local DM Sans and DM Mono files include their licence in `assets/fonts/OFL.txt`.
