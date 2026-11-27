# Circuit Bench

Interactive 3D lessons for wiring household electrics, using white Legrand Mosaic geometry from the manufacturer CAD. The sidebar groups the screens (collapse it to icons with Ctrl/Cmd+B) and holds the account. Lessons:

- Connect a Schuko (Type F) outlet: Mosaic 077213; plug in a digital tester to check it
- Wire a light switch and its lamp: Mosaic Easy-Led 077011L and a ceiling terminal block; the switch lights a virtual lamp

A floating Steps card lists what to connect in each lesson.

**Build** holds your flats, each a free-form planner:

- Draw rooms on a 30 x 20 m grid (one cell is 0.5 m; rooms show their size), drag lamps, switches and outlets from the dock onto the plan, and drag cables between them. Every plan has a supply point that later becomes the main cupboard.
- In Select mode, drag to select; middle-drag to pan; scroll or pinch to zoom; double click to fit the plan again. The **?** button in the header lists these controls, and the dot beside it shows where the flat saves (green: account, orange: this browser).
- Click a device to wire its box from the back. Each cable brings three wires labelled by where it goes; switch and outlet boxes add lever connectors for joining neutrals and earths.
- Turn the power on to test: switches flip, lamps light and outlets read like a plug-in tester, all traced from the real wiring. A short or earth fault trips the power off.
- Signed out, there is one flat, **My flat**, saved in the browser's local storage. Sign in from the bottom of the sidebar with a username and passkey to save flats to your account; a new account's first flat is the one already in the browser.
- Signed in, keep as many flats as you like: **+** next to Build starts one, and each flat's **⋯** menu renames or deletes it. Deleting the open flat opens another, and deleting the last one starts a fresh one.

## Run

```sh
bun install
bunx convex dev   # first run picks the Convex project and writes .env.local
bun run dev
```

The backend lives in `convex/` (Convex with Convex Auth passkeys). Passkeys are tied to the site address, so the deployment's `SITE_URL` must list every address Vite serves from, comma separated: `bunx convex env set SITE_URL=http://localhost:5173,http://localhost:5174`.

- `bun run check` type checks
- `bun run build` builds to `dist/`
