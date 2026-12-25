<p align="center">
  <img src="src/icon.svg" width="80" height="80" alt="">
</p>
<h1 align="center">Warden</h1>
<p align="center">A bit more chrome-native Bitwarden</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/dark.png">
  <img src="screenshots/light.png" alt="Warden’s vault, autofill suggestions and passkey picker with fictional accounts">
</picture>

Warden is an independent, experimental fork of the [Bitwarden browser extension](https://github.com/bitwarden/clients) for desktop Chrome. The preview uses fictional accounts.

Click a login to fill it from suggestions, favorites or search. The copy icon opens the available fields. Select the chevron to see details and choose **Edit** to make changes.

## Build

With Git, Node.js 24.24.0 and npm 11 installed, run `./setup`. It fetches the pinned upstream release, applies Warden’s patches, runs the tests and builds the extension.

In `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `dist/`. Use a separate Chrome profile and a test vault. Unpacked builds require manual updates.

## Support

Bitwarden does not endorse or support Warden. [Report bugs](https://github.com/vlin02/Warden/issues) with fictional data and [report security concerns privately](https://github.com/vlin02/Warden/security/advisories/new). Keep vault data and diagnostic reports out of public issues.

[GPLv3](LICENSE) | [Upstream version and attribution](NOTICE)
