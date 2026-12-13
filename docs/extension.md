# zen browser extension

Build with `pnpm --dir extension install --frozen-lockfile` and `pnpm --dir extension build`. The unpacked builds are in `extension/.output/chrome-mv3/`, `extension/.output/edge-mv3/`, and `extension/.output/firefox-mv3/`. Load an unpacked directory from Chrome or Edge's extension manager. In Firefox use about:debugging, This Firefox, Load Temporary Add-on, then select the manifest in the Firefox directory.

Set the Studio origin in the popup. The local default is `http://localhost:4418`. A hosted origin uses HTTPS. Right-click a product image and choose **Save image to zen** to stage it, then send it from the popup. The page button sends a screenshot of the current tab viewport. Both open Studio, request buyer sign-in if needed, then feed the same image upload used by the site. The cart button adds the current purchasable set from an open Studio tab. Studio still validates all stock, prices and account permissions.

The browser asks for access to the configured Studio host and, when needed, the selected image host. Selected image URLs are staged locally until sent. The extension supplies no credentials, payment code, analytics or server-side URL fetch. The only content it transfers is the image explicitly selected by the buyer.
