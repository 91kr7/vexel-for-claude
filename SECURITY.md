# Security Policy

Vexel for Claude reads your Claude Code files, hosts terminals, uses your Claude login token (for the plan usage view), and can open a port for remote access if you turn it on, so security reports are taken seriously.

## Threat model: this is a local client

Vexel for Claude is a **local, single-user client**. It is meant to run on your own machine, for you alone, and it trusts everything that already runs there as you. Remote access is the one optional way in from outside. It is off by default and has its own rules, below.

- The local backend listens on `127.0.0.1` only, so other machines on the network cannot reach its port. It also rejects requests whose `Host` or `Origin` is not local, which blocks other websites (including DNS rebinding).
- **It does not authenticate local callers.** Any process, and any other user account, on the same machine can connect to the backend port. A request without an `Origin` header (a script, `curl`) is accepted. Such a caller can start a Claude Code session in any folder and type into its terminal, so it can do whatever Claude Code can do as your user. It can also change the remote access settings.
- Because of this, **do not run Vexel on a shared or multi-user machine**, and do not expose the local port with a tunnel, a port forward or a container port mapping. To use Vexel from another device, use remote access, which asks for a login.
- Local callers are therefore **out of scope** for vulnerability reports. Reports about a website, or a machine on the network, reaching the backend are in scope (see below).

Local authentication, for example a random token for each launch, is a possible future improvement.

## Remote access

Remote access is **off by default**. While it is off, Vexel is reachable from your machine only. When you turn it on in *Settings → Remote access*, Vexel opens a second port on all the network interfaces of the machine.

**What it protects**

- That port accepts only HTTPS, with TLS 1.2 or later.
- Before the login, it gives only the login page, and the name and icons that a phone needs to install Vexel. Everything else needs a login.
- The password has at least 12 characters. Vexel saves only a salted hash of it (scrypt).
- After 5 failed logins in 15 minutes, a network address cannot log in for 15 minutes.
- A login ends after 24 hours. A change of the username or the password, or turning remote access off, ends every login at once and closes its connections.
- A login, a change and a live connection are refused when they come from a page of another site.
- The remote access settings can be read and changed only from the machine itself, never from a remote device.

**What you must know**

- **After the login, a remote device can use your sessions as you do on the PC.** So it can run commands as your user. Choose a long password that you use nowhere else, and turn remote access off when you do not need it.
- There is one username and one password, and no second factor.
- Vexel creates its own certificate authority, and you trust it on your phone. Its private key stays on the PC, in the `remote-access` folder of Vexel's data, readable by your user only. Whoever gets that key can create certificates that your phone trusts, also for other sites. If the PC is compromised, remove the certificate from your phone.

## Supported versions

Only the latest release and the `main` branch receive fixes.

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Use GitHub's private reporting: go to the **Security** tab of this repository and click **Report a vulnerability**. Include what you found, how to reproduce it and what it lets an attacker do.

You can expect a first reply within a few days. Fixes are released as soon as they are ready, and you will be credited unless you prefer otherwise.

## What is in scope

- Anything that lets a website or another machine reach the local backend (it must only accept local `Host` and `Origin`).
- Anything that gives a remote device access without a valid login, keeps a login alive after its end, gets around the block on failed logins, or lets a remote device read or change the remote access settings.
- Leaking the remote access password, its hash or the private key of the certificate.
- Leaking the Claude OAuth token, or any file content, outside the local machine, other than what "Known and documented behaviour" describes.
- Command injection through folder names, dropped file paths or session names.

## Known and documented behaviour

These are intended, and described in the README:

- The app reads `~/.claude`: the transcripts and `.credentials.json`. On macOS it reads the login from the Keychain.
- It sends the login token to `https://api.anthropic.com/api/oauth/usage`, to show the plan limits.
- It asks `https://api.github.com` for newer releases, with no token and no data about you.
- With the notifications on your phone turned on (off by default), the desktop app sends to the ntfy topic you choose the project folder name, the session name and what Claude asks, for example the command to approve. On a public server, anyone who knows the topic name can read these messages.
- With remote access turned on, a logged-in device sees the sessions, their terminals and their git changes.
