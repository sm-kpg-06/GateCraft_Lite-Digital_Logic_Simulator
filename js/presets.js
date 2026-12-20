const PRESETS = {
  srLatch: {
    version: 1,
    name: '2-Gate NOR SR-Latch',
    gates: [
      { id: 'g1', type: 'INPUT', label: 'R (Reset)', x: 80, y: 120, value: 0 },
      { id: 'g2', type: 'INPUT', label: 'S (Set)', x: 80, y: 300, value: 1 },
      { id: 'g3', type: 'NOR', label: 'NOR 1', x: 320, y: 140, value: 0 },
      { id: 'g4', type: 'NOR', label: 'NOR 2', x: 320, y: 280, value: 0 },
      { id: 'g5', type: 'LED', label: 'Q', x: 560, y: 140, value: 0 },
      { id: 'g6', type: 'LED', label: '!Q', x: 560, y: 280, value: 0 },
    ],
    wires: [
      { id: 'w1', fromGateId: 'g1', fromPinId: 'g1:out:0', toGateId: 'g3', toPinId: 'g3:in:0' },
      { id: 'w2', fromGateId: 'g4', fromPinId: 'g4:out:0', toGateId: 'g3', toPinId: 'g3:in:1' },
      { id: 'w3', fromGateId: 'g3', fromPinId: 'g3:out:0', toGateId: 'g4', toPinId: 'g4:in:0' },
      { id: 'w4', fromGateId: 'g2', fromPinId: 'g2:out:0', toGateId: 'g4', toPinId: 'g4:in:1' },
      { id: 'w5', fromGateId: 'g3', fromPinId: 'g3:out:0', toGateId: 'g5', toPinId: 'g5:in:0' },
      { id: 'w6', fromGateId: 'g4', fromPinId: 'g4:out:0', toGateId: 'g6', toPinId: 'g6:in:0' },
    ],
  },

  halfAdder: {
    version: 1,
    name: 'Half Adder',
    gates: [
      { id: 'g1', type: 'INPUT', label: 'A', x: 80, y: 120, value: 0 },
      { id: 'g2', type: 'INPUT', label: 'B', x: 80, y: 280, value: 0 },
      { id: 'g3', type: 'XOR', label: 'XOR', x: 320, y: 120, value: 0 },
      { id: 'g4', type: 'AND', label: 'AND', x: 320, y: 280, value: 0 },
      { id: 'g5', type: 'LED', label: 'SUM', x: 560, y: 120, value: 0 },
      { id: 'g6', type: 'LED', label: 'CARRY', x: 560, y: 280, value: 0 },
    ],
    wires: [
      { id: 'w1', fromGateId: 'g1', fromPinId: 'g1:out:0', toGateId: 'g3', toPinId: 'g3:in:0' },
      { id: 'w2', fromGateId: 'g2', fromPinId: 'g2:out:0', toGateId: 'g3', toPinId: 'g3:in:1' },
      { id: 'w3', fromGateId: 'g1', fromPinId: 'g1:out:0', toGateId: 'g4', toPinId: 'g4:in:0' },
      { id: 'w4', fromGateId: 'g2', fromPinId: 'g2:out:0', toGateId: 'g4', toPinId: 'g4:in:1' },
      { id: 'w5', fromGateId: 'g3', fromPinId: 'g3:out:0', toGateId: 'g5', toPinId: 'g5:in:0' },
      { id: 'w6', fromGateId: 'g4', fromPinId: 'g4:out:0', toGateId: 'g6', toPinId: 'g6:in:0' },
    ],
  },

  oscillator: {
    version: 1,
    name: 'Clocked Oscillator',
    gates: [
      { id: 'g1', type: 'CLOCK', label: 'CLK', x: 100, y: 180, value: 0, period: 2 },
      { id: 'g2', type: 'NOT', label: 'NOT', x: 300, y: 240, value: 0 },
      { id: 'g3', type: 'LED', label: 'CLK', x: 520, y: 120, value: 0 },
      { id: 'g4', type: 'LED', label: '!CLK', x: 520, y: 240, value: 0 },
    ],
    wires: [
      { id: 'w1', fromGateId: 'g1', fromPinId: 'g1:out:0', toGateId: 'g2', toPinId: 'g2:in:0' },
      { id: 'w2', fromGateId: 'g1', fromPinId: 'g1:out:0', toGateId: 'g3', toPinId: 'g3:in:0' },
      { id: 'w3', fromGateId: 'g2', fromPinId: 'g2:out:0', toGateId: 'g4', toPinId: 'g4:in:0' },
    ],
  },
};
