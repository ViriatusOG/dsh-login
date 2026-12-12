# dsh-login (English fork)

Sign-in and separate user accounts for the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) web UI.

This is a fork of [islibaodong/dsh-login](https://github.com/islibaodong/dsh-login) with the sign-in and setup pages in English, plus fork-only multi-user features: per-user workspace folders, an admin-settable workspace root, a per-admin "hide other users' workspaces" view switch, and self-service password change. Everything else is upstream's code. The package keeps its upstream name, `@islibaodong/dsh-login`, so it replaces the upstream copy in place.

| Sign-in page | Settings → Users |
|:---:|:---:|
| ![Sign-in page](images/login.png) | ![User management](images/users.png) |

| Sign-in & access (workspace root, view switches) | Self-service password change |
|:---:|:---:|
| ![Sign-in and access settings](images/users-access.png) | ![Change password card](images/account-password.png) |

## Why

The DSH web UI has no login: it assumes one person on localhost. Once it is reachable on a network, anyone who can open it can read every conversation, use your model keys and change settings. dsh-login puts a sign-in wall in front of it and gives each person their own account.

## What you get

- **Sign-in wall:** pages, assets, the API and WebSockets all need a valid session. Visitors without one land on `/login`.
- **Accounts:** the first visit creates the administrator. The admin adds everyone else under Settings → Users.
- **Separate conversations:** ordinary users see only their own sessions, subagents and workspace. Credentials, plugins, presets and host settings are admin only.
- **A folder per user, chosen by the admin:** each ordinary user gets their own folder inside a root the admin picks, and can't create workspaces or sessions outside it. See [User folders](#user-folders).
- **User management:** admins see last sign-in and online status, and can reset passwords, disable or remove users. Each change signs that user out at once.
- **A tidy admin sidebar:** each admin can hide the workspaces belonging to other users from their own workspace tree (Settings → Users → Hide other users' workspaces). It is a per-admin view preference: the sidebar then shows only the admin's own and unattributed workspaces, and the session lists feeding it narrow to the admin's own and unattributed sessions too — other users' sessions cannot reappear under "Ungrouped". Access through every other surface (direct paths, admin panels, API) is unchanged.
- **Self-service password change:** every signed-in user can rotate their own password from the account panel (Settings → Account). Changing it signs the user's other devices out at once; the device making the change stays signed in. Admins keep the reset-password route for other users.
- **Sessions survive restarts:** the cookie is HttpOnly, SameSite=Strict and lasts 7 days. Passwords are stored as scrypt hashes.

## Install

```bash
dsh plugin --profile web add github:ViriatusOG/dsh-login
```

Restart `dsh web` and open it. The first visit asks you to create the administrator account. Then sign in and add users under **Settings → Users → Create user**.

`dist/` is committed and there is no build script, so the install from git runs nothing. To pin a version, add `#<commit>` to the address.

Remove it with:

```bash
dsh plugin --profile web remove @islibaodong/dsh-login
```

Removing the plugin keeps the accounts (they live in DSH's credential store), so adding it again brings them back.

## User folders

As admin, open **Settings → Users** and find **Default user workspace** (bottom of the page, under **Sign-in & access**):

![Sign-in & access block: default user workspace, workspace root folder, remote access, sidebar visibility](images/users-access.png)

1. Leave the switch on. Each ordinary user then gets a workspace the first time they open the app, with a starter chat in it.
2. Under **Workspace root folder**, enter an absolute path on the server (for example `/srv/dsh/workspaces`) and press **Save**. The folder is created if it doesn't exist.

Each user's workspace is `<root folder>/<username>`. Users create folders for their chats inside it and never pick a location themselves:

- Requests from ordinary users that name a folder outside their own (creating a workspace, or starting a chat in another folder) are refused. Admins are not restricted.
- Changing the root folder applies on each user's next visit: they get a new workspace in the new folder. Workspaces in the old folder stay where they are.
- **Reset to default** goes back to `<DSH_HOME>/workspaces`, or to the `workspaceRoot` value in the plugin config if you set one.

This controls where workspaces are created and which ones users see. It is not an OS-level sandbox: a user's agent and terminal still run as the server's account (see below).

## Change your own password

Every signed-in user — admin included — can rotate their own password under **Settings → Account**:

![Account panel with the change-password card: current, new and confirmation fields](images/account-password.png)

Enter the current password plus the new one twice. The server verifies the current password before it swaps the hash, and on success every *other* device signed in as that user is logged out at once — the device making the change stays signed in, so you never get bounced to the login page mid-flow. Admins who need to change *someone else's* password still use **Settings → Users → Reset password**, which signs that user out everywhere.

## Good to know

- **Everyone runs on one machine account.** Accounts keep conversations apart, but every user's agent runs commands on the server as the user DSH runs as. Only give accounts to people you trust with that.
- **Use HTTPS on the internet.** Over plain HTTP the session cookie is sent in the clear. Put a reverse proxy with TLS (nginx, Caddy) in front for anything beyond a home LAN.
- **Tunnels and other hosts work.** A host you sign in through once (frp, a tunnel, a LAN address) is trusted from then on. The list is in Settings → Users → Allowed hosts.
- **Ordinary users can't pick host folders.** That's on purpose. Their workspace is created for them inside the admin's root folder.

## Where data lives

| What | Where |
|------|-------|
| Accounts (scrypt hashes) | DSH credentials, ref `DSH_LOGIN_PASSWORD_USERS` |
| Sign-in sessions | `<DSH_HOME>/.dsh-login/sessions.json` |
| Who owns which session | `<DSH_HOME>/.dsh-login/ownership.json` |
| Trusted hosts, settings (including the workspace root folder) | `<DSH_HOME>/.dsh-login/*.json` |
| User folders | `<root folder>/<username>`, default `<DSH_HOME>/workspaces/<username>` |

## Keeping up with upstream

Versions are upstream's plus `-en.N` (this one is `0.6.0-en.1`, tracking upstream **0.3.26** — the upstream line compatible with DSH 0.3.0; the earlier rc.5-pinned base was 0.3.18, and upstream 0.3.19–0.3.25 bridged it across the 0.2.3-alpha line). For a new upstream release:

1. Merge upstream into `master`.
2. If `src/login-page.ts` changed, re-apply the English text.
3. Rebuild with `node scripts/build-host.mjs` (only `esbuild` is needed) and commit `dist/`.
4. Bump the version.

How it works inside (routes, the API wall, the permission model, compatibility notes per DSH version) is documented in detail in [upstream's README](https://github.com/islibaodong/dsh-login#readme) and in [`docs/`](docs/).

## License

MIT, as upstream. See [LICENSE](LICENSE).
