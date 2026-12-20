class Simulator {
  constructor() {
    this.tick = 0;
    this.running = false;
    this.hz = 8;
    this._timerId = null;
    this.historyLimit = 64;

    this.timingHistory = new Map();
    this.onTick = null;
  }

  stepSimulation(gates, wires, pinStates) {
    const nextTick = this.tick + 1;
    const nextStates = new Map();

    for (const gate of gates.values()) {
      const inputs = gate.inputPinIds.map((pinId) => pinStates.get(pinId) ?? 0);
      const nextVal = evaluateGate(gate.type, inputs, gate, nextTick);
      nextStates.set(gate.id, nextVal);
    }

    for (const [gateId, outputVal] of nextStates) {
      this.propagateFromGate(gateId, outputVal, gates, wires, pinStates);
    }

    this.tick = nextTick;
    this._recordTiming(gates);

    if (typeof this.onTick === 'function') {
      this.onTick(this.tick);
    }
  }

  settleCombinational(gates, wires, pinStates) {
    const maxPasses = Math.min(Math.max(2, gates.size + 1), 16);

    for (let pass = 0; pass < maxPasses; pass++) {
      const nextStates = new Map();
      let changed = false;

      for (const gate of gates.values()) {
        if (gate.type === 'CLOCK') {
          nextStates.set(gate.id, gate.outputValue ? 1 : 0);
          continue;
        }
        const inputs = gate.inputPinIds.map((pinId) => pinStates.get(pinId) ?? 0);
        const nextVal = evaluateGate(gate.type, inputs, gate, this.tick);
        if (nextVal !== gate.outputValue) {
          changed = true;
        }
        nextStates.set(gate.id, nextVal);
      }

      for (const [gateId, outputVal] of nextStates) {
        this.propagateFromGate(gateId, outputVal, gates, wires, pinStates);
      }

      if (!changed) break;
    }
  }

  propagateFromGate(gateId, outputVal, gates, wires, pinStates) {
    const gate = gates.get(gateId);
    if (!gate) return;

    gate.outputValue = outputVal;

    if (gate.outputPinIds.length === 0) return;

    const outPinId = gate.outputPinIds[0];
    pinStates.set(outPinId, outputVal);

    for (const wire of wires.values()) {
      if (wire.fromPinId === outPinId) {
        wire.value = outputVal;
        pinStates.set(wire.toPinId, outputVal);
      }
    }
  }

  resetSignals(gates, wires, pinStates) {
    this.tick = 0;
    this.timingHistory.clear();

    for (const wire of wires.values()) {
      wire.value = 0;
    }
    for (const pinId of pinStates.keys()) {
      pinStates.set(pinId, 0);
    }
    for (const gate of gates.values()) {
      if (gate.type === 'INPUT') {
        gate.outputValue = gate.value ? 1 : 0;
        if (gate.outputPinIds[0]) {
          pinStates.set(gate.outputPinIds[0], gate.outputValue);
        }
      } else {
        gate.outputValue = 0;
      }
    }

    for (const gate of gates.values()) {
      if (gate.type === 'INPUT') {
        this.propagateFromGate(gate.id, gate.outputValue, gates, wires, pinStates);
      }
    }

    if (typeof this.onTick === 'function') {
      this.onTick(this.tick);
    }
  }

  _recordTiming(gates) {
    const activeIds = new Set();
    for (const gate of gates.values()) {
      if (gate.type === 'LED' || gate.type === 'CLOCK') {
        activeIds.add(gate.id);
        let arr = this.timingHistory.get(gate.id);
        if (!arr) {
          arr = [];
          this.timingHistory.set(gate.id, arr);
        }
        arr.push(gate.outputValue ? 1 : 0);
        if (arr.length > this.historyLimit) {
          arr.shift();
        }
      }
    }
    for (const id of this.timingHistory.keys()) {
      if (!activeIds.has(id)) {
        this.timingHistory.delete(id);
      }
    }
  }

  start(stepFn) {
    if (this.running) return;
    this.running = true;
    const intervalMs = Math.max(33, Math.round(1000 / this.hz));
    this._timerId = setInterval(stepFn, intervalMs);
  }

  pause() {
    this.running = false;
    if (this._timerId !== null) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  setSpeed(hz, stepFn) {
    this.hz = Math.max(1, Math.min(30, Number(hz) || 8));
    if (this.running) {
      this.pause();
      this.start(stepFn);
    }
  }
}
