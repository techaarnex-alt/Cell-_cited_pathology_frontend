const NUMBER = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
const interval = new RegExp(`^\\s*(${NUMBER})\\s*(?:[-–—]|to)\\s*(${NUMBER})(?:\\s+[^0-9].*)?\\s*$`, 'i');
const numericValue = new RegExp(`^\\s*${NUMBER}\\s*$`);

// These supplied adult ranges remain inactive until the laboratory validates
// and approves them for clinical reporting. This frontend flag deliberately
// prevents unapproved values from replacing an existing report range.
export const GENDER_REFERENCE_RANGE_APPROVED = false;

export const GENDER_REFERENCE_RANGES = [
  { names: ['serum creatinine', 'creatinine'], male: '0.72–1.18', female: '0.55–1.02' },
  { names: ['serum uric acid', 'uric acid'], male: '3.5–7.2', female: '2.6–6' },
  { names: ['sgpt', 'alt', 'sgpt (alt)'], male: '13–40', female: '10–28' },
  { names: ['sgot', 'ast', 'sgot (ast)'], male: '0–37', female: '0–31' },
  {
    names: ['haemoglobin', 'hemoglobin', 'hb'], male: '13–17', female: '12–15',
    rbcIndices: { male: '13–17 g/dL', female: '12–15 g/dL' },
  },
  { names: ['esr'], male: '0–9', female: '0–20' },
  { names: ['total rbc count', 'rbc count'], male: '4.5–5.5', female: '3.9–4.8' },
  { names: ['hct', 'hematocrit', 'pcv', 'hct (pcv)'], male: '40–50', female: '36–46' },
  { names: ['ferritin'], male: '22–332', female: '10–291' },
  { names: ['serum iron'], male: '65–175 µg/dL', female: '50–170 µg/dL' },
  { names: ['free psa'], male: '0.0–1.5', female: '0.0–0.1' },
  { names: ['total psa'], male: '0.0–4', female: '0.0–0.5' },
  { names: ['prolactin', 'prl', 'prolactin (prl)'], male: '0–15 ng/mL', female: '34–386 ng/mL' },
];

export const normalizeGender = (gender) => {
  const value = String(gender ?? '').trim().toLowerCase();
  if (['male', 'm'].includes(value)) return 'male';
  if (['female', 'f'].includes(value)) return 'female';
  return '';
};

const normaliseName = (name) => String(name ?? '')
  .trim()
  .toLowerCase()
  .replace(/[()]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const matchesRange = (test) => {
  const name = normaliseName(test?.name || test?.investigation || test?.parameterName);
  return GENDER_REFERENCE_RANGES.find((definition) => definition.names
    .map(normaliseName)
    .includes(name));
};

const isAdult = (patient) => {
  if (!patient) return false;
  const age = Number(patient.age);
  const unit = String(patient.ageUnit || 'Years').trim().toLowerCase();
  return Number.isFinite(age) && age >= 18 && /^years?$/i.test(unit);
};

// Returns the catalogue/report snapshot range unless the matching adult range
// has been formally approved. Final reports always keep their stored snapshot.
export const getApplicableReferenceRange = (test, patient, fallbackRange, { finalized = false } = {}) => {
  const fallback = String(fallbackRange ?? test?.range ?? test?.referenceRange ?? '');
  if (finalized || !GENDER_REFERENCE_RANGE_APPROVED || !isAdult(patient)) return fallback;

  const definition = matchesRange(test);
  const gender = normalizeGender(patient?.gender);
  if (!definition || !gender) return fallback;
  const parentPanel = normaliseName(test?.parentPanelName);
  if (definition.rbcIndices && /rbc indices/.test(parentPanel)) {
    return definition.rbcIndices[gender] || fallback;
  }
  return definition[gender] || fallback;
};

export const parseNumericReferenceRange = (range) => {
  const match = String(range ?? '').trim().replace(/\u2212/g, '-').match(interval);
  if (!match) return null;
  const minimum = Number(match[1]);
  const maximum = Number(match[2]);
  return Number.isFinite(minimum) && Number.isFinite(maximum) && minimum <= maximum
    ? { minimum, maximum }
    : null;
};

export const isAbnormalNumericResult = (value, range) => {
  const text = String(value ?? '').trim();
  if (!numericValue.test(text)) return false;
  const reference = parseNumericReferenceRange(range);
  if (!reference) return false;
  const numeric = Number(text);
  return Number.isFinite(numeric) && (numeric < reference.minimum || numeric > reference.maximum);
};
