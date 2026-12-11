import React, { useMemo, useState } from 'react';
<<<<<<< HEAD
import { LuChartBar, LuCalendarDays, LuChevronLeft, LuChevronRight, LuCreditCard, LuLandmark, LuPrinter, LuReceiptText, LuSearch, LuShieldCheck, LuWalletCards } from 'react-icons/lu';
import { useApp } from '../../context/AppContext';
import { dateFromRecord, patientName } from '../../utils/helpers';
import DoctorIp from './DoctorIp';
import './BusinessReport.css';

const money = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(Number(value || 0));

=======
import { LuBarChart3, LuCalendarDays, LuChevronLeft, LuChevronRight, LuCreditCard, LuLandmark, LuMail, LuPrinter, LuReceiptText, LuSearch, LuShieldCheck, LuWalletCards } from 'react-icons/lu';
import { useApp } from '../../context/AppContext';
import { dateFromRecord, patientName } from '../../utils/helpers';
import './BusinessReport.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value || 0));
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
const dateKey = (value) => {
  const valueDate = dateFromRecord(value);
  if (!valueDate) return '';
  return `${valueDate.getFullYear()}-${String(valueDate.getMonth() + 1).padStart(2, '0')}-${String(valueDate.getDate()).padStart(2, '0')}`;
};
<<<<<<< HEAD

const todayKey = () => dateKey(new Date());
const shiftDate = (value, amount) => {
  const valueDate = dateFromRecord(value) || new Date();
  valueDate.setDate(valueDate.getDate() + amount);
  return dateKey(valueDate);
};
=======
const todayKey = () => dateKey(new Date());
const shiftDate = (value, amount) => { const valueDate = dateFromRecord(value) || new Date(); valueDate.setDate(valueDate.getDate() + amount); return dateKey(valueDate); };
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
const formatDate = (value) => (dateFromRecord(value) || new Date()).toLocaleDateString('en-GB');
const paymentKind = (method = '') => {
  const normalized = String(method).toLowerCase();
  if (normalized.includes('card')) return 'Card';
  if (normalized.includes('upi')) return 'UPI';
  if (normalized.includes('insurance')) return 'Insurance';
  return 'Cash';
};

export default function BusinessReport({ reports: propReports }) {
  const app = useApp();
  const reports = propReports || app.data.reports || [];
  const patients = app.data.patients || [];
  const [selectedDate, setSelectedDate] = useState(todayKey);
<<<<<<< HEAD
  const [showDoctorIp, setShowDoctorIp] = useState(false);
  const [query, setQuery] = useState('');
  const patientsById = useMemo(() => new Map(patients.map((patient) => [patient.id, patient])), [patients]);

  const payments = useMemo(() => reports
    .flatMap((report) => {
      const patient = patientsById.get(report.patientId) || report.patientSnapshot;
      if (Array.isArray(report.paymentHistory) && report.paymentHistory.length) {
        return report.paymentHistory.map((payment, index) => ({
          ...report,
          id: `${report.id}-payment-${index}`,
          paid: Number(payment.amount || 0),
          paymentMethod: payment.method || report.paymentMethod,
          paymentDate: payment.paidOn || payment.recordedAt,
          patient,
        }));
      }
      return Number(report.paid || 0) > 0 ? [{
        ...report,
        paid: Number(report.paid || 0),
        paymentDate: report.paidOn || report.registeredOn || report.createdOn || report.createdAt,
        patient,
      }] : [];
    })
    .filter((report) => Number(report.paid || 0) > 0)
    .filter((report) => dateKey(report.paymentDate) === selectedDate)
    .sort((a, b) => (dateFromRecord(b.paymentDate)?.getTime() || 0) - (dateFromRecord(a.paymentDate)?.getTime() || 0)), [reports, patientsById, selectedDate]);

  const shownRows = payments.filter((report) => {
    const haystack = [report.number, report.patient && patientName(report.patient), report.paymentMethod, report.patient?.reference].join(' ').toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });
  const totalIncome = payments.reduce((sum, report) => sum + Number(report.paid || 0), 0);
  const split = ['Cash', 'Card', 'UPI', 'Insurance'].reduce((result, method) => ({
    ...result,
    [method]: payments.filter((report) => paymentKind(report.paymentMethod) === method)
      .reduce((sum, report) => sum + Number(report.paid || 0), 0),
  }), {});
  const isToday = selectedDate === todayKey();
  const selectedDateLabel = formatDate(selectedDate);

  if (showDoctorIp) {
    return <DoctorIp onBack={() => setShowDoctorIp(false)} />;
  }

  return (
    <div className="page-container business-container">
      <header className="business-page-head">
        <h1>Daily business</h1>
        <div className="business-actions">
          <button className="business-action active" type="button"><LuChartBar /> Business Report</button>
          <button className="business-action" type="button" onClick={() => setShowDoctorIp(true)}>Doctor IP</button>
          <button className="business-icon-action" type="button" onClick={() => window.print()} title="Print business report"><LuPrinter /></button>
        </div>
      </header>

      <div className="business-date-bar">
        <button type="button" className="business-date-arrow" onClick={() => setSelectedDate((current) => shiftDate(current, -1))} aria-label="Previous day"><LuChevronLeft /></button>
        <label className="business-date-picker"><LuCalendarDays /><input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} /></label>
        <button type="button" className="business-date-arrow" onClick={() => setSelectedDate((current) => shiftDate(current, 1))} aria-label="Next day"><LuChevronRight /></button>
        {!isToday && <button type="button" className="business-today" onClick={() => setSelectedDate(todayKey())}>Today</button>}
      </div>

      <section className="business-income-card">
        <div className="business-income-top">
          <div><span>Total income</span><b>{money(totalIncome)}</b></div><i>+</i>
          <div><span>Collection charge</span><b>{money(0)}</b></div><i>−</i>
          <div><span>Expenses</span><b>{money(0)}</b></div><i>=</i>
          <div><span>Net income</span><b>{money(totalIncome)}</b></div>
          <div className="business-income-date"><small>{isToday ? 'Today' : 'Selected day'}</small><span>{selectedDateLabel}</span></div>
        </div>
        <div className="business-split"><strong>Total income split</strong><div className="business-split-items">
          <div><LuWalletCards className="cash" /><span>Cash</span><b>{money(split.Cash)}</b></div>
          <div><LuCreditCard className="card" /><span>Card</span><b>{money(split.Card)}</b></div>
          <div><LuLandmark className="upi" /><span>UPI</span><b>{money(split.UPI)}</b></div>
          <div><LuShieldCheck className="insurance" /><span>Insurance</span><b>{money(split.Insurance)}</b></div>
        </div></div>
      </section>

      <div className="business-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="true" className="selected"><LuReceiptText /> Payments <em>{payments.length}</em></button>
      </div>

      <section className="business-transactions">
        <div className="business-table-toolbar"><label><LuSearch /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search in page" /></label><span>Collected payments on {selectedDateLabel}</span></div>
        <div className="table-scroll"><table className="business-table"><thead><tr><th>Report no.</th><th>Patient name</th><th>Referred by</th><th>Date</th><th>Amount</th><th>Method</th><th>Status</th></tr></thead>
          <tbody>{shownRows.length ? shownRows.map((report) => {
            const paid = Number(report.paid || 0);
            return <tr key={report.id}><td><b>{report.number || '—'}</b></td><td>{report.patient ? patientName(report.patient) : 'Patient unavailable'}</td><td>{report.patient?.reference || 'Self'}</td><td>{formatDate(report.paymentDate)}</td><td><b>{money(paid)}</b></td><td><span className="business-method">{paymentKind(report.paymentMethod)}</span></td><td><span className="business-paid">Collected</span></td></tr>;
          }) : <tr><td colSpan="7" className="business-empty">No payments collected on this date.</td></tr>}</tbody>
          <tfoot><tr><td colSpan="4">Total income</td><td colSpan="3">{money(totalIncome)}</td></tr></tfoot>
        </table></div>
      </section>
    </div>
  );
=======
  const [activeTab, setActiveTab] = useState('transactions');
  const [query, setQuery] = useState('');
  const patientsById = useMemo(() => new Map(patients.map((patient) => [patient.id, patient])), [patients]);
  const payments = useMemo(() => reports.flatMap((report) => {
    const patient = patientsById.get(report.patientId) || report.patientSnapshot;
    if (Array.isArray(report.paymentHistory) && report.paymentHistory.length) return report.paymentHistory.map((payment, index) => ({ ...report, id: `${report.id}-payment-${index}`, paid: Number(payment.amount || 0), paymentMethod: payment.method || report.paymentMethod, paymentDate: payment.paidOn || payment.recordedAt, patient }));
    return Number(report.paid || 0) > 0 ? [{ ...report, paid: Number(report.paid || 0), paymentDate: report.paidOn || report.registeredOn || report.createdOn || report.createdAt, patient }] : [];
  }).filter((report) => Number(report.paid || 0) > 0).filter((report) => dateKey(report.paymentDate) === selectedDate).sort((a, b) => (dateFromRecord(b.paymentDate)?.getTime() || 0) - (dateFromRecord(a.paymentDate)?.getTime() || 0)), [reports, patientsById, selectedDate]);
  const bills = useMemo(() => reports.filter((report) => dateKey(report.registeredOn || report.createdOn || report.createdAt) === selectedDate).map((report) => ({ ...report, patient: patientsById.get(report.patientId) || report.patientSnapshot })), [reports, patientsById, selectedDate]);
  const shownRows = (activeTab === 'bills' ? bills : payments).filter((report) => [report.number, report.patient && patientName(report.patient), report.paymentMethod, report.patient?.reference].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const totalIncome = payments.reduce((sum, report) => sum + Number(report.paid || 0), 0);
  const split = ['Cash', 'Card', 'UPI', 'Insurance'].reduce((result, method) => ({ ...result, [method]: payments.filter((report) => paymentKind(report.paymentMethod) === method).reduce((sum, report) => sum + Number(report.paid || 0), 0) }), {});
  const isToday = selectedDate === todayKey();
  const selectedDateLabel = formatDate(selectedDate);

  return <div className="page-container business-container">
    <header className="business-page-head"><h1>Daily business</h1><div className="business-actions"><button className="business-action active" type="button"><LuBarChart3 /> Business Report</button><button className="business-action" type="button" disabled>Monthly Overview (BETA)</button><button className="business-icon-action" type="button" onClick={() => window.print()} title="Print business report"><LuPrinter /></button><button className="business-action" type="button" disabled><LuMail /> Email</button></div></header>
    <div className="business-date-bar"><button type="button" className="business-date-arrow" onClick={() => setSelectedDate((current) => shiftDate(current, -1))} aria-label="Previous day"><LuChevronLeft /></button><label className="business-date-picker"><LuCalendarDays /><input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} /></label><button type="button" className="business-date-arrow" onClick={() => setSelectedDate((current) => shiftDate(current, 1))} aria-label="Next day"><LuChevronRight /></button>{!isToday && <button type="button" className="business-today" onClick={() => setSelectedDate(todayKey())}>Today</button>}</div>
    <section className="business-income-card"><div className="business-income-top"><div><span>Total income</span><b>{money(totalIncome)}</b></div><i>+</i><div><span>Collection charge</span><b>{money(0)}</b></div><i>−</i><div><span>Expenses</span><b>{money(0)}</b></div><i>=</i><div><span>Net income</span><b>{money(totalIncome)}</b></div><div className="business-income-date"><small>{isToday ? 'Today' : 'Selected day'}</small><span>{selectedDateLabel}</span></div></div><div className="business-split"><strong>Total income split</strong><div className="business-split-items"><div><LuWalletCards className="cash" /><span>Cash</span><b>{money(split.Cash)}</b></div><div><LuCreditCard className="card" /><span>Card</span><b>{money(split.Card)}</b></div><div><LuLandmark className="upi" /><span>UPI</span><b>{money(split.UPI)}</b></div><div><LuShieldCheck className="insurance" /><span>Insurance</span><b>{money(split.Insurance)}</b></div></div></div></section>
    <div className="business-tabs" role="tablist"><button type="button" className={activeTab === 'transactions' ? 'selected' : ''} onClick={() => setActiveTab('transactions')}><LuReceiptText /> Payments <em>{payments.length}</em></button><button type="button" className={activeTab === 'bills' ? 'selected' : ''} onClick={() => setActiveTab('bills')}><LuCalendarDays /> Bills <em>{bills.length}</em></button></div>
    <section className="business-transactions"><div className="business-table-toolbar"><label><LuSearch /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search in page" /></label><span>{activeTab === 'transactions' ? 'Collected payments' : 'Bills registered'} on {selectedDateLabel}</span></div><div className="table-scroll"><table className="business-table"><thead><tr><th>Report no.</th><th>Patient name</th><th>Referred by</th><th>Date</th><th>Amount</th><th>Method</th><th>Status</th></tr></thead><tbody>{shownRows.length ? shownRows.map((report) => { const billed = Math.max(0, Number(report.fee || 0) - Number(report.discount || 0)); const paid = Number(report.paid || 0); const due = Math.max(0, billed - paid); const dateValue = activeTab === 'transactions' ? report.paymentDate : (report.registeredOn || report.createdOn || report.createdAt); return <tr key={report.id}><td><b>{report.number || '—'}</b></td><td>{report.patient ? patientName(report.patient) : 'Patient unavailable'}</td><td>{report.patient?.reference || 'Self'}</td><td>{formatDate(dateValue)}</td><td><b>{money(activeTab === 'transactions' ? paid : billed)}</b></td><td><span className="business-method">{paymentKind(report.paymentMethod)}</span></td><td>{activeTab === 'transactions' ? <span className="business-paid">Collected</span> : (due > 0 ? <span className="business-due">{money(due)} due</span> : <span className="business-paid">Paid</span>)}</td></tr>; }) : <tr><td colSpan="7" className="business-empty">No {activeTab === 'transactions' ? 'payments collected' : 'bills registered'} on this date.</td></tr>}</tbody>{activeTab === 'transactions' && <tfoot><tr><td colSpan="4">Total income</td><td colSpan="3">{money(totalIncome)}</td></tr></tfoot>}</table></div></section>
  </div>;
>>>>>>> 9de69181ab6d961ef21d157030920188b77ed59b
}
