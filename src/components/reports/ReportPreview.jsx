import React, { useEffect } from 'react';
import { printDocument } from '../../utils/helpers';
import { api } from '../../api';
import { useApp } from '../../context/AppContext';
import ReportDocument from './ReportDocument';

export default function ReportPreview() {
  const {
    selected,
    selectedPatient,
    labProfile,
    setNotice,
    reportPrintOption,
    setReportPrintOption,
    reportPdfMode,
    isGeneratingReportPdf,
    shareReportPdf,
    syncSavedReport,
    setView,
  } = useApp();

  const [pagination, setPagination] = React.useState('measuring');

  function printReport() {
    try {
      printDocument('CCPL-Report-' + selected.number);
    } catch (error) {
      setNotice(error.message || 'Could not open the print dialog.');
    }
  }

  useEffect(() => {
    const id = selected?.backendId;
    if (!id) return;
    const controller = new AbortController();
    api.getReport(id, controller.signal).then((fresh) => {
      if (!controller.signal.aborted && fresh?._id) {
        syncSavedReport?.(id, fresh);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [selected?.backendId]);

  if (!selected || !selectedPatient) {
    return (
      <div className="panel empty" style={{ margin: '20px auto', maxWidth: '600px', textAlign: 'center' }}>
        <p>No report selected for preview.</p>
        <button onClick={() => setView('reports')}>Back to reports</button>
      </div>
    );
  }
  const unresolved = selected.status === 'Final' ? [] : selected.tests.filter((item) => !item.optional &&
    (item.formulaSnapshot || item.resultConfig?.control === 'calculated') &&
    (!String(item.value ?? '').trim() || !['CALCULATED', 'OVERRIDDEN'].includes(item.calculation?.status)));

  return (
    <div className="page-container preview-container">
      <header className="page-head preview-head">
        <div>
          <span className="eyebrow">REPORT PREVIEW</span>
          <h1>{selected.number}</h1>
          <p>Choose a report print format.</p>
        </div>
        <div>
          <button className="secondary" onClick={() => setView('reports')}>
            Back to reports
          </button>
          <div className="report-print-control">
            <select
              aria-label="Letterhead print option"
              value={reportPrintOption}
              onChange={(event) => setReportPrintOption(event.target.value)}
            >
              <option value="with">With letterhead</option>
              <option value="without">Without letterhead</option>
            </select>
            <button
              type="button"
              disabled={unresolved.length > 0 || pagination !== 'ready' || isGeneratingReportPdf}
              onClick={printReport}
            >
              {pagination === 'measuring' ? 'Preparing pages...' : 'Print report'}
            </button>
            <button
              className="secondary"
              type="button"
              disabled={isGeneratingReportPdf || unresolved.length > 0}
              onClick={shareReportPdf}
            >
              {isGeneratingReportPdf ? 'Generating PDF…' : 'Share PDF'}
            </button>
          </div>
        </div>
      </header>
      {unresolved.length > 0 && <p role="status">Save valid calculation results before printing or exporting. Review {unresolved.map((item) => item.name).join(', ')}.</p>}

      {pagination === 'overflow' && <p role="alert">A report row is too tall for one page. Review the report before printing.</p>}
      <ReportDocument
        onPaginationChange={setPagination}
        report={selected}
        patient={selectedPatient}
        labProfile={labProfile}
        withoutLetterhead={
          reportPrintOption === 'without' ||
          reportPdfMode === 'without'
        }
        pdfExport={reportPdfMode !== null}
      />
    </div>
  );
}
