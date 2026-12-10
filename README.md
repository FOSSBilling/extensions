# FOSSBilling Extensions

The [official extension directory](https://extensions.fossbilling.org) for FOSSBilling. Install listed extensions from **Extensions** in the FOSSBilling admin panel.

## Publishing extensions

Create a developer profile from [your account](https://extensions.fossbilling.org/account), then upload a ready-to-install ZIP or link to a public GitHub Release ZIP asset. New extensions require moderator approval before their first publication. After acceptance, owner updates publish immediately and remain in revision history. Delisted extensions stay hidden when updated.

Deploy the matching API and migration `0038` first. The generated client sends the captured `published_revision_id` as a required `If-Match` on updates; stale writes return `412` and keep the local draft for reconciliation.

See the [package requirements](https://github.com/FOSSBilling/api/blob/main/services/api/src/services/extensions/v2/PACKAGING.md) and [badge URLs](https://github.com/FOSSBilling/api/blob/main/services/api/src/services/extensions/v2/README.md#public-badges).

## Local development

Use Node.js 26.12 or newer in the Node.js 26 line.

```sh
npm ci
cp .dev.vars.example .dev.vars
```

Use a development OAuth client from [FOSSBilling Auth](https://github.com/FOSSBilling/auth) with `http://localhost:4321/auth/callback` registered. Set a random `SESSION_SECRET` and follow the API URL and shared secret notes in [`.dev.vars.example`](./.dev.vars.example), then run `npm run dev`.

See [AGENTS.md](./AGENTS.md) for validation, build, and API client commands.

## Deployment

[GitHub Actions](.github/workflows/ci-cd.yml) builds with Astro and deploys with `cf`. Pushes to `main` deploy production and the named `staging` Preview. Other repository branches get their own Previews, except the reserved `staging` branch.

Set the `CLOUDFLARE_ACCOUNT_ID` variable and `CLOUDFLARE_API_TOKEN` secret in GitHub. The deployment environment can supply its own token.

### Production

Declare the secret bindings in [`cloudflare.config.ts`](./cloudflare.config.ts), then set their values in the production Worker. Register `https://extensions.fossbilling.org/auth/callback` on the production OAuth client and match the assertion and revalidation secrets to the production API.

To set a secret with `cf`, use a private JSON file outside the checkout with `name`, `type` (`secret_text`), and `text`.

```sh
npm exec -- cf workers secrets update AUTH_CLIENT_ID --worker extensions --body @/path/to/secret.json
```

Before enabling publishing, complete the API's [production packaging checks](https://github.com/FOSSBilling/api/blob/main/services/api/src/services/extensions/v2/PACKAGING.md#before-enabling-production).

### Previews

Sign in at [staging](https://staging.extensions.fossbilling.foo) or `https://<preview-slug>.extensions.fossbilling.foo`. Keep the matching `workers.dev` aliases enabled.

Previews use `https://staging-api.fossbilling.workers.dev` because Worker subrequests to the API's custom Preview hostname hit [Cloudflare error 1053](https://github.com/cloudflare/developer-platform/issues/119). Preview directory reads are uncached.

Set the Preview client's `AUTH_CLIENT_ID` and `AUTH_CLIENT_SECRET`, a Preview-only `SESSION_SECRET`, and the staging API's `ASSERTION_SIGNING_SECRET` in **Previews Base**. Set these on existing Previews individually.

Set `EXTENSIONS_PREVIEW_CLIENT_ID` in Auth to the Preview client. The [Preview Authentication workflow](.github/workflows/preview-auth.yml) registers callbacks for both domains and needs **Individual Workers Metadata Read-Only** on `extensions` in the repository Cloudflare token.

## License

The directory website is licensed under [AGPL-3.0-only](./LICENSE). Each extension has its own license.
