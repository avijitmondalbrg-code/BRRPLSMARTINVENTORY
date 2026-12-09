
import React, { useState, useMemo } from 'react';
import { Invoice, PaymentRecord, UserRole } from '../types';
import { COMPANY_BANK_ACCOUNTS } from '../constants';
import { Search, Receipt as ReceiptIcon, Eye, Plus, X, Trash2, Edit, Download, Calendar, Filter, Banknote, Landmark, CreditCard, RotateCcw } from 'lucide-react';
import { Receipt } from './Receipt';

interface ReceiptsManagerProps {
  invoices: Invoice[];
  logo: string;
  signature: string | null;
  onUpdateInvoice?: (invoice: Invoice) => void;
  onDeleteReceipt?: (invoiceId: string, paymentId: string) => void;
  userRole: UserRole;
}

interface FlatReceipt extends PaymentRecord {
  invoiceId: string;
  patientName: string;
  invoice: Invoice;
}

const ONLINE_METHODS = ['UPI', 'Account Transfer', 'Credit Card', 'Debit Card'];

const isOnlineMethod = (method?: string) => {
  const m = (method || '').trim().toLowerCase();
  if (!m) return false;
  if (ONLINE_METHODS.some(om => om.toLowerCase() === m)) return true;
  return /online|gateway|upi|rtgs|neft|imps|card|net\s*banking/.test(m);
};

const matchesPaymentMode = (method: string | undefined, filter: string) => {
  if (!filter || filter === 'ALL') return true;
  if (filter === 'ONLINE_ALL') return isOnlineMethod(method);
  return (method || '').trim().toLowerCase() === filter.trim().toLowerCase();
};

const getModeBadgeClass = (method?: string) => {
  const m = (method || '').trim().toLowerCase();
  if (m === 'cash') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (m === 'cheque') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (isOnlineMethod(method)) return 'bg-blue-50 text-blue-700 border-blue-200';
  return 'bg-purple-50 text-purple-700 border-purple-200';
};

export const ReceiptsManager: React.FC<ReceiptsManagerProps> = ({ invoices, logo, signature, onUpdateInvoice, onDeleteReceipt, userRole }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [paymentModeFilter, setPaymentModeFilter] = useState<string>('ALL');
  const [selectedReceipt, setSelectedReceipt] = useState<FlatReceipt | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingReceipt, setEditingReceipt] = useState<FlatReceipt | null>(null);

  // Form State
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [method, setMethod] = useState<PaymentRecord['method']>('Cash');
  const [bankDetails, setBankDetails] = useState('');
  const [note, setNote] = useState('');

  const allReceipts: FlatReceipt[] = useMemo(() => {
    const receipts: FlatReceipt[] = [];
    (invoices || []).forEach(inv => {
      (inv.payments || []).forEach(pay => {
        receipts.push({ ...pay, invoiceId: inv.id, patientName: inv.patientName, invoice: inv });
      });
    });
    return receipts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [invoices]);

  const availableIndividualModes = useMemo(() => {
    const standardModes = ['Cash', 'Cheque', 'UPI', 'Account Transfer', 'Credit Card', 'Debit Card', 'EMI', 'Advance', 'Credit Note'];
    const set = new Set<string>(standardModes);
    allReceipts.forEach(r => {
      if (r.method && r.method.trim()) {
        set.add(r.method.trim());
      }
    });
    return Array.from(set);
  }, [allReceipts]);

  const filteredReceipts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allReceipts.filter(r => {
      const matchSearch = !q ||
                          r.id.toLowerCase().includes(q) ||
                          r.patientName.toLowerCase().includes(q) ||
                          r.invoiceId.toLowerCase().includes(q) ||
                          (r.bankDetails || '').toLowerCase().includes(q) ||
                          (r.method || '').toLowerCase().includes(q);
      const matchesStart = !startDate || r.date >= startDate;
      const matchesEnd = !endDate || r.date <= endDate;
      const matchesMode = matchesPaymentMode(r.method, paymentModeFilter);
      return matchSearch && matchesStart && matchesEnd && matchesMode;
    });
  }, [allReceipts, searchTerm, startDate, endDate, paymentModeFilter]);

  const receiptStats = useMemo(() => {
    return filteredReceipts.reduce(
      (acc, r) => {
        const amt = Number(r.amount) || 0;
        const m = (r.method || '').trim().toLowerCase();
        acc.totalAmount += amt;
        acc.count += 1;
        if (m === 'cash') {
          acc.cashTotal += amt;
        } else if (m === 'cheque') {
          acc.chequeTotal += amt;
        } else if (isOnlineMethod(r.method)) {
          acc.onlineTotal += amt;
        } else {
          acc.otherTotal += amt;
        }
        return acc;
      },
      { totalAmount: 0, count: 0, cashTotal: 0, chequeTotal: 0, onlineTotal: 0, otherTotal: 0 }
    );
  }, [filteredReceipts]);

  const hasActiveFilters = Boolean(searchTerm || startDate || endDate || paymentModeFilter !== 'ALL');

  const applyTodayFilter = () => {
    const today = new Date().toISOString().split('T')[0];
    setStartDate(today);
    setEndDate(today);
  };

  const applyThisMonthFilter = () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const today = now.toISOString().split('T')[0];
    setStartDate(firstDay);
    setEndDate(today);
  };

  const resetAllFilters = () => {
    setSearchTerm('');
    setStartDate('');
    setEndDate('');
    setPaymentModeFilter('ALL');
  };

  const exportToCSV = () => {
    const escapeCSV = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
    const headers = ['Receipt No', 'Date', 'Invoice Ref', 'Patient Name', 'Amount', 'Method', 'Bank Node', 'Memo'];
    const rows = filteredReceipts.map(r => [
      escapeCSV(r.id),
      escapeCSV(r.date),
      escapeCSV(r.invoiceId),
      escapeCSV(r.patientName),
      r.amount.toFixed(2),
      escapeCSV(r.method),
      escapeCSV(r.bankDetails || 'Direct'),
      escapeCSV(r.note || '')
    ]);
    rows.push([
      escapeCSV('TOTAL'),
      escapeCSV(startDate || endDate ? `${startDate || 'Start'} to ${endDate || 'Today'}` : 'All Dates'),
      escapeCSV(`${receiptStats.count} Receipts`),
      escapeCSV(paymentModeFilter === 'ONLINE_ALL' ? 'Online (All)' : paymentModeFilter),
      receiptStats.totalAmount.toFixed(2),
      '',
      '',
      ''
    ]);

    const csvContent = '\uFEFF' + [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    const modeSlug = paymentModeFilter === 'ALL' ? 'all_modes' : paymentModeFilter.toLowerCase().replace(/\s+/g, '_');
    link.setAttribute("href", url);
    link.setAttribute("download", `receipts_report_${modeSlug}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const resetForm = () => {
    setSelectedInvoiceId('');
    setAmount(0);
    setDate(new Date().toISOString().split('T')[0]);
    setMethod('Cash');
    setBankDetails('');
    setNote('');
    setEditingReceipt(null);
  };

  const handleOpenCreate = () => {
    resetForm();
    setShowCreateModal(true);
  };

  const handleOpenEdit = (receipt: FlatReceipt) => {
    setEditingReceipt(receipt);
    setSelectedInvoiceId(receipt.invoiceId);
    setAmount(receipt.amount);
    setDate(receipt.date);
    setMethod(receipt.method);
    setBankDetails(receipt.bankDetails || '');
    setNote(receipt.note || '');
    setShowCreateModal(true);
  };

  const handleSaveReceipt = () => {
      if (!selectedInvoiceId || amount < 0 || !onUpdateInvoice) return;
      
      const targetInvoice = invoices.find(i => i.id === selectedInvoiceId);
      if (!targetInvoice) return;

      let updatedPayments: PaymentRecord[];

      if (editingReceipt) {
        updatedPayments = targetInvoice.payments.map(p => 
          p.id === editingReceipt.id 
            ? { ...p, amount, date, method, note: note || "", bankDetails: bankDetails || "" } 
            : p
        );
      } else {
        const newPayment: PaymentRecord = { 
          id: `PAY-${Date.now()}`, 
          date, 
          amount, 
          method, 
          note: note || "", 
          bankDetails: bankDetails || "" 
        };
        updatedPayments = [...targetInvoice.payments, newPayment];
      }

      const totalPaid = updatedPayments.reduce((sum, p) => sum + p.amount, 0);
      const balanceDue = Math.max(0, targetInvoice.finalTotal - totalPaid);
      
      onUpdateInvoice({ 
        ...targetInvoice, 
        payments: updatedPayments, 
        balanceDue, 
        paymentStatus: balanceDue <= 1 ? 'Paid' : (totalPaid > 0 ? 'Partial' : 'Unpaid') 
      });

      setShowCreateModal(false);
      resetForm();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6 print:hidden">
       <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2"><ReceiptIcon className="text-primary" /> Collection Registry</h2>
            <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">Payment & Receipt Ledger</p>
        </div>
        <div className="flex gap-2">
            <button onClick={exportToCSV} className="bg-green-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold shadow hover:bg-green-700 transition uppercase text-[10px] tracking-widest"><Download size={18} /> Export CSV</button>
            {userRole === 'admin' && onUpdateInvoice && (
                <button onClick={handleOpenCreate} className="bg-primary text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold shadow hover:bg-teal-800 transition uppercase text-[10px] tracking-widest"><Plus size={20} /> New Receipt</button>
            )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-3">
          <div className="relative md:col-span-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input type="text" placeholder="Search Receipt ID, Patient, Invoice or Bank..." className="w-full pl-10 pr-4 py-2 border rounded-xl outline-none focus:ring-2 focus:ring-primary text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}/>
          </div>

          <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-100 md:col-span-3">
              <Filter size={15} className="text-gray-400 shrink-0" />
              <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest shrink-0">Mode:</span>
              <select
                className="bg-transparent text-xs font-bold text-gray-700 outline-none w-full cursor-pointer"
                value={paymentModeFilter}
                onChange={(e) => setPaymentModeFilter(e.target.value)}
                aria-label="Filter by payment mode"
              >
                <option value="ALL">All Payment Modes</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="ONLINE_ALL">Online (All: UPI / Bank / Card)</option>
                {availableIndividualModes
                  .filter(m => !['Cash', 'Cheque'].includes(m))
                  .map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
              </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-100 md:col-span-5">
              <Calendar size={16} className="text-gray-400 shrink-0"/>
              <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest shrink-0">Date:</span>
              <input type="date" className="bg-transparent text-xs font-bold outline-none" value={startDate} onChange={e=>setStartDate(e.target.value)} aria-label="Start date" />
              <span className="text-gray-300">-</span>
              <input type="date" className="bg-transparent text-xs font-bold outline-none" value={endDate} onChange={e=>setEndDate(e.target.value)} aria-label="End date" />
              {(startDate || endDate) && <button onClick={()=>{setStartDate(''); setEndDate('');}} className="text-red-500 p-1 hover:bg-red-50 rounded" title="Clear dates"><X size={14}/></button>}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest mr-1">Quick Mode:</span>
            {[
              { id: 'ALL', label: 'All' },
              { id: 'Cash', label: 'Cash' },
              { id: 'Cheque', label: 'Cheque' },
              { id: 'ONLINE_ALL', label: 'Online (UPI/Bank/Card)' },
              { id: 'UPI', label: 'UPI' },
              { id: 'Account Transfer', label: 'Bank Transfer' },
              { id: 'Credit Card', label: 'Card' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPaymentModeFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                  paymentModeFilter === tab.id
                    ? 'bg-[#3159a6] text-white border-[#3159a6] shadow-sm'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button type="button" onClick={applyTodayFilter} className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 transition">Today</button>
            <button type="button" onClick={applyThisMonthFilter} className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 transition">This Month</button>
            {hasActiveFilters && (
              <button type="button" onClick={resetAllFilters} className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-50 text-red-600 hover:bg-red-100 transition flex items-center gap-1">
                <RotateCcw size={12} /> Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Filtered Collection</p>
          <p className="text-xl font-black text-gray-800 mt-1">₹{receiptStats.totalAmount.toLocaleString('en-IN')}</p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">{receiptStats.count} {receiptStats.count === 1 ? 'receipt' : 'receipts'}</p>
        </div>

        <button
          type="button"
          onClick={() => setPaymentModeFilter(prev => prev === 'Cash' ? 'ALL' : 'Cash')}
          className={`text-left p-4 rounded-xl border shadow-sm transition ${paymentModeFilter === 'Cash' ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-200' : 'bg-white hover:bg-gray-50'}`}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 flex items-center gap-1.5"><Banknote size={13} /> Cash</p>
          <p className="text-xl font-black text-emerald-700 mt-1">₹{receiptStats.cashTotal.toLocaleString('en-IN')}</p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">{paymentModeFilter === 'Cash' ? 'Click to show all' : 'Click to filter Cash'}</p>
        </button>

        <button
          type="button"
          onClick={() => setPaymentModeFilter(prev => prev === 'Cheque' ? 'ALL' : 'Cheque')}
          className={`text-left p-4 rounded-xl border shadow-sm transition ${paymentModeFilter === 'Cheque' ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-200' : 'bg-white hover:bg-gray-50'}`}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 flex items-center gap-1.5"><Landmark size={13} /> Cheque</p>
          <p className="text-xl font-black text-amber-700 mt-1">₹{receiptStats.chequeTotal.toLocaleString('en-IN')}</p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">{paymentModeFilter === 'Cheque' ? 'Click to show all' : 'Click to filter Cheque'}</p>
        </button>

        <button
          type="button"
          onClick={() => setPaymentModeFilter(prev => prev === 'ONLINE_ALL' ? 'ALL' : 'ONLINE_ALL')}
          className={`text-left p-4 rounded-xl border shadow-sm transition ${paymentModeFilter === 'ONLINE_ALL' ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-200' : 'bg-white hover:bg-gray-50'}`}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-blue-600 flex items-center gap-1.5"><CreditCard size={13} /> Online (UPI / Bank / Card)</p>
          <p className="text-xl font-black text-blue-700 mt-1">₹{receiptStats.onlineTotal.toLocaleString('en-IN')}</p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">{paymentModeFilter === 'ONLINE_ALL' ? 'Click to show all' : 'Click to filter Online'}</p>
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden border">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
              <thead className="bg-gray-50 text-gray-600 font-black text-[10px] uppercase tracking-widest border-b">
                  <tr><th className="p-4">Receipt No</th><th className="p-4">Date</th><th className="p-4">Invoice Ref</th><th className="p-4">Patient Name</th><th className="p-4">Payment Mode</th><th className="p-4 text-right">Amount</th><th className="p-4 text-center">Actions</th></tr>
              </thead>
              <tbody className="divide-y text-sm">
                  {filteredReceipts.length === 0 ? (
                      <tr><td colSpan={7} className="p-12 text-center text-gray-400 italic">No collection records found for the selected filter.</td></tr>
                  ) : filteredReceipts.map(receipt => (
                      <tr key={receipt.id} className="hover:bg-gray-50 transition">
                          <td className="p-4 font-mono text-xs text-teal-700 font-bold">{receipt.id}</td>
                          <td className="p-4 text-gray-600 whitespace-nowrap">{new Date(receipt.date).toLocaleDateString('en-IN')}</td>
                          <td className="p-4 text-gray-500 font-medium">
                            <a 
                              href={`?view=billing&invoiceId=${encodeURIComponent(receipt.invoiceId)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#3159a6] hover:underline cursor-pointer"
                              title="Open in Patient Billing (Right click to open in new tab)"
                            >
                              {receipt.invoiceId}
                            </a>
                          </td>
                          <td className="p-4 font-bold text-gray-800">{receipt.patientName}</td>
                          <td className="p-4">
                            <div className="flex flex-col items-start gap-0.5">
                              <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border whitespace-nowrap ${getModeBadgeClass(receipt.method)}`}>
                                {receipt.method}
                              </span>
                              {receipt.bankDetails && (
                                <span className="text-[10px] text-gray-400 font-medium">{receipt.bankDetails}</span>
                              )}
                            </div>
                          </td>
                          <td className="p-4 text-right font-black text-teal-700">₹{receipt.amount.toLocaleString('en-IN')}</td>
                          <td className="p-4">
                              <div className="flex justify-center items-center gap-1.5">
                                  <button onClick={() => setSelectedReceipt(receipt)} className="p-1.5 text-teal-600 hover:bg-teal-50 rounded transition" title="View/Print Receipt"><Eye size={18}/></button>
                                  {userRole === 'admin' && (
                                    <>
                                      <button onClick={() => handleOpenEdit(receipt)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition" title="Modify Record"><Edit size={18}/></button>
                                      {onDeleteReceipt && (
                                          <button onClick={() => { if(window.confirm("Permanently delete this payment record? This will increase the balance due.")) onDeleteReceipt(receipt.invoiceId, receipt.id); }} className="p-1.5 text-red-500 hover:bg-red-50 rounded transition" title="Delete Permanent"><Trash2 size={18}/></button>
                                      )}
                                    </>
                                  )}
                              </div>
                          </td>
                      </tr>
                  ))}
              </tbody>
          </table>
        </div>
      </div>

      {showCreateModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md flex flex-col max-h-[90vh] overflow-hidden animate-fade-in my-auto">
                  <div className={`p-5 text-white flex justify-between items-center font-black uppercase tracking-widest flex-shrink-0 ${editingReceipt ? 'bg-blue-600' : 'bg-primary'}`}>
                    <h3 className="ml-2">{editingReceipt ? 'Modify' : 'New'} Payment Receipt</h3>
                    <button onClick={() => setShowCreateModal(false)} className="hover:rotate-90 transition-transform"><X size={24}/></button>
                  </div>
                  
                  <div className="p-8 space-y-5 overflow-y-auto custom-scrollbar bg-gray-50/30">
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Target Invoice Selection *</label>
                        <select 
                          className="w-full border-2 border-gray-100 p-4 rounded-xl focus:border-teal-500 outline-none transition-all font-bold text-gray-700 bg-white shadow-sm" 
                          value={selectedInvoiceId} 
                          onChange={e => { setSelectedInvoiceId(e.target.value); if(!editingReceipt) setAmount(invoices.find(i=>i.id===e.target.value)?.balanceDue || 0); }}
                          disabled={!!editingReceipt}
                        >
                          <option value="">-- Choose Patient Invoice --</option>
                          {invoices.map(inv => <option key={inv.id} value={inv.id}>{inv.id} • {inv.patientName} (Due: ₹{inv.balanceDue})</option>)}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Collection Date</label>
                          <input type="date" className="w-full border-2 border-gray-100 p-3.5 rounded-xl focus:border-teal-500 outline-none font-bold text-gray-700 bg-white shadow-sm" value={date} onChange={e=>setDate(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Payment Method</label>
                          <select className="w-full border-2 border-gray-100 p-3.5 rounded-xl outline-none focus:border-teal-500 font-bold text-gray-700 bg-white shadow-sm" value={method} onChange={e => setMethod(e.target.value as any)}>
                            <option value="Cash">Cash Ledger</option>
                            <option value="UPI">UPI Digital</option>
                            <option value="Account Transfer">Bank RTGS/IMPS</option>
                            <option value="Cheque">Bank Cheque</option>
                            <option value="Credit Card">Card Swipe</option>
                            <option value="EMI">Consumer Finance</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Company Bank Node</label>
                        <select className="w-full border-2 border-gray-100 p-3.5 rounded-xl outline-none focus:border-teal-500 font-bold text-teal-700 bg-white shadow-sm" value={bankDetails} onChange={e => setBankDetails(e.target.value)}>
                          <option value="">-- No Bank (Direct Cash) --</option>
                          {COMPANY_BANK_ACCOUNTS.map(bank => <option key={bank.name} value={bank.name}>{bank.name}</option>)}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Amount to Record (INR) *</label>
                        <div className="relative">
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-teal-600 text-xl">₹</span>
                          <input 
                            type="number" 
                            className="w-full pl-10 border-2 border-gray-100 p-5 rounded-xl font-black text-3xl text-teal-800 focus:border-teal-500 outline-none bg-white shadow-inner" 
                            value={amount || ''} 
                            onChange={e => setAmount(Number(e.target.value))} 
                            placeholder="0.00" 
                          />
                        </div>
                      </div>
                      
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Entry Memo / Reference</label>
                        <input 
                          type="text" 
                          className="w-full border-2 border-gray-100 p-3 rounded-xl focus:border-teal-500 outline-none font-medium text-gray-600 bg-white shadow-sm" 
                          value={note} 
                          onChange={e => setNote(e.target.value)} 
                          placeholder="Transaction ID or internal note..." 
                        />
                      </div>
                  </div>

                  <div className="p-6 bg-gray-50 border-t border-gray-100 flex-shrink-0">
                    <button onClick={handleSaveReceipt} className={`w-full text-white font-black py-4 rounded-2xl shadow-xl transition-all active:scale-95 uppercase tracking-[0.3em] text-[10px] ${editingReceipt ? 'bg-blue-600 hover:bg-blue-700' : 'bg-green-600 hover:bg-green-700'}`}>
                      {editingReceipt ? 'Confirm Change' : 'Finalize Money Receipt'}
                    </button>
                  </div>
              </div>
          </div>
      )}
      </div>

      {selectedReceipt && <Receipt payment={selectedReceipt} invoice={selectedReceipt.invoice} onClose={() => setSelectedReceipt(null)} logo={logo} signature={signature} />}
    </div>
  );
};
