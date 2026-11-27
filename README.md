# Circuit Bench

Interactive 3D lessons for wiring household electrics, using white Legrand Mosaic geometry from the manufacturer CAD. Pick a lesson from the title:

- Connect a Schuko (Type F) outlet: Mosaic 077213; plug in a digital tester to check it
- Wire a light switch and its lamp: Mosaic Easy-Led 077011L and a ceiling terminal block; the switch lights a virtual lamp

A floating Steps card lists what to connect in each lesson.

**My flat** (last entry in the picker) is a free-form planner:

- Draw rooms on a 30 x 20 m grid (one cell is 0.5 m; rooms show their size), drag lamps, switches and outlets from the dock onto the plan, and drag cables between them. Every plan has a supply point that later becomes the main cupboard.
- In Select mode, drag empty space to pan; scroll or pinch to zoom; double click to fit the plan again.
- Click a device to wire its box from the back. Each cable brings three wires labelled by where it goes; switch and outlet boxes add lever connectors for joining neutrals and earths.
- Turn the power on to test: switches flip, lamps light and outlets read like a plug-in tester, all traced from the real wiring. A short or earth fault trips the power off.
- The plan saves in the browser's local storage.

## Run

```sh
bun install
bun run dev
```

- `bun run check` type checks
- `bun run build` builds to `dist/`
