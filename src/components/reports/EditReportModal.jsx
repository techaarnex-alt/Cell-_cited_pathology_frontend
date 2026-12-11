import { api } from '../../api';
import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { SAMPLE_TYPES } from '../../constants';
import { patientName } from '../../utils/helpers';
import { LuSquarePen } from 'react-icons/lu';
<<<<<<< HEAD
import EditPatientModal from '../patients/EditPatientModal';
import './EditReportModal.css';

export default function EditReportModal({ report: openedReport, patient, isOpen, onClose }) {
  const { data, updateReport, syncSavedReport, setSelectedId, setView } = useApp();
  // Read the live copy from the store, so reopening or saving shows up without a page reload.
  const report = data.reports.find((r) => r.id === openedReport?.id) || openedReport;
  const [editingPatient, setEditingPatient] = useState(false);
=======
import './EditReportModal.css';

export default function EditReportModal({ report, patient, isOpen, onClose }) {
  const { updateReport } = useApp();
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b

  const [formData, setFormData] = useState({
    status: 'Final',
    sampleType: 'Blood',
    reportedOn: '',
    collectedOn: '',
    fee: 0,
    tests: [],
  });

  const { currentUser } = useApp();
  const [reopenReason, setReopenReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (report) {
      setFormData({
        status: report.status || 'Final',
        sampleType: report.sampleType || 'Blood',
        reportedOn: report.reportedOn || '',
        collectedOn: report.collectedOn || '',
        fee: report.fee !== undefined ? report.fee : 0,
        tests: (report.tests || []).map((t) => ({
          name: t.name || '',
          value: t.value ?? '',
          unit: t.unit || '',
          range: t.range || '',
          remark: t.remark ?? '',
          reportItemId: t.reportItemId || '',
          resultConfig: t.resultConfig,
          formulaSnapshot: t.formulaSnapshot,
        })),
      });
      setError('');
    }
<<<<<<< HEAD
    // Keyed on version so that saving patient details does not wipe unsaved result edits.
  }, [report?.id, report?.version, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen && !editingPatient) {
=======
  }, [report, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
<<<<<<< HEAD
  }, [isOpen, onClose, editingPatient]);

  if (!isOpen || !report) return null;

  const patientModal = editingPatient && (
    <EditPatientModal patient={patient} isOpen onClose={() => setEditingPatient(false)} />
  );

  const editPatientButton = patient && (
    <button type="button" className="secondary" onClick={() => setEditingPatient(true)}>
      Edit patient details
    </button>
  );

  const handleReopen = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const reopened = await api.reopenReport(report.backendId || report.id, reopenReason);
      syncSavedReport(report.id, reopened);
      setReopenReason('');
    } catch (err) {
      setError(err.message || 'Failed to reopen report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (report.status === 'Final') {
    const canReopen = ['administrator', 'pathologist'].includes(currentUser?.role);
    return (
      <>
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Reopen report">
          <div className="modal-container reopen-report-modal">
            <header className="modal-header">
              <div>
                <span className="modal-eyebrow">FINALIZED REPORT</span>
                <h2>Edit Report: {report.number}</h2>
                <p className="modal-subtext">
                  Patient: <b>{patientName(patient)}</b> ({report.patientId})
                </p>
              </div>
              <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close dialog">
                ✕
              </button>
            </header>

            {error && <div className="modal-error-banner" role="alert">{error}</div>}

            <form className="edit-report-form" onSubmit={handleReopen}>
              {canReopen ? (
                <label className="reopen-reason">
                  Reason for correction (at least 5 characters)
                  <textarea
                    rows={3}
                    minLength={5}
                    required
                    value={reopenReason}
                    onChange={(event) => setReopenReason(event.target.value)}
                    placeholder="e.g. Haemoglobin value was typed wrongly"
                  />
                </label>
              ) : (
                <p>This report is finalized. Only an administrator or pathologist can reopen it to change results.</p>
              )}

              <footer className="modal-actions">
                {editPatientButton}
                <button type="button" className="secondary" onClick={onClose}>
                  Close
                </button>
                {canReopen && (
                  <button type="submit" disabled={submitting}>
                    {submitting ? 'Reopening...' : 'Reopen and edit results'}
                  </button>
                )}
              </footer>
            </form>
          </div>
        </div>
        {patientModal}
      </>
    );
  }

  const openResultEntry = () => {
    setSelectedId(report.id);
    setView('results');
    onClose();
  };

=======
  }, [isOpen, onClose]);

  if (!isOpen || !report) return null;

  if (report.status === 'Final') {
    const canReopen = ['administrator', 'pathologist'].includes(currentUser?.role);
    return <div className="modal-backdrop"><section className="modal-container edit-report-modal p-4" role="dialog" aria-label="Reopen report">
      <h2>Finalized report</h2>
      {canReopen && <form className="grid gap-2" onSubmit={async (event) => {
        event.preventDefault();
        setSubmitting(true);
        try {
          await api.reopenReport(report.backendId || report.id, reopenReason);
          window.location.reload();
        } catch (err) { setError(err.message); }
        finally { setSubmitting(false); }
      }}>
        <label>Clinical reason <textarea minLength={5} required value={reopenReason}
          onChange={(event) => setReopenReason(event.target.value)} /></label>
        <button type="submit" disabled={submitting}>Reopen for correction</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={onClose}>Close</button>
    </section></div>;
  }

>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleTestValueChange = (index, field, value) => {
    setFormData((prev) => {
      const nextTests = [...prev.tests];
      nextTests[index] = { ...nextTests[index], [field]: value };
      return { ...prev, tests: nextTests };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    setSubmitting(true);
    try {
      await updateReport(report.id, {
        sampleType: formData.sampleType,
        reportedOn: formData.reportedOn.trim(),
        collectedOn: formData.collectedOn.trim(),
        fee: Number(formData.fee),
        items: formData.tests
          .filter((t) => !t.formulaSnapshot && t.resultConfig?.control !== 'calculated')
          .map((t) => ({
            reportItemId: t.reportItemId,
            testName: t.name,
            ...(!['select', 'radio', 'multi-select'].includes(t.resultConfig?.control)
              ? { value: String(t.value ?? '').trim() }
              : {}),
            unit: String(t.unit ?? '').trim(),
            referenceRange: String(t.range ?? '').trim(),
            remark: String(t.remark ?? '').trim(),
          })),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to update report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
<<<<<<< HEAD
    <>
=======
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal-container edit-report-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="modal-header-icon">
              <LuSquarePen size={20} color="#ffffff" />
            </div>
            <div>
              <span className="modal-eyebrow">UPDATE INVESTIGATION REPORT</span>
              <h2>Edit Report: {report.number}</h2>
              <p className="modal-subtext">
                Patient: <b>{patientName(patient)}</b> ({report.patientId})
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </header>

        {error && <div className="modal-error-banner">{error}</div>}

        <form onSubmit={handleSubmit} className="edit-report-form">
          <div className="form-grid edit-report-meta-grid">
            <label>
              Report number
              <input
                type="text"
                value={report.number}
                disabled
                className="input-disabled"
              />
            </label>

            <label>
              Sample type
              <select
                name="sampleType"
                value={formData.sampleType}
                onChange={handleFieldChange}
              >
                {SAMPLE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Reported on
              <input
                type="text"
                name="reportedOn"
                value={formData.reportedOn}
                onChange={handleFieldChange}
                placeholder="DD/MM/YYYY"
              />
            </label>

            <label>
              Collected on
              <input
                type="text"
                name="collectedOn"
                value={formData.collectedOn}
                onChange={handleFieldChange}
                placeholder="DD/MM/YYYY"
              />
            </label>

            <label>
              Total Fee (₹)
              <input
                type="number"
                name="fee"
                min="0"
                step="0.01"
                value={formData.fee}
                onChange={handleFieldChange}
              />
            </label>
          </div>

          <fieldset className="edit-report-items-section">
            <legend>Observed Investigation Results ({formData.tests.length} tests)</legend>
            <p className="field-help" style={{ margin: '0 0 12px', fontSize: '12.5px', color: '#64748b' }}>
<<<<<<< HEAD
              Modify observed test values and clinical remarks. Dropdown and calculated results are changed from Open result entry (save your changes here first).
=======
              Modify observed test values and clinical remarks. Reference ranges and units are pulled from catalogue.
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
            </p>

            <div className="table-scroll">
              <table className="app-table edit-report-table">
                <thead>
                  <tr>
                    <th>Investigation</th>
                    <th>Observed result</th>
                    <th>Unit</th>
                    <th>Reference range</th>
                    <th>Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {formData.tests.map((test, index) => (
<<<<<<< HEAD
                    <tr key={test.reportItemId || index}>
=======
                    <tr key={test.name || index}>
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
                      <td>
                        <b>{test.name}</b>
                      </td>
                      <td>
                        <input
                          type="text"
                          value={test.value}
<<<<<<< HEAD
                          disabled={Boolean(test.formulaSnapshot) ||
                            ['calculated', 'select', 'radio', 'multi-select'].includes(test.resultConfig?.control)}
                          title="Dropdown and calculated results are changed from Result entry"
=======
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
                          onChange={(e) =>
                            handleTestValueChange(index, 'value', e.target.value)
                          }
                          placeholder="Observed value"
                          className="report-val-input"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={test.unit}
                          disabled
                          className="input-disabled"
                          title="Unit is configured in catalogue"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={test.range}
                          disabled
                          className="input-disabled"
                          title="Reference range"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={test.remark}
<<<<<<< HEAD
                          disabled={Boolean(test.formulaSnapshot) || test.resultConfig?.control === 'calculated'}
=======
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
                          onChange={(e) =>
                            handleTestValueChange(index, 'remark', e.target.value)
                          }
                          placeholder="Optional remark"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>

          <footer className="modal-actions">
<<<<<<< HEAD
            {editPatientButton}
            <button type="button" className="secondary" onClick={openResultEntry} disabled={submitting}>
              Open result entry
            </button>
=======
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
            <button
              type="button"
              className="secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting}>
              {submitting ? 'Saving report...' : 'Save changes'}
            </button>
          </footer>
        </form>
      </div>
    </div>
<<<<<<< HEAD
    {patientModal}
    </>
=======
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
  );
}
