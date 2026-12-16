# Circuit Bench

Circuit Bench opens on a floor plan. Use the sidebar to switch places or start an independent practice lesson. Collapse it with Ctrl/Cmd+B.

## Plan

- **Places** holds multiple properties, even when signed out. The floor menu adds, renames and removes independent plans with their own boards. Old single-floor plans open as Ground floor.
- **Room** draws a rectangle on a 30 × 20 m grid. Cells measure 0.5 m. Select a room to drag its corner or rename it in Explorer.
- **Select** moves devices, opens wiring views on tap and box-selects groups. Pan with the hand tool or middle button, zoom with the wheel or pinch, and double-click empty space to fit.
- Place junction boxes, sockets, switches and lamps by tapping or dragging from the toolbar. **Board** opens the supply point. Pick a one- or three-phase board to start wiring it.
- **Cable** draws a three-core route. Drag between devices or tap the start, waypoints and destination. Select the cable to move waypoints or reroute it while retaining both ends.
- **Connect** previews routes from a board or junction to unused lighting devices or sockets in a room. Add the dashed paths together or cancel. Each junction has three cable entries. Wiring the individual terminals is a separate step.
- **Explorer** groups devices by room. Select a circuit to trace its drawn cables. Each trace stops at the board and does not check terminal continuity.
- **Materials** counts devices and configured boards and totals horizontal cable runs across all floors. Vertical drops, slack and board wiring are excluded.
- **Simulate** lets you toggle switches and inspect the modeled loads and protection. Before a board is configured, the supply feeds its attached cables directly. This simplified simulation cannot verify an installation or code compliance.

## Saving

The header shows save status and offers retry on failure. Undo and redo cover the last 50 edits while a place stays open, including wiring, resets, floor changes and bulk routing. Deleting a place permanently removes it.

Signed out, changes stay in this browser. New accounts start with copies of this browser’s places. Signing into an existing account opens that account’s places. Signing out restores the browser copies.

## Lessons

The 3D lessons cover the Schuko outlet, light switch, lamp block, lever connector, junction box and distribution board. The outlet and switch use Legrand Mosaic CAD geometry. Practice plans cover routing, connecting a room, tracing a circuit and comparing material estimates. Exercises never change saved places.

## Run

```sh
bun install
bunx convex dev   # first run picks the Convex project and writes .env.local
bun run dev
```

The backend lives in `convex/` (Convex with Convex Auth passkeys). Passkeys are tied to the site address, so the deployment's `SITE_URL` must list every address Vite serves from, comma separated: `bunx convex env set SITE_URL=http://localhost:5173,http://localhost:5174`.

- `bun run check` type checks
- `bun test` checks route quantities and multi-floor wiring persistence
- `bun run build` builds to `dist/`
