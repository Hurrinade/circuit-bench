# Circuit Bench

Circuit Bench opens a place in Build mode. Plan switches to the device and cable planner for the same floors. Use the sidebar to switch places or start an independent practice lesson. Collapse it with Ctrl/Cmd+B.

## Build

- **Wall** draws connected walls. Tap the start and each corner. Tap the last corner again, tap the first one to close the loop, or press Esc to finish. Choose exterior (25 cm) or interior (12 cm) thickness. Height defaults to 2.6 m.
- For an exact centre-line length, aim the pointer, type metres (for example `4.2` or `4,2`) and press Enter. On touch, enter the length and tap in the desired direction. With no direction, **Place** builds to the right in plan view.
- The grid switches between 1 m, 25 cm and 5 cm as you zoom. Points snap to wall ends and centre lines, aligned coordinates and 45° increments. Dashed guides show alignments in 2D.
- **Select** a wall to edit its length, thickness, height and angle (clockwise from right in 2D). Pick the start (hollow dot), centre or end to keep fixed and press **Apply**. **Delete wall** removes the selected segment.
- In **2D**, drag a selected wall or its centre handle to move it without changing its length or angle. Drag an endpoint to move that corner. Joined walls follow. Release to save as one undo step, or press Esc to cancel. Choose **Split wall** and tap the cut position to create two editable segments.
- A wall ending on another splits it at the T. At a crossing both walls split. Each segment retains its height and thickness. Edits that collapse a wall or run directly over another are rejected. Older intersections become shared corners when opened in Build and save with the next wall edit.
- **2D** and **3D** show the same scene. In 2D, drag empty space to pan. In 3D, drag to orbit and right-drag to pan. Scroll or pinch to zoom in both.
- Close a wall loop to create a floor in 2D and 3D. **Areas** toggles the plan labels. Tap a floor with **Select** to inspect its area and inside perimeter. Areas exclude the wall footprints. The total uses unrounded values, so it can differ slightly from the sum of the displayed areas.
- Amber rings mark open ends in 2D. Nearby gaps up to 30 cm show the distance between centre lines. Snap the end onto the other wall to join it. An open partition can be intentional.
- **Cutaway** lowers the exterior walls facing the 3D camera to at most 30 cm as you orbit. The selected wall stays full height.
- Walls save with each floor and share undo and redo with the planner. Build derives the floors and room numbers from the current walls. The older Plan editor still uses its own rooms, devices and cables.

### Room scans

- In **Build → Scan**, choose **Open file** for a RoomPlan JSON file. Signed-out imports stay in this browser.
- To sync from [Room Scanner](ios/README.md), sign in and choose **Connect iPhone**. Scan the code with Camera and confirm the destination in Room Scanner. This uploads existing and future scans to your account. **Disconnect iPhone** stops new uploads and keeps saved scans.
- Pick a scan to preview in 2D or 3D. Set all walls to 25 cm (blue) or 12 cm (white), or tap individual scanned walls to toggle. Check dimensions and missing doors or windows. RoomPlan measures inside surfaces and does not provide thickness.
- **Add to floor** adds editable walls and openings beside existing walls in one undo step. Separate scans do not automatically share walls. Close the preview to discard it.
- Pairing uses the HTTPS `VITE_CONVEX_SITE_URL` for the same deployment as `VITE_CONVEX_URL`. Keep the pairing code private.

### Doors and windows

- In **2D**, choose **Door** or **Window** and tap a wall. Select an opening and drag it along the wall. The three numbers on the plan give the distance from the wall start, opening width and distance to the end, in centimetres.
- The inspector edits width, height and distance to the first jamb, measured from the wall’s start. Set a window’s sill height from the floor. For a door, choose the hinge side and **Flip swing** to change which side it opens onto. Press **Apply** to save those changes.
- Select a wall or opening and choose **Wall elevation** to see it straight on, with the wall start on the left. Add a door or window, or tap an existing one. Drag horizontally to reposition it and vertically to change a window’s sill. **Place** or **Apply** saves one undo step. Back discards pending edits.
- In **3D**, inspect the framed openings, glass and open door leaves. Room measurements still use the continuous wall footprint, keeping rooms separate across doorways.
- An opening belongs to one wall segment. Openings cannot share a horizontal span. Splitting a wall keeps each opening on its segment. Cuts through openings and edits that leave insufficient space are rejected. Deleting a wall also removes its openings, and undo restores them together.

### Wall devices

- Choose **Socket**, **Switch** or **Junction** in 2D. Tap the wall on the room side you want. **Keep placing** repeats that tool at the last applied height. The simulator starts sockets at 30 cm, switches at 110 cm and junction boxes at 220 cm.
- Select a device to edit its label, wall face, distance from the wall start and height above the floor. Measurements refer to the centre of the plate. Labels are unique per floor and start at O1, S1 and J1.
- Select a wall and open **Wall elevation → Devices**, or open **Wall elevation** from a device. Choose the face and tap or drag to position. The opposite face mirrors the drawing. The start of the wall stays the same physical endpoint. Pointer placement snaps to nearby device alignments and opening centres. Typed distances stay exact.
- In **3D**, select a label or zoom in to inspect the plate. Wall edits carry devices with their wall. The editor rejects collisions with openings, junctions and other plates on the same face.
- Devices in Build can be wired through wall channels. The separate Plan editor still owns its own devices, board and powered simulation.

### Drilling and channels

- Select a wall or a placed device and open **Cuts**. Choose the wall face. Both **2D** and **3D** use the same cuts. The work view hides the plates to expose the wall underneath.
- **Drill** targets a device centre. Set diameter and depth in millimetres. In 2D tap **Drill recess**. In 3D hold **Hold to drill** until complete. Releasing early cancels the cut. Tap a drilled device to inspect the recess.
- **Channel** starts at a device. Tap bends to set horizontal and vertical legs, then tap another device on that face. The last connection goes horizontally first when it needs a bend. **Undo point** steps back through the draft. Set width and depth and tap **Cut channel**.
- For hands-on cutting, switch the marked route to **3D**, or mark it with **Chaser** there. Drag from the tool along each guide to finish. You can lift and resume at the tool. Leaving the work view discards unfinished work.
- **Select** a channel or recess to inspect or remove it. Completed cuts save with the floor and support undo and redo. Recesses belong to their devices. Remove connected channels before moving or deleting a device. Channels stay on one face of one wall segment. Wall splits that would separate endpoints or cross a channel are blocked.
- Dimensions are simulator presets. Remove installed cables before deleting their wall or channel.

### Cable installation and continuity

- Select a wall or device with a channel and open **Cable**, or switch to **Cable** from **Cuts**. Tap the channel or choose a route by its two labels. The route direction follows the original cut.
- Choose a three-core cable (1.5 or 2.5 mm²) and set each tail in cm. The installed length is the channel centre line, including bends, plus both tails. The simulator allows one cable per channel and up to three cables at a device. The jacket must fit the channel.
- In **2D**, tap **Install**. In **3D**, drag the blue tip along the groove. Lift and resume at a bend, or use **Release cable** to restart. Tap **Cut from reel** at the destination to save. Unfinished pulls are temporary.
- Open either end. **Strip jacket** exposes that end’s three conductors. In **Wire**, drag a conductor to an entry or choose an entry from its menu, then close the screw or lever. Shared clamps act on all seated wires. Use the device labels to switch ends.
- **Check continuity** shows the two terminal names per core. An open path has at least one loose or unlocked end. **Joins** flags a connection to another core through shared terminals. This passive check does not verify terminal assignments or simulate power.
- To remove an installed cable, unlock and disconnect its wires at both ends, then use **Prepare → Remove cable**. Undo and redo include installation, stripping, wiring and removal. Build cables are separate from Plan’s materials and circuits.

### Floor wiring and power

- Choose **Select** after drawing walls. Use **Board** to place DB1 on a wall and pick a one- or three-phase supply. **Lamp** places a ceiling light inside a closed room. Each Build floor has its own board and wiring.
- In **Route**, choose a device, tap the inside corners in order and choose a destination. Wall runs change height at the last corner, or at the start on a straight run. **Ceiling** routes rise and drop at the endpoints. Lamps use the ceiling automatically. Tap intermediate points to go around partitions.
- Review the sections and total, then **Cut channel**. Floor routes use 25 × 20 mm grooves and a 2.6 m ceiling. Choose cable size and tails, hold to pull, then **Cut from reel**. Open each end to strip and wire it. The board only shows stripped incoming ends.
- The floor **Cable** menu includes installed wall cables. The wall and floor tools share box terminals and clamps. Remove connected runs before moving DB1 or deleting a fixture.
- Turn **Power** on to test in 3D. Tap switches, check sockets and open DB1 to operate its modules. Editing is locked until Power is off. A tripped module stays off until reset. **Trace** highlights the output path and lists the connections. Switch Power off to open a traced cable end directly.
- Power, trips and switch positions are temporary. Board hardware, routes, cables and wiring save with the floor. This is a simplified simulation for practice.

### Multimeter

- Open **Build → Test → Meter**. Tap a device in the room or choose it from **Device**. At DB1, choose a module or the N / PE bars.
- Drag a probe onto a contact or tap its terminal button. The first placement selects the other probe. Pin either probe to hold it in place, then use **Room** to reach another device. **Lift probes** clears both.
- **Switches** operates room switches and board modules while the probes stay in place. The meter follows the current wiring, including loose connections and trips.
- With **Power on**, the simulator displays nominal AC voltage (0, 230 or 400 V). **Floating** means the model cannot determine the voltage difference. It does not calculate voltage drop or induced voltages.
- With **Power off**, continuity checks for a direct conducting path through wiring and closed contacts. **Closed** triggers a short tone unless muted. **OL** means open. The model excludes paths through loads and does not measure resistance.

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
