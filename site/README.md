# N3 landing page preview

This source builds a static preview. It does not install or change the root
skill. Every agent, event, scope and evidence reference in the trace is
invented. There is no analytics, upload, log capture or service integration.
ForceGraph is bundled locally from the exact lockfile.

## Preview locally

From this directory with Node 26, npm and Python 3:

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```

Open `http://127.0.0.1:4173/`. The output is `dist/`, with relative assets
that also work under a repository subpath. The list and message cards are
native HTML and render without JavaScript. With JavaScript, choosing an agent
opens its first outgoing handoff, or its first incoming one if it has no
outgoing handoffs. Choosing a directed edge opens that exact event.

The wire parser follows the root skill spec and keeps raw values as written.
The demo's separate event envelope uses lowercase identifiers and UTC
timestamps to seconds. A valid message is not proof of authorization or a
verified reference.

For browser checks, install Playwright's Chromium shell and run:

```sh
npx playwright install chromium --only-shell
npm run test:browser
```

Optional `N3_PREVIEW_URL` points the browser tests at an already running
preview (include the trailing slash). Optional `N3_SCREENSHOTS` is an absolute
directory outside the checkout where the browser tests save desktop and
mobile captures.

## Future GitHub Pages publication

Only after the owner approves public distribution and resolves licensing,
review the build output and the repository visibility and Pages access
settings. A private repository does not by itself guarantee a private Pages
site.

1. Build with `npm ci && npm run build` in `site/`, then review only the
   files inside `site/dist/`. Do not publish the entire checkout.
2. At the time of release, select **Settings → Pages → Source → GitHub
   Actions**. Add a reviewed workflow that runs only via
   `workflow_dispatch`. Build in `site/`, upload `site/dist/` as the Pages
   artifact, then deploy through the protected `github-pages` environment.
   Use GitHub's maintained instructions for the actions and permissions.
3. Dispatch from the approved release revision and check the deployed
   `/neuralese-n3/` URL and local assets.

There is no Pages workflow or deployment in this preview.

[GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages)
