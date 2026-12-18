# Security policy

Zero Mouse Clicks (zeromouseclicks.com) is a set of free construction apps that run in your browser. Models, drawings and spreadsheets you open are read on your own computer and are not uploaded, except where an app says so (for example a plan you choose to send to the team).

## Reporting a vulnerability

Please report security problems privately, not in a public issue:

- **GitHub:** open the [Security tab](https://github.com/zeromouseclicks/zero-mouse-clicks/security) of this repository and choose **Report a vulnerability** (private vulnerability reporting is on).
- **Email:** zeromouseclicks@agentmail.to

Include what you found, where (page or file), how to reproduce it and what an attacker could do with it. We will acknowledge your report within 7 days and tell you what we plan to do. Please give us a reasonable time to fix it before you make it public.

## Scope

In scope: the website and apps under zeromouseclicks.com, the code in this repository, and the Supabase functions it calls.

Out of scope: denial of service by flooding, social engineering, and problems in third-party services (GitHub, jsDelivr, Supabase, Hugging Face) that should be reported to them.

## What is already in place

- Every change reaches `main` through a pull request; force pushes and deleting `main` are blocked.
- Secret scanning with push protection, Dependabot alerts and security updates are on.
- Each page sends a Content Security Policy that limits where scripts, connections, fonts and frames may come from.
- Libraries loaded from jsDelivr are pinned to exact versions, and their entry files carry Subresource Integrity hashes, so the browser refuses them if the CDN ever serves different bytes.
- No keys or tokens are stored in this repository; server-side keys live in the hosting provider's environment variables.
