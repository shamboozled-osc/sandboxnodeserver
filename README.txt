SANDBOX v2.0 — NODE.JS SERVER
==============================
Requires Node.js 18 or newer. No Python and no npm packages required.

1. Extract all files to one folder.
2. Open Command Prompt in that folder.
3. Run: node SandBox_server.js
4. Open http://localhost:8765
5. Open Multiplayer, connect (ws://localhost:8765/ws), and choose Play online.
6. Open another browser window and use the same room code to test.

The server serves the included HTML and synchronises avatars, colours, animations
and positions. Physics props remain local to each player. There are no accounts
or chats; room codes are not passwords and the server is a prototype.

Optional hosting: the included package.json provides npm start; the server
reads PORT from the host environment, binds to 0.0.0.0 and serves /health.
The web app derives the WebSocket address from the hosted page. No public
server is deployed by this package. Add authentication and further hardening
before opening a server to the public.
