# Changesets

Run `bun changeset` to describe a change, and commit the generated file with your PR.

Release flow:

1. Changesets on `main` → `version.yml` opens a "version packages" PR.
2. Merging that PR → `version.yml` tags each package (`changeset git-tag`) and creates a GitHub release per tag.
3. `effected-jsonapi@*` tag → `release.yml` builds lib and publishes it to npm.

Package scripts only build (`build`); publishing lives in the workflows.

Docs: https://changesets.dev
