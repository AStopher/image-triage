# ImageBouncer release workflow

The maintainer has requested a public commit and push for every new minor release.

- Keep the app source in the existing AStopher/image-triage repository. Keep the model under Git LFS.
- When the minor version advances, update package.json, the version line and a dated entry under Development history in README.md. Describe the actual development and deployment state, available options, privacy implications, tests and unresolved limitations.
- Keep HTTP, scanning and automatic moderation off in source control. Keep credentials, Reddit account details, benchmark images, working files and generated bundles out of Git.
- Run pnpm run verify and git lfs fsck. Inspect the staged changes and include only intentional release files.
- Commit the tested release and the README together, then push the commit to origin/main without rewriting history. Verify that the remote commit and LFS content are available. Respect newer instructions from the maintainer.
- A GitHub update does not imply permission to deploy or publish a new build to Reddit. Record verified deployment results separately if the maintainer requests a deployment.
