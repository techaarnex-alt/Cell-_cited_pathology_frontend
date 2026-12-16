export const WIDAL_DILUTIONS = ['1/20', '1/40', '1/80', '1/160', '1/320', '1/640'];

export const WIDAL_PARAMETERS = [
  { label: 'S. typhi O', name: 'Widal Salmonella typhi O (TO)' },
  { label: 'S. typhi H', name: 'Widal Salmonella typhi H (TH)' },
  { label: 'S. paratyphi AH', name: 'Widal Salmonella typhi A, H (AH)' },
  { label: 'S. paratyphi BH', name: 'Widal Salmonella typhi B, H (BH)' },
];

const STORAGE_PREFIX = 'CCPL-WIDAL-V1:';
const RESULTS = new Set(['Positive', 'Negative', 'Inconclusive', '']);
const REACTIONS = new Set(['+', '−', '']);

const normalizeName = (value) => String(value || '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .replace(/\s+/g, ' ');

const parameterLabel = (name) => WIDAL_PARAMETERS.find((parameter) =>
  normalizeName(parameter.name) === normalizeName(name))?.label;

const rowKey = (row) => String(row.reportItemId || row._id || row.name || '');
const id = (value) => String(value?.$oid ?? value ?? '');

export const emptyWidalMatrix = () => Object.fromEntries(
  WIDAL_PARAMETERS.map(({ label }) => [
    label,
    Object.fromEntries(WIDAL_DILUTIONS.map((dilution) => [dilution, ''])),
  ]),
);

function isSafeWidalStorageRow(row) {
  const control = row.resultConfig?.control;
  return !row.formulaSnapshot &&
    !['calculated', 'select', 'radio', 'multi-select', 'numeric', 'integer', 'decimal'].includes(control);
}

/**
 * Finds only the exact booked Widal Test panel. A name match alone is never
 * enough: every supported parameter must be a distinct declared parameter of
 * the same booked service and the same parent test ID.
 */
export function findWidalPanels(report = {}) {
  const rows = Array.isArray(report.tests) ? report.tests : [];
  const services = Array.isArray(report.bookedServices) ? report.bookedServices : [];

  return services.flatMap((service) => {
    if (normalizeName(service.name) !== 'widal test') return [];

    const serviceId = id(service.serviceId);
    const parentTestId = id(service.bookableTestId);
    const declaredParameterIds = new Set((service.parameterDefIds || []).map(id).filter(Boolean));
    if (!serviceId || !parentTestId || declaredParameterIds.size < WIDAL_PARAMETERS.length) return [];

    const candidates = rows.filter((row) =>
      id(row.bookedServiceId) === serviceId &&
      id(row.bookableTestId) === parentTestId &&
      declaredParameterIds.has(id(row.parameterDefId)) &&
      Boolean(parameterLabel(row.name)),
    );
    const members = new Map();
    for (const row of candidates) {
      const label = parameterLabel(row.name);
      const parameterId = id(row.parameterDefId);
      if (!label || !parameterId || members.has(label)) return [];
      members.set(label, { row, parameterId, rowKey: rowKey(row) });
    }

    if (members.size !== WIDAL_PARAMETERS.length ||
      new Set([...members.values()].map((member) => member.parameterId)).size !== WIDAL_PARAMETERS.length) return [];

    return [{
      serviceId,
      parentTestId,
      members,
      rowKeys: new Set([...members.values()].map((member) => member.rowKey)),
    }];
  });
}

function parseValue(value, expectedLabel) {
  if (!String(value || '').startsWith(STORAGE_PREFIX)) return null;
  try {
    const parsed = JSON.parse(String(value).slice(STORAGE_PREFIX.length));
    if (parsed?.version !== 1 || parsed?.label !== expectedLabel || !RESULTS.has(parsed.result || '')) return null;
    const dilutions = {};
    for (const dilution of WIDAL_DILUTIONS) {
      const reaction = parsed.dilutions?.[dilution] === '-' ? '−' : (parsed.dilutions?.[dilution] || '');
      if (!REACTIONS.has(reaction)) return null;
      dilutions[dilution] = reaction;
    }
    return { dilutions, result: parsed.result || '' };
  } catch {
    return null;
  }
}

export function canUseWidalMatrix(panel, values = {}) {
  return [...panel.members.values()].every(({ row, rowKey: key, parameterId }) => {
    if (!isSafeWidalStorageRow(row) || !parameterId) return false;
    const value = values[key]?.value ?? row.value ?? '';
    return !String(value).trim() || Boolean(parseValue(value, parameterLabel(row.name)));
  });
}

export function readWidalMatrix(panel, values = {}) {
  const matrix = emptyWidalMatrix();
  let result = '';
  let persisted = true;
  for (const [label, member] of panel.members) {
    const value = values[member.rowKey]?.value ?? member.row.value ?? '';
    const parsed = parseValue(value, label);
    if (!parsed) {
      persisted = false;
      continue;
    }
    matrix[label] = parsed.dilutions;
    if (parsed.result) result = parsed.result;
  }
  return { matrix, result, persisted };
}

export function serializeWidalMatrix(panel, matrix, result) {
  const values = {};
  for (const [label, member] of panel.members) {
    values[member.rowKey] = `${STORAGE_PREFIX}${JSON.stringify({
      version: 1,
      label,
      dilutions: Object.fromEntries(WIDAL_DILUTIONS.map((dilution) => [
        dilution,
        matrix[label]?.[dilution] || '',
      ])),
      result: RESULTS.has(result) ? result : '',
    })}`;
  }
  return values;
}

export function isCompleteWidalMatrix(matrix, result) {
  return RESULTS.has(result) && Boolean(result) && WIDAL_PARAMETERS.every(({ label }) =>
    WIDAL_DILUTIONS.every((dilution) => ['+', '−'].includes(matrix[label]?.[dilution])),
  );
}
