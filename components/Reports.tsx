import React, { useState, useMemo } from 'react';
import { Invoice, InvoiceItem, HearingAid, UserRole } from '../types';
import {
  FileSpreadsheet,
  Download,
  Printer,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Package,
  IndianRupee,
  TrendingUp,
  Layers,
  ExternalLink
} from 'lucide-react';

interface ReportsProps {
  invoices: Invoice[];
  inventory?: HearingAid[];
  userRole: UserRole;
  logo?: string;
}

type ReportTab = 'hearing-aid-sales';
type MetricMode = 'QTY' | 'AMOUNT' | 'TAXABLE';
type CategoryFilter = 'HEARING_AIDS' | 'ALL';
type GroupMode = 'PRODUCT' | 'BRAND';

interface CellDetailEntry {
  invoiceId: string;
  date: string;
  patientName: string;
  brand: string;
  model: string;
  serialNumber: string;
  qty: number;
  taxableValue: number;
  totalAmount: number;
}

interface MatrixProductRow {
  key: string;
  productName: string;
  brand: string;
  dayQty: number[];      // index 1..31
  dayAmount: number[];   // index 1..31
  dayTaxable: number[];  // index 1..31
  dayDetails: CellDetailEntry[][]; // index 1..31
  totalQty: number;
  totalAmount: number;
  totalTaxable: number;
}

const NON_HEARING_AID_BRANDS = new Set([
  'battery 13',
  'battery 675',
  'battery 312',
  'battery 10',
  'instrument',
  'shonakotha slot',
]);

const KNOWN_HEARING_AID_BRANDS = new Set([
  'phonak',
  'resound',
  'signia',
  'unitron',
  'alps',
  'widex',
  'oticon',
  'starkey',
  'bernafon',
  'siemens',
  'interton',
  'hansaton',
  'rexton',
  'beltone',
  'audifon',
]);

const isHearingAidLineItem = (item: InvoiceItem): boolean => {
  const brandLower = (item.brand || '').trim().toLowerCase();
  const modelLower = (item.model || '').trim().toLowerCase();

  if (NON_HEARING_AID_BRANDS.has(brandLower)) return false;
  if (/battery|charger|dome|wax\s*guard|tube|mold|mould|ear\s*tip|repair|servicing|audiometry|consultation|slot/i.test(`${brandLower} ${modelLower}`) && !KNOWN_HEARING_AID_BRANDS.has(brandLower)) {
    return false;
  }

  // Inventory items (non-MAN-) or HSN 90214090 or known hearing aid brands
  if (item.hearingAidId && !item.hearingAidId.startsWith('MAN-')) return true;
  if ((item.hsnCode || '').trim() === '90214090') return true;
  if (KNOWN_HEARING_AID_BRANDS.has(brandLower)) return true;

  return false;
};

const parseYearMonthDay = (dateStr?: string): { year: number; month: number; day: number } | null => {
  if (!dateStr) return null;
  const clean = dateStr.split('T')[0].trim();
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(clean);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    };
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
  };
};

const pad2 = (n: number) => String(n).padStart(2, '0');

export const Reports: React.FC<ReportsProps> = ({ invoices }) => {
  const [activeReport] = useState<ReportTab>('hearing-aid-sales');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  });
  const [metricMode, setMetricMode] = useState<MetricMode>('QTY');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('HEARING_AIDS');
  const [groupMode, setGroupMode] = useState<GroupMode>('PRODUCT');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCell, setSelectedCell] = useState<{
    productName: string;
    day: number;
    entries: CellDetailEntry[];
  } | null>(null);

  const { year, month, daysInMonth, periodStartLabel, periodEndLabel, monthTitle } = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    const y = Number(yStr) || new Date().getFullYear();
    const m = Number(mStr) || new Date().getMonth() + 1;
    const totalDays = new Date(y, m, 0).getDate();
    const monthName = new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return {
      year: y,
      month: m,
      daysInMonth: totalDays,
      periodStartLabel: `01-${pad2(m)}-${y}`,
      periodEndLabel: `${pad2(totalDays)}-${pad2(m)}-${y}`,
      monthTitle: monthName,
    };
  }, [selectedMonth]);

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setSelectedMonth(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  };

  const setCurrentMonth = () => {
    const now = new Date();
    setSelectedMonth(`${now.getFullYear()}-${pad2(now.getMonth() + 1)}`);
  };

  const setLastMonth = () => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    setSelectedMonth(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  };

  const { rows, availableBrands } = useMemo(() => {
    const productMap = new Map<string, MatrixProductRow>();
    const brandSet = new Set<string>();

    (invoices || []).forEach(inv => {
      if (!inv || inv.status === 'Cancelled') return;
      const parsed = parseYearMonthDay(inv.date);
      if (!parsed) return;
      if (parsed.year !== year || parsed.month !== month) return;
      const day = parsed.day;
      if (day < 1 || day > 31) return;

      (inv.items || []).forEach(item => {
        if (categoryFilter === 'HEARING_AIDS' && !isHearingAidLineItem(item)) {
          return;
        }

        const rawBrand = (item.brand || '').trim();
        const rawModel = (item.model || '').trim();
        if (rawBrand) brandSet.add(rawBrand);

        if (brandFilter !== 'ALL' && rawBrand.toLowerCase() !== brandFilter.toLowerCase()) {
          return;
        }

        const displayName =
          groupMode === 'BRAND'
            ? (rawBrand || rawModel || 'Unspecified Brand')
            : [rawBrand, rawModel].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Unnamed Product';

        const key = displayName.toLowerCase();
        if (searchTerm.trim() && !key.includes(searchTerm.trim().toLowerCase())) {
          return;
        }

        const qty = Number(item.qty) > 0 ? Number(item.qty) : 1;
        const totalAmt = Number(item.totalAmount) || 0;
        const taxableAmt = Number(item.taxableValue) || totalAmt;

        let row = productMap.get(key);
        if (!row) {
          row = {
            key,
            productName: displayName,
            brand: rawBrand,
            dayQty: Array(32).fill(0),
            dayAmount: Array(32).fill(0),
            dayTaxable: Array(32).fill(0),
            dayDetails: Array.from({ length: 32 }, () => []),
            totalQty: 0,
            totalAmount: 0,
            totalTaxable: 0,
          };
          productMap.set(key, row);
        }

        row.dayQty[day] += qty;
        row.dayAmount[day] += totalAmt;
        row.dayTaxable[day] += taxableAmt;
        row.totalQty += qty;
        row.totalAmount += totalAmt;
        row.totalTaxable += taxableAmt;

        row.dayDetails[day].push({
          invoiceId: inv.id,
          date: inv.date,
          patientName: inv.patientName,
          brand: rawBrand,
          model: rawModel,
          serialNumber: item.serialNumber || 'N/A',
          qty,
          taxableValue: taxableAmt,
          totalAmount: totalAmt,
        });
      });
    });

    const sortedRows = Array.from(productMap.values()).sort((a, b) =>
      a.productName.localeCompare(b.productName, undefined, { sensitivity: 'base' })
    );

    return {
      rows: sortedRows,
      availableBrands: Array.from(brandSet).sort((a, b) => a.localeCompare(b)),
    };
  }, [invoices, year, month, categoryFilter, groupMode, brandFilter, searchTerm]);

  const totals = useMemo(() => {
    const colQty = Array(32).fill(0);
    const colAmount = Array(32).fill(0);
    const colTaxable = Array(32).fill(0);
    let grandQty = 0;
    let grandAmount = 0;
    let grandTaxable = 0;
    let topProduct: { name: string; qty: number; amount: number } | null = null;

    rows.forEach(r => {
      for (let d = 1; d <= 31; d++) {
        colQty[d] += r.dayQty[d];
        colAmount[d] += r.dayAmount[d];
        colTaxable[d] += r.dayTaxable[d];
      }
      grandQty += r.totalQty;
      grandAmount += r.totalAmount;
      grandTaxable += r.totalTaxable;

      if (
        !topProduct ||
        (metricMode === 'QTY' ? r.totalQty > topProduct.qty : r.totalAmount > topProduct.amount)
      ) {
        topProduct = { name: r.productName, qty: r.totalQty, amount: r.totalAmount };
      }
    });

    return { colQty, colAmount, colTaxable, grandQty, grandAmount, grandTaxable, topProduct };
  }, [rows, metricMode]);

  const getCellValue = (row: MatrixProductRow, day: number) => {
    if (metricMode === 'QTY') return row.dayQty[day];
    if (metricMode === 'TAXABLE') return row.dayTaxable[day];
    return row.dayAmount[day];
  };

  const getRowTotal = (row: MatrixProductRow) => {
    if (metricMode === 'QTY') return row.totalQty;
    if (metricMode === 'TAXABLE') return row.totalTaxable;
    return row.totalAmount;
  };

  const getColTotal = (day: number) => {
    if (metricMode === 'QTY') return totals.colQty[day];
    if (metricMode === 'TAXABLE') return totals.colTaxable[day];
    return totals.colAmount[day];
  };

  const getGrandTotal = () => {
    if (metricMode === 'QTY') return totals.grandQty;
    if (metricMode === 'TAXABLE') return totals.grandTaxable;
    return totals.grandAmount;
  };

  const formatMetricValue = (val: number, showZero = false) => {
    if (!val && !showZero) return '';
    if (metricMode === 'QTY') return String(val);
    return Math.round(val).toLocaleString('en-IN');
  };

  const formatExportNumeric = (val: number) => {
    if (metricMode === 'QTY') return val;
    return Number(val.toFixed(2));
  };

  const exportToExcel = () => {
    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    const metricLabel =
      metricMode === 'QTY'
        ? 'Units (Qty)'
        : metricMode === 'TAXABLE'
        ? 'Taxable Value (INR)'
        : 'Sales Value (INR)';

    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const bodyRowsHtml =
      rows.length > 0
        ? rows
            .map(
              (r, idx) => `
          <tr>
            <td style="border:1px solid #000;text-align:center;padding:4px;">${idx + 1}</td>
            <td style="border:1px solid #000;text-align:left;padding:4px;font-weight:bold;">${escapeHtml(r.productName)}</td>
            ${days
              .map(d => {
                const v = getCellValue(r, d);
                return `<td style="border:1px solid #000;text-align:right;padding:4px;">${v > 0 ? formatExportNumeric(v) : ''}</td>`;
              })
              .join('')}
            <td style="border:1px solid #000;text-align:right;padding:4px;font-weight:bold;background:#f1f5f9;">${formatExportNumeric(getRowTotal(r))}</td>
          </tr>`
            )
            .join('')
        : `<tr><td colspan="34" style="border:1px solid #000;text-align:center;padding:12px;">No sales records found for this period.</td></tr>`;

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="UTF-8" />
          <style>
            table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
          </style>
        </head>
        <body>
          <table>
            <thead>
              <tr>
                <th rowspan="2" style="border:1px solid #000;background:#d9e1f2;padding:6px;text-align:center;vertical-align:middle;">Sl No</th>
                <th rowspan="2" style="border:1px solid #000;background:#d9e1f2;padding:6px;text-align:center;vertical-align:middle;min-width:220px;">Product Name (${escapeHtml(metricLabel)})</th>
                <th colspan="31" style="border:1px solid #000;background:#d9e1f2;padding:6px;text-align:center;font-size:13pt;">Sales Report for the period of ${periodStartLabel} to ${periodEndLabel}</th>
                <th rowspan="2" style="border:1px solid #000;background:#d9e1f2;padding:6px;text-align:center;vertical-align:middle;">Total</th>
              </tr>
              <tr>
                ${days
                  .map(
                    d =>
                      `<th style="border:1px solid #000;background:#d9e1f2;padding:4px;text-align:center;min-width:34px;">${d}</th>`
                  )
                  .join('')}
              </tr>
            </thead>
            <tbody>
              ${bodyRowsHtml}
            </tbody>
            <tfoot>
              <tr>
                <td style="border:1px solid #000;background:#ffff00;padding:5px;font-weight:bold;"></td>
                <td style="border:1px solid #000;background:#ffff00;padding:5px;font-weight:bold;">Total</td>
                ${days
                  .map(
                    d =>
                      `<td style="border:1px solid #000;background:#ffff00;padding:5px;text-align:right;font-weight:bold;">${formatExportNumeric(getColTotal(d))}</td>`
                  )
                  .join('')}
                <td style="border:1px solid #000;background:#ffff00;padding:5px;text-align:right;font-weight:bold;">${formatExportNumeric(getGrandTotal())}</td>
              </tr>
            </tfoot>
          </table>
        </body>
      </html>`;

    const blob = new Blob(['\uFEFF', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Hearing_Aid_Sales_Report_${selectedMonth}_${metricMode.toLowerCase()}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportToCSV = () => {
    const escapeCSV = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    const titleRow = [
      '',
      `Sales Report for the period of ${periodStartLabel} to ${periodEndLabel}`,
      ...days.map(() => ''),
      ''
    ];
    const headerRow = ['Sl No', 'Product Name', ...days.map(String), 'Total'];
    const dataRows = rows.map((r, idx) => [
      idx + 1,
      escapeCSV(r.productName),
      ...days.map(d => {
        const v = getCellValue(r, d);
        return v > 0 ? formatExportNumeric(v) : '';
      }),
      formatExportNumeric(getRowTotal(r))
    ]);
    const totalRow = [
      '',
      escapeCSV('Total'),
      ...days.map(d => formatExportNumeric(getColTotal(d))),
      formatExportNumeric(getGrandTotal())
    ];

    const csv = '\uFEFF' + [titleRow, headerRow, ...dataRows, totalRow].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Hearing_Aid_Sales_Report_${selectedMonth}_${metricMode.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const dayColumns = Array.from({ length: 31 }, (_, i) => i + 1);

  return (
    <div className="space-y-6">
      {/* Segment Header */}
      <div className="flex flex-wrap justify-between items-center gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
              <FileSpreadsheet className="text-[#3159a6]" /> Reports
            </h2>
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-widest bg-blue-50 text-[#3159a6] border border-blue-200">
              Sales &amp; Finance Only
            </span>
          </div>
          <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">
            Sales &amp; Finance Management Reporting Suite
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportToExcel}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold shadow transition uppercase text-[10px] tracking-widest"
          >
            <Download size={16} /> Export Excel
          </button>
          <button
            type="button"
            onClick={exportToCSV}
            className="bg-slate-700 hover:bg-slate-800 text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold shadow transition uppercase text-[10px] tracking-widest"
          >
            <Download size={16} /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="bg-[#3159a6] hover:bg-[#254687] text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold shadow transition uppercase text-[10px] tracking-widest"
          >
            <Printer size={16} /> Print Report
          </button>
        </div>
      </div>

      {/* Sub-report Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3 print:hidden">
        <button
          type="button"
          className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-2 ${
            activeReport === 'hearing-aid-sales'
              ? 'bg-[#3159a6] text-white shadow'
              : 'bg-white text-gray-600 border hover:bg-gray-50'
          }`}
        >
          <Package size={15} />
          1. Hearing Aid Sales Report
        </button>
      </div>

      {/* Filter & Controls Toolbar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border space-y-3 print:hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Month Selector */}
          <div className="md:col-span-4 flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
            <Calendar size={16} className="text-[#3159a6] shrink-0" />
            <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest shrink-0">Month:</span>
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1 rounded hover:bg-gray-200 text-gray-600"
              title="Previous Month"
            >
              <ChevronLeft size={15} />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="bg-transparent text-xs font-black text-gray-800 outline-none flex-1 min-w-0 cursor-pointer"
              aria-label="Select Report Month"
            />
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1 rounded hover:bg-gray-200 text-gray-600"
              title="Next Month"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Search Product */}
          <div className="md:col-span-4 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search Product or Model..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-8 py-2 border rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#3159a6]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Brand Filter */}
          <div className="md:col-span-4 flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
            <Layers size={15} className="text-gray-400 shrink-0" />
            <span className="text-[10px] font-black uppercase text-gray-400 tracking-widest shrink-0">Brand:</span>
            <select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="bg-transparent text-xs font-bold text-gray-700 outline-none w-full cursor-pointer"
            >
              <option value="ALL">All Brands</option>
              {availableBrands.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Toggle Pills Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-3">
            {/* Metric Toggle */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
              <span className="text-[10px] font-black uppercase text-gray-500 px-2">Show:</span>
              {[
                { id: 'QTY' as MetricMode, label: 'Units (Qty)' },
                { id: 'AMOUNT' as MetricMode, label: 'Sales Amount (₹)' },
                { id: 'TAXABLE' as MetricMode, label: 'Taxable (₹)' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMetricMode(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    metricMode === opt.id
                      ? 'bg-[#3159a6] text-white shadow-sm'
                      : 'text-gray-600 hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Grouping Toggle */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
              <span className="text-[10px] font-black uppercase text-gray-500 px-2">Group By:</span>
              {[
                { id: 'PRODUCT' as GroupMode, label: 'Product (Brand + Model)' },
                { id: 'BRAND' as GroupMode, label: 'Brand Wise' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGroupMode(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    groupMode === opt.id
                      ? 'bg-[#3159a6] text-white shadow-sm'
                      : 'text-gray-600 hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Category Filter */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
              {[
                { id: 'HEARING_AIDS' as CategoryFilter, label: 'Hearing Aids Only' },
                { id: 'ALL' as CategoryFilter, label: 'All Billed Items' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    categoryFilter === opt.id
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'text-gray-600 hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={setCurrentMonth}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 transition"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={setLastMonth}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 transition"
            >
              Last Month
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
        <div className="bg-white p-4 rounded-xl border shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Report Period</p>
          <p className="text-base font-black text-slate-800 mt-1">{monthTitle}</p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">{periodStartLabel} to {periodEndLabel}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-blue-600 flex items-center gap-1">
            <Package size={13} /> Total Units Sold
          </p>
          <p className="text-2xl font-black text-[#3159a6] mt-1">{totals.grandQty.toLocaleString('en-IN')}</p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">Across {rows.length} {groupMode === 'BRAND' ? 'brands' : 'products'}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 flex items-center gap-1">
            <IndianRupee size={13} /> Total Sales Value
          </p>
          <p className="text-2xl font-black text-emerald-700 mt-1">₹{Math.round(totals.grandAmount).toLocaleString('en-IN')}</p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">Taxable: ₹{Math.round(totals.grandTaxable).toLocaleString('en-IN')}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 flex items-center gap-1">
            <TrendingUp size={13} /> Top Selling
          </p>
          <p className="text-sm font-black text-slate-800 mt-1 truncate" title={totals.topProduct?.name || 'N/A'}>
            {totals.topProduct ? totals.topProduct.name : 'No sales yet'}
          </p>
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">
            {totals.topProduct
              ? `${totals.topProduct.qty} units • ₹${Math.round(totals.topProduct.amount).toLocaleString('en-IN')}`
              : 'Select another month'}
          </p>
        </div>
      </div>

      {/* Spreadsheet-style Matrix Report Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-300 overflow-hidden print:border-black print:rounded-none print:shadow-none">
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-semibold print:hidden">
          <span>
            Showing: <strong className="text-slate-700">{metricMode === 'QTY' ? 'Quantity (Units Sold)' : metricMode === 'TAXABLE' ? 'Taxable Sales Value (₹)' : 'Total Sales Value (₹)'}</strong>
          </span>
          <span>Click any non-zero cell to view Patient &amp; Invoice details</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs text-slate-900">
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className="sticky left-0 z-20 bg-[#d9e1f2] border border-slate-400 px-2.5 py-2 text-center font-bold text-slate-900 w-12 min-w-[48px]"
                >
                  Sl No
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[48px] z-20 bg-[#d9e1f2] border border-slate-400 px-3 py-2 text-center font-bold text-slate-900 min-w-[210px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]"
                >
                  Product Name
                </th>
                <th
                  colSpan={31}
                  className="bg-[#d9e1f2] border border-slate-400 px-4 py-2 text-center font-bold text-sm text-slate-900 tracking-wide"
                >
                  Sales Report for the period of {periodStartLabel} to {periodEndLabel}
                </th>
                <th
                  rowSpan={2}
                  className="sticky right-0 z-20 bg-[#d9e1f2] border border-slate-400 px-3 py-2 text-center font-bold text-slate-900 min-w-[76px] shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.12)]"
                >
                  Total
                </th>
              </tr>
              <tr>
                {dayColumns.map(day => {
                  const isBeyondMonth = day > daysInMonth;
                  return (
                    <th
                      key={day}
                      className={`border border-slate-400 px-1.5 py-1.5 text-center font-bold min-w-[36px] ${
                        isBeyondMonth
                          ? 'bg-[#cfd7ea] text-slate-400'
                          : 'bg-[#d9e1f2] text-slate-900'
                      }`}
                    >
                      {day}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={34} className="border border-slate-300 py-14 px-6 text-center text-slate-400 italic text-sm">
                    No {categoryFilter === 'HEARING_AIDS' ? 'Hearing Aid' : 'Product'} sales found for {monthTitle}.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.key} className="group hover:bg-blue-50/40 transition-colors">
                    <td className="sticky left-0 z-10 bg-white group-hover:bg-blue-50/60 border border-slate-300 px-2 py-1.5 text-center font-medium text-slate-700">
                      {idx + 1}
                    </td>
                    <td
                      className="sticky left-[48px] z-10 bg-white group-hover:bg-blue-50/60 border border-slate-300 px-3 py-1.5 text-left font-bold text-slate-800 whitespace-nowrap shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]"
                      title={row.productName}
                    >
                      {row.productName}
                    </td>
                    {dayColumns.map(day => {
                      const val = getCellValue(row, day);
                      const isBeyondMonth = day > daysInMonth;
                      const hasValue = val > 0;
                      const details = row.dayDetails[day];
                      return (
                        <td
                          key={day}
                          onClick={() => {
                            if (hasValue && details.length > 0) {
                              setSelectedCell({ productName: row.productName, day, entries: details });
                            }
                          }}
                          title={
                            hasValue
                              ? `${row.productName} on ${pad2(day)}-${pad2(month)}-${year}: ${row.dayQty[day]} unit(s), ₹${Math.round(row.dayAmount[day]).toLocaleString('en-IN')} (Click for details)`
                              : undefined
                          }
                          className={`border border-slate-300 px-1.5 py-1.5 text-right tabular-nums ${
                            isBeyondMonth ? 'bg-slate-50/70' : ''
                          } ${
                            hasValue
                              ? 'font-bold text-[#3159a6] bg-blue-50/30 hover:bg-blue-100/70 cursor-pointer'
                              : 'text-slate-300'
                          }`}
                        >
                          {hasValue ? formatMetricValue(val) : ''}
                        </td>
                      );
                    })}
                    <td className="sticky right-0 z-10 bg-slate-50 group-hover:bg-blue-50 border border-slate-300 px-3 py-1.5 text-right font-black text-slate-900 tabular-nums shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                      {formatMetricValue(getRowTotal(row), true)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            <tfoot>
              <tr className="bg-[#ffff00] font-bold text-slate-900">
                <td className="sticky left-0 z-10 bg-[#ffff00] border border-slate-400 px-2 py-2 text-center"></td>
                <td className="sticky left-[48px] z-10 bg-[#ffff00] border border-slate-400 px-3 py-2 text-left font-black shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]">
                  Total
                </td>
                {dayColumns.map(day => {
                  const colTotal = getColTotal(day);
                  return (
                    <td
                      key={day}
                      className="bg-[#ffff00] border border-slate-400 px-1.5 py-2 text-right font-bold tabular-nums"
                    >
                      {formatMetricValue(colTotal, true)}
                    </td>
                  );
                })}
                <td className="sticky right-0 z-10 bg-[#ffff00] border border-slate-400 px-3 py-2 text-right font-black tabular-nums shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.12)]">
                  {formatMetricValue(getGrandTotal(), true)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Cell Drill-down Modal */}
      {selectedCell && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border">
            <div className="bg-[#3159a6] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base uppercase tracking-wide">{selectedCell.productName}</h3>
                <p className="text-xs text-blue-100 font-semibold mt-0.5">
                  Sales Breakdown for {pad2(selectedCell.day)}-{pad2(month)}-{year}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 transition"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-black border-b">
                    <th className="p-3">Invoice No</th>
                    <th className="p-3">Patient Name</th>
                    <th className="p-3">Serial No</th>
                    <th className="p-3 text-center">Qty</th>
                    <th className="p-3 text-right">Taxable</th>
                    <th className="p-3 text-right">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {selectedCell.entries.map((entry, idx) => (
                    <tr key={`${entry.invoiceId}-${idx}`} className="hover:bg-slate-50">
                      <td className="p-3 font-bold">
                        <a
                          href={`?view=billing&invoiceId=${encodeURIComponent(entry.invoiceId)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#3159a6] hover:underline inline-flex items-center gap-1"
                          title="Open Invoice in New Tab"
                        >
                          {entry.invoiceId}
                          <ExternalLink size={11} />
                        </a>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">{entry.patientName}</td>
                      <td className="p-3 font-mono text-slate-600">{entry.serialNumber}</td>
                      <td className="p-3 text-center font-bold">{entry.qty}</td>
                      <td className="p-3 text-right text-slate-600">₹{Math.round(entry.taxableValue).toLocaleString('en-IN')}</td>
                      <td className="p-3 text-right font-black text-emerald-700">₹{Math.round(entry.totalAmount).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 px-6 py-3 border-t flex justify-between items-center text-xs font-bold text-slate-600">
              <span>
                Total Units: {selectedCell.entries.reduce((s, e) => s + e.qty, 0)}
              </span>
              <span>
                Total Amount: ₹{Math.round(selectedCell.entries.reduce((s, e) => s + e.totalAmount, 0)).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
