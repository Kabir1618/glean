# Thinkmark privacy policy

Last updated: November 2026

Thinkmark itself does not collect, transmit or share any data. Everything you create stays in your browser.

## What Thinkmark stores

On pages where you turn Thinkmark on and save something, it stores in your browser's extension storage (`chrome.storage.local`):

- The page's address and title.
- The text you highlighted and the thoughts and page note you wrote.
- A copy of the article text and its byline, extracted from the page, so you can read it later.
- Whether Thinkmark is on or off for each page.

The extension has no server, no account, no analytics and no advertising, makes no network requests of its own, and loads no remote code. The one bundled library, Mozilla Readability, runs locally to extract the article text.

## Network traffic you may see

When you open a saved article in the Thinkmark library, your browser loads that article's images from the original website, as it would on the original page. Thinkmark does not save the images.

## Permissions

| Permission | Why |
|---|---|
| Access to all sites | The content script must run on whichever page you choose to annotate. Until you switch Thinkmark on for a page, it shows only a small button there and reads nothing from the page. Pages where you already saved notes start on. |
| `storage`, `unlimitedStorage` | Saving the items above locally. `unlimitedStorage` lets the library grow past the default storage limit. |

## Your control

- Delete one article and its notes from the Thinkmark library.
- Remove everything by uninstalling the extension, which clears its storage.

## Contact

Questions or concerns: [open an issue](https://github.com/Kabir1618/thinkmark/issues).
