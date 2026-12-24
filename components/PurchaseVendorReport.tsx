import React, { useMemo, useState } from 'react';
import { PurchaseRecord, Vendor } from '../types';
import { COMPANY_NAME, COMPANY_ADDRESS, COMPANY_PHONES, CLINIC_GSTIN } from '../constants';
import {
  Calendar, Users, Search, Download, Printer, FileText, Package,
  TrendingUp, IndianRupee, X, Layers, Building2, Tag, MapPin, BarChart3, ArrowRight, RotateCcw
} from 'lucide-react';

interface PurchaseVendorReportProps {
  vendors: Vendor[];
  purchases: PurchaseRecord[];
  logo: string;
}

type ReportViewMode = 'vendor' | 'invoice' | 'detail';

interface VendorOption {
  key: string;
  id?: string;
  name: string;
  gstin?: string;
  address?: string;
  count: number;
}

interface VendorSummaryRow {
  vendorKey: string;
  vendorId: string;
  vendorName: string;
  gstin: string;
  address: string;
  invoiceCount: number;
  unitCount: number;
  totalMrp: number;
  totalDiscount: number;
  totalPurchase: number;
  marginDiff: number;
  marginPct: number;
  sharePct: number;
  lastDate: string;
  brands: string[];
}

interface InvoiceSummaryRow {
  key: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string;
  vendorKey: string;
  vendorName: string;
  unitCount: number;
  itemsLabel: string;
  totalMrp: number;
  totalDiscount: number;
  totalPurchase: number;
  marginDiff: number;
  locations: string[];
  entryBy: string;
}

const toDateInput = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const normalizeDate = (raw?: string): string => {
  if (!raw) return '';
  return raw.slice(0, 10);
};

const formatDateIN = (raw?: string): string => {
  if (!raw) return '-';
  const normalized = normalizeDate(raw);
  const parts = normalized.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const dt = new Date(raw);
  return isNaN(dt.getTime()) ? raw : dt.toLocaleDateString('en-IN');
};

const formatINR = (val: number): string => {
  const safe = Number.isFinite(val) ? val : 0;
  return `₹${safe.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const escapeCSV = (value: string | number | undefined | null): string => {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const getCurrentMonthRange = () => {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from: toDateInput(first), to: toDateInput(now) };
};

const getLastMonthRange = () => {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = new Date(now.getFullYear(), now.getMonth(), 0);
  return { from: toDateInput(first), to: toDateInput(last) };
};

const getCurrentFYRange = () => {
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    from: `${startYear}-04-01`,
    to: toDateInput(now),
  };
};

export const PurchaseVendorReport: React.FC<PurchaseVendorReportProps> = ({
  vendors,
  purchases,
  logo,
}) => {
  const defaultRange = useMemo(() => getCurrentMonthRange(), []);
  const [fromDate, setFromDate] = useState<string>(defaultRange.from);
  const [toDate, setToDate] = useState<string>(defaultRange.to);
  const [selectedVendorKey, setSelectedVendorKey] = useState<string>('ALL');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<ReportViewMode>('vendor');

  // Helper to resolve consistent vendor key so registry vendors and legacy purchase entries match cleanly
  const vendorMetaById = useMemo(() => {
    const map = new Map<string, Vendor>();
    vendors.forEach(v => map.set(v.id, v));
    return map;
  }, [vendors]);

  const vendorMetaByName = useMemo(() => {
    const map = new Map<string, Vendor>();
    vendors.forEach(v => map.set((v.name || '').trim().toLowerCase(), v));
    return map;
  }, [vendors]);

  const getPurchaseVendorInfo = (p: PurchaseRecord) => {
    const matched =
      (p.vendorId && vendorMetaById.get(p.vendorId)) ||
      vendorMetaByName.get((p.vendorName || '').trim().toLowerCase());
    const name = matched?.name || p.vendorName || 'Unknown Vendor';
    const key = matched ? `ID:${matched.id}` : `NAME:${name.trim().toLowerCase()}`;
    return {
      key,
      id: matched?.id || p.vendorId || '',
      name,
      gstin: matched?.gstin || '',
      address: matched?.address || '',
    };
  };

  // All vendor options (from Vendor Registry + any vendor name present in purchases)
  const vendorOptions = useMemo<VendorOption[]>(() => {
    const map = new Map<string, VendorOption>();

    vendors.forEach(v => {
      const key = `ID:${v.id}`;
      map.set(key, {
        key,
        id: v.id,
        name: v.name,
        gstin: v.gstin,
        address: v.address,
        count: 0,
      });
    });

    purchases.forEach(p => {
      const info = getPurchaseVendorInfo(p);
      const existing = map.get(info.key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(info.key, {
          key: info.key,
          id: info.id,
          name: info.name,
          gstin: info.gstin,
          address: info.address,
          count: 1,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [vendors, purchases, vendorMetaById, vendorMetaByName]);

  const selectedVendorOption = useMemo(
    () => vendorOptions.find(v => v.key === selectedVendorKey) || null,
    [vendorOptions, selectedVendorKey]
  );

  // All unique brands present in purchases
  const brandOptions = useMemo(() => {
    const set = new Set<string>();
    purchases.forEach(p => {
      if (p.brand && p.brand.trim()) set.add(p.brand.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [purchases]);

  // Filtered purchase records
  const filteredPurchases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchases
      .filter(p => {
        const pDate = normalizeDate(p.invoiceDate);
        if (fromDate && (!pDate || pDate < fromDate)) return false;
        if (toDate && (!pDate || pDate > toDate)) return false;

        if (selectedVendorKey !== 'ALL') {
          const info = getPurchaseVendorInfo(p);
          if (info.key !== selectedVendorKey) return false;
        }

        if (selectedBrand !== 'ALL' && (p.brand || '').trim() !== selectedBrand) {
          return false;
        }

        if (q) {
          const haystack = [
            p.invoiceNo,
            p.vendorName,
            p.brand,
            p.model,
            p.serialNumber,
            p.hsnCode,
            p.location,
            p.entryBy,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => normalizeDate(b.invoiceDate).localeCompare(normalizeDate(a.invoiceDate)));
  }, [purchases, fromDate, toDate, selectedVendorKey, selectedBrand, searchQuery, vendorMetaById, vendorMetaByName]);

  // Grand Totals KPI
  const totals = useMemo(() => {
    let totalPurchase = 0;
    let totalMrp = 0;
    let totalDiscount = 0;
    let unitsWithMrp = 0;
    const invoiceSet = new Set<string>();
    const vendorSet = new Set<string>();

    filteredPurchases.forEach(p => {
      const pur = Number(p.purchaseAmount) || 0;
      const mrp = Number(p.mrp) || 0;
      const disc = Number(p.discountAmount) || 0;
      totalPurchase += pur;
      totalMrp += mrp;
      totalDiscount += disc;
      if (mrp > 0) unitsWithMrp += 1;

      const vInfo = getPurchaseVendorInfo(p);
      vendorSet.add(vInfo.key);
      invoiceSet.add(`${vInfo.key}__${(p.invoiceNo || '').trim().toUpperCase()}__${normalizeDate(p.invoiceDate)}`);
    });

    const marginDiff = totalMrp > 0 ? totalMrp - totalPurchase : 0;
    const marginPct = totalMrp > 0 ? (marginDiff / totalMrp) * 100 : 0;
    const discountPct = totalMrp > 0 ? (totalDiscount / totalMrp) * 100 : 0;

    return {
      totalPurchase,
      totalMrp,
      totalDiscount,
      marginDiff,
      marginPct,
      discountPct,
      unitsWithMrp,
      unitCount: filteredPurchases.length,
      invoiceCount: invoiceSet.size,
      vendorCount: vendorSet.size,
    };
  }, [filteredPurchases, vendorMetaById, vendorMetaByName]);

  // Vendor-wise Summary Aggregation
  const vendorSummaryRows = useMemo<VendorSummaryRow[]>(() => {
    const map = new Map<
      string,
      {
        vendorKey: string;
        vendorId: string;
        vendorName: string;
        gstin: string;
        address: string;
        invoices: Set<string>;
        unitCount: number;
        totalMrp: number;
        totalDiscount: number;
        totalPurchase: number;
        lastDate: string;
        brands: Set<string>;
      }
    >();

    filteredPurchases.forEach(p => {
      const info = getPurchaseVendorInfo(p);
      const pDate = normalizeDate(p.invoiceDate);
      const invKey = `${(p.invoiceNo || '').trim().toUpperCase()}__${pDate}`;
      let entry = map.get(info.key);
      if (!entry) {
        entry = {
          vendorKey: info.key,
          vendorId: info.id,
          vendorName: info.name,
          gstin: info.gstin,
          address: info.address,
          invoices: new Set(),
          unitCount: 0,
          totalMrp: 0,
          totalDiscount: 0,
          totalPurchase: 0,
          lastDate: pDate,
          brands: new Set(),
        };
        map.set(info.key, entry);
      }

      entry.invoices.add(invKey);
      entry.unitCount += 1;
      entry.totalMrp += Number(p.mrp) || 0;
      entry.totalDiscount += Number(p.discountAmount) || 0;
      entry.totalPurchase += Number(p.purchaseAmount) || 0;
      if (pDate && (!entry.lastDate || pDate > entry.lastDate)) {
        entry.lastDate = pDate;
      }
      if (p.brand) entry.brands.add(p.brand);
    });

    return Array.from(map.values())
      .map(e => {
        const marginDiff = e.totalMrp > 0 ? e.totalMrp - e.totalPurchase : 0;
        const marginPct = e.totalMrp > 0 ? (marginDiff / e.totalMrp) * 100 : 0;
        const sharePct = totals.totalPurchase > 0 ? (e.totalPurchase / totals.totalPurchase) * 100 : 0;
        return {
          vendorKey: e.vendorKey,
          vendorId: e.vendorId,
          vendorName: e.vendorName,
          gstin: e.gstin,
          address: e.address,
          invoiceCount: e.invoices.size,
          unitCount: e.unitCount,
          totalMrp: e.totalMrp,
          totalDiscount: e.totalDiscount,
          totalPurchase: e.totalPurchase,
          marginDiff,
          marginPct,
          sharePct,
          lastDate: e.lastDate,
          brands: Array.from(e.brands).sort(),
        };
      })
      .sort((a, b) => b.totalPurchase - a.totalPurchase);
  }, [filteredPurchases, totals.totalPurchase, vendorMetaById, vendorMetaByName]);

  // Invoice-wise Summary Aggregation
  const invoiceSummaryRows = useMemo<InvoiceSummaryRow[]>(() => {
    const map = new Map<
      string,
      {
        key: string;
        invoiceNo: string;
        invoiceDate: string;
        dueDate: string;
        vendorKey: string;
        vendorName: string;
        unitCount: number;
        modelCounts: Map<string, number>;
        totalMrp: number;
        totalDiscount: number;
        totalPurchase: number;
        locations: Set<string>;
        entryBy: Set<string>;
      }
    >();

    filteredPurchases.forEach(p => {
      const info = getPurchaseVendorInfo(p);
      const pDate = normalizeDate(p.invoiceDate);
      const key = `${info.key}__${(p.invoiceNo || '').trim().toUpperCase()}__${pDate}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          invoiceNo: p.invoiceNo || '-',
          invoiceDate: pDate,
          dueDate: normalizeDate(p.dueDate),
          vendorKey: info.key,
          vendorName: info.name,
          unitCount: 0,
          modelCounts: new Map(),
          totalMrp: 0,
          totalDiscount: 0,
          totalPurchase: 0,
          locations: new Set(),
          entryBy: new Set(),
        };
        map.set(key, entry);
      }
      entry.unitCount += 1;
      const modelLabel = `${p.brand || ''} ${p.model || ''}`.trim() || 'Item';
      entry.modelCounts.set(modelLabel, (entry.modelCounts.get(modelLabel) || 0) + 1);
      entry.totalMrp += Number(p.mrp) || 0;
      entry.totalDiscount += Number(p.discountAmount) || 0;
      entry.totalPurchase += Number(p.purchaseAmount) || 0;
      if (p.location) entry.locations.add(p.location);
      if (p.entryBy) entry.entryBy.add(p.entryBy);
      if (!entry.dueDate && p.dueDate) entry.dueDate = normalizeDate(p.dueDate);
    });

    return Array.from(map.values())
      .map(e => ({
        key: e.key,
        invoiceNo: e.invoiceNo,
        invoiceDate: e.invoiceDate,
        dueDate: e.dueDate,
        vendorKey: e.vendorKey,
        vendorName: e.vendorName,
        unitCount: e.unitCount,
        itemsLabel: Array.from(e.modelCounts.entries())
          .map(([label, qty]) => (qty > 1 ? `${label} (×${qty})` : label))
          .join(', '),
        totalMrp: e.totalMrp,
        totalDiscount: e.totalDiscount,
        totalPurchase: e.totalPurchase,
        marginDiff: e.totalMrp > 0 ? e.totalMrp - e.totalPurchase : 0,
        locations: Array.from(e.locations),
        entryBy: Array.from(e.entryBy).join(', '),
      }))
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
  }, [filteredPurchases, vendorMetaById, vendorMetaByName]);

  // Brand-wise breakdown (bonus summary inside report)
  const brandBreakdown = useMemo(() => {
    const map = new Map<string, { brand: string; units: number; totalMrp: number; totalPurchase: number; totalDiscount: number }>();
    filteredPurchases.forEach(p => {
      const brand = (p.brand || 'Other').trim();
      const existing = map.get(brand) || { brand, units: 0, totalMrp: 0, totalPurchase: 0, totalDiscount: 0 };
      existing.units += 1;
      existing.totalMrp += Number(p.mrp) || 0;
      existing.totalPurchase += Number(p.purchaseAmount) || 0;
      existing.totalDiscount += Number(p.discountAmount) || 0;
      map.set(brand, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.totalPurchase - a.totalPurchase);
  }, [filteredPurchases]);

  const dateRangeLabel = useMemo(() => {
    if (fromDate && toDate) return `${formatDateIN(fromDate)} to ${formatDateIN(toDate)}`;
    if (fromDate) return `From ${formatDateIN(fromDate)}`;
    if (toDate) return `Up to ${formatDateIN(toDate)}`;
    return 'All Dates';
  }, [fromDate, toDate]);

  const applyPreset = (preset: 'this-month' | 'last-month' | 'fy' | 'all') => {
    if (preset === 'this-month') {
      const r = getCurrentMonthRange();
      setFromDate(r.from);
      setToDate(r.to);
    } else if (preset === 'last-month') {
      const r = getLastMonthRange();
      setFromDate(r.from);
      setToDate(r.to);
    } else if (preset === 'fy') {
      const r = getCurrentFYRange();
      setFromDate(r.from);
      setToDate(r.to);
    } else {
      setFromDate('');
      setToDate('');
    }
  };

  const resetAllFilters = () => {
    const r = getCurrentMonthRange();
    setFromDate(r.from);
    setToDate(r.to);
    setSelectedVendorKey('ALL');
    setSelectedBrand('ALL');
    setSearchQuery('');
  };

  const exportToCSV = () => {
    const lines: string[] = [];
    const rangeSafe = (fromDate || 'ALL') + '_to_' + (toDate || 'ALL');
    const vendorSlug = selectedVendorOption
      ? selectedVendorOption.name.replace(/[^a-zA-Z0-9]+/g, '_')
      : 'All_Vendors';

    lines.push([escapeCSV('Vendor-Wise Purchase Report'), escapeCSV(dateRangeLabel), escapeCSV(selectedVendorOption ? selectedVendorOption.name : 'All Vendors')].join(','));
    lines.push('');

    if (viewMode === 'vendor') {
      lines.push([
        'Sl No',
        'Vendor Name',
        'GSTIN',
        'Invoices',
        'Units',
        'Total MRP Value (INR)',
        'Total Discount (INR)',
        'Total Purchase Value (INR)',
        'MRP - Purchase Diff (INR)',
        'Diff (%)',
        'Spend Share (%)',
        'Last Purchase Date',
        'Brands',
      ].map(escapeCSV).join(','));

      vendorSummaryRows.forEach((row, idx) => {
        lines.push([
          idx + 1,
          row.vendorName,
          row.gstin || '-',
          row.invoiceCount,
          row.unitCount,
          row.totalMrp.toFixed(2),
          row.totalDiscount.toFixed(2),
          row.totalPurchase.toFixed(2),
          row.marginDiff.toFixed(2),
          row.marginPct.toFixed(2),
          row.sharePct.toFixed(2),
          formatDateIN(row.lastDate),
          row.brands.join(' | '),
        ].map(escapeCSV).join(','));
      });

      lines.push([
        '',
        'TOTAL',
        '',
        totals.invoiceCount,
        totals.unitCount,
        totals.totalMrp.toFixed(2),
        totals.totalDiscount.toFixed(2),
        totals.totalPurchase.toFixed(2),
        totals.marginDiff.toFixed(2),
        totals.marginPct.toFixed(2),
        '100.00',
        '',
        '',
      ].map(escapeCSV).join(','));
    } else if (viewMode === 'invoice') {
      lines.push([
        'Sl No',
        'Invoice Date',
        'Invoice No',
        'Due Date',
        'Vendor Name',
        'Units',
        'Items',
        'Locations',
        'Total MRP Value (INR)',
        'Total Discount (INR)',
        'Total Purchase Value (INR)',
        'MRP - Purchase Diff (INR)',
        'Entry By',
      ].map(escapeCSV).join(','));

      invoiceSummaryRows.forEach((row, idx) => {
        lines.push([
          idx + 1,
          formatDateIN(row.invoiceDate),
          row.invoiceNo,
          row.dueDate ? formatDateIN(row.dueDate) : '-',
          row.vendorName,
          row.unitCount,
          row.itemsLabel,
          row.locations.join(' | '),
          row.totalMrp.toFixed(2),
          row.totalDiscount.toFixed(2),
          row.totalPurchase.toFixed(2),
          row.marginDiff.toFixed(2),
          row.entryBy || '-',
        ].map(escapeCSV).join(','));
      });

      lines.push([
        '',
        '',
        'TOTAL',
        '',
        '',
        totals.unitCount,
        '',
        '',
        totals.totalMrp.toFixed(2),
        totals.totalDiscount.toFixed(2),
        totals.totalPurchase.toFixed(2),
        totals.marginDiff.toFixed(2),
        '',
      ].map(escapeCSV).join(','));
    } else {
      lines.push([
        'Sl No',
        'Invoice Date',
        'Due Date',
        'Invoice No',
        'Vendor Name',
        'Vendor GSTIN',
        'Brand',
        'Model',
        'Serial No',
        'HSN Code',
        'Storage Location',
        'MRP Value (INR)',
        'Discount (INR)',
        'Purchase Value (INR)',
        'MRP - Purchase Diff (INR)',
        'Entry By',
      ].map(escapeCSV).join(','));

      filteredPurchases.forEach((p, idx) => {
        const info = getPurchaseVendorInfo(p);
        const mrp = Number(p.mrp) || 0;
        const disc = Number(p.discountAmount) || 0;
        const pur = Number(p.purchaseAmount) || 0;
        const diff = mrp > 0 ? mrp - pur : 0;
        lines.push([
          idx + 1,
          formatDateIN(p.invoiceDate),
          p.dueDate ? formatDateIN(p.dueDate) : '-',
          p.invoiceNo,
          info.name,
          info.gstin || '-',
          p.brand,
          p.model,
          p.serialNumber,
          p.hsnCode || '-',
          p.location || '-',
          mrp.toFixed(2),
          disc.toFixed(2),
          pur.toFixed(2),
          diff.toFixed(2),
          p.entryBy || '-',
        ].map(escapeCSV).join(','));
      });

      lines.push([
        '',
        '',
        '',
        'TOTAL',
        '',
        '',
        '',
        '',
        `${totals.unitCount} units`,
        '',
        '',
        totals.totalMrp.toFixed(2),
        totals.totalDiscount.toFixed(2),
        totals.totalPurchase.toFixed(2),
        totals.marginDiff.toFixed(2),
        '',
      ].map(escapeCSV).join(','));
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Purchase_Report_${viewMode}_${vendorSlug}_${rangeSafe}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Print-Only Formal Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-4">
        <div className="flex justify-between items-start gap-4">
          <div className="flex items-center gap-3">
            {logo && <img src={logo} alt="Logo" className="h-12 w-auto object-contain" />}
            <div>
              <h1 className="text-lg font-black uppercase tracking-tight text-slate-900">{COMPANY_NAME}</h1>
              <p className="text-[10px] text-slate-600">{COMPANY_ADDRESS}</p>
              <p className="text-[10px] text-slate-600 font-bold">
                GSTIN: {CLINIC_GSTIN} | Ph: {COMPANY_PHONES}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-black uppercase tracking-widest text-slate-900">
              Vendor-Wise Purchase Report
            </p>
            <p className="text-[10px] font-bold text-slate-600 mt-1">Period: {dateRangeLabel}</p>
            <p className="text-[10px] font-bold text-slate-600">
              Vendor: {selectedVendorOption ? selectedVendorOption.name : 'All Vendors'}
              {selectedBrand !== 'ALL' ? ` | Brand: ${selectedBrand}` : ''}
            </p>
            <p className="text-[9px] text-slate-500">
              Printed on: {new Date().toLocaleDateString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      {/* Filters & Controls Toolbar */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6 space-y-5 print:hidden">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-gray-100 pb-4">
          <div>
            <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
              <BarChart3 className="text-primary" size={20} /> Vendor-Wise Purchase Report
            </h3>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-0.5">
              Showing {dateRangeLabel} • {selectedVendorOption ? selectedVendorOption.name : 'All Vendors'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={resetAllFilters}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition cursor-pointer"
              title="Reset Filters"
            >
              <RotateCcw size={14} /> Reset
            </button>
            <button
              onClick={exportToCSV}
              disabled={filteredPurchases.length === 0}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Download size={14} /> Export CSV
            </button>
            <button
              onClick={() => window.print()}
              disabled={filteredPurchases.length === 0}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Printer size={14} /> Print Report
            </button>
          </div>
        </div>

        {/* Date Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">
            Quick Range:
          </span>
          {[
            { id: 'this-month' as const, label: 'This Month' },
            { id: 'last-month' as const, label: 'Last Month' },
            { id: 'fy' as const, label: 'This FY' },
            { id: 'all' as const, label: 'All Dates' },
          ].map(preset => (
            <button
              key={preset.id}
              onClick={() => applyPreset(preset.id)}
              className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-slate-100 hover:bg-primary hover:text-white text-slate-600 transition cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* From Date */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Calendar size={11} /> From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-primary"
            />
          </div>

          {/* To Date */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Calendar size={11} /> To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-primary"
            />
          </div>

          {/* Vendor Dropdown */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Users size={11} /> Vendor
            </label>
            <select
              value={selectedVendorKey}
              onChange={e => setSelectedVendorKey(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-primary uppercase"
            >
              <option value="ALL">All Vendors ({vendorOptions.length})</option>
              {vendorOptions.map(v => (
                <option key={v.key} value={v.key}>
                  {v.name} {v.count > 0 ? `(${v.count})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Brand Dropdown */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Tag size={11} /> Brand
            </label>
            <select
              value={selectedBrand}
              onChange={e => setSelectedBrand(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-primary"
            >
              <option value="ALL">All Brands</option>
              {brandOptions.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Search size={11} /> Search Details
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Invoice, model, S/N, loc..."
                className="w-full pl-3 pr-8 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-primary"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Selected Vendor Details Strip */}
        {selectedVendorOption && (
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 p-4 rounded-2xl bg-blue-50/60 border border-blue-100">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <Building2 size={15} className="text-primary" />
                <span className="font-black text-sm text-slate-900 uppercase">{selectedVendorOption.name}</span>
                {selectedVendorOption.gstin && (
                  <span className="text-[10px] font-black bg-white text-primary px-2.5 py-0.5 rounded-full border border-blue-200">
                    GSTIN: {selectedVendorOption.gstin}
                  </span>
                )}
              </div>
              {selectedVendorOption.address && (
                <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                  <MapPin size={11} className="text-slate-400" /> {selectedVendorOption.address}
                </p>
              )}
            </div>
            <button
              onClick={() => setSelectedVendorKey('ALL')}
              className="text-[10px] font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <X size={13} /> Clear Vendor Filter
            </button>
          </div>
        )}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 print:grid-cols-5 print:gap-2">
        <div className="bg-slate-900 text-white rounded-[1.75rem] p-5 shadow-md print:bg-slate-100 print:text-slate-900 print:border print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 print:text-slate-600">
              Purchase Value
            </span>
            <IndianRupee size={16} className="text-emerald-400 print:hidden" />
          </div>
          <p className="text-2xl font-black tracking-tight print:text-base">{formatINR(totals.totalPurchase)}</p>
          <p className="text-[10px] font-bold text-slate-400 mt-1 print:text-slate-600">
            Net cost across {totals.unitCount} unit{totals.unitCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Total MRP Value
            </span>
            <Tag size={16} className="text-primary print:hidden" />
          </div>
          <p className="text-2xl font-black text-primary tracking-tight print:text-base">{formatINR(totals.totalMrp)}</p>
          <p className="text-[10px] font-bold text-gray-400 mt-1">
            {totals.unitsWithMrp}/{totals.unitCount} units with MRP
          </p>
        </div>

        <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Total Discount
            </span>
            <FileText size={16} className="text-rose-500 print:hidden" />
          </div>
          <p className="text-2xl font-black text-rose-600 tracking-tight print:text-base">{formatINR(totals.totalDiscount)}</p>
          <p className="text-[10px] font-bold text-gray-400 mt-1">
            {totals.totalMrp > 0 ? `${totals.discountPct.toFixed(1)}% of MRP` : 'Recorded discount'}
          </p>
        </div>

        <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              MRP - Purchase
            </span>
            <TrendingUp size={16} className="text-emerald-600 print:hidden" />
          </div>
          <p className="text-2xl font-black text-emerald-700 tracking-tight print:text-base">{formatINR(totals.marginDiff)}</p>
          <p className="text-[10px] font-bold text-gray-400 mt-1">
            {totals.totalMrp > 0 ? `${totals.marginPct.toFixed(1)}% gross spread` : 'No MRP recorded'}
          </p>
        </div>

        <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Bills & Units
            </span>
            <Package size={16} className="text-amber-500 print:hidden" />
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight print:text-base">
            {totals.unitCount} <span className="text-sm font-bold text-gray-400">Units</span>
          </p>
          <p className="text-[10px] font-bold text-gray-400 mt-1">
            {totals.invoiceCount} Invoices • {totals.vendorCount} Vendors
          </p>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 print:hidden">
        <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200">
          <button
            onClick={() => setViewMode('vendor')}
            className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'vendor' ? 'bg-primary text-white shadow' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Users size={13} /> Vendor Summary ({vendorSummaryRows.length})
          </button>
          <button
            onClick={() => setViewMode('invoice')}
            className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'invoice' ? 'bg-primary text-white shadow' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <FileText size={13} /> Invoice Summary ({invoiceSummaryRows.length})
          </button>
          <button
            onClick={() => setViewMode('detail')}
            className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'detail' ? 'bg-primary text-white shadow' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Layers size={13} /> Detailed Ledger ({filteredPurchases.length})
          </button>
        </div>

        <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
          Tip: Click any vendor or invoice row to drill down
        </p>
      </div>

      {/* Active Report Table */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden print:rounded-none print:border-slate-300 print:shadow-none">
        <div className="overflow-x-auto">
          {viewMode === 'vendor' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-300 font-black text-[10px] uppercase tracking-widest print:bg-slate-200 print:text-slate-900">
                <tr>
                  <th className="p-4 w-10">#</th>
                  <th className="p-4">Vendor Name</th>
                  <th className="p-4 text-center">Invoices</th>
                  <th className="p-4 text-center">Units</th>
                  <th className="p-4 text-right">MRP Value</th>
                  <th className="p-4 text-right">Discount</th>
                  <th className="p-4 text-right">Purchase Value</th>
                  <th className="p-4 text-right">MRP - Pur</th>
                  <th className="p-4 text-right">Share</th>
                  <th className="p-4">Last Bill</th>
                  <th className="p-4 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {vendorSummaryRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-16 text-center text-gray-300 font-black uppercase tracking-widest">
                      No purchases found for selected filters
                    </td>
                  </tr>
                ) : (
                  vendorSummaryRows.map((row, idx) => (
                    <tr key={row.vendorKey} className="hover:bg-slate-50/70 transition">
                      <td className="p-4 font-bold text-gray-400">{idx + 1}</td>
                      <td className="p-4">
                        <p className="font-black text-slate-800 uppercase">{row.vendorName}</p>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          {row.gstin && (
                            <span className="text-[9px] font-bold text-primary bg-blue-50 px-2 py-0.5 rounded">
                              {row.gstin}
                            </span>
                          )}
                          {row.brands.length > 0 && (
                            <span className="text-[9px] font-semibold text-gray-400">
                              {row.brands.slice(0, 3).join(', ')}
                              {row.brands.length > 3 ? ` +${row.brands.length - 3}` : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-center font-black text-slate-700">{row.invoiceCount}</td>
                      <td className="p-4 text-center font-black text-slate-700">{row.unitCount}</td>
                      <td className="p-4 text-right font-bold text-primary">{formatINR(row.totalMrp)}</td>
                      <td className="p-4 text-right font-bold text-rose-500">{formatINR(row.totalDiscount)}</td>
                      <td className="p-4 text-right font-black text-slate-900 text-sm">{formatINR(row.totalPurchase)}</td>
                      <td className="p-4 text-right">
                        <p className="font-bold text-emerald-700">{formatINR(row.marginDiff)}</p>
                        {row.totalMrp > 0 && (
                          <p className="text-[9px] font-bold text-gray-400">{row.marginPct.toFixed(1)}%</p>
                        )}
                      </td>
                      <td className="p-4 text-right min-w-[90px]">
                        <p className="font-black text-slate-700 text-[11px]">{row.sharePct.toFixed(1)}%</p>
                        <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1 print:hidden">
                          <div
                            className="h-full bg-primary rounded-full"
                            style={{ width: `${Math.min(100, row.sharePct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="p-4 font-bold text-gray-500 whitespace-nowrap">{formatDateIN(row.lastDate)}</td>
                      <td className="p-4 text-center print:hidden">
                        <button
                          onClick={() => {
                            setSelectedVendorKey(row.vendorKey);
                            setViewMode('invoice');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-primary text-primary hover:text-white text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                        >
                          Bills <ArrowRight size={11} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {vendorSummaryRows.length > 0 && (
                <tfoot className="bg-amber-50 border-t-2 border-slate-900 font-black text-slate-900">
                  <tr>
                    <td className="p-4" colSpan={2}>GRAND TOTAL ({vendorSummaryRows.length} Vendors)</td>
                    <td className="p-4 text-center">{totals.invoiceCount}</td>
                    <td className="p-4 text-center">{totals.unitCount}</td>
                    <td className="p-4 text-right text-primary">{formatINR(totals.totalMrp)}</td>
                    <td className="p-4 text-right text-rose-600">{formatINR(totals.totalDiscount)}</td>
                    <td className="p-4 text-right text-sm">{formatINR(totals.totalPurchase)}</td>
                    <td className="p-4 text-right text-emerald-700">
                      {formatINR(totals.marginDiff)}
                      {totals.totalMrp > 0 && (
                        <span className="block text-[9px] font-bold text-gray-500">{totals.marginPct.toFixed(1)}%</span>
                      )}
                    </td>
                    <td className="p-4 text-right">100%</td>
                    <td className="p-4" colSpan={2}></td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {viewMode === 'invoice' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-300 font-black text-[10px] uppercase tracking-widest print:bg-slate-200 print:text-slate-900">
                <tr>
                  <th className="p-4">Inv Date</th>
                  <th className="p-4">Invoice #</th>
                  <th className="p-4">Vendor</th>
                  <th className="p-4 text-center">Units</th>
                  <th className="p-4">Items / Models</th>
                  <th className="p-4 text-right">MRP Value</th>
                  <th className="p-4 text-right">Discount</th>
                  <th className="p-4 text-right">Purchase Value</th>
                  <th className="p-4 text-right">MRP - Pur</th>
                  <th className="p-4">Entry By</th>
                  <th className="p-4 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {invoiceSummaryRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-16 text-center text-gray-300 font-black uppercase tracking-widest">
                      No invoices found for selected filters
                    </td>
                  </tr>
                ) : (
                  invoiceSummaryRows.map(row => (
                    <tr key={row.key} className="hover:bg-slate-50/70 transition">
                      <td className="p-4 font-bold text-gray-600 whitespace-nowrap">
                        <div>{formatDateIN(row.invoiceDate)}</div>
                        {row.dueDate && (
                          <div className="text-[9px] font-bold text-rose-500 mt-0.5">
                            Due: {formatDateIN(row.dueDate)}
                          </div>
                        )}
                      </td>
                      <td className="p-4 font-black text-primary uppercase whitespace-nowrap">{row.invoiceNo}</td>
                      <td className="p-4 font-black text-slate-800 uppercase">{row.vendorName}</td>
                      <td className="p-4 text-center font-black text-slate-700">{row.unitCount}</td>
                      <td className="p-4 max-w-[240px]">
                        <p className="text-[11px] font-semibold text-slate-700 truncate" title={row.itemsLabel}>
                          {row.itemsLabel}
                        </p>
                        {row.locations.length > 0 && (
                          <p className="text-[9px] font-bold text-gray-400 mt-0.5 uppercase">
                            Loc: {row.locations.join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="p-4 text-right font-bold text-primary whitespace-nowrap">{formatINR(row.totalMrp)}</td>
                      <td className="p-4 text-right font-bold text-rose-500 whitespace-nowrap">{formatINR(row.totalDiscount)}</td>
                      <td className="p-4 text-right font-black text-slate-900 text-sm whitespace-nowrap">{formatINR(row.totalPurchase)}</td>
                      <td className="p-4 text-right font-bold text-emerald-700 whitespace-nowrap">{formatINR(row.marginDiff)}</td>
                      <td className="p-4 font-semibold text-gray-500 text-[11px]">{row.entryBy || '-'}</td>
                      <td className="p-4 text-center print:hidden">
                        <button
                          onClick={() => {
                            setSelectedVendorKey(row.vendorKey);
                            setSearchQuery(row.invoiceNo);
                            setViewMode('detail');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-primary text-primary hover:text-white text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                        >
                          Items <ArrowRight size={11} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {invoiceSummaryRows.length > 0 && (
                <tfoot className="bg-amber-50 border-t-2 border-slate-900 font-black text-slate-900">
                  <tr>
                    <td className="p-4" colSpan={3}>GRAND TOTAL ({invoiceSummaryRows.length} Invoices)</td>
                    <td className="p-4 text-center">{totals.unitCount}</td>
                    <td className="p-4"></td>
                    <td className="p-4 text-right text-primary">{formatINR(totals.totalMrp)}</td>
                    <td className="p-4 text-right text-rose-600">{formatINR(totals.totalDiscount)}</td>
                    <td className="p-4 text-right text-sm">{formatINR(totals.totalPurchase)}</td>
                    <td className="p-4 text-right text-emerald-700">{formatINR(totals.marginDiff)}</td>
                    <td className="p-4" colSpan={2}></td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {viewMode === 'detail' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-300 font-black text-[10px] uppercase tracking-widest print:bg-slate-200 print:text-slate-900">
                <tr>
                  <th className="p-4">Date</th>
                  <th className="p-4">Invoice #</th>
                  <th className="p-4">Vendor</th>
                  <th className="p-4">Brand & Model</th>
                  <th className="p-4">Serial # / HSN</th>
                  <th className="p-4">Location</th>
                  <th className="p-4 text-right">MRP Value</th>
                  <th className="p-4 text-right">Discount</th>
                  <th className="p-4 text-right">Purchase Value</th>
                  <th className="p-4 text-right">MRP - Pur</th>
                  <th className="p-4">Entry By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredPurchases.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-16 text-center text-gray-300 font-black uppercase tracking-widest">
                      No purchase entries found for selected filters
                    </td>
                  </tr>
                ) : (
                  filteredPurchases.map(p => {
                    const info = getPurchaseVendorInfo(p);
                    const mrp = Number(p.mrp) || 0;
                    const disc = Number(p.discountAmount) || 0;
                    const pur = Number(p.purchaseAmount) || 0;
                    const diff = mrp > 0 ? mrp - pur : 0;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition">
                        <td className="p-4 font-bold text-gray-600 whitespace-nowrap">
                          <div>{formatDateIN(p.invoiceDate)}</div>
                          {p.dueDate && (
                            <div className="text-[9px] font-bold text-rose-500 mt-0.5">
                              Due: {formatDateIN(p.dueDate)}
                            </div>
                          )}
                        </td>
                        <td className="p-4 font-black text-primary uppercase whitespace-nowrap">{p.invoiceNo}</td>
                        <td className="p-4 font-bold text-slate-800 uppercase">{info.name}</td>
                        <td className="p-4">
                          <p className="font-black text-slate-700 uppercase">{p.brand} {p.model}</p>
                        </td>
                        <td className="p-4">
                          <p className="font-mono font-bold text-teal-600 text-[11px] uppercase">{p.serialNumber}</p>
                          {p.hsnCode && <p className="text-[9px] font-bold text-gray-400">HSN: {p.hsnCode}</p>}
                        </td>
                        <td className="p-4 font-bold text-gray-600 uppercase text-[11px] whitespace-nowrap">{p.location || '-'}</td>
                        <td className="p-4 text-right font-bold text-primary whitespace-nowrap">{formatINR(mrp)}</td>
                        <td className="p-4 text-right font-bold text-rose-500 whitespace-nowrap">{formatINR(disc)}</td>
                        <td className="p-4 text-right font-black text-slate-900 whitespace-nowrap">{formatINR(pur)}</td>
                        <td className="p-4 text-right font-bold text-emerald-700 whitespace-nowrap">{formatINR(diff)}</td>
                        <td className="p-4 font-semibold text-gray-500 text-[11px]">{p.entryBy || '-'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredPurchases.length > 0 && (
                <tfoot className="bg-amber-50 border-t-2 border-slate-900 font-black text-slate-900">
                  <tr>
                    <td className="p-4" colSpan={6}>GRAND TOTAL ({totals.unitCount} Units)</td>
                    <td className="p-4 text-right text-primary">{formatINR(totals.totalMrp)}</td>
                    <td className="p-4 text-right text-rose-600">{formatINR(totals.totalDiscount)}</td>
                    <td className="p-4 text-right text-sm">{formatINR(totals.totalPurchase)}</td>
                    <td className="p-4 text-right text-emerald-700">{formatINR(totals.marginDiff)}</td>
                    <td className="p-4"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>
      </div>

      {/* Brand-Wise Breakdown Strip */}
      {brandBreakdown.length > 0 && (
        <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6 space-y-4 print:break-inside-avoid print:rounded-xl print:border-slate-300">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-widest text-slate-800 flex items-center gap-2">
              <Tag size={14} className="text-primary" /> Brand-Wise Purchase Breakdown
            </h4>
            <span className="text-[10px] font-bold uppercase text-gray-400">
              {brandBreakdown.length} Brand{brandBreakdown.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {brandBreakdown.map(b => {
              const share = totals.totalPurchase > 0 ? (b.totalPurchase / totals.totalPurchase) * 100 : 0;
              return (
                <div
                  key={b.brand}
                  onClick={() => setSelectedBrand(prev => (prev === b.brand ? 'ALL' : b.brand))}
                  className={`p-4 rounded-2xl border transition cursor-pointer ${
                    selectedBrand === b.brand
                      ? 'bg-blue-50 border-primary'
                      : 'bg-slate-50/70 border-gray-100 hover:border-blue-200'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-black text-xs text-slate-800 uppercase">{b.brand}</span>
                    <span className="text-[10px] font-black text-primary bg-white px-2 py-0.5 rounded-full border">
                      {b.units} qty
                    </span>
                  </div>
                  <p className="text-base font-black text-slate-900 mt-2">{formatINR(b.totalPurchase)}</p>
                  <div className="flex justify-between items-center text-[10px] font-bold text-gray-500 mt-1">
                    <span>MRP: {formatINR(b.totalMrp)}</span>
                    <span>{share.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden mt-2 print:hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, share)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
