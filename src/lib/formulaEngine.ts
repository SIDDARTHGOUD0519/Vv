import type { CustomTableRow, TableColumn } from '../types';

function toNumber(val: string | number | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[₹,\s]/g, '');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function resolveColumnValue(
  colRef: string,
  columns: TableColumn[],
  cells: Record<string, string | number>,
  depth = 0
): number {
  if (depth > 5) return 0;
  const trimmed = colRef.trim();
  const numLiteral = Number(trimmed);
  if (trimmed !== '' && Number.isFinite(numLiteral)) {
    return numLiteral;
  }
  const matchedCol = columns.find(
    (c) => c.id.toLowerCase() === trimmed.toLowerCase() || c.name.toLowerCase() === trimmed.toLowerCase()
  );
  if (!matchedCol) return 0;
  if (matchedCol.type === 'formula' && matchedCol.formula) {
    return evaluateRowFormula(matchedCol.formula, columns, cells, depth + 1);
  }
  return toNumber(cells[matchedCol.id]);
}

export function evaluateRowFormula(
  formula: string,
  columns: TableColumn[],
  cells: Record<string, string | number>,
  depth = 0
): number {
  if (!formula || depth > 5) return 0;
  const expr = formula.trim().replace(/^=/, '').trim();
  if (!expr) return 0;

  // Function-style: SUM(A, B), MULTIPLY(A, B), SUBTRACT(A, B), DIVIDE(A, B)
  const fnMatch = expr.match(/^(SUM|ADD|SUBTRACT|MULTIPLY|DIVIDE)\s*\((.+)\)$/i);
  if (fnMatch) {
    const fnName = fnMatch[1].toUpperCase();
    const args = fnMatch[2].split(',').map((arg) => resolveColumnValue(arg, columns, cells, depth + 1));
    if (fnName === 'SUM' || fnName === 'ADD') {
      return args.reduce((acc, v) => acc + v, 0);
    }
    if (fnName === 'MULTIPLY') {
      return args.length === 0 ? 0 : args.reduce((acc, v) => acc * v, 1);
    }
    if (fnName === 'SUBTRACT') {
      if (args.length === 0) return 0;
      return args.slice(1).reduce((acc, v) => acc - v, args[0]);
    }
    if (fnName === 'DIVIDE') {
      if (args.length < 2 || args[1] === 0) return 0;
      return Number((args[0] / args[1]).toFixed(2));
    }
  }

  // Binary arithmetic: A * B, A + B, A - B, A / B (handles multi-word column names like "Unit Price * Quantity")
  const opMatch = expr.match(/^(.+?)\s*([*+\-/])\s*(.+)$/);
  if (opMatch) {
    const left = resolveColumnValue(opMatch[1], columns, cells, depth + 1);
    const op = opMatch[2];
    const right = resolveColumnValue(opMatch[3], columns, cells, depth + 1);
    if (op === '*') return Number((left * right).toFixed(2));
    if (op === '+') return Number((left + right).toFixed(2));
    if (op === '-') return Number((left - right).toFixed(2));
    if (op === '/') return right === 0 ? 0 : Number((left / right).toFixed(2));
  }

  return resolveColumnValue(expr, columns, cells, depth + 1);
}

export function computeColumnTotal(
  column: TableColumn,
  columns: TableColumn[],
  rows: CustomTableRow[]
): number {
  let sum = 0;
  for (const row of rows) {
    if (column.type === 'formula' && column.formula) {
      sum += evaluateRowFormula(column.formula, columns, row.cells);
    } else {
      sum += toNumber(row.cells[column.id]);
    }
  }
  return Number(sum.toFixed(2));
}

export function formatCurrency(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}-${m}-${y}`;
  }
  return dateStr;
}
