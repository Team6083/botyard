# Security policy

Only the latest release and the current `main` branch receive security fixes.

Please do not open a public issue for a security problem. Report it through GitHub's private vulnerability reporting for this repository (Security tab, "Report a vulnerability"), with the affected commit, steps to reproduce and the impact you expect.

Every authorization decision is made by the backends; this app only hides actions the user cannot take. It is a public OIDC client: neither the repository nor the build contains secrets.
