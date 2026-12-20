const SVG_NS = 'http://www.w3.org/2000/svg';

const gates = new Map();
const wires = new Map();
const pinStates = new Map();
const simulator = new Simulator();

let nextGateNum = 1;
let nextWireNum = 1;
let selectedGateId = null;
let wireMode = false;
let wiringSource = null; 
let justCompletedWire = false;
let dragState = null;    

const viewportEl = document.getElementById('workspace-viewport');
const boardEl = document.getElementById('workspace-board');
const wiresGroupEl = document.getElementById('wires-group');
const previewWireEl = document.getElementById('preview-wire');
const gatesLayerEl = document.getElementById('gates-layer');
const timingCanvas = document.getElementById('timing-canvas');
const timingCtx = timingCanvas.getContext('2d');

const btnWireMode = document.getElementById('btn-wire-mode');
const btnPlayPause = document.getElementById('btn-play-pause');
const playPauseIcon = document.getElementById('play-pause-icon');
const playPauseLabel = document.getElementById('play-pause-label');
const btnStep = document.getElementById('btn-step');
const btnResetSim = document.getElementById('btn-reset-sim');
const speedSlider = document.getElementById('speed-slider');
const speedValueEl = document.getElementById('speed-value');
const tickCounterEl = document.getElementById('tick-counter');
const statusMessageEl = document.getElementById('status-message');

const btnPresetSR = document.getElementById('btn-preset-sr');
const btnPresetHA = document.getElementById('btn-preset-ha');
const btnPresetOsc = document.getElementById('btn-preset-osc');
const btnExport = document.getElementById('btn-export');
const btnImport = document.getElementById('btn-import');
const fileImportInput = document.getElementById('file-import-input');
const btnClear = document.getElementById('btn-clear');

function setStatus(msg) {
  statusMessageEl.textContent = msg;
}

function generateGateId() {
  let id = `g${nextGateNum++}`;
  while (gates.has(id)) {
    id = `g${nextGateNum++}`;
  }
  return id;
}

function generateWireId() {
  let id = `w${nextWireNum++}`;
  while (wires.has(id)) {
    id = `w${nextWireNum++}`;
  }
  return id;
}

function boardCoordsFromClient(clientX, clientY) {
  const rect = boardEl.getBoundingClientRect();
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}

function getPinPosition(gate, pinType, pinIndex) {
  const def = GATE_DEFS[gate.type];
  const nodeWidth = 112;
  const headerHeight = 25;
  const bodyHeight = Math.max(38, (Math.max(def.inputs.length, def.outputs.length) || 1) * 24 + 12);

  if (pinType === 'in') {
    const count = def.inputs.length;
    const yOffset = headerHeight + ((pinIndex + 1) / (count + 1)) * bodyHeight;
    return { x: gate.x, y: gate.y + yOffset };
  }
  const count = def.outputs.length;
  const yOffset = headerHeight + ((pinIndex + 1) / (count + 1)) * bodyHeight;
  return { x: gate.x + nodeWidth, y: gate.y + yOffset };
}

function getPinCoordsById(pinId) {
  const [gateId, dir, idxStr] = pinId.split(':');
  const gate = gates.get(gateId);
  if (!gate) return { x: 0, y: 0 };
  return getPinPosition(gate, dir, Number.parseInt(idxStr, 10) || 0);
}

function buildBezierPath(p1, p2) {
  const dx = Math.max(40, Math.abs(p2.x - p1.x) * 0.5);
  return `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
}

function createGate(type, x, y, options = {}) {
  const def = GATE_DEFS[type];
  if (!def) return null;

  const id = options.id || generateGateId();
  const snappedX = snapToGrid(x, BOARD_WIDTH - 120);
  const snappedY = snapToGrid(y, BOARD_HEIGHT - 90);

  const inputPinIds = def.inputs.map((_, i) => `${id}:in:${i}`);
  const outputPinIds = def.outputs.map((_, i) => `${id}:out:${i}`);

  const gate = {
    id,
    type,
    label: options.label || def.label,
    x: snappedX,
    y: snappedY,
    value: options.value ? 1 : 0,
    outputValue: type === 'INPUT' ? (options.value ? 1 : 0) : 0,
    period: options.period || (type === 'CLOCK' ? 2 : undefined),
    inputPinIds,
    outputPinIds,
  };

  gates.set(id, gate);
  for (const pid of inputPinIds) {
    pinStates.set(pid, 0);
  }
  for (const pid of outputPinIds) {
    pinStates.set(pid, gate.outputValue);
  }

  renderGateNode(gate);
  return gate;
}

function createWire(fromGateId, fromPinId, toGateId, toPinId, explicitId = null) {
  if (fromGateId === toGateId && fromPinId === toPinId) return null;
  if (!gates.has(fromGateId) || !gates.has(toGateId)) return null;

  for (const [existingId, w] of wires) {
    if (w.toPinId === toPinId) {
      deleteWire(existingId, { skipSave: true });
    }
  }

  const id = explicitId || generateWireId();
  const initialVal = pinStates.get(fromPinId) ?? 0;

  const wire = {
    id,
    fromGateId,
    fromPinId,
    toGateId,
    toPinId,
    value: initialVal,
  };

  wires.set(id, wire);
  pinStates.set(toPinId, initialVal);
  renderWireElement(wire);
  return wire;
}

function deleteWire(wireId, opts = {}) {
  const wire = wires.get(wireId);
  if (!wire) return;

  wires.delete(wireId);
  pinStates.set(wire.toPinId, 0);

  const wireEl = wiresGroupEl.querySelector(`[data-wire-id="${wireId}"]`);
  if (wireEl) wireEl.remove();

  if (!opts.skipSave) {
    simulator.settleCombinational(gates, wires, pinStates);
    updateVisualStates();
    saveToLocalStorage(gates, wires);
    setStatus(`Deleted wire ${wireId}`);
  }
}

function deleteGate(gateId) {
  const gate = gates.get(gateId);
  if (!gate) return;

  const attachedWireIds = [];
  for (const [wireId, wire] of wires) {
    if (wire.fromGateId === gateId || wire.toGateId === gateId) {
      attachedWireIds.push(wireId);
    }
  }
  for (const wireId of attachedWireIds) {
    deleteWire(wireId, { skipSave: true });
  }

  for (const pid of gate.inputPinIds) pinStates.delete(pid);
  for (const pid of gate.outputPinIds) pinStates.delete(pid);

  if (wiringSource && wiringSource.gateId === gateId) {
    cancelWiring();
  }

  gates.delete(gateId);
  simulator.timingHistory.delete(gateId);
  if (selectedGateId === gateId) selectedGateId = null;

  const nodeEl = gatesLayerEl.querySelector(`[data-gate-id="${gateId}"]`);
  if (nodeEl) nodeEl.remove();

  simulator.settleCombinational(gates, wires, pinStates);
  updateVisualStates();
  renderTimingDiagram();
  saveToLocalStorage(gates, wires);
  setStatus(`Deleted ${gate.label} (${gateId}) and ${attachedWireIds.length} attached wire(s)`);
}

function renderGateNode(gate) {
  const def = GATE_DEFS[gate.type];
  const node = document.createElement('div');
  node.className = 'gate-node';
  node.dataset.gateId = gate.id;
  node.dataset.type = gate.type;
  node.style.left = `${gate.x}px`;
  node.style.top = `${gate.y}px`;

  const bodyHeight = Math.max(38, (Math.max(def.inputs.length, def.outputs.length) || 1) * 24 + 12);

  const header = document.createElement('div');
  header.className = 'gate-header';

  const titleSpan = document.createElement('span');
  titleSpan.textContent = gate.label;

  const delBtn = document.createElement('button');
  delBtn.className = 'gate-delete-btn';
  delBtn.type = 'button';
  delBtn.title = 'Delete Gate';
  delBtn.textContent = '×';
  delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  delBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    deleteGate(gate.id);
  });

  header.appendChild(titleSpan);
  header.appendChild(delBtn);
  node.appendChild(header);

  const body = document.createElement('div');
  body.className = 'gate-body';
  body.style.minHeight = `${bodyHeight}px`;

  if (gate.type === 'INPUT') {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `toggle-switch ${gate.value ? 'high' : ''}`;
    toggleBtn.textContent = gate.value ? '1 (HIGH)' : '0 (LOW)';
    toggleBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      gate.value = gate.value ? 0 : 1;
      gate.outputValue = gate.value;
      simulator.propagateFromGate(gate.id, gate.value, gates, wires, pinStates);
      simulator.settleCombinational(gates, wires, pinStates);
      updateVisualStates();
      saveToLocalStorage(gates, wires);
      setStatus(`Toggled ${gate.label} → ${gate.value}`);
    });
    body.appendChild(toggleBtn);
  } else if (gate.type === 'LED') {
    const bulb = document.createElement('div');
    bulb.className = `led-bulb ${gate.outputValue ? 'high' : ''}`;
    body.appendChild(bulb);
  } else if (gate.type === 'CLOCK') {
    const pill = document.createElement('div');
    pill.className = `clock-pill ${gate.outputValue ? 'high' : ''}`;
    pill.textContent = gate.outputValue ? 'CLK 1' : 'CLK 0';
    body.appendChild(pill);
  } else {
    const sym = document.createElement('span');
    sym.className = 'gate-symbol';
    sym.textContent = def.symbol;
    body.appendChild(sym);
  }

  node.appendChild(body);

  const headerHeight = 25;
  def.inputs.forEach((pinName, idx) => {
    const pinId = gate.inputPinIds[idx];
    const yRel = headerHeight + ((idx + 1) / (def.inputs.length + 1)) * bodyHeight;

    const pinEl = document.createElement('div');
    pinEl.className = 'pin pin-in';
    pinEl.dataset.pinId = pinId;
    pinEl.dataset.dir = 'in';
    pinEl.style.left = '0px';
    pinEl.style.top = `${yRel}px`;
    pinEl.title = `Input ${pinName}`;

    pinEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    pinEl.addEventListener('pointerup', (e) => {
      if (wiringSource && wiringSource.dragged) {
        e.stopPropagation();
        justCompletedWire = true;
        handleInputPinClick(gate.id, pinId);
      }
    });
    pinEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (justCompletedWire) {
        justCompletedWire = false;
        return;
      }
      handleInputPinClick(gate.id, pinId);
    });

    const lbl = document.createElement('span');
    lbl.className = 'pin-label';
    lbl.style.left = '11px';
    lbl.style.top = `${yRel}px`;
    lbl.textContent = pinName;

    node.appendChild(pinEl);
    node.appendChild(lbl);
  });

  def.outputs.forEach((pinName, idx) => {
    const pinId = gate.outputPinIds[idx];
    const yRel = headerHeight + ((idx + 1) / (def.outputs.length + 1)) * bodyHeight;

    const pinEl = document.createElement('div');
    pinEl.className = 'pin pin-out';
    pinEl.dataset.pinId = pinId;
    pinEl.dataset.dir = 'out';
    pinEl.style.left = '112px';
    pinEl.style.top = `${yRel}px`;
    pinEl.title = `Output ${pinName} (click or drag to wire)`;

    pinEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      startWiring(gate.id, pinId, false);
    });
    pinEl.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    node.appendChild(pinEl);
  });

  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    selectGate(gate.id);
    const pt = boardCoordsFromClient(e.clientX, e.clientY);
    dragState = {
      gateId: gate.id,
      startX: pt.x,
      startY: pt.y,
      origX: gate.x,
      origY: gate.y,
    };
    node.setPointerCapture(e.pointerId);
  });

  node.addEventListener('pointermove', (e) => {
    if (!dragState || dragState.gateId !== gate.id) return;
    const pt = boardCoordsFromClient(e.clientX, e.clientY);
    const nextX = snapToGrid(dragState.origX + (pt.x - dragState.startX), BOARD_WIDTH - 120);
    const nextY = snapToGrid(dragState.origY + (pt.y - dragState.startY), BOARD_HEIGHT - 90);

    if (nextX !== gate.x || nextY !== gate.y) {
      gate.x = nextX;
      gate.y = nextY;
      node.style.left = `${gate.x}px`;
      node.style.top = `${gate.y}px`;
      updateWiresForGate(gate.id);
    }
  });

  node.addEventListener('pointerup', (e) => {
    if (!dragState || dragState.gateId !== gate.id) return;
    if (node.hasPointerCapture(e.pointerId)) {
      node.releasePointerCapture(e.pointerId);
    }
    dragState = null;
    saveToLocalStorage(gates, wires);
  });

  gatesLayerEl.appendChild(node);
}

function renderWireElement(wire) {
  const g = document.createElementNS(SVG_NS, 'g');
  g.dataset.wireId = wire.id;

  const visiblePath = document.createElementNS(SVG_NS, 'path');
  visiblePath.classList.add('wire-path');
  if (wire.value) visiblePath.classList.add('high');

  const hitPath = document.createElementNS(SVG_NS, 'path');
  hitPath.classList.add('wire-hit');
  hitPath.title = 'Click to delete wire';

  const d = buildBezierPath(getPinCoordsById(wire.fromPinId), getPinCoordsById(wire.toPinId));
  visiblePath.setAttribute('d', d);
  hitPath.setAttribute('d', d);

  const onDeleteClick = (e) => {
    e.stopPropagation();
    deleteWire(wire.id);
  };
  visiblePath.addEventListener('click', onDeleteClick);
  hitPath.addEventListener('click', onDeleteClick);

  g.appendChild(visiblePath);
  g.appendChild(hitPath);
  wiresGroupEl.appendChild(g);
}

function updateWiresForGate(gateId) {
  for (const wire of wires.values()) {
    if (wire.fromGateId === gateId || wire.toGateId === gateId) {
      const g = wiresGroupEl.querySelector(`[data-wire-id="${wire.id}"]`);
      if (!g) continue;
      const d = buildBezierPath(getPinCoordsById(wire.fromPinId), getPinCoordsById(wire.toPinId));
      for (const path of g.querySelectorAll('path')) {
        path.setAttribute('d', d);
      }
    }
  }
}

function selectGate(gateId) {
  selectedGateId = gateId;
  for (const el of gatesLayerEl.querySelectorAll('.gate-node')) {
    el.classList.toggle('selected', el.dataset.gateId === gateId);
  }
}

function setWireMode(enabled) {
  wireMode = Boolean(enabled);
  btnWireMode.classList.toggle('active-tool', wireMode);
  boardEl.classList.toggle('wire-mode', wireMode);
  if (!wireMode && wiringSource) {
    cancelWiring();
  }
  setStatus(
    wireMode
      ? 'Draw Wire mode active — click or drag from an output pin to an input pin'
      : 'Select / Move mode'
  );
}

btnWireMode.addEventListener('click', () => {
  setWireMode(!wireMode);
});

function startWiring(gateId, pinId, dragged = false) {
  if (wiringSource && wiringSource.pinId === pinId) {
    cancelWiring();
    return;
  }
  cancelWiring();
  wiringSource = { gateId, pinId, dragged };
  const pinEl = gatesLayerEl.querySelector(`[data-pin-id="${pinId}"]`);
  if (pinEl) pinEl.classList.add('wiring-source');
  previewWireEl.hidden = false;
  const start = getPinCoordsById(pinId);
  previewWireEl.setAttribute('d', buildBezierPath(start, start));
  setStatus('Drag or click an input pin to complete wire (Esc to cancel)');
}

function handleInputPinClick(gateId, pinId) {
  if (!wiringSource) {
    setStatus('Start wiring from an output pin (right side of a gate)');
    return;
  }
  const wire = createWire(wiringSource.gateId, wiringSource.pinId, gateId, pinId);
  cancelWiring();
  if (wire) {
    simulator.settleCombinational(gates, wires, pinStates);
    updateVisualStates();
    saveToLocalStorage(gates, wires);
    setStatus(`Connected ${wire.fromPinId} → ${wire.toPinId}`);
  }
}

function cancelWiring() {
  if (wiringSource) {
    const pinEl = gatesLayerEl.querySelector(`[data-pin-id="${wiringSource.pinId}"]`);
    if (pinEl) pinEl.classList.remove('wiring-source');
  }
  wiringSource = null;
  previewWireEl.hidden = true;
  previewWireEl.setAttribute('d', '');
}

boardEl.addEventListener('pointermove', (e) => {
  if (!wiringSource) return;
  wiringSource.dragged = true;
  const start = getPinCoordsById(wiringSource.pinId);
  const end = boardCoordsFromClient(e.clientX, e.clientY);
  previewWireEl.setAttribute('d', buildBezierPath(start, end));
});

boardEl.addEventListener('pointerup', (e) => {
  if (wiringSource && wiringSource.dragged && !e.target.closest?.('.pin-in')) {
    cancelWiring();
  }
});

boardEl.addEventListener('click', () => {
  if (wiringSource) cancelWiring();
  selectGate(null);
});

function updateVisualStates() {
  for (const wire of wires.values()) {
    const g = wiresGroupEl.querySelector(`[data-wire-id="${wire.id}"]`);
    if (!g) continue;
    const vis = g.querySelector('.wire-path');
    if (vis) vis.classList.toggle('high', Boolean(wire.value));
  }

  for (const [pinId, val] of pinStates) {
    const pinEl = gatesLayerEl.querySelector(`[data-pin-id="${pinId}"]`);
    if (pinEl) pinEl.classList.toggle('high', Boolean(val));
  }

  for (const gate of gates.values()) {
    const node = gatesLayerEl.querySelector(`[data-gate-id="${gate.id}"]`);
    if (!node) continue;

    if (gate.type === 'INPUT') {
      const btn = node.querySelector('.toggle-switch');
      if (btn) {
        btn.classList.toggle('high', Boolean(gate.value));
        btn.textContent = gate.value ? '1 (HIGH)' : '0 (LOW)';
      }
    } else if (gate.type === 'LED') {
      const bulb = node.querySelector('.led-bulb');
      if (bulb) bulb.classList.toggle('high', Boolean(gate.outputValue));
    } else if (gate.type === 'CLOCK') {
      const pill = node.querySelector('.clock-pill');
      if (pill) {
        pill.classList.toggle('high', Boolean(gate.outputValue));
        pill.textContent = gate.outputValue ? 'CLK 1' : 'CLK 0';
      }
    }
  }
}

function renderTimingDiagram() {
  const rect = timingCanvas.getBoundingClientRect();
  const width = Math.max(300, Math.floor(rect.width || 900));
  const height = 92;
  if (timingCanvas.width !== width) timingCanvas.width = width;
  if (timingCanvas.height !== height) timingCanvas.height = height;

  timingCtx.clearRect(0, 0, width, height);

  const channels = [];
  for (const gate of gates.values()) {
    if (gate.type === 'LED' || gate.type === 'CLOCK') {
      channels.push({
        id: gate.id,
        label: gate.label,
        samples: simulator.timingHistory.get(gate.id) || [],
      });
    }
  }

  if (channels.length === 0) {
    timingCtx.fillStyle = '#64748b';
    timingCtx.font = '11px ui-monospace, monospace';
    timingCtx.fillText('Add an LED or Clock component and step/play to view live waveforms.', 8, 50);
    return;
  }

  const maxRows = Math.min(channels.length, 4);
  const rowH = height / maxRows;
  const labelW = 68;
  const plotW = width - labelW - 10;

  for (let r = 0; r < maxRows; r++) {
    const ch = channels[r];
    const yBase = r * rowH;
    const yLow = yBase + rowH - 6;
    const yHigh = yBase + 6;

    timingCtx.fillStyle = '#94a3b8';
    timingCtx.font = '11px ui-monospace, monospace';
    timingCtx.fillText(ch.label.slice(0, 8), 4, yBase + rowH / 2 + 4);

    timingCtx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    timingCtx.beginPath();
    timingCtx.moveTo(labelW, yLow);
    timingCtx.lineTo(width - 6, yLow);
    timingCtx.stroke();

    const samples = ch.samples;
    if (samples.length === 0) continue;

    const stepX = plotW / simulator.historyLimit;
    timingCtx.strokeStyle = '#00f5a0';
    timingCtx.lineWidth = 2;
    timingCtx.beginPath();

    for (let i = 0; i < samples.length; i++) {
      const x = labelW + i * stepX;
      const y = samples[i] ? yHigh : yLow;
      if (i === 0) {
        timingCtx.moveTo(x, y);
      } else {
        const prevY = samples[i - 1] ? yHigh : yLow;
        if (prevY !== y) {
          timingCtx.lineTo(x, prevY);
        }
        timingCtx.lineTo(x, y);
      }
      timingCtx.lineTo(x + stepX, y);
    }
    timingCtx.stroke();
    timingCtx.lineWidth = 1;
  }
}

function runOneTick() {
  simulator.stepSimulation(gates, wires, pinStates);
  updateVisualStates();
  renderTimingDiagram();
}

simulator.onTick = (tick) => {
  tickCounterEl.textContent = String(tick);
};

function updatePlayPauseButton() {
  if (simulator.running) {
    btnPlayPause.classList.add('running');
    playPauseIcon.textContent = '⏸';
    playPauseLabel.textContent = 'Pause';
  } else {
    btnPlayPause.classList.remove('running');
    playPauseIcon.textContent = '▶';
    playPauseLabel.textContent = 'Play';
  }
}

btnPlayPause.addEventListener('click', () => {
  if (simulator.running) {
    simulator.pause();
    setStatus('Simulation paused');
  } else {
    simulator.start(runOneTick);
    setStatus(`Simulation running at ${simulator.hz} Hz`);
  }
  updatePlayPauseButton();
});

btnStep.addEventListener('click', () => {
  if (simulator.running) {
    simulator.pause();
    updatePlayPauseButton();
  }
  runOneTick();
  setStatus(`Stepped to tick ${simulator.tick}`);
});

btnResetSim.addEventListener('click', () => {
  simulator.pause();
  updatePlayPauseButton();
  simulator.resetSignals(gates, wires, pinStates);
  updateVisualStates();
  renderTimingDiagram();
  setStatus('Signals reset to 0');
});

speedSlider.addEventListener('input', () => {
  const hz = Number(speedSlider.value);
  speedValueEl.textContent = `${hz} Hz`;
  simulator.setSpeed(hz, runOneTick);
});

function clearBoard(opts = {}) {
  simulator.pause();
  updatePlayPauseButton();
  cancelWiring();
  gates.clear();
  wires.clear();
  pinStates.clear();
  simulator.tick = 0;
  simulator.timingHistory.clear();
  tickCounterEl.textContent = '0';
  selectedGateId = null;
  wiresGroupEl.innerHTML = '';
  gatesLayerEl.innerHTML = '';
  renderTimingDiagram();
  if (!opts.skipSave) {
    saveToLocalStorage(gates, wires);
  }
}

function loadCircuitData(data, statusLabel = 'Loaded circuit') {
  const check = validateCircuitSchema(data);
  if (!check.valid) {
    setStatus(`Import error: ${check.error}`);
    return false;
  }

  clearBoard({ skipSave: true });

  nextGateNum = Math.max(nextGateNum, extractMaxNumericId(data.gates, 'g') + 1);
  nextWireNum = Math.max(nextWireNum, extractMaxNumericId(data.wires, 'w') + 1);

  for (const g of data.gates) {
    createGate(g.type, g.x, g.y, {
      id: g.id,
      label: g.label,
      value: g.value,
      period: g.period,
    });
  }

  for (const w of data.wires) {
    createWire(w.fromGateId, w.fromPinId, w.toGateId, w.toPinId, w.id);
  }

  simulator.resetSignals(gates, wires, pinStates);
  simulator.settleCombinational(gates, wires, pinStates);
  updateVisualStates();
  renderTimingDiagram();
  saveToLocalStorage(gates, wires);
  setStatus(statusLabel);
  return true;
}

btnPresetSR.addEventListener('click', () => {
  loadCircuitData(PRESETS.srLatch, 'Loaded preset: 2-Gate NOR SR-Latch');
});

btnPresetHA.addEventListener('click', () => {
  loadCircuitData(PRESETS.halfAdder, 'Loaded preset: Half Adder');
});

btnPresetOsc.addEventListener('click', () => {
  loadCircuitData(PRESETS.oscillator, 'Loaded preset: Clocked Oscillator');
});

btnExport.addEventListener('click', () => {
  exportCircuitJSON(gates, wires);
  setStatus('Exported circuit to gatecraft-circuit.json');
});

btnImport.addEventListener('click', () => {
  fileImportInput.value = '';
  fileImportInput.click();
});

fileImportInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    loadCircuitData(parsed, `Imported ${file.name}`);
  } catch (err) {
    setStatus(`Failed to parse JSON: ${err.message}`);
  }
});

btnClear.addEventListener('click', () => {
  clearBoard();
  setStatus('Board cleared');
});

for (const item of document.querySelectorAll('.palette-item')) {
  const type = item.dataset.type;

  item.setAttribute('draggable', 'true');
  item.addEventListener('dragstart', (e) => {
    e.dataTransfer?.setData('text/plain', type);
  });

  item.addEventListener('click', () => {
    const offset = (gates.size % 6) * 20;
    const x = viewportEl.scrollLeft + 180 + offset;
    const y = viewportEl.scrollTop + 120 + offset;
    const gate = createGate(type, x, y);
    if (gate) {
      simulator.settleCombinational(gates, wires, pinStates);
      updateVisualStates();
      selectGate(gate.id);
      saveToLocalStorage(gates, wires);
      setStatus(`Placed ${gate.label} (${gate.id})`);
    }
  });
}

boardEl.addEventListener('dragover', (e) => {
  e.preventDefault();
});

boardEl.addEventListener('drop', (e) => {
  e.preventDefault();
  const type = e.dataTransfer?.getData('text/plain');
  if (!type || !GATE_DEFS[type]) return;
  const pt = boardCoordsFromClient(e.clientX, e.clientY);
  const gate = createGate(type, pt.x - 56, pt.y - 30);
  if (gate) {
    selectGate(gate.id);
    saveToLocalStorage(gates, wires);
    setStatus(`Placed ${gate.label} (${gate.id})`);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

  if (e.key === 'Escape') {
    if (wiringSource) {
      cancelWiring();
      setStatus('Wiring cancelled');
    } else if (wireMode) {
      setWireMode(false);
    }
  } else if (e.key.toLowerCase() === 'w') {
    e.preventDefault();
    setWireMode(!wireMode);
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedGateId) {
    e.preventDefault();
    deleteGate(selectedGateId);
  } else if (e.key === ' ') {
    e.preventDefault();
    btnPlayPause.click();
  } else if (e.key.toLowerCase() === 's') {
    e.preventDefault();
    btnStep.click();
  }
});

function init() {
  const saved = loadFromLocalStorage();
  if (saved && saved.gates.length > 0) {
    loadCircuitData(saved, 'Restored auto-saved circuit from localStorage');
  } else {
    renderTimingDiagram();
    setStatus('Ready — place components from the palette or load a preset');
  }
}

init();
