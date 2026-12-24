import React, { useMemo, useState } from 'react';
import { HearingAid, PurchaseRecord, LOCATIONS, UserRole } from '../types';
import { COMPANY_NAME, COMPANY_ADDRESS, COMPANY_PHONES, CLINIC_GSTIN } from '../constants';
import {
  BarChart3, Calendar, Search, Download, Printer, Package, Layers, MapPin, Tag,
  IndianRupee, CheckCircle, Clock, Truck, RotateCcw, X, ArrowRight, ArrowUpDown, TrendingUp
} from 'lucide-react';

interface InventoryReportProps {
  inventory: HearingAid[];
  purchases?: PurchaseRecord[];
  logo?: string;
  userRole: UserRole;
}

type ReportTab = 'model' | 'brand' | 'location' | 'detail';
type SortBy = 'value' | 'purchase' | 'stock' | 'name';
type DatePreset = 'ALL' | 'TODAY' | 'YESTERDAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_FY' | 'CUSTOM';
type AgeingBucket = 'ALL' | '0-30' | '31-90' | '91-180' | '180+';

interface ResolvedCost {
  cost: number;
  source: 'exact' | 'avg' | 'none';
  vendorName?: string;
}

const formatLocalDate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const normalizeDate = (raw?: string): string => {
  if (!raw) return '';
  return raw.split('T')[0].trim().slice(0, 10);
};

const normalizeSerial = (raw?: string): string => {
  if (!raw) return '';
  return raw.replace(/\s+/g, '').trim().toUpperCase();
};

const normalizeSerialLoose = (raw?: string): string => {
  if (!raw) return '';
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
};

const getRecordPurchaseValue = (p?: PurchaseRecord): number => {
  if (!p) return 0;
  const direct = Number(p.purchaseAmount);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const mrp = Number(p.mrp) || 0;
  const disc = Number(p.discountAmount) || 0;
  if (mrp > 0 && disc > 0 && mrp > disc) return mrp - disc;
  return 0;
};

const normalizeModelKey = (brand?: string, model?: string): string => {
  const b = (brand || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const m = (model || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return `${b}||${m}`;
};

const formatDateIN = (raw?: string): string => {
  const norm = normalizeDate(raw);
  if (!norm) return '-';
  const parts = norm.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  const dt = new Date(norm);
  return isNaN(dt.getTime()) ? raw || '-' : dt.toLocaleDateString('en-IN');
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

const getAgeDays = (addedDate?: string): number | null => {
  const norm = normalizeDate(addedDate);
  if (!norm) return null;
  const parts = norm.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffMs = todayStart.getTime() - d.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
};

const getAgeBucket = (days: number | null): Exclude<AgeingBucket, 'ALL'> | null => {
  if (days === null) return null;
  if (days <= 30) return '0-30';
  if (days <= 90) return '31-90';
  if (days <= 180) return '91-180';
  return '180+';
};

export const InventoryReport: React.FC<InventoryReportProps> = ({
  inventory,
  purchases = [],
  logo,
  userRole,
}) => {
  const isAdmin = userRole === 'admin';

  const [reportTab, setReportTab] = useState<ReportTab>('brand');
  const [sortBy, setSortBy] = useState<SortBy>('value');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [ageingFilter, setAgeingFilter] = useState<AgeingBucket>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [useModelAvgFallback, setUseModelAvgFallback] = useState<boolean>(true);

  // Map normalized serial number -> latest purchase record (admin cost visibility only)
  const { purchaseBySerial, purchaseBySerialLoose } = useMemo(() => {
    const exactMap = new Map<string, PurchaseRecord>();
    const looseMap = new Map<string, PurchaseRecord>();
    if (!isAdmin) return { purchaseBySerial: exactMap, purchaseBySerialLoose: looseMap };
    purchases.forEach(p => {
      const sn = normalizeSerial(p.serialNumber);
      if (sn) {
        const existing = exactMap.get(sn);
        if (!existing || normalizeDate(p.invoiceDate) >= normalizeDate(existing.invoiceDate)) {
          exactMap.set(sn, p);
        }
      }
      const loose = normalizeSerialLoose(p.serialNumber);
      if (loose) {
        const existingLoose = looseMap.get(loose);
        if (!existingLoose || normalizeDate(p.invoiceDate) >= normalizeDate(existingLoose.invoiceDate)) {
          looseMap.set(loose, p);
        }
      }
    });
    return { purchaseBySerial: exactMap, purchaseBySerialLoose: looseMap };
  }, [purchases, isAdmin]);

  // Model-wise average purchase rate fallback (admin only)
  const avgPurchaseByModel = useMemo(() => {
    const acc = new Map<string, { sum: number; count: number }>();
    if (!isAdmin) return new Map<string, number>();
    purchases.forEach(p => {
      const cost = getRecordPurchaseValue(p);
      if (cost <= 0) return;
      const key = normalizeModelKey(p.brand, p.model);
      const existing = acc.get(key) || { sum: 0, count: 0 };
      existing.sum += cost;
      existing.count += 1;
      acc.set(key, existing);
    });
    const avgMap = new Map<string, number>();
    acc.forEach((v, k) => {
      if (v.count > 0) avgMap.set(k, v.sum / v.count);
    });
    return avgMap;
  }, [purchases, isAdmin]);

  const resolvePurchaseCost = (item: HearingAid): ResolvedCost => {
    if (!isAdmin) return { cost: 0, source: 'none' };
    const sn = normalizeSerial(item.serialNumber);
    const loose = normalizeSerialLoose(item.serialNumber);
    const exact = (sn ? purchaseBySerial.get(sn) : undefined) || (loose ? purchaseBySerialLoose.get(loose) : undefined);
    const exactCost = getRecordPurchaseValue(exact);
    if (exact && exactCost > 0) {
      return {
        cost: exactCost,
        source: 'exact',
        vendorName: exact.vendorName,
      };
    }
    if (useModelAvgFallback) {
      const avg = avgPurchaseByModel.get(normalizeModelKey(item.brand, item.model));
      if (avg && avg > 0) {
        return { cost: avg, source: 'avg' };
      }
    }
    return { cost: 0, source: 'none' };
  };

  const locationOptions = useMemo(() => {
    const set = new Set<string>(LOCATIONS);
    inventory.forEach(i => {
      if (i.location && i.location.trim()) set.add(i.location.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [inventory]);

  const brandOptions = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach(i => {
      if (i.brand && i.brand.trim()) set.add(i.brand.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [inventory]);

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const now = new Date();
    const todayStr = formatLocalDate(now);

    if (preset === 'ALL') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'TODAY') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'YESTERDAY') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const yStr = formatLocalDate(y);
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (preset === 'LAST_7_DAYS') {
      const past = new Date(now);
      past.setDate(past.getDate() - 6);
      setStartDate(formatLocalDate(past));
      setEndDate(todayStr);
    } else if (preset === 'LAST_30_DAYS') {
      const past = new Date(now);
      past.setDate(past.getDate() - 29);
      setStartDate(formatLocalDate(past));
      setEndDate(todayStr);
    } else if (preset === 'THIS_MONTH') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(formatLocalDate(first));
      setEndDate(todayStr);
    } else if (preset === 'LAST_MONTH') {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(formatLocalDate(first));
      setEndDate(formatLocalDate(last));
    } else if (preset === 'THIS_FY') {
      const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setStartDate(`${fyStartYear}-04-01`);
      setEndDate(todayStr);
    }
  };

  const resetAllFilters = () => {
    setStartDate('');
    setEndDate('');
    setDatePreset('ALL');
    setLocationFilter('ALL');
    setBrandFilter('ALL');
    setStatusFilter('ALL');
    setAgeingFilter('ALL');
    setSearchQuery('');
  };

  // Base filtered inventory (before ageing filter, so ageing cards always show distribution)
  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter(item => {
      if (locationFilter !== 'ALL' && item.location !== locationFilter) return false;
      if (brandFilter !== 'ALL' && (item.brand || '').trim() !== brandFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      if (startDate || endDate) {
        const itemDate = normalizeDate(item.addedDate);
        if (!itemDate) return false;
        if (startDate && itemDate < startDate) return false;
        if (endDate && itemDate > endDate) return false;
      }

      if (q) {
        const pur = purchaseBySerial.get(normalizeSerial(item.serialNumber));
        const haystack = [
          item.brand,
          item.model,
          item.serialNumber,
          item.hsnCode,
          item.location,
          item.entryBy,
          isAdmin ? pur?.vendorName : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [inventory, locationFilter, brandFilter, statusFilter, startDate, endDate, searchQuery, purchaseBySerial, isAdmin]);

  // Stock ageing summary (for Available items in baseFiltered)
  const ageingSummary = useMemo(() => {
    const buckets: Record<Exclude<AgeingBucket, 'ALL'>, { count: number; value: number; purchaseValue: number }> = {
      '0-30': { count: 0, value: 0, purchaseValue: 0 },
      '31-90': { count: 0, value: 0, purchaseValue: 0 },
      '91-180': { count: 0, value: 0, purchaseValue: 0 },
      '180+': { count: 0, value: 0, purchaseValue: 0 },
    };
    baseFiltered.forEach(item => {
      if (item.status !== 'Available') return;
      const bucket = getAgeBucket(getAgeDays(item.addedDate));
      if (!bucket) return;
      buckets[bucket].count += 1;
      buckets[bucket].value += Number(item.price) || 0;
      buckets[bucket].purchaseValue += resolvePurchaseCost(item).cost;
    });
    return buckets;
  }, [baseFiltered, purchaseBySerial, avgPurchaseByModel, useModelAvgFallback, isAdmin]);

  // Final filtered inventory (applies ageing bucket if selected)
  const filteredItems = useMemo(() => {
    const list = ageingFilter === 'ALL'
      ? baseFiltered
      : baseFiltered.filter(item => getAgeBucket(getAgeDays(item.addedDate)) === ageingFilter);

    return [...list].sort((a, b) => {
      if (sortBy === 'purchase') return resolvePurchaseCost(b).cost - resolvePurchaseCost(a).cost;
      if (sortBy === 'value') return (Number(b.price) || 0) - (Number(a.price) || 0);
      if (sortBy === 'stock') return normalizeDate(b.addedDate).localeCompare(normalizeDate(a.addedDate));
      return `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`);
    });
  }, [baseFiltered, ageingFilter, sortBy]);

  // Grand Totals KPI
  const totals = useMemo(() => {
    let availableCount = 0;
    let soldCount = 0;
    let transitCount = 0;
    let availableValue = 0;
    let soldValue = 0;
    let transitValue = 0;
    let totalValue = 0;
    let availablePurchaseCost = 0;
    let totalPurchaseCost = 0;
    let matchedDiff = 0;
    let exactUnits = 0;
    let avgFallbackUnits = 0;
    let availableExactUnits = 0;
    let availableAvgUnits = 0;
    const modelSet = new Set<string>();
    const locSet = new Set<string>();

    filteredItems.forEach(item => {
      const price = Number(item.price) || 0;
      totalValue += price;
      modelSet.add(normalizeModelKey(item.brand, item.model));
      if (item.location) locSet.add(item.location);

      const resolved = resolvePurchaseCost(item);
      if (resolved.source === 'exact') {
        totalPurchaseCost += resolved.cost;
        matchedDiff += price - resolved.cost;
        exactUnits += 1;
      } else if (resolved.source === 'avg') {
        totalPurchaseCost += resolved.cost;
        matchedDiff += price - resolved.cost;
        avgFallbackUnits += 1;
      }

      if (item.status === 'Available') {
        availableCount += 1;
        availableValue += price;
        if (resolved.source === 'exact') {
          availablePurchaseCost += resolved.cost;
          availableExactUnits += 1;
        } else if (resolved.source === 'avg') {
          availablePurchaseCost += resolved.cost;
          availableAvgUnits += 1;
        }
      } else if (item.status === 'Sold') {
        soldCount += 1;
        soldValue += price;
      } else {
        transitCount += 1;
        transitValue += price;
      }
    });

    return {
      totalUnits: filteredItems.length,
      availableCount,
      soldCount,
      transitCount,
      availableValue,
      soldValue,
      transitValue,
      totalValue,
      availablePurchaseCost,
      totalPurchaseCost,
      matchedDiff,
      exactUnits,
      avgFallbackUnits,
      availableExactUnits,
      availableAvgUnits,
      modelCount: modelSet.size,
      locationCount: locSet.size,
    };
  }, [filteredItems, purchaseBySerial, avgPurchaseByModel, useModelAvgFallback, isAdmin]);

  // Model-wise grouping
  const modelRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        brand: string;
        model: string;
        available: number;
        sold: number;
        transit: number;
        total: number;
        unitPrice: number;
        availableValue: number;
        soldValue: number;
        totalValue: number;
        availablePurchaseCost: number;
        totalPurchaseCost: number;
        costUnits: number;
        avgFallbackUnits: number;
        locations: Set<string>;
      }
    >();

    filteredItems.forEach(item => {
      const key = normalizeModelKey(item.brand, item.model);
      let row = map.get(key);
      if (!row) {
        row = {
          key,
          brand: item.brand || 'Unknown',
          model: item.model || '-',
          available: 0,
          sold: 0,
          transit: 0,
          total: 0,
          unitPrice: Number(item.price) || 0,
          availableValue: 0,
          soldValue: 0,
          totalValue: 0,
          availablePurchaseCost: 0,
          totalPurchaseCost: 0,
          costUnits: 0,
          avgFallbackUnits: 0,
          locations: new Set(),
        };
        map.set(key, row);
      }
      const price = Number(item.price) || 0;
      const resolved = resolvePurchaseCost(item);

      row.total += 1;
      row.totalValue += price;
      if (price > 0 && row.unitPrice === 0) row.unitPrice = price;
      if (item.location) row.locations.add(item.location);

      if (resolved.cost > 0) {
        row.totalPurchaseCost += resolved.cost;
        row.costUnits += 1;
        if (resolved.source === 'avg') row.avgFallbackUnits += 1;
      }

      if (item.status === 'Available') {
        row.available += 1;
        row.availableValue += price;
        row.availablePurchaseCost += resolved.cost;
      } else if (item.status === 'Sold') {
        row.sold += 1;
        row.soldValue += price;
      } else {
        row.transit += 1;
      }
    });

    const rows = Array.from(map.values()).map(r => ({
      ...r,
      unitPurchaseRate: r.costUnits > 0 ? r.totalPurchaseCost / r.costUnits : 0,
      locationsList: Array.from(r.locations),
      sharePct: totals.totalValue > 0 ? (r.totalValue / totals.totalValue) * 100 : 0,
    }));

    return rows.sort((a, b) => {
      if (sortBy === 'purchase') return b.availablePurchaseCost - a.availablePurchaseCost || b.totalPurchaseCost - a.totalPurchaseCost;
      if (sortBy === 'value') return b.totalValue - a.totalValue;
      if (sortBy === 'stock') return b.available - a.available || b.total - a.total;
      return `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`);
    });
  }, [filteredItems, purchaseBySerial, avgPurchaseByModel, useModelAvgFallback, totals.totalValue, sortBy, isAdmin]);

  // Brand-wise grouping
  const brandRows = useMemo(() => {
    const map = new Map<
      string,
      {
        brand: string;
        models: Set<string>;
        available: number;
        sold: number;
        transit: number;
        total: number;
        availableValue: number;
        soldValue: number;
        totalValue: number;
        availablePurchaseCost: number;
        totalPurchaseCost: number;
        avgFallbackUnits: number;
      }
    >();

    filteredItems.forEach(item => {
      const brand = (item.brand || 'Unknown').trim();
      let row = map.get(brand);
      if (!row) {
        row = {
          brand,
          models: new Set(),
          available: 0,
          sold: 0,
          transit: 0,
          total: 0,
          availableValue: 0,
          soldValue: 0,
          totalValue: 0,
          availablePurchaseCost: 0,
          totalPurchaseCost: 0,
          avgFallbackUnits: 0,
        };
        map.set(brand, row);
      }
      const price = Number(item.price) || 0;
      const resolved = resolvePurchaseCost(item);

      row.models.add(item.model || '');
      row.total += 1;
      row.totalValue += price;
      row.totalPurchaseCost += resolved.cost;
      if (resolved.source === 'avg') row.avgFallbackUnits += 1;

      if (item.status === 'Available') {
        row.available += 1;
        row.availableValue += price;
        row.availablePurchaseCost += resolved.cost;
      } else if (item.status === 'Sold') {
        row.sold += 1;
        row.soldValue += price;
      } else {
        row.transit += 1;
      }
    });

    const rows = Array.from(map.values()).map(r => ({
      brand: r.brand,
      modelCount: r.models.size,
      available: r.available,
      sold: r.sold,
      transit: r.transit,
      total: r.total,
      availableValue: r.availableValue,
      soldValue: r.soldValue,
      totalValue: r.totalValue,
      availablePurchaseCost: r.availablePurchaseCost,
      totalPurchaseCost: r.totalPurchaseCost,
      avgFallbackUnits: r.avgFallbackUnits,
      sharePct: totals.totalValue > 0 ? (r.totalValue / totals.totalValue) * 100 : 0,
    }));

    return rows.sort((a, b) => {
      if (sortBy === 'purchase') return b.availablePurchaseCost - a.availablePurchaseCost || b.totalPurchaseCost - a.totalPurchaseCost;
      if (sortBy === 'value') return b.totalValue - a.totalValue;
      if (sortBy === 'stock') return b.available - a.available || b.total - a.total;
      return a.brand.localeCompare(b.brand);
    });
  }, [filteredItems, purchaseBySerial, avgPurchaseByModel, useModelAvgFallback, totals.totalValue, sortBy, isAdmin]);

  // Location / Hub-wise grouping
  const locationRows = useMemo(() => {
    const map = new Map<
      string,
      {
        location: string;
        models: Set<string>;
        available: number;
        sold: number;
        transit: number;
        total: number;
        availableValue: number;
        soldValue: number;
        totalValue: number;
        availablePurchaseCost: number;
        totalPurchaseCost: number;
        avgFallbackUnits: number;
      }
    >();

    filteredItems.forEach(item => {
      const location = (item.location || 'Unassigned').trim();
      let row = map.get(location);
      if (!row) {
        row = {
          location,
          models: new Set(),
          available: 0,
          sold: 0,
          transit: 0,
          total: 0,
          availableValue: 0,
          soldValue: 0,
          totalValue: 0,
          availablePurchaseCost: 0,
          totalPurchaseCost: 0,
          avgFallbackUnits: 0,
        };
        map.set(location, row);
      }
      const price = Number(item.price) || 0;
      const resolved = resolvePurchaseCost(item);

      row.models.add(normalizeModelKey(item.brand, item.model));
      row.total += 1;
      row.totalValue += price;
      row.totalPurchaseCost += resolved.cost;
      if (resolved.source === 'avg') row.avgFallbackUnits += 1;

      if (item.status === 'Available') {
        row.available += 1;
        row.availableValue += price;
        row.availablePurchaseCost += resolved.cost;
      } else if (item.status === 'Sold') {
        row.sold += 1;
        row.soldValue += price;
      } else {
        row.transit += 1;
      }
    });

    const rows = Array.from(map.values()).map(r => ({
      location: r.location,
      modelCount: r.models.size,
      available: r.available,
      sold: r.sold,
      transit: r.transit,
      total: r.total,
      availableValue: r.availableValue,
      soldValue: r.soldValue,
      totalValue: r.totalValue,
      availablePurchaseCost: r.availablePurchaseCost,
      totalPurchaseCost: r.totalPurchaseCost,
      avgFallbackUnits: r.avgFallbackUnits,
      sharePct: totals.totalValue > 0 ? (r.totalValue / totals.totalValue) * 100 : 0,
    }));

    return rows.sort((a, b) => {
      if (sortBy === 'purchase') return b.availablePurchaseCost - a.availablePurchaseCost || b.totalPurchaseCost - a.totalPurchaseCost;
      if (sortBy === 'value') return b.totalValue - a.totalValue;
      if (sortBy === 'stock') return b.available - a.available || b.total - a.total;
      return a.location.localeCompare(b.location);
    });
  }, [filteredItems, purchaseBySerial, avgPurchaseByModel, useModelAvgFallback, totals.totalValue, sortBy, isAdmin]);

  const dateRangeLabel = useMemo(() => {
    if (startDate && endDate) return `${formatDateIN(startDate)} to ${formatDateIN(endDate)}`;
    if (startDate) return `From ${formatDateIN(startDate)}`;
    if (endDate) return `Up to ${formatDateIN(endDate)}`;
    return 'All Dates';
  }, [startDate, endDate]);

  const exportToCSV = () => {
    const lines: string[] = [];
    lines.push([
      escapeCSV(`Inventory Stock & Value Report (${reportTab.toUpperCase()})`),
      escapeCSV(dateRangeLabel),
      escapeCSV(`Hub: ${locationFilter}`),
      escapeCSV(`Brand: ${brandFilter}`),
      escapeCSV(`Status: ${statusFilter}`),
      isAdmin ? escapeCSV(useModelAvgFallback ? 'Cost Mode: Exact + Model Avg' : 'Cost Mode: Exact Bills Only') : '',
    ].filter(Boolean).join(','));
    lines.push('');

    if (reportTab === 'model') {
      const headers = ['Sl No', 'Brand', 'Model', 'Available Qty', 'Sold Qty', 'In-Transit Qty', 'Total Qty', 'Unit Base/MRP (INR)', 'Available Value (INR)', 'Total Value (INR)'];
      if (isAdmin) headers.push('Unit Purchase Rate (INR)', 'Available Purchase Value (INR)', 'Total Purchase Value (INR)');
      headers.push('Value Share (%)', 'Locations');
      lines.push(headers.map(escapeCSV).join(','));

      modelRows.forEach((r, idx) => {
        const cols: (string | number)[] = [
          idx + 1, r.brand, r.model, r.available, r.sold, r.transit, r.total,
          r.unitPrice.toFixed(2), r.availableValue.toFixed(2), r.totalValue.toFixed(2),
        ];
        if (isAdmin) {
          cols.push(r.unitPurchaseRate.toFixed(2), r.availablePurchaseCost.toFixed(2), r.totalPurchaseCost.toFixed(2));
        }
        cols.push(r.sharePct.toFixed(2), r.locationsList.join(' | '));
        lines.push(cols.map(escapeCSV).join(','));
      });

      const totalCols: (string | number)[] = [
        '', 'TOTAL', `${modelRows.length} Models`, totals.availableCount, totals.soldCount, totals.transitCount,
        totals.totalUnits, '', totals.availableValue.toFixed(2), totals.totalValue.toFixed(2),
      ];
      if (isAdmin) {
        totalCols.push('', totals.availablePurchaseCost.toFixed(2), totals.totalPurchaseCost.toFixed(2));
      }
      totalCols.push('100.00', '');
      lines.push(totalCols.map(escapeCSV).join(','));
    } else if (reportTab === 'brand') {
      const headers = ['Sl No', 'Brand', 'Models', 'Available Qty', 'Sold Qty', 'In-Transit Qty', 'Total Qty', 'Available Value (INR)', 'Sold Value (INR)', 'Total Value (INR)'];
      if (isAdmin) headers.push('Available Purchase Value (INR)', 'Total Purchase Value (INR)');
      headers.push('Value Share (%)');
      lines.push(headers.map(escapeCSV).join(','));

      brandRows.forEach((r, idx) => {
        const cols: (string | number)[] = [
          idx + 1, r.brand, r.modelCount, r.available, r.sold, r.transit, r.total,
          r.availableValue.toFixed(2), r.soldValue.toFixed(2), r.totalValue.toFixed(2),
        ];
        if (isAdmin) cols.push(r.availablePurchaseCost.toFixed(2), r.totalPurchaseCost.toFixed(2));
        cols.push(r.sharePct.toFixed(2));
        lines.push(cols.map(escapeCSV).join(','));
      });

      const totalCols: (string | number)[] = [
        '', 'TOTAL', totals.modelCount, totals.availableCount, totals.soldCount, totals.transitCount,
        totals.totalUnits, totals.availableValue.toFixed(2), totals.soldValue.toFixed(2), totals.totalValue.toFixed(2),
      ];
      if (isAdmin) totalCols.push(totals.availablePurchaseCost.toFixed(2), totals.totalPurchaseCost.toFixed(2));
      totalCols.push('100.00');
      lines.push(totalCols.map(escapeCSV).join(','));
    } else if (reportTab === 'location') {
      const headers = ['Sl No', 'Location / Hub', 'Models', 'Available Qty', 'Sold Qty', 'In-Transit Qty', 'Total Qty', 'Available Value (INR)', 'Sold Value (INR)', 'Total Value (INR)'];
      if (isAdmin) headers.push('Available Purchase Value (INR)', 'Total Purchase Value (INR)');
      headers.push('Value Share (%)');
      lines.push(headers.map(escapeCSV).join(','));

      locationRows.forEach((r, idx) => {
        const cols: (string | number)[] = [
          idx + 1, r.location, r.modelCount, r.available, r.sold, r.transit, r.total,
          r.availableValue.toFixed(2), r.soldValue.toFixed(2), r.totalValue.toFixed(2),
        ];
        if (isAdmin) cols.push(r.availablePurchaseCost.toFixed(2), r.totalPurchaseCost.toFixed(2));
        cols.push(r.sharePct.toFixed(2));
        lines.push(cols.map(escapeCSV).join(','));
      });

      const totalCols: (string | number)[] = [
        '', 'TOTAL', totals.modelCount, totals.availableCount, totals.soldCount, totals.transitCount,
        totals.totalUnits, totals.availableValue.toFixed(2), totals.soldValue.toFixed(2), totals.totalValue.toFixed(2),
      ];
      if (isAdmin) totalCols.push(totals.availablePurchaseCost.toFixed(2), totals.totalPurchaseCost.toFixed(2));
      totalCols.push('100.00');
      lines.push(totalCols.map(escapeCSV).join(','));
    } else {
      const headers = ['Sl No', 'Inward Date', 'Age (Days)', 'Brand', 'Model', 'Serial No', 'HSN Code', 'Location', 'Status', 'Base/MRP Value (INR)'];
      if (isAdmin) headers.push('Purchase Value (INR)', 'Cost Source', 'Vendor');
      headers.push('Entry By');
      lines.push(headers.map(escapeCSV).join(','));

      filteredItems.forEach((item, idx) => {
        const age = getAgeDays(item.addedDate);
        const resolved = resolvePurchaseCost(item);
        const cols: (string | number)[] = [
          idx + 1, formatDateIN(item.addedDate), age ?? '-', item.brand, item.model,
          item.serialNumber, item.hsnCode || '90214090', item.location, item.status, (Number(item.price) || 0).toFixed(2),
        ];
        if (isAdmin) {
          cols.push(
            resolved.cost > 0 ? resolved.cost.toFixed(2) : '-',
            resolved.source === 'exact' ? 'Exact Bill' : resolved.source === 'avg' ? 'Model Avg (Est.)' : 'Unlinked',
            resolved.vendorName || (resolved.source === 'avg' ? 'Est. from Model Avg' : '-')
          );
        }
        cols.push(item.entryBy || '-');
        lines.push(cols.map(escapeCSV).join(','));
      });

      const totalCols: (string | number)[] = [
        '', 'TOTAL', '', '', '', `${totals.totalUnits} Units`, '', '',
        `Avail: ${totals.availableCount} | Sold: ${totals.soldCount}`, totals.totalValue.toFixed(2),
      ];
      if (isAdmin) totalCols.push(totals.totalPurchaseCost.toFixed(2), `${totals.exactUnits} exact / ${totals.avgFallbackUnits} est.`, '');
      totalCols.push('');
      lines.push(totalCols.map(escapeCSV).join(','));
    }

    const dateTag = startDate || endDate ? `${startDate || 'ALL'}_to_${endDate || 'ALL'}` : 'ALL_DATES';
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Inventory_Report_${reportTab}_${dateTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Formal Print Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-4">
        <div className="flex justify-between items-start gap-4">
          <div className="flex items-center gap-3">
            {logo && <img src={logo} alt="Logo" className="h-12 w-auto object-contain" />}
            <div>
              <h1 className="text-lg font-black uppercase tracking-tight text-slate-900">{COMPANY_NAME}</h1>
              <p className="text-[10px] text-slate-600">{COMPANY_ADDRESS}</p>
              <p className="text-[10px] text-slate-600 font-bold">GSTIN: {CLINIC_GSTIN} | Ph: {COMPANY_PHONES}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-black uppercase tracking-widest text-slate-900">
              Inventory Stock &amp; Value Report
            </p>
            <p className="text-[10px] font-bold text-slate-600 mt-1">
              View: {reportTab.toUpperCase()}-WISE | Inward Range: {dateRangeLabel}
            </p>
            <p className="text-[10px] font-bold text-slate-600">
              Hub: {locationFilter} | Brand: {brandFilter} | Status: {statusFilter}
              {ageingFilter !== 'ALL' ? ` | Age: ${ageingFilter} days` : ''}
            </p>
            <p className="text-[9px] text-slate-500">Printed on: {new Date().toLocaleDateString('en-IN')}</p>
          </div>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6 space-y-5 print:hidden">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-gray-100 pb-4">
          <div>
            <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
              <BarChart3 className="text-[#3159a6]" size={20} /> Inventory Stock &amp; Value Report
            </h3>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-0.5">
              Inward Range: {dateRangeLabel} • Value-Wise, Stock-Wise, Hub-Wise &amp; Ageing Analytics
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <label
                className="flex items-center gap-2 px-3 py-2 rounded-xl border border-indigo-100 bg-indigo-50/70 text-[10px] font-black uppercase tracking-wider text-indigo-800 cursor-pointer select-none"
                title="When a serial number has no matching purchase bill, estimate using the model's average purchase rate"
              >
                <input
                  type="checkbox"
                  checked={useModelAvgFallback}
                  onChange={e => setUseModelAvgFallback(e.target.checked)}
                  className="accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
                />
                Use Model Avg Fallback
              </label>
            )}
            <button
              onClick={resetAllFilters}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw size={14} /> Reset
            </button>
            <button
              onClick={exportToCSV}
              disabled={filteredItems.length === 0}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Download size={14} /> Export CSV
            </button>
            <button
              onClick={() => window.print()}
              disabled={filteredItems.length === 0}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Printer size={14} /> Print Report
            </button>
          </div>
        </div>

        {/* Date Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1.5 flex items-center gap-1">
            <Calendar size={12} /> Inward Range:
          </span>
          {[
            { id: 'ALL' as const, label: 'All Time' },
            { id: 'TODAY' as const, label: 'Today' },
            { id: 'YESTERDAY' as const, label: 'Yesterday' },
            { id: 'LAST_7_DAYS' as const, label: 'Last 7 Days' },
            { id: 'LAST_30_DAYS' as const, label: 'Last 30 Days' },
            { id: 'THIS_MONTH' as const, label: 'This Month' },
            { id: 'LAST_MONTH' as const, label: 'Last Month' },
            { id: 'THIS_FY' as const, label: 'This FY' },
          ].map(p => (
            <button
              key={p.id}
              onClick={() => applyDatePreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition cursor-pointer ${
                datePreset === p.id
                  ? 'bg-[#3159a6] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={e => { setStartDate(e.target.value); setDatePreset('CUSTOM'); }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-[#3159a6]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={e => { setEndDate(e.target.value); setDatePreset('CUSTOM'); }}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-[#3159a6]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <MapPin size={10} /> Hub / Location
            </label>
            <select
              value={locationFilter}
              onChange={e => setLocationFilter(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-[#3159a6]"
            >
              <option value="ALL">All Hubs</option>
              {locationOptions.map(loc => <option key={loc} value={loc}>{loc}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Tag size={10} /> Brand
            </label>
            <select
              value={brandFilter}
              onChange={e => setBrandFilter(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-[#3159a6]"
            >
              <option value="ALL">All Brands</option>
              {brandOptions.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400">Stock Status</label>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-[#3159a6]"
            >
              <option value="ALL">All Status</option>
              <option value="Available">Available Only</option>
              <option value="Sold">Sold Only</option>
              <option value="In-Transit">In-Transit Only</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Search size={10} /> Search
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Model, S/N, HSN..."
                className="w-full pl-3 pr-7 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-[#3159a6]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 print:grid-cols-5 print:gap-2">
        <div className="bg-slate-900 text-white rounded-[1.75rem] p-5 shadow-md print:bg-slate-100 print:text-slate-900 print:border print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 print:text-slate-600">
              Available MRP Value
            </span>
            <CheckCircle size={16} className="text-emerald-400 print:hidden" />
          </div>
          <p className="text-2xl font-black tracking-tight print:text-base">{formatINR(totals.availableValue)}</p>
          <p className="text-[10px] font-bold text-emerald-400 mt-1 print:text-slate-700">
            {totals.availableCount} Units in stock
          </p>
        </div>

        <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Total Value</span>
            <IndianRupee size={16} className="text-[#3159a6] print:hidden" />
          </div>
          <p className="text-2xl font-black text-[#3159a6] tracking-tight print:text-base">{formatINR(totals.totalValue)}</p>
          <p className="text-[10px] font-bold text-gray-400 mt-1">{totals.totalUnits} Total units</p>
        </div>

        <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Sold Stock</span>
            <Clock size={16} className="text-slate-500 print:hidden" />
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight print:text-base">{formatINR(totals.soldValue)}</p>
          <p className="text-[10px] font-bold text-gray-400 mt-1">{totals.soldCount} Units dispensed</p>
        </div>

        <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">In-Transit</span>
            <Truck size={16} className="text-orange-500 print:hidden" />
          </div>
          <p className="text-2xl font-black text-orange-600 tracking-tight print:text-base">
            {totals.transitCount} <span className="text-sm font-bold text-gray-400">Units</span>
          </p>
          <p className="text-[10px] font-bold text-gray-400 mt-1">{formatINR(totals.transitValue)} value</p>
        </div>

        {isAdmin ? (
          <div className="bg-indigo-50/70 rounded-[1.75rem] p-5 border border-indigo-200 shadow-sm print:bg-white print:border-slate-300 print:rounded-xl print:p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-700">Avail. Pur. Value</span>
              <TrendingUp size={16} className="text-indigo-600 print:hidden" />
            </div>
            <p className="text-2xl font-black text-indigo-900 tracking-tight print:text-base">
              {formatINR(totals.availablePurchaseCost)}
            </p>
            <p className="text-[9px] font-black text-indigo-600 mt-1 uppercase tracking-wide">
              {totals.availableExactUnits} exact
              {totals.availableAvgUnits > 0 ? ` • ${totals.availableAvgUnits} est.` : ''}
              {` / ${totals.availableCount} avail.`}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-[1.75rem] p-5 border border-gray-100 shadow-sm print:border-slate-300 print:rounded-xl print:p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Coverage</span>
              <Package size={16} className="text-indigo-500 print:hidden" />
            </div>
            <p className="text-2xl font-black text-slate-800 tracking-tight print:text-base">
              {totals.modelCount} <span className="text-sm font-bold text-gray-400">Models</span>
            </p>
            <p className="text-[10px] font-bold text-gray-400 mt-1">Across {totals.locationCount} hubs</p>
          </div>
        )}
      </div>

      {/* Stock Ageing Analysis (Available Stock) */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-5 space-y-3 print:break-inside-avoid print:rounded-xl print:border-slate-300">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-700 flex items-center gap-2">
            <Clock size={14} className="text-[#3159a6]" /> Available Stock Ageing Analysis
          </h4>
          {ageingFilter !== 'ALL' && (
            <button
              onClick={() => setAgeingFilter('ALL')}
              className="text-[10px] font-black uppercase text-rose-600 hover:underline flex items-center gap-1 print:hidden cursor-pointer"
            >
              <X size={12} /> Clear Ageing Filter ({ageingFilter} days)
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: '0-30' as const, label: '0–30 Days', sub: 'Fresh Stock', color: 'border-emerald-200 bg-emerald-50/50 text-emerald-800' },
            { id: '31-90' as const, label: '31–90 Days', sub: 'Normal Holding', color: 'border-blue-200 bg-blue-50/50 text-blue-800' },
            { id: '91-180' as const, label: '91–180 Days', sub: 'Slow Moving', color: 'border-amber-200 bg-amber-50/50 text-amber-800' },
            { id: '180+' as const, label: '180+ Days', sub: 'Ageing Stock', color: 'border-rose-200 bg-rose-50/50 text-rose-800' },
          ].map(bucket => {
            const data = ageingSummary[bucket.id];
            const active = ageingFilter === bucket.id;
            return (
              <button
                key={bucket.id}
                onClick={() => setAgeingFilter(prev => (prev === bucket.id ? 'ALL' : bucket.id))}
                className={`text-left p-4 rounded-2xl border-2 transition cursor-pointer ${
                  active ? `${bucket.color} ring-2 ring-offset-1 ring-[#3159a6]` : 'border-gray-100 bg-slate-50/50 hover:border-gray-200'
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">{bucket.label}</span>
                  <span className="text-[9px] font-bold text-gray-400 uppercase">{bucket.sub}</span>
                </div>
                <p className="text-lg font-black text-slate-900 mt-1.5">
                  {data.count} <span className="text-xs font-bold text-gray-400">units</span>
                </p>
                <p className="text-xs font-black text-[#3159a6]">{formatINR(data.value)}</p>
                {isAdmin && data.purchaseValue > 0 && (
                  <p className="text-[10px] font-bold text-indigo-700 mt-0.5">
                    Pur: {formatINR(data.purchaseValue)}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* View Switcher & Sort Toggle */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 print:hidden">
        <div className="flex flex-wrap bg-gray-100 p-1 rounded-xl border border-gray-200">
          {[
            { id: 'model' as const, label: `Model Wise (${modelRows.length})`, icon: Layers },
            { id: 'brand' as const, label: `Brand Wise (${brandRows.length})`, icon: Tag },
            { id: 'location' as const, label: `Hub Wise (${locationRows.length})`, icon: MapPin },
            { id: 'detail' as const, label: `Serial Ledger (${filteredItems.length})`, icon: Package },
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setReportTab(tab.id)}
                className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition cursor-pointer ${
                  reportTab === tab.id ? 'bg-[#3159a6] text-white shadow' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Icon size={13} /> {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 bg-white border border-gray-200 px-3 py-1.5 rounded-xl">
          <ArrowUpDown size={13} className="text-gray-400" />
          <span className="text-[10px] font-black uppercase text-gray-400">Sort By:</span>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortBy)}
            className="text-[10px] font-black uppercase text-[#3159a6] bg-transparent outline-none cursor-pointer"
          >
            <option value="value">MRP Value (High → Low)</option>
            {isAdmin && <option value="purchase">Avail. Purchase Value (High → Low)</option>}
            <option value="stock">Stock Qty (High → Low)</option>
            <option value="name">Name (A → Z)</option>
          </select>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden print:rounded-none print:border-slate-300 print:shadow-none">
        <div className="overflow-x-auto">
          {reportTab === 'model' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-300 font-black text-[10px] uppercase tracking-widest print:bg-slate-200 print:text-slate-900">
                <tr>
                  <th className="p-4 w-10">#</th>
                  <th className="p-4">Brand / Model</th>
                  <th className="p-4 text-center">Avail.</th>
                  <th className="p-4 text-center">Sold</th>
                  <th className="p-4 text-center">Transit</th>
                  <th className="p-4 text-center">Total</th>
                  <th className="p-4 text-right">Unit MRP</th>
                  <th className="p-4 text-right">Avail. Value</th>
                  <th className="p-4 text-right">Total Value</th>
                  {isAdmin && <th className="p-4 text-right">Unit Pur.</th>}
                  {isAdmin && <th className="p-4 text-right">Avail. Pur.</th>}
                  {isAdmin && <th className="p-4 text-right">Total Pur.</th>}
                  <th className="p-4 text-right">Share</th>
                  <th className="p-4 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {modelRows.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 14 : 11} className="p-16 text-center text-gray-300 font-black uppercase tracking-widest">
                      No inventory items match the selected filters
                    </td>
                  </tr>
                ) : modelRows.map((row, idx) => (
                  <tr key={row.key} className="hover:bg-slate-50/70 transition">
                    <td className="p-4 font-bold text-gray-400">{idx + 1}</td>
                    <td className="p-4">
                      <p className="font-black text-slate-800 uppercase">{row.brand}</p>
                      <p className="text-[11px] font-bold text-[#3159a6] uppercase">{row.model}</p>
                      <p className="text-[9px] font-semibold text-gray-400 mt-0.5 uppercase">
                        {row.locationsList.slice(0, 3).join(', ')}
                        {row.locationsList.length > 3 ? ` +${row.locationsList.length - 3}` : ''}
                      </p>
                    </td>
                    <td className="p-4 text-center font-black text-emerald-700">{row.available}</td>
                    <td className="p-4 text-center font-bold text-slate-500">{row.sold}</td>
                    <td className="p-4 text-center font-bold text-orange-600">{row.transit}</td>
                    <td className="p-4 text-center font-black text-slate-800">{row.total}</td>
                    <td className="p-4 text-right font-bold text-gray-600 whitespace-nowrap">{formatINR(row.unitPrice)}</td>
                    <td className="p-4 text-right font-black text-emerald-700 whitespace-nowrap">{formatINR(row.availableValue)}</td>
                    <td className="p-4 text-right font-black text-slate-900 whitespace-nowrap">{formatINR(row.totalValue)}</td>
                    {isAdmin && (
                      <td className="p-4 text-right font-bold text-indigo-700 whitespace-nowrap">
                        {row.unitPurchaseRate > 0 ? formatINR(row.unitPurchaseRate) : '-'}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-4 text-right font-black text-indigo-800 whitespace-nowrap">
                        <div>{row.availablePurchaseCost > 0 ? formatINR(row.availablePurchaseCost) : '-'}</div>
                        {row.avgFallbackUnits > 0 && row.availablePurchaseCost > 0 && (
                          <span className="text-[8px] font-black uppercase text-amber-600">incl. est.</span>
                        )}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-4 text-right font-bold text-indigo-700 whitespace-nowrap">
                        <div>{row.totalPurchaseCost > 0 ? formatINR(row.totalPurchaseCost) : '-'}</div>
                        {row.avgFallbackUnits > 0 && row.totalPurchaseCost > 0 && (
                          <span className="text-[8px] font-black uppercase text-amber-600">
                            {row.avgFallbackUnits} est.
                          </span>
                        )}
                      </td>
                    )}
                    <td className="p-4 text-right min-w-[85px]">
                      <span className="font-black text-[11px] text-slate-700">{row.sharePct.toFixed(1)}%</span>
                      <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1 print:hidden">
                        <div className="h-full bg-[#3159a6] rounded-full" style={{ width: `${Math.min(100, row.sharePct)}%` }} />
                      </div>
                    </td>
                    <td className="p-4 text-center print:hidden">
                      <button
                        onClick={() => { setBrandFilter(row.brand); setSearchQuery(row.model); setReportTab('detail'); }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-[#3159a6] text-[#3159a6] hover:text-white text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                      >
                        Units <ArrowRight size={11} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {modelRows.length > 0 && (
                <tfoot className="bg-amber-50 border-t-2 border-slate-900 font-black text-slate-900">
                  <tr>
                    <td className="p-4" colSpan={2}>GRAND TOTAL ({modelRows.length} Models)</td>
                    <td className="p-4 text-center text-emerald-700">{totals.availableCount}</td>
                    <td className="p-4 text-center">{totals.soldCount}</td>
                    <td className="p-4 text-center text-orange-600">{totals.transitCount}</td>
                    <td className="p-4 text-center">{totals.totalUnits}</td>
                    <td className="p-4"></td>
                    <td className="p-4 text-right text-emerald-700">{formatINR(totals.availableValue)}</td>
                    <td className="p-4 text-right">{formatINR(totals.totalValue)}</td>
                    {isAdmin && <td className="p-4"></td>}
                    {isAdmin && <td className="p-4 text-right text-indigo-800">{formatINR(totals.availablePurchaseCost)}</td>}
                    {isAdmin && <td className="p-4 text-right text-indigo-700">{formatINR(totals.totalPurchaseCost)}</td>}
                    <td className="p-4 text-right">100%</td>
                    <td className="p-4 print:hidden"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {reportTab === 'brand' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-300 font-black text-[10px] uppercase tracking-widest print:bg-slate-200 print:text-slate-900">
                <tr>
                  <th className="p-4 w-10">#</th>
                  <th className="p-4">Brand</th>
                  <th className="p-4 text-center">Models</th>
                  <th className="p-4 text-center">Avail.</th>
                  <th className="p-4 text-center">Sold</th>
                  <th className="p-4 text-center">Transit</th>
                  <th className="p-4 text-center">Total</th>
                  <th className="p-4 text-right">Avail. Value</th>
                  <th className="p-4 text-right">Sold Value</th>
                  <th className="p-4 text-right">Total Value</th>
                  {isAdmin && <th className="p-4 text-right">Avail. Pur.</th>}
                  {isAdmin && <th className="p-4 text-right">Total Pur.</th>}
                  <th className="p-4 text-right">Share</th>
                  <th className="p-4 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {brandRows.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 14 : 12} className="p-16 text-center text-gray-300 font-black uppercase tracking-widest">
                      No brands match the selected filters
                    </td>
                  </tr>
                ) : brandRows.map((row, idx) => (
                  <tr key={row.brand} className="hover:bg-slate-50/70 transition">
                    <td className="p-4 font-bold text-gray-400">{idx + 1}</td>
                    <td className="p-4 font-black text-slate-800 uppercase text-sm">{row.brand}</td>
                    <td className="p-4 text-center font-bold text-gray-600">{row.modelCount}</td>
                    <td className="p-4 text-center font-black text-emerald-700">{row.available}</td>
                    <td className="p-4 text-center font-bold text-slate-500">{row.sold}</td>
                    <td className="p-4 text-center font-bold text-orange-600">{row.transit}</td>
                    <td className="p-4 text-center font-black text-slate-800">{row.total}</td>
                    <td className="p-4 text-right font-black text-emerald-700 whitespace-nowrap">{formatINR(row.availableValue)}</td>
                    <td className="p-4 text-right font-bold text-slate-600 whitespace-nowrap">{formatINR(row.soldValue)}</td>
                    <td className="p-4 text-right font-black text-slate-900 whitespace-nowrap">{formatINR(row.totalValue)}</td>
                    {isAdmin && (
                      <td className="p-4 text-right font-black text-indigo-800 whitespace-nowrap">
                        {row.availablePurchaseCost > 0 ? formatINR(row.availablePurchaseCost) : '-'}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-4 text-right font-bold text-indigo-700 whitespace-nowrap">
                        <div>{row.totalPurchaseCost > 0 ? formatINR(row.totalPurchaseCost) : '-'}</div>
                        {row.avgFallbackUnits > 0 && row.totalPurchaseCost > 0 && (
                          <span className="text-[8px] font-black uppercase text-amber-600">{row.avgFallbackUnits} est.</span>
                        )}
                      </td>
                    )}
                    <td className="p-4 text-right min-w-[90px]">
                      <span className="font-black text-[11px] text-slate-700">{row.sharePct.toFixed(1)}%</span>
                      <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1 print:hidden">
                        <div className="h-full bg-[#3159a6] rounded-full" style={{ width: `${Math.min(100, row.sharePct)}%` }} />
                      </div>
                    </td>
                    <td className="p-4 text-center print:hidden">
                      <button
                        onClick={() => { setBrandFilter(row.brand); setReportTab('model'); }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-[#3159a6] text-[#3159a6] hover:text-white text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                      >
                        Models <ArrowRight size={11} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {brandRows.length > 0 && (
                <tfoot className="bg-amber-50 border-t-2 border-slate-900 font-black text-slate-900">
                  <tr>
                    <td className="p-4" colSpan={2}>GRAND TOTAL ({brandRows.length} Brands)</td>
                    <td className="p-4 text-center">{totals.modelCount}</td>
                    <td className="p-4 text-center text-emerald-700">{totals.availableCount}</td>
                    <td className="p-4 text-center">{totals.soldCount}</td>
                    <td className="p-4 text-center text-orange-600">{totals.transitCount}</td>
                    <td className="p-4 text-center">{totals.totalUnits}</td>
                    <td className="p-4 text-right text-emerald-700">{formatINR(totals.availableValue)}</td>
                    <td className="p-4 text-right">{formatINR(totals.soldValue)}</td>
                    <td className="p-4 text-right">{formatINR(totals.totalValue)}</td>
                    {isAdmin && <td className="p-4 text-right text-indigo-800">{formatINR(totals.availablePurchaseCost)}</td>}
                    {isAdmin && <td className="p-4 text-right text-indigo-700">{formatINR(totals.totalPurchaseCost)}</td>}
                    <td className="p-4 text-right">100%</td>
                    <td className="p-4 print:hidden"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {reportTab === 'location' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-300 font-black text-[10px] uppercase tracking-widest print:bg-slate-200 print:text-slate-900">
                <tr>
                  <th className="p-4 w-10">#</th>
                  <th className="p-4">Hub / Location</th>
                  <th className="p-4 text-center">Models</th>
                  <th className="p-4 text-center">Avail.</th>
                  <th className="p-4 text-center">Sold</th>
                  <th className="p-4 text-center">Transit</th>
                  <th className="p-4 text-center">Total</th>
                  <th className="p-4 text-right">Avail. Value</th>
                  <th className="p-4 text-right">Sold Value</th>
                  <th className="p-4 text-right">Total Value</th>
                  {isAdmin && <th className="p-4 text-right">Avail. Pur.</th>}
                  {isAdmin && <th className="p-4 text-right">Total Pur.</th>}
                  <th className="p-4 text-right">Share</th>
                  <th className="p-4 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {locationRows.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 14 : 12} className="p-16 text-center text-gray-300 font-black uppercase tracking-widest">
                      No locations match the selected filters
                    </td>
                  </tr>
                ) : locationRows.map((row, idx) => (
                  <tr key={row.location} className="hover:bg-slate-50/70 transition">
                    <td className="p-4 font-bold text-gray-400">{idx + 1}</td>
                    <td className="p-4 font-black text-slate-800 uppercase flex items-center gap-2">
                      <MapPin size={14} className="text-[#3159a6] print:hidden" /> {row.location}
                    </td>
                    <td className="p-4 text-center font-bold text-gray-600">{row.modelCount}</td>
                    <td className="p-4 text-center font-black text-emerald-700">{row.available}</td>
                    <td className="p-4 text-center font-bold text-slate-500">{row.sold}</td>
                    <td className="p-4 text-center font-bold text-orange-600">{row.transit}</td>
                    <td className="p-4 text-center font-black text-slate-800">{row.total}</td>
                    <td className="p-4 text-right font-black text-emerald-700 whitespace-nowrap">{formatINR(row.availableValue)}</td>
                    <td className="p-4 text-right font-bold text-slate-600 whitespace-nowrap">{formatINR(row.soldValue)}</td>
                    <td className="p-4 text-right font-black text-slate-900 whitespace-nowrap">{formatINR(row.totalValue)}</td>
                    {isAdmin && (
                      <td className="p-4 text-right font-black text-indigo-800 whitespace-nowrap">
                        {row.availablePurchaseCost > 0 ? formatINR(row.availablePurchaseCost) : '-'}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-4 text-right font-bold text-indigo-700 whitespace-nowrap">
                        <div>{row.totalPurchaseCost > 0 ? formatINR(row.totalPurchaseCost) : '-'}</div>
                        {row.avgFallbackUnits > 0 && row.totalPurchaseCost > 0 && (
                          <span className="text-[8px] font-black uppercase text-amber-600">{row.avgFallbackUnits} est.</span>
                        )}
                      </td>
                    )}
                    <td className="p-4 text-right min-w-[90px]">
                      <span className="font-black text-[11px] text-slate-700">{row.sharePct.toFixed(1)}%</span>
                      <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1 print:hidden">
                        <div className="h-full bg-[#3159a6] rounded-full" style={{ width: `${Math.min(100, row.sharePct)}%` }} />
                      </div>
                    </td>
                    <td className="p-4 text-center print:hidden">
                      <button
                        onClick={() => { setLocationFilter(row.location); setReportTab('model'); }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-[#3159a6] text-[#3159a6] hover:text-white text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                      >
                        Stock <ArrowRight size={11} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {locationRows.length > 0 && (
                <tfoot className="bg-amber-50 border-t-2 border-slate-900 font-black text-slate-900">
                  <tr>
                    <td className="p-4" colSpan={2}>GRAND TOTAL ({locationRows.length} Hubs)</td>
                    <td className="p-4 text-center">{totals.modelCount}</td>
                    <td className="p-4 text-center text-emerald-700">{totals.availableCount}</td>
                    <td className="p-4 text-center">{totals.soldCount}</td>
                    <td className="p-4 text-center text-orange-600">{totals.transitCount}</td>
                    <td className="p-4 text-center">{totals.totalUnits}</td>
                    <td className="p-4 text-right text-emerald-700">{formatINR(totals.availableValue)}</td>
                    <td className="p-4 text-right">{formatINR(totals.soldValue)}</td>
                    <td className="p-4 text-right">{formatINR(totals.totalValue)}</td>
                    {isAdmin && <td className="p-4 text-right text-indigo-800">{formatINR(totals.availablePurchaseCost)}</td>}
                    {isAdmin && <td className="p-4 text-right text-indigo-700">{formatINR(totals.totalPurchaseCost)}</td>}
                    <td className="p-4 text-right">100%</td>
                    <td className="p-4 print:hidden"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {reportTab === 'detail' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-300 font-black text-[10px] uppercase tracking-widest print:bg-slate-200 print:text-slate-900">
                <tr>
                  <th className="p-4">Inward Date</th>
                  <th className="p-4">Brand / Model</th>
                  <th className="p-4">Serial # / HSN</th>
                  <th className="p-4">Location</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Age</th>
                  <th className="p-4 text-right">MRP Value</th>
                  {isAdmin && <th className="p-4 text-right">Pur. Value</th>}
                  {isAdmin && <th className="p-4 text-right">Diff (MRP−Pur)</th>}
                  {isAdmin && <th className="p-4">Vendor</th>}
                  <th className="p-4">Entry By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 11 : 8} className="p-16 text-center text-gray-300 font-black uppercase tracking-widest">
                      No serial records match the selected filters
                    </td>
                  </tr>
                ) : filteredItems.map(item => {
                  const age = getAgeDays(item.addedDate);
                  const resolved = resolvePurchaseCost(item);
                  const mrp = Number(item.price) || 0;
                  const diff = resolved.cost > 0 ? mrp - resolved.cost : null;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition">
                      <td className="p-4 font-bold text-gray-600 whitespace-nowrap">{formatDateIN(item.addedDate)}</td>
                      <td className="p-4">
                        <p className="font-black text-slate-800 uppercase">{item.brand}</p>
                        <p className="text-[11px] font-bold text-[#3159a6] uppercase">{item.model}</p>
                      </td>
                      <td className="p-4">
                        <p className="font-mono font-black text-teal-700 uppercase">{item.serialNumber}</p>
                        <p className="text-[9px] font-bold text-gray-400">HSN: {item.hsnCode || '90214090'}</p>
                      </td>
                      <td className="p-4 font-bold text-gray-600 uppercase whitespace-nowrap">{item.location}</td>
                      <td className="p-4 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                          item.status === 'Available' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                          item.status === 'Sold' ? 'bg-slate-100 text-slate-600 border-slate-200' :
                          'bg-orange-50 text-orange-700 border-orange-200'
                        }`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        {age !== null ? (
                          <span className={`font-black text-[11px] ${
                            age > 180 ? 'text-rose-600' : age > 90 ? 'text-amber-600' : 'text-slate-600'
                          }`}>
                            {age}d
                          </span>
                        ) : '-'}
                      </td>
                      <td className="p-4 text-right font-black text-slate-900 whitespace-nowrap">{formatINR(mrp)}</td>
                      {isAdmin && (
                        <td className="p-4 text-right whitespace-nowrap">
                          {resolved.cost > 0 ? (
                            <div>
                              <span className={`font-black ${resolved.source === 'exact' ? 'text-indigo-800' : 'text-amber-700'}`}>
                                {formatINR(resolved.cost)}
                              </span>
                              <span className={`block text-[8px] font-black uppercase ${
                                resolved.source === 'exact' ? 'text-emerald-600' : 'text-amber-600'
                              }`}>
                                {resolved.source === 'exact' ? 'Exact Bill' : 'Model Avg'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-gray-300 font-bold">-</span>
                          )}
                        </td>
                      )}
                      {isAdmin && (
                        <td className="p-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                          {diff !== null ? formatINR(diff) : '-'}
                        </td>
                      )}
                      {isAdmin && (
                        <td className="p-4 font-semibold text-gray-600 uppercase text-[10px] whitespace-nowrap">
                          {resolved.vendorName || (resolved.source === 'avg' ? 'Est. Avg' : '-')}
                        </td>
                      )}
                      <td className="p-4 font-semibold text-gray-500 text-[11px]">{item.entryBy || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
              {filteredItems.length > 0 && (
                <tfoot className="bg-amber-50 border-t-2 border-slate-900 font-black text-slate-900">
                  <tr>
                    <td className="p-4" colSpan={6}>GRAND TOTAL ({totals.totalUnits} Units)</td>
                    <td className="p-4 text-right">{formatINR(totals.totalValue)}</td>
                    {isAdmin && (
                      <td className="p-4 text-right text-indigo-800">
                        <div>{formatINR(totals.totalPurchaseCost)}</div>
                        <span className="text-[8px] font-black uppercase text-gray-500">
                          {totals.exactUnits} exact / {totals.avgFallbackUnits} est.
                        </span>
                      </td>
                    )}
                    {isAdmin && <td className="p-4 text-right text-emerald-700">{totals.totalPurchaseCost > 0 ? formatINR(totals.matchedDiff) : '-'}</td>}
                    {isAdmin && <td className="p-4"></td>}
                    <td className="p-4"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>
      </div>

      {isAdmin && purchases.length === 0 && (
        <p className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 print:text-[8px]">
          No Purchase records found yet — add entries in Purchase &amp; Procurement to view Purchase Value by Brand/Model.
        </p>
      )}
      {isAdmin && purchases.length > 0 && useModelAvgFallback && totals.avgFallbackUnits > 0 && (
        <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 print:text-[8px]">
          Note: {totals.avgFallbackUnits} unit{totals.avgFallbackUnits === 1 ? '' : 's'} did not match a direct purchase bill serial number and {totals.avgFallbackUnits === 1 ? 'uses' : 'use'} the model&apos;s average purchase rate (marked <span className="font-black uppercase">est. / Model Avg</span>). Uncheck &ldquo;Use Model Avg Fallback&rdquo; to show exact bills only.
        </p>
      )}
    </div>
  );
};

