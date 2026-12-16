import type { ConditionOp } from '../workflows/workflow.types';

function toNumber(text: string): number {
  const n = Number(text);

  if (text.trim() === '' || Number.isNaN(n)) {
    throw new Error(`"${text}" is not a number`);
  }
  return n;
}

export function evaluate(
  left: string,
  op: ConditionOp,
  right: string,
): boolean {
  switch (op) {
    case 'equals':
      return left === right;
    case 'not_equals':
      return left !== right;
    case 'contains':
      return left.includes(right);
    case 'greater_than':
      return toNumber(left) > toNumber(right);
    case 'less_than':
      return toNumber(left) < toNumber(right);
  }
}
