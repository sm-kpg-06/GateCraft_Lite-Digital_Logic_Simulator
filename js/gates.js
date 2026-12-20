const GRID_SIZE = 20;
const BOARD_WIDTH = 1600;
const BOARD_HEIGHT = 1000;

const GATE_DEFS = {
  INPUT: {
    type: 'INPUT',
    label: 'IN',
    symbol: 'TOGGLE',
    inputs: [],
    outputs: ['OUT'],
  },
  LED: {
    type: 'LED',
    label: 'LED',
    symbol: 'OUT',
    inputs: ['IN'],
    outputs: [],
  },
  CLOCK: {
    type: 'CLOCK',
    label: 'CLK',
    symbol: 'CLK',
    inputs: [],
    outputs: ['OUT'],
  },
  AND: {
    type: 'AND',
    label: 'AND',
    symbol: '&',
    inputs: ['A', 'B'],
    outputs: ['OUT'],
  },
  OR: {
    type: 'OR',
    label: 'OR',
    symbol: '≥1',
    inputs: ['A', 'B'],
    outputs: ['OUT'],
  },
  NOT: {
    type: 'NOT',
    label: 'NOT',
    symbol: '!',
    inputs: ['IN'],
    outputs: ['OUT'],
  },
  XOR: {
    type: 'XOR',
    label: 'XOR',
    symbol: '=1',
    inputs: ['A', 'B'],
    outputs: ['OUT'],
  },
  NAND: {
    type: 'NAND',
    label: 'NAND',
    symbol: '!&',
    inputs: ['A', 'B'],
    outputs: ['OUT'],
  },
  NOR: {
    type: 'NOR',
    label: 'NOR',
    symbol: '!≥1',
    inputs: ['A', 'B'],
    outputs: ['OUT'],
  },
};

function evaluateGate(type, inputs, gate, nextTick) {
  const a = inputs[0] ? 1 : 0;
  const b = inputs[1] ? 1 : 0;

  switch (type) {
    case 'INPUT':
      return gate.value ? 1 : 0;
    case 'CLOCK': {
      const period = Math.max(1, gate.period || 2);
      return Math.floor(nextTick / period) % 2 === 1 ? 1 : 0;
    }
    case 'LED':
      return a;
    case 'AND':
      return a & b;
    case 'OR':
      return a | b;
    case 'NOT':
      return a ^ 1;
    case 'XOR':
      return a ^ b;
    case 'NAND':
      return (a & b) ^ 1;
    case 'NOR':
      return (a | b) ^ 1;
    default:
      return 0;
  }
}

function snapToGrid(val, max) {
  const snapped = Math.round(val / GRID_SIZE) * GRID_SIZE;
  return Math.max(0, Math.min(max, snapped));
}
