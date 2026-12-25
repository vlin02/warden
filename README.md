<p align="center">
  <img src="src/icon.svg" width="80" height="80" alt="">
</p>
<h1 align="center">Warden</h1>
<p align="center">A bit more chrome-native feeling Bitwarden</p>

Warden is an independent, experimental fork of the [Bitwarden browser extension](https://github.com/bitwarden/clients) for desktop Chrome. It simplifies the vault, autofill suggestions and passkey dialogs. Click an eligible login to fill it from search, favorites or suggestions. Use the row menu to view its details.

## Build

With Git, Node.js 24.24.0 and npm 11 installed, run `./setup`. It fetches the pinned upstream release, applies Warden’s patches, runs the tests and builds the extension.

In `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `dist/`. Use a separate Chrome profile and a test vault. Unpacked builds require manual updates.

## Support

Bitwarden does not endorse or support Warden. [Report bugs](https://github.com/vlin02/Warden/issues) with fictional data and [report security concerns privately](https://github.com/vlin02/Warden/security/advisories/new). Keep vault data and diagnostic reports out of public issues.

[GPLv3](LICENSE) | [Upstream version and attribution](NOTICE)
