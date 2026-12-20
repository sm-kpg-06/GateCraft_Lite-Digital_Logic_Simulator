const STORAGE_KEY = 'gatecraft_lite_autosave_v1';

function serializeCircuit(gates, wires) {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    gates: Array.from(gates.values()).map((g) => ({
      id: g.id,
      type: g.type,
      label: g.label || GATE_DEFS[g.type]?.label || g.type,
      x: g.x,
      y: g.y,
      value: g.value ? 1 : 0,
      ...(g.period ? { period: g.period } : {}),
    })),
    wires: Array.from(wires.values()).map((w) => ({
      id: w.id,
      fromGateId: w.fromGateId,
      fromPinId: w.fromPinId,
      toGateId: w.toGateId,
      toPinId: w.toPinId,
    })),
  };
}

function validateCircuitSchema(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Root JSON value must be an object.' };
  }
  if (!Array.isArray(data.gates) || !Array.isArray(data.wires)) {
    return { valid: false, error: 'Circuit JSON must contain "gates" and "wires" arrays.' };
  }

  const gateIds = new Set();
  for (const g of data.gates) {
    if (!g || typeof g.id !== 'string' || !GATE_DEFS[g.type]) {
      return { valid: false, error: `Invalid gate entry: ${JSON.stringify(g)}` };
    }
    if (typeof g.x !== 'number' || typeof g.y !== 'number') {
      return { valid: false, error: `Gate "${g.id}" has invalid coordinates.` };
    }
    gateIds.add(g.id);
  }

  for (const w of data.wires) {
    if (
      !w ||
      typeof w.id !== 'string' ||
      typeof w.fromGateId !== 'string' ||
      typeof w.fromPinId !== 'string' ||
      typeof w.toGateId !== 'string' ||
      typeof w.toPinId !== 'string'
    ) {
      return { valid: false, error: `Invalid wire entry: ${JSON.stringify(w)}` };
    }
    if (!gateIds.has(w.fromGateId) || !gateIds.has(w.toGateId)) {
      return { valid: false, error: `Wire "${w.id}" references missing gate.` };
    }
  }

  return { valid: true, data };
}

function extractMaxNumericId(items, prefix) {
  let max = 0;
  const regex = new RegExp(`^${prefix}(\\d+)$`);
  for (const item of items) {
    const match = typeof item.id === 'string' ? item.id.match(regex) : null;
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (num > max) max = num;
    }
  }
  return max;
}

function saveToLocalStorage(gates, wires) {
  try {
    const payload = serializeCircuit(gates, wires);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {

  }
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const check = validateCircuitSchema(parsed);
    return check.valid ? check.data : null;
  } catch {
    return null;
  }
}

function exportCircuitJSON(gates, wires, filename = 'gatecraft-circuit.json') {
  const payload = serializeCircuit(gates, wires);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
