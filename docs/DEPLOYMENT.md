# Deployment

Shipyard builds a static Vite application in `dist/`. GitHub Actions produces a tarball, checksum, SBOM, browser report, and source-linked build evidence. The intended public delivery uses Vercel Hobby for a personal portfolio project.

```sh
npm ci
npx playwright install chromium
npm run verify
npx --yes vercel@69.1.0 whoami
npx --yes vercel@69.1.0 teams list
npx --yes vercel@69.1.0 deploy --prod --scope gargparth --yes
SHIPYARD_TEST_URL=https://shipyard08.vercel.app npm run test:e2e
```

Use `SHIPYARD_TEST_URL` when running browser tests or `node scripts/capture.mjs` against a deployment. Set `SHIPYARD_SCREENSHOTS` to direct the captures to a different directory. The default capture target is the local preview server. Public response security headers and direct SPA routes are configured in `vercel.json`.

After a verified engineering CI run, include its run ID, source commit, verified date, conclusion, and actual job outcomes in `public/ci-evidence.json`. Pipelines labels that record as verified evidence for the specified commit.
