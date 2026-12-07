# Kinleaf


**A local-first organizer for cycles, pregnancy, and early parenthood.**


[Open the live Local Edition](https://kinleaf-local.vercel.app/) · [Browse the recovered web files](local-web/)


## What is included


The **Local Edition** supports cycle and milestone tracking, journal entries, tasks, appointments, photos and documents, and local export/import. This repository preserves the existing public static deployment snapshot while a signed-in, invitation-based edition is being prepared. It is not the original full TypeScript repository or a source release of the collaborative Invite Edition.


## Run locally


1. Clone this repository or download and extract GitHub’s source ZIP.
2. In the repository root, run:


~~~sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory local-web
~~~


On Windows, use `py -m http.server 8080 --bind 127.0.0.1 --directory local-web`. Open http://127.0.0.1:8080/. Stop the server with Ctrl+C. Do not open the raw HTML with a file URL for this exact snapshot; its ES modules and offline cache expect localhost or HTTPS.


## File tree


~~~text
README.md                This guide
LICENSE                  Existing repository license notice
local-web/
  README.md              Snapshot summary
  index.html             App entry point
  app.js                 Browser application
  model.js               Local data and domain logic
  style.css              Interface styles
  illustration.svg       Bundled artwork
  sw.js                  Offline service worker
  vercel.json            Recovered static deployment configuration
~~~


## Privacy, limits, and support


- Local entries live in the browser profile at the app’s address. Clearing site data can remove them. Export a backup, keep it private, and test import on synthetic data.
- The hosted website was not moved. Invite services, server code, production configuration secrets, and real user records are not in this public repository.
- Kinleaf is an organizer, not a diagnostic tool or a substitute for professional care. Use fictional data when demonstrating or reporting an issue.
- Report reproducible problems in [Issues](https://github.com/Nuts-N-Bytes/Kinleaf-App/issues) without health or identifying information.

