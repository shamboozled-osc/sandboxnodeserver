SandBox 3.0 — Railway deployment
================================
1. Extract this ZIP.
2. In your existing sandboxnodeserver GitHub repository, upload SandBox_v3.0.html,
   SandBox_server.js and package.json to the root. Replace the old JS and package.json.
   You may remove the old HTML after the new version is committed.
3. Railway should redeploy the existing service after the commit. Keep its existing domain.
4. Visit https://sandboxnodeserver-production.up.railway.app/ and connect in Multiplayer.
5. Share a randomly generated room code only with people you know.
   Players can add each other from Friends, accept requests and use the free online shop.
   During gameplay press T or open Menu for preset room chat. Chat can be muted.
   NodeBot is a local scripted NPC (not a conversational AI).
   
Profiles: randomly generated guest IDs, no email/password. Returning browsers use a local
random secret, scoped to the server. Do NOT publish or share that secret or profiles.json.
Without a persistent data directory, cosmetics and friends reset when the server restarts.
For durable profiles, configure a private persistent Railway volume (if available on your
account) and set SANDBOX_DATA_DIR to its mount path. Do not commit the data directory.
Only profile ID, cosmetics, and mutual friend IDs are saved. Requests are temporary.
The service is an early prototype intended for small groups, not a production social platform.
No free-text chat, public chat directory, real money or private messages.
Physics objects and NodeBot are simulated locally. Avatar movement is relayed online.
The HTML uses Three.js and Cannon-es from a CDN, so an internet connection is required.
