# Releasing Gloss

One version number covers three places a release reaches:

| Where | Reads from |
|---|---|
| Claude Code plugin | `version` in `.claude-plugin/plugin.json` on GitHub `main`; an unchanged version means no update |
| CDN runtime (`gloss serve`) | git tag `v<version>`, served by jsDelivr |
| npm (`@ztlevi/gloss`) | `version` in `package.json` |

## Rules

- `package.json`, `.claude-plugin/plugin.json` and the tag must carry the same version.
- Never move or reuse a pushed tag: jsDelivr may keep serving the old files. npm never accepts a version twice. To fix a release, make a new one.
- Publishing is public and hard to undo.

## One-time setup

- `npm login --registry=https://registry.npmjs.org/`
- Two-factor authentication on the npm account (without it, publish fails with `E403`). `npm profile get 'two-factor auth' --registry=https://registry.npmjs.org/` should print `auth-and-writes`.

## Steps

Replace `X.Y.Z` with the new version.

1. Make the changes, then set the version:
   ```
   npm version X.Y.Z --no-git-tag-version
   sd '"version": "[0-9.]+"' '"version": "X.Y.Z"' .claude-plugin/plugin.json
   ```
2. Build and test (rebuilds `dist/`, which is committed):
   ```
   npm test
   ```
3. Commit (`git add` any new files first), then confirm the committed `dist/` is current:
   ```
   git commit -am "Release X.Y.Z: <summary>"
   npm run check:dist
   ```
4. Tag and push. Push the tag before publishing, so installed copies can load it from the CDN:
   ```
   git tag -a vX.Y.Z -m "Gloss X.Y.Z"
   git push origin main vX.Y.Z
   ```
5. Publish from a normal terminal, so npm can prompt for the passkey:
   ```
   npm publish --registry=https://registry.npmjs.org/
   ```
   `npm pack --dry-run` shows what will be included.

## Verify

- `npm view @ztlevi/gloss version --registry=https://registry.npmjs.org/` prints `X.Y.Z`. A new publish can take several minutes to appear.
- `gloss serve <doc>` with the new version installed: in DevTools > Network, `gloss.js` comes from `cdn.jsdelivr.net/gh/ztlevi/gloss@vX.Y.Z/`. If it comes from `/__gloss/`, the page fell back to the local copy: check that the tag is pushed and matches the build.

## Update your own install

In Claude Code:
```
/plugin marketplace update gloss
/plugin update gloss@gloss
/reload-plugins
```
The CLI:
```
npm i -g @ztlevi/gloss@latest
```
