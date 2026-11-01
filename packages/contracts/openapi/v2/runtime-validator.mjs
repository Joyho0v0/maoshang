// 2.1.0-review semantic gate covers InventoryReservationCommandResultV2, MutationRecovery503ProblemV2, and forbidden reservation-command locator headers.
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
export function createV2RuntimeValidator(document) {
  const ajv = new Ajv2020({ allErrors: true, strict: false, allowUnionTypes: true });
  addFormats(ajv);
  const validators = new Map(); let errors;
  for (const [name, schema] of Object.entries(document.components?.schemas ?? {})) ajv.addSchema(schema, '#/components/schemas/' + name);
  function orderStateErrors(value) {
    const order = value ?? {}; const caps = Array.isArray(order.capabilities) ? order.capabilities : []; const transitions = Array.isArray(order.allowedTransitions) ? order.allowedTransitions : []; const terminal = order.status === 'FULFILLED' || order.status === 'CANCELLED' || order.stage === 'CLOSED';
    if (terminal) { if (caps.length !== 0 || transitions.length !== 0) return [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'terminal order state must expose empty capabilities and allowedTransitions' }]; }
    else { const next = { INITIAL_CONTACT: 'QUOTING', QUOTING: 'QUOTE_FOLLOW_UP', QUOTE_FOLLOW_UP: 'DEPOSIT_PENDING', DEPOSIT_PENDING: 'DEPOSIT_CONFIRMED', DEPOSIT_CONFIRMED: 'FULFILLMENT', FULFILLMENT: 'FOB_COMPLETED', FOB_COMPLETED: 'CLOSED' }[order.stage]; const canUpdate = order.status === 'DRAFT' && ['INITIAL_CONTACT', 'QUOTING', 'QUOTE_FOLLOW_UP'].includes(order.stage); const canTransition = next !== undefined; const allowedCaps = new Set([...(canUpdate ? ['order.update'] : []), ...(canTransition ? ['order.transition'] : [])]); if (caps.length !== new Set(caps).size || caps.some((cap) => !allowedCaps.has(cap))) return [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'order capabilities do not match independent permission projection' }]; if (caps.includes('order.update') && !canUpdate) return [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'order.update is not allowed for this status/stage' }]; if (caps.includes('order.transition') && !canTransition) return [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'order.transition is not allowed for this stage' }]; const expectedTransitions = caps.includes('order.transition') ? [{ action: 'ADVANCE', toStage: next }, { action: 'CANCEL' }] : []; if (JSON.stringify(transitions) !== JSON.stringify(expectedTransitions)) return [{ instancePath: '', keyword: 'x-order-state', params: {}, message: 'allowedTransitions do not match independent transition capability' }]; }
    for (const line of order.lines ?? []) { const snapshot = line.priceSnapshot; const fx = line.fxSnapshot; const sameCurrency = snapshot?.sourceCurrency === order.currency; if (line.itemKind === 'STANDARD' && (snapshot?.sourceKind !== 'CATALOG_POLICY' || (sameCurrency ? fx !== null : fx === null || fx === undefined || fx.baseCurrency !== snapshot.sourceCurrency || fx.quoteCurrency !== order.currency))) return [{ instancePath: '/lines', keyword: 'x-order-line', params: {}, message: 'STANDARD price/FX snapshot semantics are invalid' }]; if (line.itemKind === 'NON_STANDARD' && (snapshot?.sourceKind !== 'MANUAL_QUOTE' || snapshot.sourceCurrency !== order.currency || fx !== null)) return [{ instancePath: '/lines', keyword: 'x-order-line', params: {}, message: 'NON_STANDARD price/FX snapshot semantics are invalid' }]; }
    return [];
  }
  function decimalMicros(value) {
    if (typeof value !== 'string' || !/^-?(?:0|[1-9][0-9]{0,11})\.[0-9]{6}$/.test(value)) return undefined;
    const negative = value.startsWith('-'); const unsigned = negative ? value.slice(1) : value; const [whole, fraction] = unsigned.split('.'); const result = BigInt(whole) * 1000000n + BigInt(fraction); return negative ? -result : result;
  }
  function decimalMagnitude(value) { return value < 0n ? -value : value; }
  function inventoryDeltaErrors(kind, item, instancePath) {
    const quantity = decimalMicros(item.quantity); const onHandDelta = decimalMicros(item.onHandDelta); const reservedDelta = decimalMicros(item.reservedDelta); const failures = []; const error = (message) => failures.push({ instancePath, keyword: 'x-invariant', params: {}, message });
    if (quantity === undefined || onHandDelta === undefined || reservedDelta === undefined) return failures;
    if ((kind === 'INITIAL_RECEIPT' || kind === 'RECEIPT') && (onHandDelta !== quantity || reservedDelta !== 0n)) error('receipt deltas must equal onHandDelta=quantity and reservedDelta=0');
    if (kind === 'RESERVATION' && (onHandDelta !== 0n || reservedDelta !== quantity)) error('reservation deltas must equal onHandDelta=0 and reservedDelta=quantity');
    if ((kind === 'RELEASE' || kind === 'EXPIRY_RELEASE') && (onHandDelta !== 0n || reservedDelta !== -quantity)) error('release deltas must equal onHandDelta=0 and reservedDelta=negative quantity');
    if (kind === 'ISSUE' && (onHandDelta !== -quantity || reservedDelta !== -quantity)) error('issue deltas must equal negative quantity');
    if (kind === 'ADJUSTMENT' && (decimalMagnitude(onHandDelta) !== quantity || reservedDelta !== 0n)) error('adjustment quantity must equal absolute onHandDelta and reservedDelta=0');
    return failures;
  }
  function reservationStateErrors(item, instancePath) {
    if (!Array.isArray(item.lines)) return [];
    let total = 0n; let active = 0n; let consumed = 0n; let released = 0n;
    for (const line of item.lines) { const quantity = decimalMicros(line.quantity); const lineActive = decimalMicros(line.activeQuantity); const lineConsumed = decimalMicros(line.consumedQuantity); const lineReleased = decimalMicros(line.releasedQuantity); if (quantity === undefined || lineActive === undefined || lineConsumed === undefined || lineReleased === undefined) return []; total += quantity; active += lineActive; consumed += lineConsumed; released += lineReleased; }
    const valid = item.status === 'ACTIVE' ? active > 0n && consumed === 0n : item.status === 'PARTIALLY_CONSUMED' ? active > 0n && consumed > 0n : item.status === 'CONSUMED' ? active === 0n && consumed === total && released === 0n : item.status === 'RELEASED' ? active === 0n && released === total && consumed === 0n : item.status === 'EXPIRED' ? item.expiresAt !== null && active === 0n && released > 0n && consumed + released === total : false;
    return valid ? [] : [{ instancePath, keyword: 'x-invariant', params: {}, message: 'reservation status must match aggregate line quantities' }];
  }
  function reservationCommandErrors(item, instancePath) {
    const reservation = item.reservation; const operation = item.operation; if (reservation === undefined || operation === undefined || typeof reservation !== 'object' || typeof operation !== 'object') return [];
    const failures = []; const error = (message, path = instancePath) => failures.push({ instancePath: path, keyword: 'x-invariant', params: {}, message });
    if (reservation.organizationId !== operation.organizationId) error('reservation command result organization must match');
    if (operation.operationType !== 'RELEASE' && operation.operationType !== 'ISSUE') error('reservation command result operation type must be RELEASE or ISSUE');
    if (operation.reservationId !== reservation.id) error('reservation command operation reservationId must match reservation id');
    const lines = new Map((reservation.lines ?? []).map((line) => [String(line.id), line]));
    for (const [index, line] of (operation.lines ?? []).entries()) { const path = instancePath + '/operation/lines/' + index; const reservationLine = typeof line.reservationLineId === 'string' ? lines.get(line.reservationLineId) : undefined; if (reservationLine === undefined) { error('operation line reservationLineId must belong to reservation lines', path); continue; } if (line.skuId !== reservationLine.skuId || line.locationId !== reservationLine.locationId || line.unit !== reservationLine.unit) error('operation line item identity must match reservation line', path); const quantity = decimalMicros(line.quantity); const projected = decimalMicros(operation.operationType === 'RELEASE' ? reservationLine.releasedQuantity : reservationLine.consumedQuantity); if (quantity !== undefined && projected !== undefined && projected < quantity) error('reservation command operation quantity must be reflected in returned projection', path); }
    return failures;
  }
  function inventorySemanticErrors(schemaName, value, instancePath = '') {
    if (typeof value !== 'object' || value === null) return [];
    const item = value; const failures = []; const error = (message, path = instancePath) => failures.push({ instancePath: path, keyword: 'x-invariant', params: {}, message }); const nested = (schema, child, path) => failures.push(...inventorySemanticErrors(schema, child, path));
    if (schemaName === 'InventoryBalancePageV2' && Array.isArray(item.data)) item.data.forEach((child, index) => nested('InventoryBalanceV2', child, instancePath + '/data/' + index));
    if (schemaName === 'InventoryMovementPageV2' && Array.isArray(item.data)) item.data.forEach((child, index) => nested('InventoryMovementV2', child, instancePath + '/data/' + index));
    if (schemaName === 'InventoryReservationPageV2' && Array.isArray(item.data)) item.data.forEach((child, index) => nested('InventoryReservationV2', child, instancePath + '/data/' + index));
    if (schemaName === 'InventoryReservationCommandResultV2') { failures.push(...reservationCommandErrors(item, instancePath)); nested('InventoryReservationV2', item.reservation, instancePath + '/reservation'); nested('InventoryOperationV2', item.operation, instancePath + '/operation'); }
    if (schemaName === 'InventoryReservationV2') { failures.push(...reservationStateErrors(item, instancePath)); if (Array.isArray(item.lines)) item.lines.forEach((child, index) => nested('InventoryReservationLineV2', child, instancePath + '/lines/' + index)); }
    if (schemaName === 'InventoryOperationV2' && Array.isArray(item.lines)) item.lines.forEach((child, index) => { const path = instancePath + '/lines/' + index; if (item.operationType === 'ISSUE') nested('InventoryOperationIssueLineV2', child, path); if (typeof item.operationType === 'string') failures.push(...inventoryDeltaErrors(item.operationType, child, path)); });
    if (schemaName === 'InventoryBalanceV2') { const onHand = decimalMicros(item.onHand); const reserved = decimalMicros(item.reserved); const available = decimalMicros(item.available); if (onHand !== undefined && reserved !== undefined && available !== undefined && available !== onHand - reserved) error('available must equal onHand minus reserved'); }
    if (schemaName === 'InventoryReservationLineV2') { const quantity = decimalMicros(item.quantity); const active = decimalMicros(item.activeQuantity); const consumed = decimalMicros(item.consumedQuantity); const released = decimalMicros(item.releasedQuantity); if (quantity !== undefined && active !== undefined && consumed !== undefined && released !== undefined && quantity !== active + consumed + released) error('quantity must equal activeQuantity plus consumedQuantity plus releasedQuantity'); }
    if (schemaName === 'InventoryMovementV2') { const onHandDelta = decimalMicros(item.onHandDelta); const reservedDelta = decimalMicros(item.reservedDelta); if (onHandDelta === 0n && reservedDelta === 0n) error('at least one movement delta must be non-zero'); if (typeof item.movementType === 'string') failures.push(...inventoryDeltaErrors(item.movementType, item, instancePath)); }
    if (schemaName === 'InventoryOperationIssueLineV2') failures.push(...inventoryDeltaErrors('ISSUE', item, instancePath));
    return failures;
  }
  return { validate(schemaName, value) { let validator = validators.get(schemaName); if (validator === undefined) { validator = ajv.compile({ $ref: '#/components/schemas/' + schemaName }); validators.set(schemaName, validator); } const valid = validator(value); errors = validator.errors; if (!valid) return false; const stateErrors = schemaName === 'OrderV2' ? orderStateErrors(value) : schemaName === 'OrderPage' && value && Array.isArray(value.data) ? value.data.flatMap(orderStateErrors) : []; const semanticErrors = inventorySemanticErrors(schemaName, value); if (stateErrors.length > 0 || semanticErrors.length > 0) { errors = [...stateErrors, ...semanticErrors]; return false; } return true; }, validateSchema(schema, value) { const validator = ajv.compile(schema); const valid = validator(value); errors = validator.errors; return valid; }, get errors() { return errors; } };
}
