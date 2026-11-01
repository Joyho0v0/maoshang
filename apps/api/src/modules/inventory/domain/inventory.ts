export interface InventoryLine {
  skuId: string;
  locationId: string;
  quantity: string;
  unit: string;
}

const SCALE = 6;
const SCALE_FACTOR = 10n ** BigInt(SCALE);

export class InventoryInvariantError extends Error {
  constructor(readonly code: 'DECIMAL_STRING' | 'DECIMAL_SCALE' | 'POSITIVE_QUANTITY' | 'DUPLICATE_SKU_LOCATION' | 'UNIT_MISMATCH') {
    super(code);
    this.name = 'InventoryInvariantError';
  }
}

export function normalizeInventoryQuantity(value: string): string {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) throw new InventoryInvariantError('DECIMAL_STRING');
  const parts = value.split('.');
  const whole = parts[0] ?? '0';
  const fraction = parts[1] ?? '';
  if (fraction.length > SCALE) throw new InventoryInvariantError('DECIMAL_SCALE');
  const scaled = BigInt(whole) * SCALE_FACTOR + BigInt((fraction + '0'.repeat(SCALE)).slice(0, SCALE));
  if (scaled <= 0n) throw new InventoryInvariantError('POSITIVE_QUANTITY');
  return formatScaled(scaled);
}

export function normalizeInventorySignedQuantity(value: string): string {
  if (typeof value !== 'string' || !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) throw new InventoryInvariantError('DECIMAL_STRING');
  const negative = value.startsWith('-');
  const unsigned = negative ? value.slice(1) : value;
  const normalized = normalizeInventoryQuantity(unsigned);
  return negative ? `-${normalized}` : normalized;
}

export function sortInventoryLockKeys(lines: readonly InventoryLine[]): string[] {
  return validateInventoryLines(lines).map((line) => `${line.locationId}:${line.skuId}`).sort();
}

export function validateInventoryLines(lines: readonly InventoryLine[]): InventoryLine[] {
  return validateInventoryLinesWithOptions(lines);
}

export function validateInventoryLinesWithOptions(lines: readonly InventoryLine[], options: { allowSignedQuantity?: boolean } = {}): InventoryLine[] {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 100) throw new InventoryInvariantError('DECIMAL_STRING');
  const seen = new Set<string>();
  return lines.map((line) => {
    const key = `${line.locationId}:${line.skuId}`;
    if (seen.has(key)) throw new InventoryInvariantError('DUPLICATE_SKU_LOCATION');
    seen.add(key);
    if (typeof line.unit !== 'string' || line.unit.length === 0) throw new InventoryInvariantError('UNIT_MISMATCH');
    return { ...line, quantity: options.allowSignedQuantity ? normalizeInventorySignedQuantity(line.quantity) : normalizeInventoryQuantity(line.quantity) };
  });
}

export function addInventoryQuantities(left: string, right: string): string {
  return formatScaled(parseScaled(left) + parseScaled(right));
}

export function subtractInventoryQuantities(left: string, right: string): string {
  return formatScaled(parseScaled(left) - parseScaled(right));
}

export function compareInventoryQuantities(left: string, right: string): -1 | 0 | 1 {
  const a = parseScaled(left);
  const b = parseScaled(right);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function negateInventoryQuantity(value: string): string {
  return formatScaled(-parseScaled(value));
}

export function absoluteInventoryQuantity(value: string): string {
  const parsed = parseScaled(value);
  return formatScaled(parsed < 0n ? -parsed : parsed);
}

function parseScaled(value: string): bigint {
  const negative = value.startsWith('-');
  const unsigned = negative ? value.slice(1) : value;
  const parts = unsigned.split('.');
  const whole = parts[0] ?? '0';
  const fraction = parts[1] ?? '';
  const scaled = BigInt(whole) * SCALE_FACTOR + BigInt((fraction + '0'.repeat(SCALE)).slice(0, SCALE));
  return negative ? -scaled : scaled;
}

function formatScaled(value: bigint): string {
  const negative = value < 0n;
  const unsigned = negative ? -value : value;
  const whole = unsigned / SCALE_FACTOR;
  const fraction = (unsigned % SCALE_FACTOR).toString().padStart(SCALE, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}
