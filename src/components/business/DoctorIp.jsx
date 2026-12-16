import React, { useEffect, useState } from 'react';
import { LuArrowLeft, LuChevronRight, LuCircleAlert, LuPrinter, LuRefreshCw, LuWalletCards } from 'react-icons/lu';
import { api } from '../../api';
import { useApp } from '../../context/AppContext';
import './DoctorIp.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value || 0));
const isoDate = (date) => date.toISOString().slice(0, 10);
const startOfMonth = () => isoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const today = () => isoDate(new Date());
const payoutTimestamp = (value) => `${value}T12:00:00.000Z`;
const idempotencyKey = () => globalThis.crypto?.randomUUID?.() || `doctor-ip-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const blankPayout = (paidAt = today()) => ({ amount: '', method: 'Cash', reference: '', notes: '', paidAt });

export default function DoctorIp({ onBack }) {
  const { currentUser, setNotice } = useApp();
  const [filters, setFilters] = useState({ startDate: startOfMonth(), endDate: today(), doctorId: '' });
  const [summary, setSummary] = useState(null);
  const [details, setDetails] = useState(null);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState('');
  const [payout, setPayout] = useState(blankPayout());
  const [settling, setSettling] = useState(false);
  const canRecordPayout = ['administrator', 'billing'].includes(currentUser?.role);
  const query = () => Object.fromEntries(Object.entries(filters).filter(([, value]) => value));

  const loadSummary = async () => {
    setLoading(true); setError('');
    try { setSummary(await api.getDoctorIpSummary(query())); }
    catch (err) { setError(err.message || 'Unable to load doctor IP data.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { loadSummary(); }, [filters.startDate, filters.endDate, filters.doctorId]);
  useEffect(() => { setPayout((current) => ({ ...current, paidAt: filters.endDate })); }, [filters.endDate]);

  useEffect(() => {
    if (!filters.doctorId) {
      setSelectedDoctor(null);
      setDetails(null);
      return;
    }
    const doctor = summary?.summaries?.find((row) => row.doctor.id === filters.doctorId);
    if (doctor) openDetails(doctor);
  }, [filters.doctorId, filters.startDate, filters.endDate, summary]);

  const openDetails = async (doctor) => {
    setSelectedDoctor(doctor); setDetails(null); setDetailsLoading(true); setError('');
    try { setDetails(await api.getDoctorIpDetails(doctor.doctor.id, query())); }
    catch (err) { setError(err.message || 'Unable to load doctor details.'); }
    finally { setDetailsLoading(false); }
  };

  const refreshSelectedDoctor = async () => {
    if (!selectedDoctor) return;
    await Promise.all([loadSummary(), openDetails(selectedDoctor)]);
  };

  const submitPayout = async (event) => {
    event.preventDefault();
    if (!selectedDoctor) return;
    setError('');
    try {
      await api.recordDoctorIpPayout(selectedDoctor.doctor.id, { ...payout, idempotencyKey: idempotencyKey() });
      setPayout({ amount: '', method: 'Cash', reference: '', notes: '' });
      await Promise.all([loadSummary(), openDetails(selectedDoctor)]);
    } catch (err) {
      setNotice({ type: 'error', message: err.message || 'Unable to record payout.' });
    }
  };

  const settleOutstanding = async () => {
    const amount = Number(payout.amount || 0);
    const outstanding = Number(details?.outstandingBalance || 0);
    if (!selectedDoctor || amount <= 0 || outstanding <= 0 || settling) return;
    if (amount > outstanding) {
      setError(`Settlement amount cannot exceed the selected period outstanding balance of ${money(outstanding)}.`);
      return;
    }
    const period = `${filters.startDate} to ${filters.endDate}`;
    if (!window.confirm(`Settle ${money(amount)} IP for ${selectedDoctor.doctor.name} for ${period}? This creates a permanent payout record.`)) return;
    setSettling(true); setError('');
    try {
      await api.recordDoctorIpPayout(selectedDoctor.doctor.id, {
        amount: amount.toFixed(2),
        method: payout.method,
        reference: payout.reference.trim() || `IP settlement ${period}`,
        notes: [payout.notes.trim(), `Settled outstanding IP for ${period}.`].filter(Boolean).join(' '),
        // The selected range's end date makes this settlement visible in that same daily/monthly view.
        paidAt: payoutTimestamp(filters.endDate),
        idempotencyKey: idempotencyKey(),
      });
      setPayout(blankPayout(filters.endDate));
      await refreshSelectedDoctor();
    } catch (err) { setError(err.message || 'Unable to settle the outstanding IP.'); }
    finally { setSettling(false); }
  };

  const selectThisMonth = () => setFilters((current) => ({ ...current, startDate: startOfMonth(), endDate: today() }));
  const selectPreviousMonth = () => {
    const now = new Date();
    setFilters((current) => ({ ...current, startDate: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)), endDate: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)) }));
  };

  const printDoctorIp = () => window.print();

  return <div className="page-container doctor-ip-container">
    <header className="doctor-ip-head"><div><button type="button" className="doctor-ip-back" onClick={onBack}><LuArrowLeft /> Business reports</button><h1>Doctor IP</h1><p>IP is calculated only from collected, discounted test amounts. It is not a payment instruction.</p></div><button type="button" className="doctor-ip-refresh" onClick={loadSummary} disabled={loading}><LuRefreshCw /> Refresh</button></header>
    <section className="doctor-ip-filters"><label>From<input type="date" value={filters.startDate} onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))} /></label><label>To<input type="date" value={filters.endDate} min={filters.startDate} onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))} /></label><label>Doctor<select value={filters.doctorId} onChange={(e) => setFilters((f) => ({ ...f, doctorId: e.target.value }))}><option value="">All doctors</option>{summary?.summaries?.map((row) => <option value={row.doctor.id} key={row.doctor.id}>{row.doctor.name}</option>)}</select></label><div className="doctor-ip-period-actions"><button type="button" onClick={selectThisMonth}>This month</button><button type="button" onClick={selectPreviousMonth}>Previous month</button></div></section>
    {error && <div className="doctor-ip-error"><LuCircleAlert /> {error}</div>}
    {loading ? <div className="doctor-ip-state">Loading doctor IP…</div> : !summary?.summaries?.length ? <div className="doctor-ip-state">No referring-doctor IP activity was found for this period.</div> : <><div className="table-scroll"><table className="doctor-ip-table"><thead><tr><th>Doctor</th><th>Eligible collections</th><th>IP earned</th><th>IP paid</th><th>Outstanding</th><th /></tr></thead><tbody>{summary.summaries.map((row) => <tr key={row.doctor.id}><td><b>{row.doctor.name}</b><small>{row.doctor.doctorCode} · Current rate {row.doctor.currentReferralPercentage}%</small>{row.missingRateTransactionCount > 0 && <em className="doctor-ip-warning">{row.missingRateTransactionCount} transaction(s) require a historical rate</em>}</td><td>{money(row.eligibleCollections)}</td><td>{money(row.ipEarned)}</td><td>{money(row.ipPaid)}</td><td><b>{money(row.outstandingBalance)}</b></td><td><button type="button" className="doctor-ip-detail-button" onClick={() => openDetails(row)}>Details <LuChevronRight /></button></td></tr>)}</tbody></table></div>{summary.selfTransactions?.length > 0 && <p className="doctor-ip-self"><LuCircleAlert /> {summary.selfTransactions.length} Self booking payment/refund transaction(s) were excluded from doctor IP.</p>}</>}
    {selectedDoctor && <section className="doctor-ip-details"><header><div><h2>{selectedDoctor.doctor.name}</h2><p>{filters.startDate} to {filters.endDate}</p></div><div className="doctor-ip-detail-actions"><button type="button" className="doctor-ip-refresh" onClick={printDoctorIp} disabled={detailsLoading || !details}><LuPrinter /> Print</button><button type="button" className="doctor-ip-back" onClick={() => { setSelectedDoctor(null); setDetails(null); }}>Close</button></div></header>{detailsLoading ? <div className="doctor-ip-state">Loading details…</div> : details && <><div className="doctor-ip-metrics"><div><span>Period eligible</span><b>{money(details.eligibleCollections)}</b></div><div><span>Period earned</span><b>{money(details.ipEarned)}</b></div><div><span>Period paid</span><b>{money(details.ipPaid)}</b></div><div><span>Period outstanding</span><b>{money(details.outstandingBalance)}</b></div></div><h3>Booking IP transactions</h3>{details.bookings.length ? <div className="table-scroll"><table className="doctor-ip-table"><thead><tr><th>Booking</th><th>Rate</th><th>Eligible collected</th><th>IP</th><th>Transactions</th></tr></thead><tbody>{details.bookings.map((booking) => <tr key={booking.reportId}><td><b>{booking.reportNumber}</b><small>{booking.patient}</small></td><td>{booking.rateStatus === 'rate_required' ? <em className="doctor-ip-warning">Rate required</em> : `${booking.rateApplied}%`}</td><td>{money(booking.eligibleCollections)}</td><td>{money(booking.ipEarned)}</td><td>{booking.transactions.map((tx) => <small className={tx.transactionType === 'refund' ? 'doctor-ip-refund' : ''} key={tx._id}>{new Date(tx.paidAt).toLocaleDateString('en-IN')} · {tx.transactionType} {money(tx.ipEligibleAmount)} → IP {money(tx.ipAmount)}</small>)}</td></tr>)}</tbody></table></div> : <div className="doctor-ip-state">No doctor-IP transactions in this period.</div>}<div className="doctor-ip-payout-grid"><section><h3>Payout history</h3>{details.payouts.length ? <ul className="doctor-ip-payouts">{details.payouts.map((row) => <li key={row._id}><span>{new Date(row.paidAt).toLocaleDateString('en-IN')} · {row.method}{row.reference ? ` · ${row.reference}` : ''}</span><b>{money(row.amount)}</b></li>)}</ul> : <p className="doctor-ip-empty">No payouts recorded for this period.</p>}</section>{canRecordPayout && <form className="doctor-ip-payout-form" onSubmit={submitPayout}><h3><LuWalletCards /> Record payout</h3><label>Amount<input required type="number" min="0.01" step="0.01" value={payout.amount} onChange={(e) => setPayout((p) => ({ ...p, amount: e.target.value }))} /></label><label>Paid on<input required type="date" value={payout.paidAt} onChange={(e) => setPayout((p) => ({ ...p, paidAt: e.target.value }))} /></label><label>Method<select value={payout.method} onChange={(e) => setPayout((p) => ({ ...p, method: e.target.value }))}>{['Cash', 'UPI', 'Card', 'Net Banking', 'Other'].map((method) => <option key={method}>{method}</option>)}</select></label><label>Reference<input value={payout.reference} onChange={(e) => setPayout((p) => ({ ...p, reference: e.target.value }))} /></label><label>Note<textarea value={payout.notes} onChange={(e) => setPayout((p) => ({ ...p, notes: e.target.value }))} /></label><button type="button" className="doctor-ip-settle-button" disabled={settling || Number(payout.amount) <= 0 || Number(details.outstandingBalance) <= 0} onClick={settleOutstanding}>{settling ? 'Settling…' : `Settle entered amount (Outstanding ${money(details.outstandingBalance)})`}</button><button type="submit" disabled={settling}>Record custom payout</button></form>}</div></>}</section>}
  </div>;
}
