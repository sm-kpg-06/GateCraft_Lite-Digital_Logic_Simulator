# GateCraft (Lite) — Digital Logic Simulator

An interactive fixed-grid digital logic simulator built strictly in **Vanilla HTML5, CSS3, and ES6+ JavaScript** (no external graph or canvas libraries).

## Features

- **Fixed-Grid Workspace & Wiring (`index.html`, `styles.css`, `js/app.js`)**:
  - 1600×1000 workspace with a 20px snap grid rendered via SVG `<pattern>` and DOM gate nodes.
  - Components: **Toggle Input (`INPUT`)**, **LED Output (`LED`)**, **Clock Pulse (`CLOCK`)**, and **AND, OR, NOT, XOR, NAND, NOR** gates.
  - Click or drag-and-drop components from the palette, drag placed gates with live wire updates, use **Draw Wire (`W`)** (click output → input) or **drag-to-wire** with a live Bezier preview, and click any wire (or select a gate + press `Delete`/`Backspace`) to remove it.
  - Instant combinational/latch settling (`settleCombinational()`) on every edit plus real-time visual distinction between **HIGH (`1`)** (glowing emerald `#00f5a0`) and **LOW (`0`)** (muted slate `#475569`) across wires, pins, toggles, clocks, and LEDs.
- **Feedback-Safe Double-Buffered Tick Engine (`js/simulator.js`, `js/gates.js`)**:
  - Play, Pause (`Space`), Single-Step (`S`), Reset, and adjustable Tick Speed (`1–30 Hz`) with a live tick counter.
  - Simulates stateful feedback loops such as a **2-Gate NOR SR-Latch** and **Clocked Oscillator** without stack overflows.
  - Includes a live square-wave **Timing Diagram** (`<canvas>`) for `LED` and `CLOCK` signals.
- **Save, Load & Presets (`js/storage.js`, `js/presets.js`)**:
  - One-click presets: **Load SR-Latch**, **Load Half Adder**, and **Load Oscillator**.
  - Export and import circuits as `.json` files with schema validation and automatic ID counter synchronization.
  - Automatic persistence to `localStorage` (`gatecraft_lite_autosave_v1`).

## Demo Screen Recordings

https://github.com/user-attachments/assets/720b8713-e57c-41a8-b493-9ff551a23260

https://github.com/user-attachments/assets/2abbb434-1ca1-4787-8764-36e0d3d934e0

https://github.com/user-attachments/assets/2e3b6115-1885-428e-a156-14f31c2aba78

https://github.com/user-attachments/assets/f6b4a050-ba5d-4b0b-8a48-d64a29d4c186

https://github.com/user-attachments/assets/a7e43386-a0a6-4e1c-8d8c-f343d3c12e43

https://github.com/user-attachments/assets/e5a20895-d1d7-46c1-a0fc-dc0aa6f17062

## Running Locally

Open `index.html` directly in your browser, or serve the repository root over HTTP:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.

## Project Structure

```text
.
├── index.html          # IDE layout, toolbar, palette, SVG+DOM workspace, timing canvas
├── styles.css          # Dark-mode IDE theme & HIGH/LOW signal states
├── README.md           # Documentation & architecture Q&A
└── js/
    ├── gates.js        # Gate definitions, truth-table evaluation, grid snapping
    ├── simulator.js    # Double-buffered tick engine (Simulator class)
    ├── presets.js      # Built-in SR-Latch, Half Adder, and Oscillator presets
    ├── storage.js      # JSON schema validation, export/import, localStorage auto-save
    └── app.js          # DOM/SVG rendering, Pointer Events, wiring, timing diagram
```

## Circuit JSON Schema

```json
{
  "version": 1,
  "savedAt": "2026-12-20T03:00:00.000Z",
  "gates": [
    { "id": "g1", "type": "INPUT", "label": "S (Set)", "x": 80, "y": 300, "value": 1 },
    { "id": "g3", "type": "NOR", "label": "NOR 1", "x": 320, "y": 140, "value": 0 }
  ],
  "wires": [
    {
      "id": "w1",
      "fromGateId": "g1",
      "fromPinId": "g1:out:0",
      "toGateId": "g3",
      "toPinId": "g3:in:0"
    }
  ]
}
```

---

## Architecture Q&A

### Question 01
> *Open your `stepSimulation` function and walk me through two ticks of an SR-Latch using your actual variables. What would break in your code if you updated the wire values directly instead of using a second buffer?*

In `js/simulator.js`, `Simulator.stepSimulation(gates, wires, pinStates)` executes two distinct passes using `nextStates` (`new Map()`) as the second buffer:

```js
stepSimulation(gates, wires, pinStates) {
  const nextTick = this.tick + 1;
  const nextStates = new Map();

  // Pass 1: Read previous tick's buffer only; compute next output per gate
  for (const gate of gates.values()) {
    const inputs = gate.inputPinIds.map((pinId) => pinStates.get(pinId) ?? 0);
    const nextVal = evaluateGate(gate.type, inputs, gate, nextTick);
    nextStates.set(gate.id, nextVal);
  }

  // Pass 2: Commit nextStates into output pins, wires, and target input pins
  for (const [gateId, outputVal] of nextStates) {
    this.propagateFromGate(gateId, outputVal, gates, wires, pinStates);
  }

  this.tick = nextTick;
  ...
}
```

**Two-Tick Walkthrough of the 2-Gate NOR SR-Latch (`PRESETS.srLatch`):**
Assume initial state after reset with `R` (`g1.value = 0`) and `S` (`g2.value = 1`), where `g1:out:0` is `0`, `g2:out:0` is `1`, and `pinStates` has `0` on `g3` (`NOR 1`, Q) and `g4` (`NOR 2`, !Q) inputs:

- **Tick 1 (`nextTick = 1`)**:
  - **Pass 1 (Read `pinStates`)**:
    - `g1` (`INPUT`): `evaluateGate` returns `0` → `nextStates.set('g1', 0)`.
    - `g2` (`INPUT`): `evaluateGate` returns `1` → `nextStates.set('g2', 1)`.
    - `g3` (`NOR 1`): reads `g3:in:0` (`0`) and `g3:in:1` (`0`) → `evaluateGate('NOR', [0, 0])` returns `1` → `nextStates.set('g3', 1)`.
    - `g4` (`NOR 2`): reads `g4:in:0` (`0`) and `g4:in:1` (`1`, from `g2` toggle) → `evaluateGate('NOR', [0, 1])` returns `0` → `nextStates.set('g4', 0)`.
  - **Pass 2 (Commit via `propagateFromGate`)**:
    - `g3` writes `1` to `g3:out:0`, `w3`, `w5`, `g4:in:0`, and `g5:in:0`.
    - `g4` writes `0` to `g4:out:0`, `w2`, `w6`, `g3:in:1`, and `g6:in:0`.
- **Tick 2 (`nextTick = 2`)**:
  - **Pass 1 (Read `pinStates`)**:
    - `g3` (`NOR 1`) now reads `g3:in:0` (`0`, from `R`) and `g3:in:1` (`0`, from `!Q`) → `1`.
    - `g4` (`NOR 2`) now reads `g4:in:0` (`1`, from `Q`) and `g4:in:1` (`1`, from `S`) → `0`.
    - `g5` (`LED Q`) reads `g5:in:0` (`1`) → `1`; `g6` (`LED !Q`) reads `g6:in:0` (`0`) → `0`.
  - **Pass 2 (Commit)**: The latch settles stably at `Q = 1, !Q = 0`, and continues to hold `Q = 1` even after `S` is toggled back to `0`.

**What would break without `nextStates` (updating `pinStates` / `wires` directly inside Pass 1):**
Evaluation would become **order-dependent** on the insertion order of `gates` in the `Map`. When `g3` (`NOR 1`) runs before `g4` (`NOR 2`), writing `g3`'s new output directly into `g4:in:0` would cause `g4` to see `g3`'s *new* tick-`t` output while `g3` saw `g4`'s *old* tick-`(t-1)` output. In cross-coupled feedback loops (like an SR-Latch switching or a ring oscillator), this race condition produces wrong intermediate states, asymmetric glitches, or missed state transitions depending purely on which gate was placed first.

---

### Question 02
> *When I delete a gate that has 3 wires attached, show me everything you clean up in your state and on the screen. Also, after I import a saved JSON file and place a new gate, how do you stop its ID from clashing with the imported ones?*

**1. Cleaning up a gate with 3 attached wires (`deleteGate(gateId)` in `js/app.js`):**
1. **Attached Wires (State & SVG)**:
   - `deleteGate` scans `wires` (`Map`) for every wire where `wire.fromGateId === gateId || wire.toGateId === gateId` (finding all 3 attached wires) and calls `deleteWire(wireId, { skipSave: true })` for each:
     - Deletes the wire entry from `wires` (`wires.delete(wireId)`).
     - Resets the target input pin's signal to `0` (`pinStates.set(wire.toPinId, 0)`) so downstream gates don't stay stuck at `1`.
     - Removes the wire's `<g data-wire-id="...">` SVG element (containing both `.wire-path` and `.wire-hit`) from `#wires-group`.
2. **Pin States**:
   - Removes every input and output pin ID owned by the deleted gate from `pinStates` (`pinStates.delete(pid)`).
3. **Active Wiring / Selection / Timing History**:
   - If `wiringSource?.gateId === gateId`, calls `cancelWiring()` to hide `#preview-wire` and clear `wiringSource`.
   - Removes `gateId` from `gates` (`gates.delete(gateId)`) and `simulator.timingHistory.delete(gateId)`, and clears `selectedGateId` if it matched.
4. **Gate DOM & Visuals**:
   - Removes `<div class="gate-node" data-gate-id="...">` from `#gates-layer`.
   - Calls `updateVisualStates()`, `renderTimingDiagram()`, and `saveToLocalStorage(gates, wires)` so the screen and persisted state have zero dangling references.

**2. Preventing ID collisions after JSON import (`loadCircuitData` & `extractMaxNumericId`):**
In `js/app.js`, `loadCircuitData(data)` calls `extractMaxNumericId` from `js/storage.js` before instantiating the imported gates and wires:
```js
nextGateNum = Math.max(nextGateNum, extractMaxNumericId(data.gates, 'g') + 1);
nextWireNum = Math.max(nextWireNum, extractMaxNumericId(data.wires, 'w') + 1);
```
`extractMaxNumericId` scans all imported `g<number>` / `w<number>` IDs and returns the highest numeric suffix, advancing `nextGateNum` and `nextWireNum` past them. As an extra safeguard, `generateGateId()` and `generateWireId()` also loop `while (gates.has(id))` / `while (wires.has(id))` to guarantee uniqueness even if an imported JSON file uses custom non-numeric IDs.
