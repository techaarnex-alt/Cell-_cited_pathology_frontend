import React from 'react';
import {
  WIDAL_DILUTIONS,
  WIDAL_PARAMETERS,
  readWidalMatrix,
  serializeWidalMatrix,
} from '../../../utils/widalResult';

export default function WidalMatrix({ panel, values, onChange }) {
  const { matrix, result } = readWidalMatrix(panel, values);
  const save = (nextMatrix, nextResult) => onChange(serializeWidalMatrix(panel, nextMatrix, nextResult));

  return (
    <section className="widal-result-matrix" aria-label="Widal Test dilution matrix">
      <h3>Widal Test</h3>
      <div className="widal-result-table-wrap">
        <table className="widal-result-table">
          <thead>
            <tr>
              <th>Test Description</th>
              {WIDAL_DILUTIONS.map((dilution) => <th key={dilution}>{dilution}</th>)}
            </tr>
          </thead>
          <tbody>
            {WIDAL_PARAMETERS.map(({ label }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {WIDAL_DILUTIONS.map((dilution) => (
                  <td key={dilution}>
                    <select
                      aria-label={`${label} at ${dilution}`}
                      value={matrix[label][dilution]}
                      onChange={(event) => save({
                        ...matrix,
                        [label]: { ...matrix[label], [dilution]: event.target.value },
                      }, result)}
                    >
                      <option value="">Select</option>
                      <option value="+">+ (Reactive)</option>
                      <option value="−">− (Non-Reactive)</option>
                    </select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label className="widal-final-result">
        <span>Result</span>
        <select aria-label="Widal Test final result" value={result} onChange={(event) => save(matrix, event.target.value)}>
          <option value="">Select</option>
          <option value="Positive">Positive</option>
          <option value="Negative">Negative</option>
          <option value="Inconclusive">Inconclusive</option>
        </select>
      </label>
    </section>
  );
}
