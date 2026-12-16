import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { patientName, date } from '../../utils/helpers';
import { planReportPages, splitReportPage } from '../../utils/reportPagination';
import { getApplicableReferenceRange, isAbnormalNumericResult } from '../../utils/genderReferenceRanges';
import { DoctorSignature, LetterheadLogo } from '../common/Icons';
import ReportBarcode from './ReportBarcode';
import {
  findWidalPanels,
  readWidalMatrix,
  WIDAL_DILUTIONS,
  WIDAL_PARAMETERS,
} from '../../utils/widalResult';
import { finalReportRows } from '../../utils/reportRows';
import './ReportDocument.css';

const reportTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function formatReportedOn({ reportedOn, finalisedAt }) {
  const value = String(reportedOn || date()).trim();
  const reportedDate = value.replace(/^(\d{2})\/(\d{2})\/(\d{4})\b/, '$1-$2-$3');
  if (!finalisedAt || /\d{1,2}:\d{2}/.test(value)) return reportedDate;

  const timestamp = new Date(finalisedAt);
  if (Number.isNaN(timestamp.getTime())) return reportedDate;

  return `${reportedDate}, ${reportTimeFormat.format(timestamp)}`;
}

function formatPatientCardValue(value) {
  return String(value ?? '').split(/([0-9]+)/).map((part, index) =>
    index % 2 === 0 ? part : <span className="patient-card-digits" key={index}>{part}</span>
  );
}

function formatReportPatientName(patient) {
  return patientName({
    ...patient,
    name: String(patient.name ?? '')
      .toLowerCase()
      .replace(/(^|[\s-])\p{L}/gu, (initial) => initial.toUpperCase()),
  });
}

function WidalReportSection({ matrix, result }) {
  return (
    <section className="widal-report-section">
      <h2>Immunology &amp; Serology</h2>
      <h3>Widal Test</h3>
      <table className="report-table widal-report-table">
        <thead>
          <tr>
            <th>Test Description</th>
            {WIDAL_DILUTIONS.map((dilution) => <th key={dilution}>{dilution}</th>)}
          </tr>
        </thead>
        <tbody>
          {WIDAL_PARAMETERS.filter(({ label }) => Object.values(matrix[label]).some(Boolean)).map(({ label }) => (
            <tr key={label}>
              <td>{label}</td>
              {WIDAL_DILUTIONS.map((dilution) => (
                <td key={dilution} className="widal-reaction">{matrix[label][dilution]}</td>
              ))}
            </tr>
          ))}
          {result && <tr className="widal-final-report-result">
            <td colSpan="7">Result: {result.toUpperCase()}</td>
          </tr>}
        </tbody>
      </table>
    </section>
  );
}

export default function ReportDocument({
  report,
  patient,
  labProfile = {},
  withoutLetterhead = false,
  pdfExport = false,
  onPaginationChange,
}) {
  const stackRef = useRef(null);
  // Partial finalisation never removes booked rows.  It supplies their existing
  // IDs separately so preview, PDF and print can select the same saved result
  // rows before pagination without changing the report record itself.
  const printableReport = useMemo(() => {
    return {
      ...(report || {}),
      tests: finalReportRows(report),
    };
  }, [report]);
  const initial = useMemo(() => planReportPages(printableReport), [printableReport, withoutLetterhead, pdfExport]);
  const [layout, setLayout] = useState(null);
  const measured = layout?.initial === initial ? layout : null;
  const pages = measured?.pages || initial;
  const widalPanels = useMemo(() => findWidalPanels(printableReport), [printableReport]);

  useEffect(() => {
    let mounted = true;
    document.fonts?.ready.then(() => { if (mounted) setLayout(null); });
    const reflow = () => setLayout(null);
    window.addEventListener('resize', reflow);
    return () => { mounted = false; window.removeEventListener('resize', reflow); };
  }, [initial]);

  useLayoutEffect(() => {
    if (!stackRef.current || measured?.ready) return;
    const sheets = Array.from(stackRef.current.querySelectorAll('.report-paper'));
    const overflowingPages = sheets.flatMap((sheet, index) => {
      const table = sheet.querySelector('.report-table');
      const end = sheet.querySelector('.report-end');
      const signature = sheet.querySelector('.signature');
      const footerTop = Math.min(signature.getBoundingClientRect().top, end?.getBoundingClientRect().top ?? Infinity);
      return table.getBoundingClientRect().bottom > footerTop - 4 ? [index] : [];
    });
    if (!overflowingPages.length) {
      setLayout({ initial, pages, ready: true });
      return;
    }
    const next = overflowingPages.reduceRight((plan, index) => splitReportPage(plan, index), pages);
    if (next === pages) {
      setLayout({ initial, pages, ready: true, overflow: true });
      return;
    }
    const frame = requestAnimationFrame(() => setLayout({ initial, pages: next }));
    return () => cancelAnimationFrame(frame);
  }, [initial, measured, pages]);

  const paginationState = measured?.overflow ? 'overflow' : measured?.ready ? 'ready' : 'measuring';
  useLayoutEffect(() => {
    onPaginationChange?.(paginationState);
  }, [paginationState, onPaginationChange]);

  if (!report || !patient) return null;
  const isPartialReport = Boolean(report.isPartial) && ['Final', 'Completed'].includes(report.status);

  const labPhones =
    labProfile.phones && labProfile.phones.length
      ? labProfile.phones.join(' · ')
      : '9554448906 · 6307342505 · 8601463398';
  const labEmail = labProfile.email || 'ccpath11@gmail.com';
  const labAddress =
    labProfile.address ||
    'Shop No. 17, City Trade Centre, Lakhperabagh Chauraha, Barabanki - 225001';
  const labSignatory =
    labProfile.authorisedSignatory || 'Dr. Sanjay Singh, MBBS, MD Pathologist';

  return (
    <div
      ref={stackRef}
      data-pagination-state={paginationState}
      className={`report-stack ${withoutLetterhead ? 'without-letterhead' : ''
        } ${pdfExport ? 'pdf-export' : ''}`}
    >
      {pages.map((chunk, index) => {
        const last = index === pages.length - 1;
        const continued = index > 0 && pages[index - 1].sectionIndex === chunk.sectionIndex;
        const isTestStart = !continued;
        const department = String(chunk.department || '').trim();
        const baseHeading =
          department &&
            department.toLowerCase() !== 'general' &&
            department.toLowerCase() !== String(chunk.title || '').trim().toLowerCase()
            ? `${department} : ${chunk.title}`
            : chunk.title;
        const heading = baseHeading + (continued ? ' (Continued)' : '');
        const chunkRowKeys = new Set(chunk.rows.map(({ row }) => String(row.reportItemId || row._id || row.name || '')));
        const widalPanel = widalPanels.find((panel) =>
          [...panel.rowKeys].every((key) => chunkRowKeys.has(key)));
        const widalData = widalPanel ? readWidalMatrix(widalPanel) : null;
        const isWidalSection = Boolean(widalData?.persisted);
        // const continued = index > 0 && pages[index - 1].sectionIndex === chunk.sectionIndex;
        // const heading = chunk.title + (continued ? ' (Continued)' : '');
        return (
          <article
            key={index}
            className={`report-paper ${isTestStart ? 'first-page' : 'continuation-page'
              }`}
          >
            <div className="report-art" aria-hidden="true">
              <img
                className="report-letterhead-image"
                src={`${import.meta.env.BASE_URL}report-letterhead.jpg`}
                alt=""
              />
              <div className="report-letterhead-clear-area" />
            </div>
            <div className="report-watermark" aria-hidden="true" />
            <div className="report-content">
              {isTestStart ? (
                <>
                  <header className="report-letterhead">
                    <div className="report-letterhead-brand">
                      <LetterheadLogo />
                      <span>
                        <b>Cell Cited</b>
                        <strong>
                          Pathology Lab <em>(CCPL)</em>
                        </strong>
                      </span>
                    </div>
                    <div className="report-letterhead-contact">
                      <b>
                        Pathology <i>•</i> Health Care
                      </b>
                      <span>{labPhones}</span>
                      <small>{labEmail}</small>
                    </div>
                    <p>{labAddress}</p>
                  </header>
                  <section className="patient-card">
                    <div>
                      <p>
                        <b>Patient ID</b>
                        <span>: {formatPatientCardValue(patient.id)}</span>
                      </p>
                      <p>
                        <b>Patient Name</b>
                        <span>
                          : <span className="report-patient-name">{formatPatientCardValue(formatReportPatientName(patient))}</span>
                        </span>
                      </p>
                      <p>
                        <b>Mobile No</b>
                        <span>: {formatPatientCardValue(patient.mobile)}</span>
                      </p>
                      <p>
                        <b>Age / Gender</b>
                        <span>
                          : {formatPatientCardValue(patient.age)} {formatPatientCardValue(patient.ageUnit || 'Years')} /{' '}
                          {formatPatientCardValue(String(patient.gender || '').toUpperCase())}
                        </span>
                      </p>
                      <p>
                        <b>Referred By</b>
                        <span>: {formatPatientCardValue(patient.reference || 'Self')}</span>
                      </p>
                    </div>
                    <div>
                      <p>
                        <b>Report No.</b>
                        <span>: {formatPatientCardValue(report.number)}</span>
                      </p>
                      <p>
                        <b>Reported On</b>
                        <span>: {formatPatientCardValue(formatReportedOn(report))}</span>
                      </p>
                      <p>
                        <b>Sample Type</b>
                        <span>: {formatPatientCardValue(report.sampleType || patient?.sampleType || 'Blood')}</span>
                      </p>
                      <p>
                        <b>Address</b>
                        <span>: {formatPatientCardValue(patient.address)}</span>
                      </p>
                      <ReportBarcode reportNumber={report.number} />
                    </div>
                  </section>
                  <div className="report-title">
                    <span>{isPartialReport ? 'Partial Laboratory Result' : 'Laboratory Examination Report'}</span>
                    <small>Verified laboratory result</small>
                  </div>
                </>
              ) : (
                <div className="continuation-title">
                  <b>Report No. : {report.number} · <span className="report-patient-name">{formatReportPatientName(patient)}</span> ({patient.id})</b>
                </div>
              )}
              {!isWidalSection && <div className="report-department-heading">{heading}</div>}
              {isWidalSection ? (
                <WidalReportSection matrix={widalData.matrix} result={widalData.result} />
              ) : <table className="report-table">
                <thead>
                  <tr>
                    <th>Test Description</th>
                    <th>
                      <span className="report-observed">
                        <span className="report-observed-value"> value</span>
                      </span>
                    </th>
                    <th>Units</th>
                    <th>Biological Reference Range</th>
                  </tr>
                </thead>
                <tbody>
                  {chunk.rows.map(({ row: test, key, continuation }) => {
                    const rawDisplay = test.resultDisplay;
                    const hasDisplay = rawDisplay !== undefined && rawDisplay !== null && String(rawDisplay).trim() !== '';
                    const observed = continuation
                      ? (rawDisplay ?? '')
                      : (hasDisplay ? rawDisplay : (test.value ?? ''));
                    const hasObserved = observed !== undefined && observed !== null && String(observed).trim() !== '';
                    const referenceRange = getApplicableReferenceRange(test, patient, test.range, {
                      finalized: ['Final', 'Completed'].includes(report.status),
                    });
                    const isAbnormal = !continuation && isAbnormalNumericResult(observed, referenceRange);
                    const narrative = test.testType === 'document' || test.inputType === 'multiline' ||
                      test.resultConfig?.control === 'document' || String(observed ?? '').length > 200;
                    return (
                      <React.Fragment key={key}>
                        <tr
                          data-report-item-id={continuation ? undefined : test.reportItemId}
                        >
                          <td>
                            <b className="report-test-name">{(test.name || 'Investigation').toUpperCase()}{continuation ? ' (Continued)' : ''}</b>
                            {/* {!continuation && <small>Method / As per laboratory protocol</small>} */}
                          </td>
                          <td>
                            <span className="report-observed">
                              {!narrative && <b className="report-observed-value" style={{ fontWeight: isAbnormal ? 700 : 400 }}>{hasObserved ? observed : (continuation ? '' : '—')}</b>}
                            </span>
                          </td>
                          <td>{continuation ? '' : test.unit}</td>
                          <td>{continuation ? '' : referenceRange}</td>
                        </tr>
                        {((narrative && hasObserved) || test.remark) && <tr className="report-narrative-row">
                          <td colSpan="4">
                            {narrative && hasObserved && <div>{observed}</div>}
                            {test.remark && <small className="report-row-remark">{test.remark}</small>}
                          </td>
                        </tr>}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>}
              {last && (
                <div className="report-end">End of Report</div>
              )}
              <footer className="signature">
                <span className="signature-image">
                  <DoctorSignature />
                </span>
                <b>Pathologist</b>
                <strong>{labSignatory}</strong>
                <small>Computer-generated report · Authorised signatory</small>
              </footer>
            </div>
            <div className="report-page-number">
              Page {index + 1} of {pages.length}
            </div>
          </article>
        );
      })}
    </div>
  );
}
