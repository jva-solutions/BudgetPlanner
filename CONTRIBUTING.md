# Contributing

Thanks for wanting to help. This is a small project with one maintainer, so here is how it works.

## Suggestions and bugs

- **Open an issue** with the [bug report](../../issues/new?template=bug_report.yml) or [feature request](../../issues/new?template=feature_request.yml) form. Both ask which app it's about (web, iOS or both).
- **Don't post real financial details.** Issues are public. Round numbers that show the problem work just as well.
- I build new features myself. I read every suggestion and close the ones I won't do with a short reason, so the list stays honest.
- Number looks wrong? Say which state, filing status, pay and pay frequency you used, and what you expected. Tax figures come from the sources listed on the Tax brackets page; a link to an official source helps a lot.

## Pull requests

Small fixes (typos, a wrong tax figure with a source) are welcome as pull requests. For anything bigger, **open an issue first** so we can agree on the approach before you spend time on it.

Before sending one:

- Web: `cd client && bun run test -- --watch=false && bun run e2e`
- iOS: `cd IOS_APP/BudgetCoreTests && swift test`
- A feature that exists in both apps should change in both. They share the tax file in `client/public/tax/` and the backup format.
- Add a line for the change under **Unreleased** in [CHANGELOG.md](CHANGELOG.md), written for people who use the app.

By sending a pull request, you agree that your contribution is licensed under the project's [MIT license](LICENSE).

## Repository layout

The web app (`client/`) and the iOS app (`IOS_APP/`) live in one repository because they share the tax tables, the test fixtures and the backup format. Issues are labelled `web`, `ios` or `both`.

## Releasing

Versions follow `major.minor.patch`: a new feature raises the middle number (1.1.0 to 1.2.0), a fix
only the last (1.1.0 to 1.1.1). The web app and the iOS app share the number.

1. In [CHANGELOG.md](CHANGELOG.md), rename **Unreleased** to `## [1.2.0] - yyyy-mm-dd` and add its compare link at the bottom.
2. Set the same version in `client/package.json` (`version`) and in Xcode (the app target's Version, `MARKETING_VERSION`).
3. Merge to `main`, then tag that commit and push the tag:

   ```sh
   git switch main && git pull
   git tag -a v1.2.0 -m "BudgetPlanner 1.2.0"
   git push origin v1.2.0
   ```

The [Release workflow](.github/workflows/release.yml) then publishes the release on GitHub with that
version's changelog section as its notes. If the changelog has no section for the version, the run
fails instead of publishing an empty release: add it, delete the tag (`git push --delete origin v1.2.0`)
and push it again.
