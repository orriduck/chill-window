# Security policy

## Supported versions

Chill Window is a static web app. Only the version that runs at https://chill-window.orriduck.workers.dev (the head of `main`) gets fixes. Each push to `main` deploys a new version, so there are no older release lines.

## Report a vulnerability

Please do not open a public issue.

Report it privately on GitHub: **Security → Report a vulnerability** in this repository ([form](https://github.com/orriduck/chill-window/security/advisories/new)). Include:

- what an attacker can do, and where (live site, Worker headers, build or CI),
- the steps or a proof of concept,
- the version shown at the bottom of the screen, and your browser.

You get an answer within 7 days. We fix confirmed issues in `main` (which deploys at once) and credit you in the advisory unless you ask us not to.

## Scope

In scope: the deployed site and its headers (`public/_headers`, `wrangler.jsonc`), the code in this repository, and the GitHub Actions workflows.

Out of scope: third-party services (Cloudflare, GitHub, OpenStreetMap and other data sources), and denial of service by heavy load.
