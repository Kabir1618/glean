<h1 align="center">Thinkmark</h1>

<p align="center">
  Highlight any web page, add your thoughts, and keep a local copy of the article.<br>
  Brave / Chrome extension. No server, no account.
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue">
  <img alt="Manifest V3" src="https://img.shields.io/badge/manifest-v3-green">
  <img alt="Browsers: Brave, Chrome" src="https://img.shields.io/badge/browsers-Brave%20%7C%20Chrome-orange">
  <img alt="Dependencies: none to install" src="https://img.shields.io/badge/dependencies-none-lightgrey">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#use">Use</a> ·
  <a href="#data-and-privacy">Data and privacy</a> ·
  <a href="#limitations">Limitations</a> ·
  <a href="#development">Development</a>
</p>

## Quick start

```bash
git clone https://github.com/Kabir1618/thinkmark.git
```

1. Open `brave://extensions` (or `chrome://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and select the cloned `thinkmark` folder.
3. Reload any open tabs so the content script is injected.

Try it:

- [ ] Open any article and click the round Thinkmark button (bottom-right) to turn Thinkmark on for that page.
- [ ] Select a sentence. A panel opens by itself.
- [ ] Type a thought and press <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Enter</kbd>.
- [ ] Reload the page. The highlight comes back; hover it to see your thought.
- [ ] Click the Thinkmark toolbar icon to open your library.

## How it works

```mermaid
flowchart LR
  T[Turn Thinkmark on for this page] --> A[Select text]
  A --> B{Touches an existing highlight?}
  B -- no --> C[New highlight, empty box]
  B -- yes --> D[Open its thoughts]
  C --> E[(chrome.storage.local)]
  D --> E
  E --> F[Library: search, stored copy, thoughts]
```

<details>
<summary><b>Features</b></summary>

- Thinkmark is off on every page until you turn it on. A round button at the bottom-right switches it on or off for that one page (the exact URL, ignoring `#fragment` and tracking parameters, not the whole site). A page where you already saved highlights or a page note starts on. When off, the page shows no popups and no highlights.
- A new passage gets an empty box.
- A highlight holds a list of thoughts, shown with Edit and Delete, plus "+ Add another thought" and "Remove highlight". Hovering a highlight shows all its thoughts.
- A page-level note for thoughts on the whole article ("✎ Page note", bottom-right of every page).
- Highlights are redrawn when you revisit the URL.
- The first save on a page stores a clean copy of the article text, extracted with Mozilla Readability, so it survives dead links and paywalls.
- Library page (toolbar icon): searchable list of saved articles. Opening one shows the stored copy with highlights re-applied, the page note, and every thought.

</details>

## Use

| Action | Result |
|---|---|
| Round Thinkmark button | Turns Thinkmark on or off for this page. It is grey when off and has a green dot when on. |
| Select 3 or more characters (Thinkmark on) | Panel opens. If the selection touches an existing highlight, that highlight opens instead of a new one. |
| Click a highlight | Opens it. |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Enter</kbd> | Saves the box you are typing in. |
| <kbd>Esc</kbd> | Closes the panel. Ignored while you have unsaved typing. |
| Click elsewhere on the page | Closes the panel only if nothing is typed. |

A selection over 20,000 characters is rejected with an error message. Saving a new highlight with an empty box creates a plain highlight with no thoughts.

## Data and privacy

Nothing leaves the browser: the extension's code makes no network requests, and everything is in `chrome.storage.local`, one record per page under the key `rec:<normalized URL>`, plus the page's on/off choice under `ui:<normalized URL>`. The URL is normalized by dropping the `#fragment` and the `utm_*`, `fbclid` and `gclid` parameters.

<details>
<summary><b>Record format</b></summary>

```
record     { url, title, savedAt, updatedAt, pageNote, snapshot, highlights[] }
snapshot   { title, byline, html, text }  or null when no article could be extracted
highlight  { id, quote, createdAt, thoughts[] }
quote      { exact, prefix, suffix }      up to 32 characters of context each side
thought    { id, text, createdAt }
```

Highlights are anchored by `quote`, not by position, so they survive small page changes. If a highlight cannot be placed again, its thoughts stay in the library marked "couldn't re-anchor". Records saved by earlier versions (one `note` per highlight) are converted on read: the note becomes the first thought.

</details>

<details>
<summary><b>Permissions</b></summary>

`storage` and `unlimitedStorage` for saving; host access to all sites so the content script can run on any page.

</details>

## Limitations

<details>
<summary><b>Known limits (6)</b></summary>

- Hash-routed single-page apps share one record across all their routes.
- Pages that change address without reloading are not re-highlighted until reloaded.
- Highlights spanning several paragraphs may fail to re-anchor in the library's stored copy, because its whitespace differs from the live page.
- Images in a stored copy are not saved. The browser loads them from the original site when you open the article in the library.
- Sites that rewrite their own text (React-style pages) can conflict with the highlight markup.
- Top-level pages only: iframes are skipped. PDFs are out of scope.

</details>

## Development

No build step and no dependencies to install.

```bash
node --test tests/     # unit tests for lib/ (tested on Node 26)
```

<details>
<summary><b>Project layout</b></summary>

| Path | Purpose |
|---|---|
| `manifest.json`, `background.js` | Extension manifest and background script |
| `lib/anchor.js` | `makeQuote`, `findQuote`: quote-based text anchoring |
| `lib/records.js` | Record shape, pure update functions, URL normalization, search, legacy migration |
| `lib/store.js` | `createStore(area)`: async get/put/remove/list over a `chrome.storage`-style area |
| `lib/dom.js` | Page text mapping, painting and removing highlight marks |
| `content/` | Content script and highlight styles |
| `library/` | Library page |
| `icons/` | Logo (`thinkmark.svg`) and 16/32/48/128 px PNGs |
| `tests/` | One test file per tested `lib/` module |

`lib/dom.js`, `content/` and `library/` need a browser and are tested by hand.

</details>

## License

[MIT](LICENSE). `vendor/Readability.js` is [Mozilla Readability](https://github.com/mozilla/readability) 0.5.0, Apache License 2.0.
