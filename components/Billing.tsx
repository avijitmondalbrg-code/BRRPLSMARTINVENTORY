import React, { useState, useMemo, useEffect, useRef } from 'react';
import { HearingAid, Patient, Invoice, InvoiceItem, PaymentRecord, UserRole, AdvanceBooking, Hospital } from '../types';
import { CLINIC_GSTIN, COMPANY_NAME, COMPANY_TAGLINE, COMPANY_ADDRESS, COMPANY_PHONES, COMPANY_EMAIL, COMPANY_BANK_ACCOUNTS, getFinancialYear, STAFF_NAMES, HOSPITAL_OPTIONS } from '../constants';
import { FileText, Printer, Save, Eye, Plus, ArrowLeft, Search, Trash2, X, Wallet, IndianRupee, Edit, MessageSquare, Wrench, PackagePlus, CheckCircle2, Settings2, Download, Calendar, TrendingUp, CreditCard, AlertCircle, MessageCircle, Info, Ban, Building2, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowUp, ArrowDown, Maximize2, Minimize2 } from 'lucide-react';

interface BillingProps {
  inventory: HearingAid[];
  invoices?: Invoice[];
  patients: Patient[];
  hospitals: Hospital[];
  advanceBookings?: AdvanceBooking[];
  onCreateInvoice: (invoice: Invoice, soldItemIds: string[]) => Promise<any> | void;
  onUpdateInvoice?: (invoice: Invoice) => void;
  onDelete?: (invoiceId: string) => void;
  onCancelInvoice?: (invoiceId: string) => void;
  logo: string;
  signature: string | null;
  userRole: UserRole;
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
  prefilledInvoiceData?: Invoice | null;
  setPrefilledInvoiceData?: (invoice: Invoice | null) => void;
  initialInvoiceId?: string | null;
  onClearTargetInvoiceId?: () => void;
}

const numberToWords = (num: number): string => {
    const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const inWords = (n: number): string => {
        if ((n = n.toString() as any).length > 9) return 'overflow';
        const n_array: any[] = ('000000000' + n).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/) || [];
        if (!n_array) return '';
        let str = '';
        str += (n_array[1] != 0) ? (a[Number(n_array[1])] || b[n_array[1][0]] + ' ' + a[n_array[1][1]]) + 'Crore ' : '';
        str += (n_array[2] != 0) ? (a[Number(n_array[2])] || b[n_array[2][0]] + ' ' + a[n_array[2][1]]) + 'Lakh ' : '';
        str += (n_array[3] != 0) ? (a[Number(n_array[3])] || b[n_array[3][0]] + ' ' + a[n_array[3][1]]) + 'Thousand ' : '';
        str += (n_array[4] != 0) ? (a[Number(n_array[4])] || b[n_array[4][0]] + ' ' + a[n_array[4][1]]) + 'Hundred ' : '';
        str += (n_array[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n_array[5])] || b[n_array[5][0]] + ' ' + a[n_array[5][1]]) : '';
        return str;
    };
    return inWords(Math.floor(num)) + 'Rupees Only';
};

export const Billing: React.FC<BillingProps> = ({ 
  inventory, 
  invoices = [], 
  patients, 
  hospitals, 
  advanceBookings = [], 
  onCreateInvoice, 
  onUpdateInvoice, 
  onDelete, 
  onCancelInvoice, 
  logo, 
  signature, 
  userRole, 
  backHandlerRef,
  prefilledInvoiceData,
  setPrefilledInvoiceData,
  initialInvoiceId,
  onClearTargetInvoiceId
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'create' | 'edit'>('list');
  const [step, setStep] = useState<'patient' | 'product' | 'payment' | 'review'>('patient');
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterOnlyDue, setFilterOnlyDue] = useState(false);
  const [showOutstandingModal, setShowOutstandingModal] = useState(false);
  const [outstandingSearch, setOutstandingSearch] = useState('');
  const [outstandingSortBy, setOutstandingSortBy] = useState<'due_desc' | 'date_desc'>('due_desc');
  const autoOpenedRef = useRef<string | null>(null);

  const handleCloseReview = () => {
    setViewMode('list');
    setEditingInvoiceId(null);
    if (onClearTargetInvoiceId) onClearTargetInvoiceId();
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('invoiceId');
      url.searchParams.delete('billId');
      window.history.replaceState(null, '', url.pathname + (url.search ? url.search : ''));
    } catch(e) {}
  };

  useEffect(() => {
    if (!backHandlerRef) return;
    const handler = () => {
      if (showOutstandingModal) {
        setShowOutstandingModal(false);
        return true;
      }
      if (viewMode !== 'list') {
        handleCloseReview();
        return true;
      }
      return false;
    };
    backHandlerRef.current = handler;
    return () => {
      if (backHandlerRef.current === handler) {
        backHandlerRef.current = null;
      }
    };
  }, [viewMode, showOutstandingModal, backHandlerRef]);

  useEffect(() => {
    if (prefilledInvoiceData) {
      setViewMode('create');
      setStep('review');
      
      const pat = prefilledInvoiceData.patientDetails || { 
        id: prefilledInvoiceData.patientId || `P-${Date.now()}`, 
        name: prefilledInvoiceData.patientName, 
        address: '', 
        phone: '', 
        referDoctor: '', 
        audiologist: '' 
      };
      setPatient({
        ...pat,
        state: pat.state || 'West Bengal',
        district: pat.district || 'Kolkata',
        country: pat.country || 'India'
      });
      setPatientSearchTerm(pat.name || '');
      setInvoiceDate(new Date().toISOString().split('T')[0]);
      
      const PI_items = prefilledInvoiceData.items || [];
      const realInventoryItemIds: string[] = [];
      const remainingManualItems: any[] = [];
      const discounts: Record<string, number> = {};
      const overrides: Record<string, number> = {};

      PI_items.forEach(item => {
        const hAidId = item.hearingAidId;
        const isRealInventory = hAidId && 
                               !hAidId.startsWith('PI-') && 
                               !hAidId.startsWith('MAN-') && 
                               inventory.some(i => i.id === hAidId);
                               
        if (isRealInventory) {
          realInventoryItemIds.push(hAidId);
          discounts[hAidId] = item.discount || 0;
          if (item.gstRate !== undefined) {
            overrides[hAidId] = item.gstRate;
          }
        } else {
          remainingManualItems.push({
            ...item,
            hearingAidId: hAidId && hAidId.startsWith('PI-') 
              ? `MAN-${Date.now()}-${Math.random().toString(36).substr(2, 5)}` 
              : hAidId
          });
        }
      });

      setSelectedItemIds(realInventoryItemIds);
      setManualItems(remainingManualItems);
      setItemDiscounts(discounts);
      setGstOverrides(overrides);
      
      setTotalAdjustment(prefilledInvoiceData.discountValue || 0);
      setInvoiceNotes(prefilledInvoiceData.notes || `CONVERTED FROM PROFORMA INVOICE: ${prefilledInvoiceData.id}`);
      setWarranty(prefilledInvoiceData.warranty || '2 Years Standard Warranty');
      setEntryBy(prefilledInvoiceData.entryBy || STAFF_NAMES[0]);
      setSelectedHospitalId(prefilledInvoiceData.hospitalId || '');
      setExistingPayments([]);
      
      if (prefilledInvoiceData.payments && prefilledInvoiceData.payments.length > 0) {
        setInitialPayment(prefilledInvoiceData.payments[0].amount);
        setPaymentMethod(prefilledInvoiceData.payments[0].method);
        setPaymentBank(prefilledInvoiceData.payments[0].bankDetails || '');
      } else {
        setInitialPayment(0);
      }
      
      if (setPrefilledInvoiceData) {
        setPrefilledInvoiceData(null);
      }
    }
  }, [prefilledInvoiceData, setPrefilledInvoiceData, inventory]);
  
  // Post-Save Automation
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [lastSavedInvoice, setLastSavedInvoice] = useState<Invoice | null>(null);

  // Sales Dashboard Filters
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterHospital, setFilterHospital] = useState<string>('all');

  // Print Customization State
  const [printScale, setPrintScale] = useState(100);
  const [printOrientation, setPrintOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [printPaperSize, setPrintPaperSize] = useState<'A4' | 'Letter' | 'Legal'>('A4');

  const [showCollectModal, setShowCollectModal] = useState(false);
  const [collectingInvoice, setCollectingInvoice] = useState<Invoice | null>(null);
  const [newPaymentAmount, setNewPaymentAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<PaymentRecord['method']>('Cash');
  const [payBank, setPayBank] = useState<string>('');
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  
  const [patientSearchTerm, setPatientSearchTerm] = useState('');
  const [productSearchTerm, setProductSearchTerm] = useState(''); 
  const [showPatientResults, setShowPatientResults] = useState(false);
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);
  const [patient, setPatient] = useState<Patient>({ id: '', name: '', address: '', state: 'West Bengal', district: 'Kolkata', country: 'India', phone: '', email: '', referDoctor: '', audiologist: '', gstin: '' });
  const [isBillingPhoneMatched, setIsBillingPhoneMatched] = useState(false);
  
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [manualItems, setManualItems] = useState<InvoiceItem[]>([]);
  const [tempManual, setTempManual] = useState({ brand: '', model: '', hsn: '902190', price: 0, gst: 0, qty: 1 });
  const [gstOverrides, setGstOverrides] = useState<Record<string, number>>({});
  const [itemDiscounts, setItemDiscounts] = useState<Record<string, number>>({});
  const [totalAdjustment, setTotalAdjustment] = useState<number>(0); 
  const [invoiceNotes, setInvoiceNotes] = useState<string>(''); 
  const [warranty, setWarranty] = useState<string>('2 Years Standard Warranty');
  const [entryBy, setEntryBy] = useState<string>(STAFF_NAMES[0]);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');
  const [existingPayments, setExistingPayments] = useState<PaymentRecord[]>([]);
  const [initialPayment, setInitialPayment] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentRecord['method']>('Cash');
  const [paymentBank, setPaymentBank] = useState<string>('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);

  const generateNextId = () => {
    const fy = getFinancialYear();
    const prefix = `BRRPL-HA-${fy}-`;
    const fyInvoices = (invoices || []).filter(inv => inv.id.startsWith(prefix));
    const maxSeq = fyInvoices.length === 0 ? 0 : Math.max(...fyInvoices.map(inv => parseInt(inv.id.split('-').pop() || '0', 10)));
    return `${prefix}${(maxSeq + 1).toString().padStart(3, '0')}`;
  };

  const resetForm = () => { 
    setStep('patient'); 
    setPatient({ id: '', name: '', address: '', state: 'West Bengal', district: 'Kolkata', country: 'India', phone: '', email: '', referDoctor: '', audiologist: '', gstin: '' }); 
    setSelectedItemIds([]); 
    setManualItems([]);
    setGstOverrides({}); 
    setItemDiscounts({}); 
    setTotalAdjustment(0);
    setInvoiceNotes('');
    setInvoiceDate(new Date().toISOString().split('T')[0]);
    setWarranty('2 Years Standard Warranty'); 
    setEntryBy(STAFF_NAMES[0]);
    setSelectedHospitalId('');
    setEditingInvoiceId(null); 
    setPatientSearchTerm(''); 
    setProductSearchTerm(''); 
    setInitialPayment(0); 
    setPaymentMethod('Cash'); 
    setPaymentBank(''); 
    setExistingPayments([]);
    setTempManual({ brand: '', model: '', hsn: '902190', price: 0, gst: 0, qty: 1 });
  };

  const handleStartNew = () => { resetForm(); setViewMode('create'); };
  
  const handleEditInvoice = (inv: Invoice, startStep: 'patient' | 'review' = 'review') => {
    setEditingInvoiceId(inv.id);
    setPatient(inv.patientDetails || { id: inv.patientId, name: inv.patientName, address: '', phone: '', referDoctor: '', audiologist: '' });
    setInvoiceDate(inv.date);
    const inventoryIds = inv.items.filter(i => i.hearingAidId && !i.hearingAidId.startsWith('MAN-')).map(i => i.hearingAidId);
    const manItems = inv.items.filter(i => !i.hearingAidId || i.hearingAidId.startsWith('MAN-'));
    setSelectedItemIds(inventoryIds);
    setManualItems(manItems);
    const discounts: Record<string, number> = {};
    inv.items.forEach(i => { if(i.hearingAidId) discounts[i.hearingAidId] = i.discount || 0; });
    setItemDiscounts(discounts);
    setTotalAdjustment(inv.discountValue || 0);
    setInvoiceNotes(inv.notes || '');
    setWarranty(inv.warranty || '2 Years Standard Warranty');
    setEntryBy(inv.entryBy || STAFF_NAMES[0]);
    setSelectedHospitalId(
      inv.hospitalId || 
      (inv.hospitalName 
        ? (HOSPITAL_OPTIONS.includes(inv.hospitalName) 
            ? inv.hospitalName 
            : hospitals.find(h => h.name.toLowerCase() === inv.hospitalName?.toLowerCase())?.id || '')
        : '')
    );
    setExistingPayments(inv.payments || []);
    setInitialPayment(0);
    setProductSearchTerm('');
    setStep(startStep);
    setViewMode('edit');
  };

  // Deep linking: Automatically open target invoice when loaded or requested
  useEffect(() => {
    const urlInvoiceId = typeof window !== 'undefined' 
      ? (new URLSearchParams(window.location.search).get('invoiceId') || new URLSearchParams(window.location.search).get('billId')) 
      : null;
    const urlMode = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('mode')
      : null;
    const targetId = initialInvoiceId || urlInvoiceId;

    if (urlMode === 'new' && autoOpenedRef.current !== 'new') {
      autoOpenedRef.current = 'new';
      handleStartNew();
      return;
    }

    if (!targetId || autoOpenedRef.current === targetId) return;

    if (invoices && invoices.length > 0) {
      const cleanTarget = decodeURIComponent(targetId).trim().toLowerCase();
      const found = invoices.find(inv => {
        const id = inv.id.trim().toLowerCase();
        return id === cleanTarget || 
               id.replace(/\//g, '-') === cleanTarget.replace(/\//g, '-') ||
               id.replace(/-/g, '/') === cleanTarget.replace(/-/g, '/');
      });
      if (found) {
        autoOpenedRef.current = targetId;
        handleEditInvoice(found, urlMode === 'edit' ? 'patient' : 'review');
      }
    }
  }, [initialInvoiceId, invoices]);

  const handleSelectPatient = (p: Patient) => { 
    setPatient({ ...p, state: p.state || 'West Bengal', district: p.district || 'Kolkata', referDoctor: p.referDoctor || '' }); 
    setPatientSearchTerm(p.name); 
    setShowPatientResults(false); 
    setIsBillingPhoneMatched(true);
  };

  const handleBillingPhoneChange = (inputVal: string) => {
    const updatedPatient = { ...patient, phone: inputVal };
    setPatient(updatedPatient);

    const cleanedInput = inputVal.replace(/\D/g, '');

    if (cleanedInput.length >= 10) {
      const match = patients.find(p => {
        const cleanedExisting = (p.phone || '').replace(/\D/g, '');
        return cleanedExisting === cleanedInput || 
               (cleanedExisting.length >= 10 && cleanedInput.length >= 10 && 
                cleanedExisting.slice(-10) === cleanedInput.slice(-10));
      });

      if (match) {
        setPatient({
          ...match,
          phone: inputVal,
          state: match.state || 'West Bengal',
          district: match.district || 'Kolkata',
          referDoctor: match.referDoctor || ''
        });
        setIsBillingPhoneMatched(true);
        setPatientSearchTerm(match.name);
        return;
      }
    }

    if (isBillingPhoneMatched) {
      setIsBillingPhoneMatched(false);
      setPatient(prev => ({
        ...prev,
        id: ''
      }));
    }
  };

  const handleAddManualItem = () => {
      if (!tempManual.model || tempManual.price <= 0) return;
      const qty = tempManual.qty || 1;
      const taxableValue = tempManual.price * qty;

      const newItem: InvoiceItem = {
          hearingAidId: `MAN-${Date.now()}`,
          brand: tempManual.brand,
          model: tempManual.model,
          serialNumber: 'N/A',
          price: tempManual.price,
          qty: qty,
          hsnCode: tempManual.hsn,
          gstRate: tempManual.gst,
          discount: 0,
          taxableValue: taxableValue,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalAmount: 0
      };
      setManualItems([...manualItems, newItem]);
      setTempManual({ brand: '', model: '', hsn: '902190', price: 0, gst: 0, qty: 1 });
  };

  const handleRemoveManualItem = (id: string) => {
      setManualItems(manualItems.filter(i => i.hearingAidId !== id));
  };

  const isInterState = patient.state && patient.state !== 'West Bengal';
  
  const editingInvoice = editingInvoiceId ? invoices.find(inv => inv.id === editingInvoiceId) : null;
  const selectedInventoryItems = selectedItemIds.map(id => {
      // 1. Try to find in the main inventory
      const foundInInv = (inventory || []).find(i => i.id === id);
      if (foundInInv) return foundInInv;

      // 2. Fallback to editing/prefilled invoice items snapshot
      const sourceInvoiceItems = editingInvoice?.items || prefilledInvoiceData?.items || [];
      const foundInInvoiceItems = sourceInvoiceItems.find(i => i.hearingAidId === id);
      if (foundInInvoiceItems) {
          return {
              id: foundInInvoiceItems.hearingAidId,
              brand: foundInInvoiceItems.brand || 'N/A',
              model: foundInInvoiceItems.model || 'N/A',
              serialNumber: foundInInvoiceItems.serialNumber || 'N/A',
              price: foundInInvoiceItems.price || 0,
              hsnCode: foundInInvoiceItems.hsnCode || '90214090',
              gstRate: foundInInvoiceItems.gstRate || 0,
              location: 'N/A',
              status: 'Sold',
              addedDate: ''
          } as HearingAid;
      }
      return null;
  }).filter((i): i is HearingAid => i !== null);
  
  let runningTaxableTotal: number = 0;
  let runningCGST: number = 0;
  let runningSGST: number = 0;
  let runningIGST: number = 0;
  let totalSubtotal: number = 0;

  const invInvoiceItems: InvoiceItem[] = selectedInventoryItems.map(item => {
      const itemDisc: number = (itemDiscounts[item.id] as number) || 0;
      const itemTaxable: number = Math.max(0, item.price - itemDisc);
      const gstRate: number = gstOverrides[item.id] !== undefined ? (gstOverrides[item.id] as number) : (item.gstRate || 0);
      const totalTax = itemTaxable * (gstRate / 100);
      let cgst = 0, sgst = 0, igst = 0;
      if (isInterState) { igst = totalTax; runningIGST += igst; } else { cgst = totalTax / 2; sgst = totalTax / 2; runningCGST += cgst; runningSGST += sgst; }
      runningTaxableTotal += itemTaxable; 
      totalSubtotal += item.price;
      return { 
          hearingAidId: item.id, brand: item.brand, model: item.model, serialNumber: item.serialNumber, 
          price: item.price, qty: 1, discount: itemDisc, gstRate, taxableValue: itemTaxable, 
          cgstAmount: cgst, sgstAmount: sgst, igstAmount: igst, totalAmount: itemTaxable + totalTax, 
          hsnCode: item.hsnCode || '90214090' 
      };
  });

  const processedManualItems: InvoiceItem[] = manualItems.map(item => {
      const totalTax = item.taxableValue * (item.gstRate / 100);
      let cgst = 0, sgst = 0, igst = 0;
      if (isInterState) { igst = totalTax; runningIGST += igst; } else { cgst = totalTax / 2; sgst = totalTax / 2; runningCGST += cgst; runningSGST += sgst; }
      runningTaxableTotal += item.taxableValue;
      totalSubtotal += item.price * (item.qty || 1);
      return { ...item, cgstAmount: cgst, sgstAmount: sgst, igstAmount: igst, totalAmount: item.taxableValue + totalTax };
  });

  const allInvoiceItems = [...invInvoiceItems, ...processedManualItems];
  
  // Explicit Round Off Logic
  const rawFinalTotal = (runningTaxableTotal + runningCGST + runningSGST + runningIGST) - totalAdjustment;
  const finalTotal: number = Math.round(Math.max(0, rawFinalTotal));
  const roundOffAmount = finalTotal - rawFinalTotal;

  const totalItemDiscounts: number = (Object.values(itemDiscounts) as number[]).reduce((a: number, b: number) => a + b, 0);

  const gstSummary = React.useMemo(() => {
    const summary: Record<number, { taxable: number, cgst: number, sgst: number, igst: number }> = {};
    allInvoiceItems.forEach(item => {
      const rate = item.gstRate;
      if (!summary[rate]) summary[rate] = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      summary[rate].taxable += item.taxableValue;
      summary[rate].cgst += item.cgstAmount;
      summary[rate].sgst += item.sgstAmount;
      summary[rate].igst += item.igstAmount;
    });
    return summary;
  }, [allInvoiceItems]);

  const handleSaveInvoice = async () => {
    if (isSavingInvoice) return;
    setIsSavingInvoice(true);
    try {
      const finalId = editingInvoiceId || generateNextId();
      const currentPayments = [...existingPayments];
      if (initialPayment > 0) {
        currentPayments.push({
          id: `PAY-${Date.now()}`, date: new Date().toISOString().split('T')[0],
          amount: initialPayment, method: paymentMethod, bankDetails: paymentBank || ""
        });
      }
      const totalPaid = currentPayments.reduce((sum: number, p: PaymentRecord) => sum + p.amount, 0);
      const balanceDue = Math.max(0, finalTotal - totalPaid);
      
      const selectedHospital = hospitals.find(h => h.id === selectedHospitalId);
      const isPredefinedHospital = HOSPITAL_OPTIONS.includes(selectedHospitalId);

      const invData: Invoice = { 
        id: finalId, patientId: patient.id || `P-${Date.now()}`, patientName: patient.name, items: allInvoiceItems, 
        subtotal: totalSubtotal, discountType: 'flat', discountValue: totalAdjustment, totalDiscount: totalItemDiscounts + totalAdjustment, 
        placeOfSupply: isInterState ? 'Inter-State' : 'Intra-State', totalTaxableValue: runningTaxableTotal, totalCGST: runningCGST, totalSGST: runningSGST, totalIGST: runningIGST, totalTax: runningCGST + runningSGST + runningIGST, 
        finalTotal: finalTotal, date: invoiceDate, warranty, entryBy: entryBy, 
        hospitalId: selectedHospitalId || undefined,
        hospitalName: isPredefinedHospital ? selectedHospitalId : (selectedHospital?.name || undefined),
        patientDetails: patient, notes: invoiceNotes,
        payments: currentPayments, balanceDue: balanceDue, paymentStatus: balanceDue <= 1 ? 'Paid' : (totalPaid > 0 ? 'Partial' : 'Unpaid') 
      };
      
      const savedResult = await onCreateInvoice(invData, selectedItemIds); 
      const finalInvoiceRecord = (savedResult as Invoice) || invData;

      // Automation Trigger
      setLastSavedInvoice(finalInvoiceRecord);
      setShowSuccessModal(true);
      setViewMode('list');
    } catch (saveErr) {
      console.error("Save invoice error:", saveErr);
      alert("Failed to save invoice. Please try again.");
    } finally {
      setIsSavingInvoice(false);
    }
  };

  const handleSendWhatsAppThankYou = () => {
    if (!lastSavedInvoice) return;
    const patientName = lastSavedInvoice.patientName;
    const invId = lastSavedInvoice.id;
    const amount = Math.round(lastSavedInvoice.finalTotal).toLocaleString();
    const phone = lastSavedInvoice.patientDetails?.phone.replace(/\D/g, '') || '';
    
    // Bengali Custom Message
    const message = `Namaste ${patientName} ji,\n\nBengal Rehabilitation & Research Pvt. Ltd. (BRG) theke apnake dhonyobad.\n\nApnar invoice generate hoyeche:\n# Invoice: ${invId}\n# Total: ₹${amount}\n\nApnar shustho jiboner kamona kori. Shighroi clinic-e dekha hobe!\n\nWebsite: www.bengalrehabilitationgroup.com`;
    
    const whatsappUrl = `https://wa.me/91${phone}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
    setShowSuccessModal(false);
  };

  const handleApplyAdvance = (adv: AdvanceBooking) => {
      const newPayment: PaymentRecord = {
          id: `PAY-ADV-${Date.now()}`, date: new Date().toISOString().split('T')[0],
          amount: adv.amount, method: 'Advance', note: `Ref: ${adv.id}`, bankDetails: 'N/A'
      };
      setExistingPayments([...existingPayments, newPayment]);
  };

  const handleConfirmCollection = () => {
      if (!collectingInvoice || !onUpdateInvoice || newPaymentAmount <= 0) return;
      const newPayment: PaymentRecord = { id: `PAY-${Date.now()}`, date: payDate, amount: newPaymentAmount, method: payMethod, bankDetails: payBank || "" };
      const updatedPayments = [...(collectingInvoice.payments || []), newPayment];
      const totalPaid = updatedPayments.reduce((sum, p: PaymentRecord) => sum + p.amount, 0);
      const balanceDue = Math.max(0, Math.round(collectingInvoice.finalTotal) - totalPaid);
      const updatedInvoice: Invoice = { ...collectingInvoice, payments: updatedPayments, balanceDue: balanceDue, paymentStatus: balanceDue <= 1 ? 'Paid' : 'Partial' };
      onUpdateInvoice(updatedInvoice);
      setShowCollectModal(false);
      setCollectingInvoice(null);
      setNewPaymentAmount(0);
  };

  const openCollectModal = (inv: Invoice) => {
      setCollectingInvoice(inv);
      setNewPaymentAmount(inv.balanceDue);
      setShowCollectModal(true);
  };

  // Helper to extract hospital display name
  const getInvoiceHospitalName = (inv: Invoice): string => {
    if (inv.hospitalName) return inv.hospitalName;
    if (inv.hospitalId) {
      if (HOSPITAL_OPTIONS.includes(inv.hospitalId)) return inv.hospitalId;
      const found = hospitals.find(h => h.id === inv.hospitalId);
      if (found) return found.name;
      return inv.hospitalId;
    }
    return '';
  };

  // Comprehensive unique list of hospitals for filter dropdown
  const availableHospitals = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();

    const addIfNew = (name?: string) => {
      if (!name) return;
      const trimmed = name.trim();
      if (!trimmed || trimmed === 'Others' || seen.has(trimmed.toLowerCase())) return;
      seen.add(trimmed.toLowerCase());
      list.push(trimmed);
    };

    // Predefined options
    HOSPITAL_OPTIONS.forEach(opt => addIfNew(opt));
    // Database hospitals
    (hospitals || []).forEach(h => addIfNew(h.name));
    // Invoices recorded hospitals
    (invoices || []).forEach(inv => {
      addIfNew(getInvoiceHospitalName(inv));
    });

    return list.sort((a, b) => a.localeCompare(b));
  }, [hospitals, invoices]);

  // Filter logic and statistics calculation
  const baseFilteredInvoices = useMemo(() => {
    return (invoices || []).filter(inv => {
      const hospName = getInvoiceHospitalName(inv);
      const matchesSearch = inv.id.toLowerCase().includes(searchTerm.toLowerCase()) || 
                           inv.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           hospName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           inv.items.some(it => (it.serialNumber || '').toLowerCase().includes(searchTerm.toLowerCase())) ||
                           inv.items.some(it => (it.model || '').toLowerCase().includes(searchTerm.toLowerCase())) ||
                           inv.items.some(it => (it.brand || '').toLowerCase().includes(searchTerm.toLowerCase()));
      
      const matchesStart = !filterStartDate || inv.date >= filterStartDate;
      const matchesEnd = !filterEndDate || inv.date <= filterEndDate;

      let matchesHospital = true;
      if (filterHospital === 'direct') {
        matchesHospital = !hospName;
      } else if (filterHospital !== 'all') {
        matchesHospital = hospName.toLowerCase() === filterHospital.toLowerCase() || 
                          inv.hospitalId === filterHospital;
      }
      
      return matchesSearch && matchesStart && matchesEnd && matchesHospital;
    }).sort((a, b) => {
        // Primary sort: Date descending
        const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
        if (dateDiff !== 0) return dateDiff;
        // Secondary sort: ID descending (to handle multiple invoices on same day)
        return b.id.localeCompare(a.id, undefined, { numeric: true, sensitivity: 'base' });
    });
  }, [invoices, searchTerm, filterStartDate, filterEndDate, filterHospital, hospitals]);

  const filteredInvoices = useMemo(() => {
    if (!filterOnlyDue) return baseFilteredInvoices;
    return baseFilteredInvoices.filter(inv => inv.status !== 'Cancelled' && (inv.balanceDue || 0) > 0);
  }, [baseFilteredInvoices, filterOnlyDue]);

  const outstandingInvoicesAll = useMemo(() => {
    return baseFilteredInvoices.filter(inv => inv.status !== 'Cancelled' && (inv.balanceDue || 0) > 0);
  }, [baseFilteredInvoices]);

  const outstandingInvoicesModalList = useMemo(() => {
    const q = outstandingSearch.trim().toLowerCase();
    const list = outstandingInvoicesAll.filter(inv => {
      if (!q) return true;
      const hospName = getInvoiceHospitalName(inv);
      return (
        inv.id.toLowerCase().includes(q) ||
        inv.patientName.toLowerCase().includes(q) ||
        (inv.patientDetails?.phone || '').toLowerCase().includes(q) ||
        hospName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (outstandingSortBy === 'due_desc') {
        const diff = (b.balanceDue || 0) - (a.balanceDue || 0);
        if (diff !== 0) return diff;
      }
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return b.id.localeCompare(a.id, undefined, { numeric: true, sensitivity: 'base' });
    });
  }, [outstandingInvoicesAll, outstandingSearch, outstandingSortBy, hospitals]);

  const billingStats = useMemo(() => {
    let totalSales = 0;
    let totalOutstanding = 0;
    let totalReceived = 0;
    let activeInvoicesCount = 0;
    let totalUnits = 0;
    let dueInvoicesCount = 0;

    baseFilteredInvoices.forEach(inv => {
      if (inv.status === 'Cancelled') return;
      activeInvoicesCount += 1;
      totalSales += inv.finalTotal;
      const due = inv.balanceDue || 0;
      totalOutstanding += due;
      if (due > 0) dueInvoicesCount += 1;
      const collectedForInv = inv.payments.reduce((sum, p) => sum + p.amount, 0);
      totalReceived += collectedForInv;
      totalUnits += inv.items.reduce((s, it) => s + (it.qty || 1), 0);
    });

    return { totalSales, totalOutstanding, totalReceived, activeInvoicesCount, totalUnits, dueInvoicesCount };
  }, [baseFilteredInvoices]);

  // Table Scroll & View State
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const [scrollPosition, setScrollPosition] = useState<{ left: boolean; right: boolean }>({ left: false, right: true });
  const [tableHeightMode, setTableHeightMode] = useState<'fit' | 'expand'>('fit');
  const isSyncingScroll = useRef(false);

  const updateScrollState = (el: HTMLElement) => {
    const maxScroll = el.scrollWidth - el.clientWidth;
    setScrollPosition({
      left: el.scrollLeft > 10,
      right: el.scrollLeft < maxScroll - 10
    });
  };

  const handleTableScroll = () => {
    if (!tableContainerRef.current) return;
    updateScrollState(tableContainerRef.current);
    if (!isSyncingScroll.current && topScrollRef.current) {
      isSyncingScroll.current = true;
      topScrollRef.current.scrollLeft = tableContainerRef.current.scrollLeft;
      requestAnimationFrame(() => {
        isSyncingScroll.current = false;
      });
    }
  };

  const handleTopScroll = () => {
    if (!topScrollRef.current) return;
    if (!isSyncingScroll.current && tableContainerRef.current) {
      isSyncingScroll.current = true;
      tableContainerRef.current.scrollLeft = topScrollRef.current.scrollLeft;
      updateScrollState(tableContainerRef.current);
      requestAnimationFrame(() => {
        isSyncingScroll.current = false;
      });
    }
  };

  const scrollTable = (direction: 'left' | 'right', amount = 350) => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollBy({
        left: direction === 'left' ? -amount : amount,
        behavior: 'smooth'
      });
    }
  };

  const scrollToStart = () => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  };

  const scrollToEnd = () => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollTo({ left: tableContainerRef.current.scrollWidth, behavior: 'smooth' });
    }
  };

  const scrollToPageTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToPageBottom = () => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  };

  useEffect(() => {
    if (tableContainerRef.current) {
      updateScrollState(tableContainerRef.current);
    }
  }, [filteredInvoices, tableHeightMode]);

  const exportToCSV = () => {
    const escapeCSV = (val: any) => {
      if (val === undefined || val === null) return '""';
      const str = String(val);
      // Escape double quotes by doubling them, then wrap the entire value in double quotes
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Invoice No', 
      'Date', 
      'Patient Name', 
      'Phone', 
      'Email',
      'DOB',
      'Doctor Name (Referrer)', 
      'Audiologist Name', 
      'Hospital Name', 
      'Address', 
      'District', 
      'State', 
      'Country',
      'Patient GSTIN', 
      'Place of Supply', 
      'Entry By (Staff)', 
      'Warranty', 
      'Items Detail', 
      'Serials', 
      'Total Items Count', 
      'Total Discount', 
      'Taxable Value', 
      'CGST', 
      'SGST', 
      'IGST', 
      'Total Tax', 
      'Total Amount', 
      'Amount Paid', 
      'Balance Due', 
      'Payment Status', 
      'Invoice Status', 
      'Notes'
    ];

    const rows = filteredInvoices.map(inv => {
      const itemsDetail = inv.items.map(it => 
        `${it.brand} ${it.model} [Qty: ${it.qty || 1}, HSN: ${it.hsnCode || 'N/A'}, Price: ${it.price}, Disc: ${it.discount}, GST: ${it.gstRate}%, Taxable: ${it.taxableValue.toFixed(2)}]`
      ).join('; ');

      const serials = inv.items.map(it => it.serialNumber || 'N/A').join('; ');

      return [
        escapeCSV(inv.id),
        escapeCSV(inv.date),
        escapeCSV(inv.patientName),
        escapeCSV(inv.patientDetails?.phone || 'N/A'),
        escapeCSV(inv.patientDetails?.email || 'N/A'),
        escapeCSV(inv.patientDetails?.dob || 'N/A'),
        escapeCSV(inv.patientDetails?.referDoctor || 'N/A'),
        escapeCSV(inv.patientDetails?.audiologist || 'N/A'),
        escapeCSV(getInvoiceHospitalName(inv) || 'Direct / Self'),
        escapeCSV(inv.patientDetails?.address || 'N/A'),
        escapeCSV(inv.patientDetails?.district || 'N/A'),
        escapeCSV(inv.patientDetails?.state || 'N/A'),
        escapeCSV(inv.patientDetails?.country || 'N/A'),
        escapeCSV(inv.patientDetails?.gstin || 'N/A'),
        escapeCSV(inv.placeOfSupply),
        escapeCSV(inv.entryBy || 'N/A'),
        escapeCSV(inv.warranty || 'N/A'),
        escapeCSV(itemsDetail),
        escapeCSV(serials),
        escapeCSV(inv.items.length),
        escapeCSV(inv.totalDiscount.toFixed(2)),
        escapeCSV(inv.totalTaxableValue.toFixed(2)),
        escapeCSV(inv.totalCGST.toFixed(2)),
        escapeCSV(inv.totalSGST.toFixed(2)),
        escapeCSV(inv.totalIGST.toFixed(2)),
        escapeCSV(inv.totalTax.toFixed(2)),
        escapeCSV(inv.finalTotal.toFixed(2)),
        escapeCSV((inv.finalTotal - inv.balanceDue).toFixed(2)),
        escapeCSV(inv.balanceDue.toFixed(2)),
        escapeCSV(inv.paymentStatus),
        escapeCSV(inv.status || 'Active'),
        escapeCSV(inv.notes || 'N/A')
      ];
    });
    
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    const hospSuffix = filterHospital !== 'all' ? `_${filterHospital.replace(/[^a-zA-Z0-9]/g, '_')}` : '';
    link.setAttribute("download", `sales_report${hospSuffix}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportOutstandingCSV = () => {
    if (outstandingInvoicesModalList.length === 0) return;
    const escapeCSV = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };
    const headers = ['Invoice No', 'Date', 'Patient Name', 'Phone', 'Hospital / Center', 'Grand Total', 'Paid Amount', 'Balance Due', 'Status'];
    const rows = outstandingInvoicesModalList.map(inv => {
      const paid = Math.max(0, inv.finalTotal - (inv.balanceDue || 0));
      return [
        escapeCSV(inv.id),
        escapeCSV(inv.date),
        escapeCSV(inv.patientName),
        escapeCSV(inv.patientDetails?.phone || 'N/A'),
        escapeCSV(getInvoiceHospitalName(inv) || 'Direct / Self'),
        inv.finalTotal.toFixed(2),
        paid.toFixed(2),
        (inv.balanceDue || 0).toFixed(2),
        escapeCSV(inv.paymentStatus)
      ];
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `outstanding_due_invoices_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (viewMode === 'list') {
      return (
          <div className="space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2"><FileText className="text-[#3159a6]" /> Billing & Sales</h2>
                  <div className="flex gap-2 w-full sm:w-auto">
                    <button onClick={exportToCSV} className="bg-green-600 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-green-700 transition whitespace-nowrap"><Download size={16} /> Sales Report</button>
                    <a 
                      href="?view=billing&mode=new"
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                          e.preventDefault();
                          handleStartNew();
                          try {
                            window.history.pushState(null, '', `?view=billing&mode=new`);
                          } catch(err) {}
                        }
                      }}
                      className="bg-[#3159a6] text-white px-5 py-2.5 rounded-xl flex items-center gap-2 font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-slate-800 transition whitespace-nowrap cursor-pointer"
                      title="Create New Invoice (Right click to open in new tab)"
                    >
                      <Plus size={16} /> New Invoice
                    </a>
                  </div>
              </div>

              {/* Statistics Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white p-5 rounded-[2rem] shadow-sm border border-blue-50 flex items-center gap-4 transition hover:shadow-xl group">
                  <div className="p-3.5 bg-blue-50 rounded-2xl text-[#3159a6] group-hover:scale-110 transition-transform"><TrendingUp size={26}/></div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest truncate">
                      Total Sales {filterHospital !== 'all' ? `(${filterHospital})` : '(Period)'}
                    </p>
                    <p className="text-2xl font-black text-gray-800 tracking-tighter">₹{billingStats.totalSales.toLocaleString('en-IN')}</p>
                    {(filterStartDate || filterEndDate) && (
                      <p className="text-[9px] font-bold text-gray-400 mt-0.5 truncate">
                        {filterStartDate || 'Start'} &rarr; {filterEndDate || 'Now'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="bg-white p-5 rounded-[2rem] shadow-sm border border-green-50 flex items-center gap-4 transition hover:shadow-xl group">
                  <div className="p-3.5 bg-green-50 rounded-2xl text-green-600 group-hover:scale-110 transition-transform"><CreditCard size={26}/></div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Total Collected</p>
                    <p className="text-2xl font-black text-gray-800 tracking-tighter">₹{billingStats.totalReceived.toLocaleString('en-IN')}</p>
                    <p className="text-[9px] font-bold text-emerald-600 mt-0.5">
                      {billingStats.totalSales > 0 ? `${Math.round((billingStats.totalReceived / billingStats.totalSales) * 100)}% Collected` : '0% Collected'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOutstandingSearch('');
                    setShowOutstandingModal(true);
                  }}
                  className="bg-white p-5 rounded-[2rem] shadow-sm border border-red-100 hover:border-red-300 flex items-center gap-4 transition hover:shadow-xl hover:ring-2 hover:ring-red-100 group text-left cursor-pointer w-full"
                  title="Click to view all invoices with pending dues"
                >
                  <div className="p-3.5 bg-red-50 rounded-2xl text-red-500 group-hover:scale-110 transition-transform shrink-0"><AlertCircle size={26}/></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest truncate">Net Outstanding</p>
                      <ChevronRight size={14} className="text-red-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                    </div>
                    <p className="text-2xl font-black text-red-600 tracking-tighter">₹{billingStats.totalOutstanding.toLocaleString('en-IN')}</p>
                    <p className="text-[9px] font-bold text-rose-500 mt-0.5 flex items-center gap-1">
                      {billingStats.dueInvoicesCount > 0 ? (
                        <>
                          <span>{billingStats.dueInvoicesCount} Due Invoice{billingStats.dueInvoicesCount > 1 ? 's' : ''}</span>
                          <span className="text-rose-400 underline">• View List</span>
                        </>
                      ) : 'Nil Balance'}
                    </p>
                  </div>
                </button>
                <div className="bg-white p-5 rounded-[2rem] shadow-sm border border-indigo-50 flex items-center gap-4 transition hover:shadow-xl group">
                  <div className="p-3.5 bg-indigo-50 rounded-2xl text-indigo-600 group-hover:scale-110 transition-transform"><FileText size={26}/></div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Invoices & Units</p>
                    <p className="text-2xl font-black text-gray-800 tracking-tighter">{billingStats.activeInvoicesCount} Invoices</p>
                    <p className="text-[9px] font-bold text-indigo-600 mt-0.5">
                      {billingStats.totalUnits} Device Units
                    </p>
                  </div>
                </div>
              </div>

              {/* Filters Area */}
              <div className="bg-white p-5 rounded-[2rem] shadow-sm border border-gray-100 flex flex-col lg:flex-row items-stretch lg:items-center gap-4">
                {/* Search Bar */}
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18}/>
                    <input 
                      className="pl-12 pr-4 py-3 bg-gray-50 border-2 border-gray-50 rounded-2xl text-sm w-full outline-none focus:bg-white focus:border-[#3159a6] transition font-bold" 
                      placeholder="Find by ID, Patient, Hospital, or Serial..." 
                      value={searchTerm} 
                      onChange={e => setSearchTerm(e.target.value)} 
                    />
                    {searchTerm && (
                      <button onClick={() => setSearchTerm('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                        <X size={16} />
                      </button>
                    )}
                </div>

                {/* Hospital Filter Dropdown */}
                <div className="flex items-center gap-2 bg-gray-50 p-2 px-3.5 rounded-2xl border-2 border-gray-50 min-w-[240px]">
                    <Building2 size={18} className="text-[#3159a6] shrink-0" />
                    <div className="flex-1">
                      <select
                        value={filterHospital}
                        onChange={e => setFilterHospital(e.target.value)}
                        className="bg-transparent text-xs font-black uppercase text-gray-800 outline-none w-full cursor-pointer focus:text-[#3159a6]"
                      >
                        <option value="all">All Hospitals & Centers</option>
                        <option value="direct">Direct / Self (No Hospital)</option>
                        <optgroup label="Hospitals / Branches">
                          {availableHospitals.map(hName => (
                            <option key={hName} value={hName}>{hName}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                    {filterHospital !== 'all' && (
                      <button 
                        onClick={() => setFilterHospital('all')} 
                        className="text-red-400 hover:text-red-600 ml-1 p-0.5 rounded-md hover:bg-red-50 transition"
                        title="Clear Hospital Filter"
                      >
                        <X size={15}/>
                      </button>
                    )}
                </div>

                {/* Date Filter */}
                <div className="flex items-center gap-3 bg-gray-50 p-2 px-4 rounded-2xl border-2 border-gray-50">
                    <div className="flex items-center gap-1.5">
                        <Calendar size={18} className="text-[#3159a6]" />
                        <span className="text-[9px] font-black uppercase text-gray-400 tracking-widest whitespace-nowrap">Date:</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <input 
                          type="date" 
                          value={filterStartDate} 
                          onChange={e => setFilterStartDate(e.target.value)} 
                          className="bg-transparent text-xs font-black outline-none focus:text-[#3159a6] uppercase" 
                        />
                        <span className="text-gray-300 font-black">/</span>
                        <input 
                          type="date" 
                          value={filterEndDate} 
                          onChange={e => setFilterEndDate(e.target.value)} 
                          className="bg-transparent text-xs font-black outline-none focus:text-[#3159a6] uppercase" 
                        />
                        {(filterStartDate || filterEndDate) && (
                            <button 
                              onClick={() => { setFilterStartDate(''); setFilterEndDate(''); }} 
                              className="text-red-400 hover:text-red-600 ml-1 p-0.5 rounded-md hover:bg-red-50 transition"
                              title="Clear Date Filter"
                            >
                              <X size={15}/>
                            </button>
                        )}
                    </div>
                </div>

                {/* Reset all filters button if active */}
                {(searchTerm || filterStartDate || filterEndDate || filterHospital !== 'all' || filterOnlyDue) && (
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setFilterStartDate('');
                      setFilterEndDate('');
                      setFilterHospital('all');
                      setFilterOnlyDue(false);
                    }}
                    className="px-4 py-2.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-2xl text-[10px] font-black uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5"
                    title="Reset All Filters"
                  >
                    <X size={14} /> Reset
                  </button>
                )}
              </div>

              <div className="bg-white rounded-[2rem] shadow-sm overflow-hidden border border-gray-100 flex flex-col">
                {/* Table Header Control Bar: Scroll Buttons & View Toggle */}
                <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-50 via-blue-50/40 to-slate-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider bg-[#3159a6] text-white shadow-xs">
                      <FileText size={14} />
                      {filteredInvoices.length} Invoices
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilterOnlyDue(prev => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition cursor-pointer ${
                        filterOnlyDue
                          ? 'bg-red-600 text-white border-red-600 shadow-sm'
                          : 'bg-white text-red-600 border-red-200 hover:bg-red-50'
                      }`}
                      title="Toggle showing only invoices with pending dues"
                    >
                      <AlertCircle size={13} />
                      {filterOnlyDue ? `Due Only (${billingStats.dueInvoicesCount}) ×` : `Due Only (${billingStats.dueInvoicesCount})`}
                    </button>
                    {filterHospital !== 'all' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider bg-blue-100/70 text-[#3159a6]">
                        <Building2 size={12} /> {filterHospital === 'direct' ? 'Direct / Self' : filterHospital}
                      </span>
                    )}
                    <button
                      onClick={() => setTableHeightMode(m => m === 'fit' ? 'expand' : 'fit')}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-gray-600 hover:text-gray-900 bg-white border border-gray-200 hover:border-gray-300 transition shadow-xs"
                      title={tableHeightMode === 'fit' ? 'Show all rows on one long page' : 'Fit table to screen with sticky header & on-screen scrollbar'}
                    >
                      {tableHeightMode === 'fit' ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
                      <span>{tableHeightMode === 'fit' ? 'Expand All Rows' : 'Screen Fit View'}</span>
                    </button>
                  </div>

                  {/* Horizontal Scroll Windows-Style Buttons */}
                  <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-2 hidden md:inline">
                      Horizontal Scroll:
                    </span>
                    <button
                      onClick={scrollToStart}
                      className="p-1.5 px-2 rounded-xl text-gray-600 hover:text-[#3159a6] hover:bg-blue-50 transition text-[11px] font-black flex items-center gap-1"
                      title="Jump to first columns (Invoice No & Patient)"
                    >
                      <ChevronsLeft size={16} />
                      <span className="hidden sm:inline">Start</span>
                    </button>
                    <button
                      onClick={() => scrollTable('left')}
                      className="p-1.5 px-2.5 rounded-xl bg-gray-50 hover:bg-[#3159a6] text-gray-700 hover:text-white transition text-xs font-black flex items-center gap-1 shadow-xs border border-gray-200 hover:border-[#3159a6]"
                      title="Scroll table left"
                    >
                      <ChevronLeft size={16} />
                      <span>Left</span>
                    </button>
                    <button
                      onClick={() => scrollTable('right')}
                      className="p-1.5 px-2.5 rounded-xl bg-[#3159a6] text-white hover:bg-slate-800 transition text-xs font-black flex items-center gap-1 shadow-xs"
                      title="Scroll table right to see Grand Total, Status & Actions"
                    >
                      <span>Right</span>
                      <ChevronRight size={16} />
                    </button>
                    <button
                      onClick={scrollToEnd}
                      className="p-1.5 px-2 rounded-xl text-gray-600 hover:text-[#3159a6] hover:bg-blue-50 transition text-[11px] font-black flex items-center gap-1"
                      title="Jump to end columns (Grand Total, Balance & Actions)"
                    >
                      <span className="hidden sm:inline">Actions</span>
                      <ChevronsRight size={16} />
                    </button>
                  </div>
                </div>

                {/* Synchronized Top Horizontal Scrollbar */}
                <div
                  ref={topScrollRef}
                  onScroll={handleTopScroll}
                  className="overflow-x-auto overflow-y-hidden custom-scrollbar bg-slate-100 border-b border-slate-200 h-3"
                  title="Drag or click to scroll table horizontally"
                >
                  <div style={{ width: 1350, height: 1 }} />
                </div>

                {/* Scrollable Table Viewport */}
                <div
                  ref={tableContainerRef}
                  onScroll={handleTableScroll}
                  className={`overflow-x-auto custom-scrollbar relative ${
                    tableHeightMode === 'fit' ? 'max-h-[calc(100vh-270px)] min-h-[380px] overflow-y-auto' : ''
                  }`}
                >
                    <table className="w-full text-left border-collapse min-w-[1250px]">
                        <thead className="sticky top-0 z-20 bg-[#3159a6] text-white font-black text-[10px] uppercase tracking-[0.2em] shadow-md">
                            <tr>
                                <th className="p-5 sticky top-0 bg-[#3159a6] z-20">Invoice No</th>
                                <th className="p-5 sticky top-0 bg-[#3159a6] z-20">Date</th>
                                <th className="p-5 sticky top-0 bg-[#3159a6] z-20">Patient</th>
                                <th className="p-5 sticky top-0 bg-[#3159a6] z-20">Hospital / Branch</th>
                                <th className="p-5 sticky top-0 bg-[#3159a6] z-20">Device Units</th>
                                <th className="p-5 text-right sticky top-0 bg-[#3159a6] z-20">Grand Total</th>
                                <th className="p-5 text-right sticky top-0 bg-[#3159a6] z-20">Outstanding</th>
                                <th className="p-5 text-center sticky top-0 bg-[#3159a6] z-20">Status</th>
                                <th className="p-5 text-center sticky top-0 bg-[#3159a6] z-20">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y text-sm">
                            {filteredInvoices.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="p-16 text-center text-gray-400 space-y-2">
                                        <FileText className="mx-auto text-gray-300" size={40} />
                                        <p className="font-bold text-gray-500">কোনো ইনভয়েস পাওয়া যায়নি (No Invoices Found)</p>
                                        {(searchTerm || filterStartDate || filterEndDate || filterHospital !== 'all') && (
                                            <div className="pt-2">
                                                <button
                                                    onClick={() => {
                                                        setSearchTerm('');
                                                        setFilterStartDate('');
                                                        setFilterEndDate('');
                                                        setFilterHospital('all');
                                                    }}
                                                    className="text-xs font-black text-[#3159a6] hover:underline"
                                                >
                                                    সব ফিল্টার রিসেট করুন (Reset All Filters)
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                filteredInvoices.map(inv => {
                                    const hospName = getInvoiceHospitalName(inv);
                                    return (
                                        <tr key={inv.id} className="hover:bg-blue-50/30 transition">
                                            <td className="p-5 font-black text-[#3159a6]">
                                                <a 
                                                    href={`?view=billing&invoiceId=${encodeURIComponent(inv.id)}`}
                                                    onClick={(e) => {
                                                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                                                            e.preventDefault();
                                                            handleEditInvoice(inv, 'review');
                                                            try {
                                                              window.history.pushState(null, '', `?view=billing&invoiceId=${encodeURIComponent(inv.id)}`);
                                                            } catch(err) {}
                                                        }
                                                    }}
                                                    className="hover:underline cursor-pointer inline-block"
                                                    title="View Bill Details (Right click to open in new tab)"
                                                >
                                                    {inv.id}
                                                </a>
                                                {inv.entryBy && (
                                                    <div className="text-[9px] font-black text-slate-400 mt-1 uppercase tracking-wider">
                                                        By: {inv.entryBy}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="p-5 text-gray-500 font-bold whitespace-nowrap">{new Date(inv.date).toLocaleDateString('en-IN')}</td>
                                            <td className="p-5 font-black text-gray-800 uppercase tracking-tighter">
                                                <div>{inv.patientName}</div>
                                                {inv.patientDetails?.phone && (
                                                    <div className="text-[10px] text-gray-400 font-mono font-normal tracking-normal">{inv.patientDetails.phone}</div>
                                                )}
                                            </td>
                                            <td className="p-5 whitespace-nowrap">
                                                {hospName ? (
                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black uppercase tracking-tight bg-blue-50 text-[#3159a6] border border-blue-100 shadow-xs">
                                                        <Building2 size={13} className="shrink-0 text-[#3159a6]" />
                                                        <span className="truncate max-w-[140px]">{hospName}</span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 border border-slate-200">
                                                        Direct / Self
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-5">
                                                {/* Sorted items display for sequence consistency */}
                                                {[...inv.items]
                                                  .sort((a, b) => a.serialNumber.localeCompare(b.serialNumber, undefined, { numeric: true }))
                                                  .map((it, idx) => (
                                                    <div key={idx} className="mb-1 last:mb-0">
                                                        <p className="text-[10px] font-black text-slate-700 uppercase leading-none">{it.brand ? `${it.brand} ` : ''}{it.model} {it.qty && it.qty > 1 ? `(x${it.qty})` : ''}</p>
                                                        <p className="text-[9px] font-bold text-teal-600 font-mono tracking-widest mt-0.5">S/N: {it.serialNumber}</p>
                                                    </div>
                                                ))}
                                            </td>
                                            <td className="p-5 text-right font-black">₹{inv.finalTotal.toLocaleString('en-IN')}</td>
                                            <td className="p-5 text-right font-black text-red-600">₹{(inv.balanceDue || 0).toLocaleString('en-IN')}</td>
                                            <td className="p-5 text-center">
                                                <div className="flex flex-col items-center">
                                                    <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border-2 ${
                                                        inv.status === 'Cancelled' ? 'bg-black text-white border-black' :
                                                        inv.paymentStatus === 'Paid' ? 'bg-green-50 text-green-700 border-green-100' : 
                                                        inv.paymentStatus === 'Partial' ? 'bg-orange-50 text-orange-800 border-orange-100' : 
                                                        'bg-red-50 text-red-700 border-red-100'}`}>
                                                        {inv.status === 'Cancelled' ? 'Cancelled' : inv.paymentStatus}
                                                    </span>
                                                    {inv.status === 'Cancelled' && <p className="text-[8px] font-bold text-gray-400 mt-1 uppercase italic">Void Record</p>}
                                                </div>
                                            </td>
                                            <td className="p-5 text-center">
                                                <div className="flex justify-center items-center gap-1">
                                                    <a 
                                                        href={`?view=billing&invoiceId=${encodeURIComponent(inv.id)}`}
                                                        onClick={(e) => {
                                                            if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                                                                e.preventDefault();
                                                                handleEditInvoice(inv, 'review');
                                                                try {
                                                                  window.history.pushState(null, '', `?view=billing&invoiceId=${encodeURIComponent(inv.id)}`);
                                                                } catch(err) {}
                                                            }
                                                        }}
                                                        className="p-1.5 text-[#3159a6] hover:bg-blue-50 rounded-lg transition inline-flex items-center justify-center cursor-pointer" 
                                                        title="View Details (Right click to open in new tab)"
                                                    >
                                                        <Eye size={18}/>
                                                    </a>
                                                    <a 
                                                        href={`?view=billing&invoiceId=${encodeURIComponent(inv.id)}&mode=edit`}
                                                        onClick={(e) => {
                                                            if (inv.status === 'Cancelled') {
                                                                e.preventDefault();
                                                                return;
                                                            }
                                                            if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                                                                e.preventDefault();
                                                                handleEditInvoice(inv, 'patient');
                                                                try {
                                                                  window.history.pushState(null, '', `?view=billing&invoiceId=${encodeURIComponent(inv.id)}&mode=edit`);
                                                                } catch(err) {}
                                                            }
                                                        }}
                                                        className={`p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition inline-flex items-center justify-center cursor-pointer ${inv.status === 'Cancelled' ? 'opacity-20 pointer-events-none' : ''}`}
                                                        title="Edit Invoice (Right click to open in new tab)"
                                                    >
                                                        <Edit size={18} />
                                                    </a>
                                                    <button onClick={() => openCollectModal(inv)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Add Payment" disabled={inv.balanceDue <= 0.5 || inv.status === 'Cancelled'}><Wallet size={18} className={(inv.balanceDue <= 0.5 || inv.status === 'Cancelled') ? 'opacity-20' : ''}/></button>
                                                    
                                                    {inv.status !== 'Cancelled' && onCancelInvoice && (
                                                        <button onClick={() => onCancelInvoice(inv.id)} className="p-1.5 text-orange-500 hover:bg-orange-50 rounded-lg transition" title="Cancel Invoice"><Ban size={18}/></button>
                                                    )}

                                                    {userRole === 'admin' && onDelete && (
                                                        <button 
                                                            onClick={() => { 
                                                                const userConfirmation = window.prompt(`To permanently delete invoice "${inv.id}" and return items to stock, please type the invoice ID to confirm:`);
                                                                if (userConfirmation === inv.id) {
                                                                    onDelete(inv.id);
                                                                } else if (userConfirmation !== null) {
                                                                    alert("Invoice ID mismatch. Deletion cancelled.");
                                                                }
                                                            }} 
                                                            className="p-2 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-lg transition" 
                                                            title="Permanently Delete Invoice"
                                                        >
                                                            <Trash2 size={18}/>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                  </div>

                {/* Table Footer with Summary & Bottom Scroll Buttons */}
                <div className="p-3.5 px-5 bg-slate-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500 font-bold">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-400">Status:</span>
                    <span className="text-gray-800 font-black">Showing {filteredInvoices.length} invoices</span>
                    <span className="text-gray-300">|</span>
                    <span className="text-gray-500 text-[11px] hidden sm:inline">
                      Tip: Use <strong>Left / Right buttons</strong> or scroll horizontally to inspect all 9 columns
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-gray-200 shadow-xs">
                    <button
                      onClick={scrollToStart}
                      className="p-1 px-2 rounded-lg text-gray-600 hover:text-[#3159a6] hover:bg-blue-50 transition text-xs font-black flex items-center gap-1"
                      title="Jump to Start"
                    >
                      <ChevronsLeft size={14} /> Start
                    </button>
                    <button
                      onClick={() => scrollTable('left')}
                      className="p-1.5 px-2.5 rounded-lg bg-gray-50 hover:bg-[#3159a6] text-gray-700 hover:text-white transition text-xs font-black flex items-center gap-1 shadow-xs border border-gray-200 hover:border-[#3159a6]"
                      title="Scroll Left"
                    >
                      <ChevronLeft size={14} /> Scroll Left
                    </button>
                    <button
                      onClick={() => scrollTable('right')}
                      className="p-1.5 px-2.5 rounded-lg bg-[#3159a6] text-white hover:bg-slate-800 transition text-xs font-black flex items-center gap-1 shadow-xs"
                      title="Scroll Right"
                    >
                      Scroll Right <ChevronRight size={14} />
                    </button>
                    <button
                      onClick={scrollToEnd}
                      className="p-1 px-2 rounded-lg text-gray-600 hover:text-[#3159a6] hover:bg-blue-50 transition text-xs font-black flex items-center gap-1"
                      title="Jump to Actions"
                    >
                      Actions <ChevronsRight size={14} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Floating Quick Scroll Buttons (Windows-style On-Screen Navigators) */}
              <div className="fixed bottom-6 right-6 z-40 flex flex-col items-center gap-1 bg-white/95 backdrop-blur-md p-1.5 rounded-2xl shadow-2xl border border-gray-200">
                <button
                  onClick={scrollToPageTop}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-50 hover:bg-[#3159a6] text-gray-700 hover:text-white transition shadow-xs"
                  title="Scroll Page to Top (উপরে যান)"
                >
                  <ArrowUp size={15} />
                </button>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => scrollTable('left')}
                    className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-50 hover:bg-[#3159a6] text-gray-700 hover:text-white transition shadow-xs"
                    title="Scroll Table Left (বামে যান)"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    onClick={() => scrollTable('right')}
                    className="w-8 h-8 flex items-center justify-center rounded-xl bg-[#3159a6] hover:bg-slate-800 text-white transition shadow-xs"
                    title="Scroll Table Right (ডানে যান)"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
                <button
                  onClick={scrollToPageBottom}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-50 hover:bg-[#3159a6] text-gray-700 hover:text-white transition shadow-xs"
                  title="Scroll Page to Bottom (নিচে যান)"
                >
                  <ArrowDown size={15} />
                </button>
              </div>

              {/* Automation Success Modal */}
              {showSuccessModal && lastSavedInvoice && (
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-[200] p-4 animate-fade-in">
                      <div className="bg-white rounded-[3rem] shadow-2xl w-full max-w-md overflow-hidden border-4 border-white">
                          <div className="p-10 text-center space-y-6">
                              <div className="w-20 h-20 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto mb-2 border-2 border-green-100 shadow-inner">
                                  <CheckCircle2 size={48} />
                              </div>
                              <div>
                                  <h3 className="text-2xl font-black text-gray-800 uppercase tracking-tighter">Invoice Shared!</h3>
                                  <p className="text-sm text-gray-500 font-bold mt-2">Data successfully archived in cloud vault.</p>
                              </div>
                              
                              <div className="bg-blue-50 p-6 rounded-3xl border-2 border-blue-50 text-left">
                                  <p className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-1">Target Patient</p>
                                  <p className="font-black text-gray-800 uppercase">{lastSavedInvoice.patientName}</p>
                                  <p className="text-xs font-bold text-blue-600 font-mono mt-1">ID: {lastSavedInvoice.id}</p>
                              </div>

                              <div className="space-y-3">
                                  <button onClick={handleSendWhatsAppThankYou} className="w-full bg-teal-600 text-white py-4 rounded-2xl font-black uppercase tracking-[0.2em] shadow-xl hover:bg-teal-700 transition flex items-center justify-center gap-3 text-xs">
                                      <MessageCircle size={18}/> Send WhatsApp Thank You
                                  </button>
                                  <button onClick={() => setShowSuccessModal(false)} className="w-full py-4 text-gray-400 font-black uppercase tracking-widest text-[10px] hover:text-gray-800 transition">
                                      Skip for now
                                  </button>
                              </div>
                          </div>
                      </div>
                  </div>
              )}

              {showCollectModal && collectingInvoice && (
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[120] p-4 animate-fade-in">
                      <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-md overflow-hidden border-4 border-white">
                          <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
                              <h3 className="font-black uppercase tracking-widest text-xs ml-2">Record Outstanding Payment</h3>
                              <button onClick={() => setShowCollectModal(false)} className="hover:rotate-90 transition-transform"><X size={24}/></button>
                          </div>
                          <div className="p-10 space-y-6 bg-gray-50/50">
                              <div className="bg-white p-4 rounded-2xl border-2 border-blue-50 shadow-sm">
                                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Target Account Reference</p>
                                  <p className="font-black text-gray-800 text-lg">{collectingInvoice.id}</p>
                                  <p className="text-xs font-bold text-blue-600 uppercase tracking-tight">{collectingInvoice.patientName}</p>
                              </div>

                              <div className="space-y-4">
                                  <div className="grid grid-cols-2 gap-4">
                                      <div className="space-y-1.5">
                                          <label className="text-[10px] font-black uppercase text-gray-400 ml-1">Payment Mode</label>
                                          <select className="w-full border-2 border-gray-100 rounded-xl p-3 font-bold text-gray-700 outline-none focus:border-blue-500" value={payMethod} onChange={e=>setPayMethod(e.target.value as any)}>
                                              <option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Account Transfer">Bank Transfer</option>
                                              <option value="Cheque">Cheque</option>
                                              <option value="EMI">Finance</option>
                                              <option value="Credit Card">Credit Card</option>
                                              <option value="Debit Card">Debit Card</option>
                                          </select>
                                      </div>
                                      <div className="space-y-1.5">
                                          <label className="text-[10px] font-black uppercase text-gray-400 ml-1">Date</label>
                                          <input type="date" className="w-full border-2 border-gray-100 rounded-xl p-2.5 font-bold text-gray-700" value={payDate} onChange={e=>setPayDate(e.target.value)} />
                                      </div>
                                  </div>

                                  <div className="space-y-1.5">
                                      <label className="text-[10px] font-black uppercase text-gray-400 ml-1">Receiving Account</label>
                                      <select className="w-full border-2 border-gray-100 rounded-xl p-3 font-bold text-blue-800 outline-none" value={payBank} onChange={e=>setPayBank(e.target.value)}>
                                          <option value="">-- No Bank (Cash Node) --</option>
                                          {COMPANY_BANK_ACCOUNTS.map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                                      </select>
                                  </div>

                                  <div className="space-y-1.5">
                                      <label className="text-[10px] font-black uppercase text-gray-400 ml-1">Collection Amount (INR)</label>
                                      <div className="relative">
                                          <IndianRupee className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-600" size={24} />
                                          <input type="number" className="w-full pl-12 pr-4 py-4 border-2 border-gray-100 rounded-2xl text-3xl font-black text-gray-800 outline-none focus:border-blue-500" value={newPaymentAmount || ''} onChange={e=>setNewPaymentAmount(Number(e.target.value))} />
                                      </div>
                                      <p className="text-[9px] text-red-500 font-bold uppercase tracking-widest text-right mt-1">Due: ₹{collectingInvoice.balanceDue.toLocaleString()}</p>
                                  </div>
                              </div>

                              <button onClick={handleConfirmCollection} className="w-full py-5 bg-blue-600 text-white rounded-[2rem] font-black uppercase tracking-[0.2em] shadow-xl hover:bg-blue-700 transition active:scale-95 text-[10px] flex items-center justify-center gap-2">
                                  <CheckCircle2 size={16}/> Finalize Receipt Entry
                              </button>
                          </div>
                      </div>
                  </div>
              )}

              {/* Outstanding Invoices Breakdown Modal */}
              {showOutstandingModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[105] p-4 animate-fade-in">
                  <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden border-4 border-white">
                    {/* Modal Header */}
                    <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
                      <div className="flex items-center gap-4">
                        <div className="p-3 bg-white/15 rounded-2xl backdrop-blur-sm">
                          <AlertCircle size={26} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <h3 className="font-black uppercase tracking-widest text-sm">Net Outstanding Breakdown</h3>
                            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wider">
                              {outstandingInvoicesAll.length} Invoice{outstandingInvoicesAll.length !== 1 ? 's' : ''}
                            </span>
                          </div>
                          <p className="text-rose-100 text-xs font-bold mt-1">
                            Total Pending Collection: <span className="text-white font-black text-base">₹{billingStats.totalOutstanding.toLocaleString('en-IN')}</span>
                            {filterHospital !== 'all' ? ` • ${filterHospital === 'direct' ? 'Direct / Self' : filterHospital}` : ''}
                            {(filterStartDate || filterEndDate) ? ` • ${filterStartDate || 'Start'} to ${filterEndDate || 'Now'}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowOutstandingModal(false)}
                        className="self-end sm:self-auto p-2 bg-white/10 hover:bg-white/20 rounded-xl transition cursor-pointer"
                        title="Close"
                      >
                        <X size={22} />
                      </button>
                    </div>

                    {/* Modal Toolbar */}
                    <div className="p-4 sm:px-6 bg-slate-50 border-b border-gray-200 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shrink-0">
                      <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                        <input
                          type="text"
                          value={outstandingSearch}
                          onChange={e => setOutstandingSearch(e.target.value)}
                          placeholder="Search by Invoice No, Patient Name, Phone, or Hospital..."
                          className="w-full pl-10 pr-8 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:border-red-400 transition"
                        />
                        {outstandingSearch && (
                          <button
                            type="button"
                            onClick={() => setOutstandingSearch('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center bg-white border border-gray-200 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => setOutstandingSortBy('due_desc')}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition cursor-pointer ${
                              outstandingSortBy === 'due_desc' ? 'bg-red-600 text-white' : 'text-gray-500 hover:text-gray-800'
                            }`}
                          >
                            Highest Due
                          </button>
                          <button
                            type="button"
                            onClick={() => setOutstandingSortBy('date_desc')}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition cursor-pointer ${
                              outstandingSortBy === 'date_desc' ? 'bg-red-600 text-white' : 'text-gray-500 hover:text-gray-800'
                            }`}
                          >
                            Latest Date
                          </button>
                        </div>

                        {outstandingInvoicesAll.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setFilterOnlyDue(true);
                                setShowOutstandingModal(false);
                              }}
                              className="px-3.5 py-2 bg-[#3159a6] hover:bg-slate-800 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                            >
                              Show in Main Table
                            </button>
                            <button
                              type="button"
                              onClick={exportOutstandingCSV}
                              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Download size={14} /> Export CSV
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Modal Body: Due Invoices Table */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                      {outstandingInvoicesModalList.length === 0 ? (
                        <div className="p-16 text-center space-y-3">
                          <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto">
                            <CheckCircle2 size={34} />
                          </div>
                          <h4 className="text-base font-black text-gray-800 uppercase tracking-tight">
                            {outstandingInvoicesAll.length === 0 ? 'Nil Balance — All Clear!' : 'No Matching Due Invoices'}
                          </h4>
                          <p className="text-xs text-gray-500 font-medium">
                            {outstandingInvoicesAll.length === 0
                              ? 'There are no invoices with pending dues under the current filters.'
                              : 'Try clearing your search text inside this dialog.'}
                          </p>
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse">
                          <thead className="sticky top-0 bg-slate-900 text-slate-300 text-[10px] font-black uppercase tracking-widest z-10">
                            <tr>
                              <th className="p-4">Invoice & Date</th>
                              <th className="p-4">Patient Details</th>
                              <th className="p-4">Hospital / Center</th>
                              <th className="p-4 text-right">Bill Total</th>
                              <th className="p-4 text-right">Paid</th>
                              <th className="p-4 text-right">Due Amount</th>
                              <th className="p-4 text-center">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 text-sm">
                            {outstandingInvoicesModalList.map(inv => {
                              const hospName = getInvoiceHospitalName(inv);
                              const paidAmount = Math.max(0, inv.finalTotal - (inv.balanceDue || 0));
                              return (
                                <tr key={inv.id} className="hover:bg-rose-50/40 transition">
                                  <td className="p-4 whitespace-nowrap">
                                    <a
                                      href={`?view=billing&invoiceId=${encodeURIComponent(inv.id)}`}
                                      onClick={(e) => {
                                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                                          e.preventDefault();
                                          setShowOutstandingModal(false);
                                          handleEditInvoice(inv, 'review');
                                          try {
                                            window.history.pushState(null, '', `?view=billing&invoiceId=${encodeURIComponent(inv.id)}`);
                                          } catch(err) {}
                                        }
                                      }}
                                      className="font-black text-[#3159a6] hover:underline block"
                                      title="Open Invoice Details (Right click to open in new tab)"
                                    >
                                      {inv.id}
                                    </a>
                                    <span className="text-[11px] font-bold text-gray-400">
                                      {new Date(inv.date).toLocaleDateString('en-IN')}
                                    </span>
                                  </td>
                                  <td className="p-4">
                                    <p className="font-black text-gray-800 uppercase tracking-tight text-xs">{inv.patientName}</p>
                                    {inv.patientDetails?.phone && (
                                      <p className="text-[11px] font-mono text-gray-500 mt-0.5">{inv.patientDetails.phone}</p>
                                    )}
                                  </td>
                                  <td className="p-4 whitespace-nowrap">
                                    {hospName ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-blue-50 text-[#3159a6] border border-blue-100">
                                        <Building2 size={11} />
                                        {hospName}
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold uppercase text-gray-400">Direct / Self</span>
                                    )}
                                  </td>
                                  <td className="p-4 text-right font-bold text-gray-700 whitespace-nowrap">
                                    ₹{inv.finalTotal.toLocaleString('en-IN')}
                                  </td>
                                  <td className="p-4 text-right font-bold text-emerald-600 whitespace-nowrap">
                                    ₹{paidAmount.toLocaleString('en-IN')}
                                  </td>
                                  <td className="p-4 text-right whitespace-nowrap">
                                    <span className="font-black text-red-600 text-base">
                                      ₹{(inv.balanceDue || 0).toLocaleString('en-IN')}
                                    </span>
                                    <div>
                                      <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                        inv.paymentStatus === 'Partial' ? 'bg-orange-50 text-orange-700' : 'bg-red-50 text-red-700'
                                      }`}>
                                        {inv.paymentStatus}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="p-4 text-center whitespace-nowrap">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openCollectModal(inv)}
                                        disabled={(inv.balanceDue || 0) <= 0.5}
                                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm transition cursor-pointer disabled:opacity-40"
                                        title="Collect Due Payment"
                                      >
                                        <Wallet size={13} /> Collect
                                      </button>
                                      <a
                                        href={`?view=billing&invoiceId=${encodeURIComponent(inv.id)}`}
                                        onClick={(e) => {
                                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                                            e.preventDefault();
                                            setShowOutstandingModal(false);
                                            handleEditInvoice(inv, 'review');
                                            try {
                                              window.history.pushState(null, '', `?view=billing&invoiceId=${encodeURIComponent(inv.id)}`);
                                            } catch(err) {}
                                          }
                                        }}
                                        className="p-1.5 text-[#3159a6] hover:bg-blue-50 rounded-lg transition inline-flex items-center justify-center cursor-pointer"
                                        title="View Invoice (Right click to open in new tab)"
                                      >
                                        <Eye size={16} />
                                      </a>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>

                    {/* Modal Footer */}
                    {outstandingInvoicesModalList.length > 0 && (
                      <div className="p-4 sm:px-6 bg-slate-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
                        <span className="font-bold text-gray-500">
                          Showing <span className="font-black text-gray-800">{outstandingInvoicesModalList.length}</span> of {outstandingInvoicesAll.length} due invoice{outstandingInvoicesAll.length !== 1 ? 's' : ''}
                        </span>
                        <div className="flex items-center gap-4">
                          <span className="font-bold text-gray-500 uppercase text-[10px] tracking-wider">Filtered Due Total:</span>
                          <span className="text-lg font-black text-red-600">
                            ₹{outstandingInvoicesModalList.reduce((sum, inv) => sum + (inv.balanceDue || 0), 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
          </div>
      );
  }

  const patientAdvances = advanceBookings.filter(b => 
    b.patientId === patient.id && 
    b.status === 'Active' && 
    !existingPayments.some(p => p.note?.includes(b.id))
  );

  const totalPaidSoFar = existingPayments.reduce((s: number, p: PaymentRecord) => s + p.amount, 0) + initialPayment;

  return (
    <div className="max-w-5xl mx-auto pb-10">
        <div className="mb-6 flex items-center justify-between print:hidden">
            <div className="flex items-center gap-4"><button onClick={() => setViewMode('list')} className="p-3 bg-white border-2 border-gray-50 rounded-full text-gray-400 shadow-sm transition"><ArrowLeft size={24} /></button><h2 className="text-2xl font-black uppercase tracking-tighter text-gray-800">Invoice Architect</h2></div>
            <div className="flex gap-2 bg-gray-100 p-1 rounded-2xl border">{['patient', 'product', 'payment', 'review'].map((s, idx) => (<button key={s} onClick={() => setStep(s as any)} className={`px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${step === s ? 'bg-[#3159a6] text-white shadow-lg' : 'bg-transparent text-gray-400'}`}>{idx+1}. {s}</button>))}</div>
        </div>
        
        {step === 'patient' && (
            <div className="bg-white rounded-[2.5rem] shadow-xl border border-gray-50 p-10 animate-fade-in print:hidden">
                <h3 className="text-xs font-black text-[#3159a6] uppercase tracking-[0.3em] mb-10 border-b-2 border-blue-50 pb-4">Phase 1: Client Selection</h3>
                <div className="mb-10 relative"><label className="block text-[10px] font-black text-gray-400 uppercase mb-3 tracking-widest ml-1">Recall Registered Patient</label><div className="relative"><Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} /><input type="text" placeholder="Start typing name or mobile..." className="w-full pl-12 pr-4 py-5 border-2 border-gray-50 bg-gray-50/50 rounded-2xl outline-none focus:border-[#3159a6] focus:bg-white transition-all shadow-sm font-bold text-lg" value={patientSearchTerm} onFocus={() => setShowPatientResults(true)} onChange={(e) => { setPatientSearchTerm(e.target.value); setShowPatientResults(true); }} /></div>{showPatientResults && (<div className="absolute z-50 left-0 right-0 mt-3 bg-white rounded-3xl shadow-2xl border border-gray-100 max-h-80 overflow-y-auto custom-scrollbar p-2"><div className="space-y-1">{patients.filter(p => {
                  const nameMatch = p.name && typeof p.name === 'string' && p.name.toLowerCase().includes(patientSearchTerm.toLowerCase());
                  const phoneMatch = p.phone && typeof p.phone === 'string' && p.phone.includes(patientSearchTerm);
                  return nameMatch || phoneMatch;
                }).map(p=>(<button key={p.id} onClick={() => handleSelectPatient(p)} className="w-full text-left px-6 py-4 hover:bg-blue-50 rounded-2xl border-b border-gray-50 last:border-0 flex justify-between items-center transition-all group"><div><p className="font-black text-gray-800 uppercase tracking-tight">{p.name}</p><p className="text-[10px] text-gray-400 font-bold">{p.phone} • {p.state}</p></div><span className="text-[#3159a6] text-[9px] font-black uppercase tracking-widest bg-blue-50 px-3 py-1 rounded-full group-hover:bg-[#3159a6] group-hover:text-white transition-all">Select</span></button>))}</div></div>)}</div>
                <div className="bg-blue-50/30 p-8 rounded-[2rem] border-2 border-dashed border-blue-100 space-y-8">
                    <p className="text-[10px] font-black text-[#3159a6] uppercase tracking-[0.2em]">Verification & Contact Details</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Patient Full Name *</label><input required className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={patient.name} onChange={e => setPatient({...patient, name: e.target.value})} /></div>
                      <div>
                        <label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Active Phone *</label>
                        <input required className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={patient.phone} onChange={e => handleBillingPhoneChange(e.target.value)} />
                        {isBillingPhoneMatched && (
                          <p className="text-[10px] font-bold text-teal-600 animate-pulse mt-1 ml-1">
                            ✨ Patient matched! Linked to {patient.name}'s profile.
                          </p>
                        )}
                      </div>
                      <div><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Ref. Dr. (Referrer)</label><input className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={patient.referDoctor} onChange={e => setPatient({...patient, referDoctor: e.target.value})} placeholder="e.g. Dr. Name" /></div>
                      <div><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">State (Supply Destination)</label><input className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={patient.state} onChange={e => setPatient({...patient, state: e.target.value})} /></div>
                      <div><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Audiologist</label><input className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={patient.audiologist} onChange={e => setPatient({...patient, audiologist: e.target.value})} placeholder="Name" /></div>
                      <div><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Entry By (Staff) *</label><select className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={entryBy} onChange={e => setEntryBy(e.target.value)}>{STAFF_NAMES.map(name => <option key={name} value={name}>{name}</option>)}</select></div>
                      <div>
                        <label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Hospital / Clinic Selection</label>
                        <select className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={selectedHospitalId} onChange={e => setSelectedHospitalId(e.target.value)}>
                          <option value="">-- Self Patient --</option>
                          <optgroup label="Standard Options">
                            {HOSPITAL_OPTIONS.map(name => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                          </optgroup>
                          {hospitals.length > 0 && (
                            <optgroup label="Database Hospitals">
                              {hospitals.map(h => (
                                <option key={h.id} value={h.id}>{h.name}</option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                      <div className="md:col-span-2"><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Full Postal Address</label><input className="w-full border-2 border-white bg-white rounded-2xl p-4 outline-none focus:border-[#3159a6] font-bold shadow-sm" value={patient.address} onChange={e => setPatient({...patient, address: e.target.value})} /></div>
                    </div>
                </div>
                <div className="mt-12 flex justify-end"><button onClick={() => setStep('product')} disabled={!patient.name} className="bg-[#3159a6] text-white px-12 py-5 rounded-[2rem] font-black uppercase tracking-[0.2em] shadow-2xl shadow-blue-900/30 hover:bg-slate-800 transition-all text-xs disabled:opacity-50">Proceed to Product Selection &rarr;</button></div>
            </div>
        )}

        {step === 'product' && (
            <div className="bg-white rounded-[2.5rem] shadow-xl border border-gray-50 p-10 animate-fade-in print:hidden">
                <div className="flex justify-between items-center mb-6 border-b-2 border-blue-50 pb-4">
                    <h3 className="text-xs font-black text-[#3159a6] uppercase tracking-[0.3em]">Phase 2: Inventory Assignment</h3>
                    <div className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border-2 ${isInterState ? 'bg-orange-50 text-orange-700 border-orange-100' : 'bg-blue-50 text-blue-700 border-blue-100'}`}>
                        {isInterState ? `INTER-STATE (IGST MODE) - ${patient.state}` : `INTRA-STATE (CGST/SGST MODE)`}
                    </div>
                </div>
                <div className="relative mb-6 flex gap-4"><div className="relative flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} /><input type="text" placeholder="Find serial number or model..." className="w-full pl-12 pr-4 py-4 border-2 border-gray-50 bg-gray-50/50 rounded-2xl focus:bg-white focus:border-[#3159a6] outline-none transition font-bold" value={productSearchTerm} onChange={(e) => setProductSearchTerm(e.target.value)}/></div></div>
                <div className="max-h-80 overflow-y-auto border-2 border-gray-50 rounded-[2rem] mb-8 shadow-inner custom-scrollbar overflow-hidden">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-[#3159a6] text-white sticky top-0 uppercase font-black text-[10px] tracking-widest">
                            <tr><th className="p-5 w-14"></th><th className="p-5">Device Unit</th><th className="p-5 text-center">HSN Code</th><th className="p-5">Serial No</th><th className="p-5 text-center">Tax %</th><th className="p-5 text-center">Discount (₹)</th><th className="p-5 text-right">Unit MRP</th></tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {inventory.filter(i => {
                                const match = i.brand.toLowerCase().includes(productSearchTerm.toLowerCase()) || i.model.toLowerCase().includes(productSearchTerm.toLowerCase()) || i.serialNumber.toLowerCase().includes(productSearchTerm.toLowerCase());
                                return (i.status === 'Available' || selectedItemIds.includes(i.id)) && match;
                            }).map(item => (
                                <tr key={item.id} className={`${selectedItemIds.includes(item.id) ? 'bg-blue-50/50' : 'hover:bg-gray-50'} transition`}>
                                    <td className="p-5 text-center"><input type="checkbox" className="h-5 w-5 rounded-lg border-2 border-gray-200 text-[#3159a6] focus:ring-[#3159a6] transition" checked={selectedItemIds.includes(item.id)} onChange={() => { if(selectedItemIds.includes(item.id)) { setSelectedItemIds(selectedItemIds.filter(id => id !== item.id)); const newDiscounts = {...itemDiscounts}; delete newDiscounts[item.id]; setItemDiscounts(newDiscounts); } else setSelectedItemIds([...selectedItemIds, item.id]); }} /></td>
                                    <td className="p-5 font-black text-gray-800 uppercase tracking-tighter">{item.brand} {item.model}</td>
                                    <td className="p-5 text-center font-mono font-bold text-gray-400">{item.hsnCode || '90214090'}</td>
                                    <td className="p-5 font-mono font-black text-[#3159a6] tracking-widest">{item.serialNumber}</td>
                                    <td className="p-5 text-center">
                                        {selectedItemIds.includes(item.id) && (
                                            <select className="border-2 border-blue-100 rounded-xl p-1.5 font-bold text-[#3159a6] bg-white outline-none" value={gstOverrides[item.id] !== undefined ? gstOverrides[item.id] : (item.gstRate || 0)} onChange={(e) => setGstOverrides({...gstOverrides, [item.id]: Number(e.target.value)})}> 
                                                <option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option>
                                            </select>
                                        )}
                                    </td>
                                    <td className="p-5 text-center">{selectedItemIds.includes(item.id) && (<input type="number" className="border-2 border-blue-100 rounded-xl p-1.5 w-24 text-right outline-none focus:border-[#3159a6] font-bold" placeholder="0" value={itemDiscounts[item.id] || ''} onChange={(e) => setItemDiscounts({...itemDiscounts, [item.id]: Number(e.target.value)})}/>)}</td>
                                    <td className="p-5 text-right font-black text-gray-900 text-lg">₹{item.price.toLocaleString()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="bg-slate-50 p-6 rounded-[2rem] border-2 border-dashed border-slate-200 mb-8">
                    <div className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 ml-1">
                        <Wrench size={14}/> Manual Service / Non-Inventory Entry
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-3 mb-4">
                        <div className="md:col-span-2">
                            <input className="w-full border-2 border-white rounded-xl p-3 text-sm font-bold outline-none focus:border-[#3159a6]" placeholder="Description (Repair / Service)" value={tempManual.model} onChange={e=>setTempManual({...tempManual, model: e.target.value})} />
                        </div>
                        <div className="md:col-span-1">
                            <input className="w-full border-2 border-white rounded-xl p-3 text-sm font-mono outline-none focus:border-[#3159a6]" placeholder="HSN" value={tempManual.hsn} onChange={e=>setTempManual({...tempManual, hsn: e.target.value})} />
                        </div>
                        <div className="md:col-span-1">
                            <input type="number" className="w-full border-2 border-white rounded-xl p-3 text-sm font-bold outline-none focus:border-[#3159a6]" placeholder="Qty" value={tempManual.qty || ''} onChange={e=>setTempManual({...tempManual, qty: Number(e.target.value)})} />
                        </div>
                        <div className="md:col-span-1">
                            <input type="number" className="w-full border-2 border-white rounded-xl p-3 text-sm font-bold outline-none focus:border-[#3159a6]" placeholder="Rate" value={tempManual.price || ''} onChange={e=>setTempManual({...tempManual, price: Number(e.target.value)})} />
                        </div>
                        <div className="md:col-span-1 flex gap-2">
                           <select className="border-2 border-white rounded-xl p-3 text-xs font-bold outline-none flex-1" value={tempManual.gst} onChange={e=>setTempManual({...tempManual, gst: Number(e.target.value)})}>
                                <option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option>
                           </select>
                            <button onClick={handleAddManualItem} className="bg-[#3159a6] text-white p-3 rounded-xl hover:bg-slate-800 transition shadow-lg"><PackagePlus size={20}/></button>
                        </div>
                    </div>

                    {manualItems.length > 0 && (
                        <div className="space-y-2 mt-4">
                            {manualItems.map(item => (
                                <div key={item.hearingAidId} className="flex justify-between items-center bg-white p-3 px-5 rounded-xl border border-slate-100 shadow-sm animate-fade-in">
                                    <div className="flex flex-col">
                                        <span className="text-xs font-black text-slate-800 uppercase">{item.model} {item.qty && item.qty > 1 ? `(Qty: ${item.qty})` : ''}</span>
                                        <span className="text-[9px] text-slate-400 font-bold uppercase">HSN: {item.hsnCode} • Rate: ₹{item.price.toLocaleString()} • GST: {item.gstRate}%</span>
                                    </div>
                                    <div className="flex items-center gap-6">
                                        <span className="font-black text-[#3159a6]">₹{item.taxableValue.toLocaleString()}</span>
                                        <button onClick={() => handleRemoveManualItem(item.hearingAidId)} className="text-red-400 hover:text-red-600 transition"><Trash2 size={16}/></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-10">
                    <div className="p-4 bg-gray-50 rounded-2xl border-2 border-gray-50"><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Invoice Date</label><input type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} className="w-full border-2 border-white bg-white p-3 rounded-xl font-bold outline-none shadow-sm" /></div>
                    <div className="p-4 bg-gray-50 rounded-2xl border-2 border-gray-50"><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Global Adjustment</label><input type="number" value={totalAdjustment || ''} onChange={e => setTotalAdjustment(Number(e.target.value))} className="w-full border-2 border-white bg-white p-3 rounded-xl font-black text-xl text-[#3159a6] outline-none shadow-sm" placeholder="0.00" /></div>
                    <div className="p-4 bg-gray-50 rounded-2xl border-2 border-gray-50"><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Warranty Period</label><input type="text" value={warranty} onChange={e => setWarranty(e.target.value)} className="w-full border-2 border-white bg-white p-3 rounded-xl font-bold outline-none shadow-sm" /></div>
                    <div className="p-4 bg-gray-50 rounded-2xl border-2 border-gray-50"><label className="block text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest flex items-center gap-1"><MessageSquare size={12}/> Remarks</label><textarea value={invoiceNotes} onChange={e => setInvoiceNotes(e.target.value)} className="w-full border-2 border-white bg-white p-3 rounded-xl text-xs h-16 resize-none outline-none shadow-sm" placeholder="Internal clinical notes..." /></div>
                </div>
                <div className="mt-8 flex justify-between items-center bg-gray-50 p-8 rounded-3xl border-2 border-blue-50 shadow-inner">
                    <div><p className="text-[10px] font-black text-[#3159a6] uppercase tracking-[0.2em] mb-1">Estimated Net Payable</p><p className="text-4xl font-black text-gray-900 tracking-tighter">₹{finalTotal.toLocaleString('en-IN')}</p></div>
                    <button onClick={() => setStep('payment')} className="bg-[#3159a6] text-white px-12 py-5 rounded-[2rem] font-black uppercase tracking-[0.2em] shadow-2xl shadow-blue-900/30 hover:bg-slate-800 transition-all text-xs">Proceed to Settlement &rarr;</button>
                </div>
            </div>
        )}

        {step === 'payment' && (
            <div className="bg-white rounded-[2.5rem] shadow-xl border border-gray-50 p-10 animate-fade-in print:hidden">
                <h3 className="text-xs font-black text-[#3159a6] uppercase tracking-[0.3em] mb-10 border-b-2 border-blue-50 pb-4">Phase 3: Financial Settlement</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
                    <div className="md:col-span-2 space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="p-8 bg-blue-50/50 rounded-3xl border-2 border-blue-50 shadow-inner"><label className="block text-[10px] font-black text-[#3159a6] uppercase tracking-widest mb-4 ml-1">Immediate Collection (INR)</label><div className="relative"><IndianRupee className="absolute left-4 top-1/2 -translate-y-1/2 text-[#3159a6]" size={24} /><input type="number" className="w-full pl-12 pr-4 py-5 border-2 border-white bg-white rounded-2xl outline-none focus:border-[#3159a6] text-3xl font-black text-gray-800 shadow-sm" value={initialPayment || ''} onChange={e => setInitialPayment(Number(e.target.value))} placeholder="0.00" /></div></div>
                            <div className="p-8 bg-white rounded-3xl border-2 border-gray-50 space-y-5">
                                <div><label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 ml-1">Payment Mode</label><select className="w-full border-2 border-gray-100 rounded-2xl p-4 outline-none focus:border-[#3159a6] font-black text-gray-700 bg-gray-50 transition" value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as any)}>
                                <option value="Cash">Cash</option>
                                <option value="UPI">UPI</option>
                                <option value="Account Transfer">Transfer</option>
                                <option value="Cheque">Cheque</option>
                                <option value="EMI">EMI</option>
                                <option value="Credit Card">Credit Card</option>
                                <option value="Debit Card">Debit Card</option>
                                </select>
                                </div>
                                <div><label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 ml-1">Target Account</label><select className="w-full border-2 border-gray-100 rounded-2xl p-4 outline-none focus:border-[#3159a6] font-black text-[#3159a6] bg-gray-50 transition" value={paymentBank} onChange={e => setPaymentBank(e.target.value)}><option value="">-- No Bank (Cash) --</option>{COMPANY_BANK_ACCOUNTS.map(bank => <option key={bank.name} value={bank.name}>{bank.name}</option>)}</select></div>
                            </div>
                        </div>
                        {patientAdvances.length > 0 && (
                            <div className="bg-amber-50/50 rounded-3xl border-2 border-amber-100 p-8">
                                <h4 className="text-[10px] font-black text-amber-800 uppercase tracking-[0.3em] mb-5 ml-1">Unclaimed Advance Tokens</h4>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{patientAdvances.map(adv => (<div key={adv.id} className="flex items-center justify-between bg-white p-5 rounded-2xl border-2 border-amber-100 shadow-sm transition-all hover:border-amber-400"><div><p className="font-black text-amber-900 text-lg">₹{adv.amount.toLocaleString()}</p><p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest mt-1">{adv.date}</p></div><button onClick={() => handleApplyAdvance(adv)} className="px-6 py-2 bg-amber-600 text-white text-[10px] font-black uppercase rounded-xl hover:bg-amber-700 transition active:scale-95 shadow-lg shadow-amber-900/10">Apply</button></div>))}</div>
                            </div>
                        )}
                        {existingPayments.length > 0 && (
                            <div className="bg-green-50/50 rounded-3xl border-2 border-green-100 p-8">
                                <h4 className="text-[10px] font-black text-green-800 uppercase tracking-[0.3em] mb-5 ml-1">Payment Accumulation</h4>
                                <div className="space-y-3">{existingPayments.map(p => (<div key={p.id} className="flex justify-between items-center text-sm bg-white px-5 py-3 rounded-xl border-2 border-green-50 shadow-sm"><span className={`font-black uppercase tracking-widest text-[10px] ${p.method === 'Advance' ? 'text-[#3159a6] flex items-center gap-1' : 'text-green-900'}`}>{p.method === 'Advance' && <CheckCircle2 size={12}/>}{p.method} {p.note ? `[${p.note}]` : ''}</span><span className="font-black text-green-900 text-lg">₹{p.amount.toLocaleString()}</span></div>))}</div>
                            </div>
                        )}
                    </div>
                    <div className="p-8 bg-[#3159a6] rounded-[2.5rem] shadow-2xl shadow-blue-900/40 flex flex-col justify-center items-center text-center h-full relative overflow-hidden"><div className="absolute top-0 left-0 w-full h-full bg-white/5 pointer-events-none -rotate-12 translate-y-12 scale-150"></div><p className="text-[10px] font-black text-blue-100 uppercase tracking-[0.4em] mb-4 relative z-10">Outstanding Balance</p><p className="text-5xl font-black text-white tracking-tighter relative z-10">₹{(finalTotal - totalPaidSoFar).toLocaleString()}</p></div>
                </div>
                <div className="mt-12 flex justify-end"><button onClick={() => setStep('review')} className="bg-[#3159a6] text-white px-16 py-5 rounded-[2rem] font-black uppercase tracking-[0.3em] shadow-2xl shadow-blue-900/30 hover:bg-slate-800 transition-all text-xs">Review Digital Draft &rarr;</button></div>
            </div>
        )}

        {step === 'review' && (
            <div className="flex flex-col items-center bg-gray-200/50 p-4 sm:p-10 min-h-screen print:bg-white print:p-0 print:block">
                {/* Print Control Panel - Hidden on Print */}
                <div className="bg-white p-6 rounded-3xl shadow-xl mb-8 flex flex-wrap items-center gap-8 border border-gray-100 print:hidden w-full max-w-[900px]">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-50 rounded-lg text-primary"><Settings2 size={18}/></div>
                        <h4 className="text-xs font-black uppercase tracking-widest text-gray-500">PDF Print Configuration</h4>
                    </div>
                    
                    <div className="flex items-center gap-4 border-l pl-8">
                        <label className="text-[10px] font-black uppercase text-gray-400">Scale</label>
                        <input 
                            type="range" min="60" max="100" value={printScale} 
                            onChange={(e) => setPrintScale(Number(e.target.value))}
                            className="w-32 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary" 
                        />
                        <span className="text-xs font-black text-primary w-8">{printScale}%</span>
                    </div>

                    <div className="flex items-center gap-4 border-l pl-8">
                        <label className="text-[10px] font-black uppercase text-gray-400">Layout</label>
                        <select 
                            className="text-[10px] font-black uppercase tracking-widest border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary"
                            value={printOrientation} onChange={(e) => setPrintOrientation(e.target.value as any)}
                        >
                            <option value="portrait">Portrait</option>
                            <option value="landscape">Landscape</option>
                        </select>
                    </div>

                    <div className="flex items-center gap-4 border-l pl-8">
                        <label className="text-[10px] font-black uppercase text-gray-400">Size</label>
                        <select 
                            className="text-[10px] font-black uppercase tracking-widest border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary"
                            value={printPaperSize} onChange={(e) => setPrintPaperSize(e.target.value as any)}
                        >
                            <option value="A4">A4 Paper</option>
                            <option value="Letter">Letter</option>
                            <option value="Legal">Legal</option>
                        </select>
                    </div>

                    <button
                        type="button"
                        onClick={handleCloseReview}
                        className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl transition text-xs font-black uppercase tracking-wider shadow-xs"
                        title="Return to Invoices List"
                    >
                        <ArrowLeft size={14} /> Back to Invoices
                    </button>
                </div>

                <div 
                    id="invoice-printable-area" 
                    style={{ 
                        '--print-scale': `${printScale / 100}`,
                        '--print-orientation': printOrientation,
                        '--print-size': printPaperSize === 'A4' ? '210mm 297mm' : printPaperSize === 'Letter' ? '216mm 279mm' : '216mm 356mm'
                    } as React.CSSProperties}
                    className="bg-white shadow-2xl relative overflow-hidden animate-fade-in mx-auto w-full max-w-[900px] p-[10mm] flex flex-col print:max-w-none print:shadow-none print:p-0 print:m-0"
                >
                    
                    <div className="flex justify-between items-center border-b-4 border-slate-900 pb-6 mb-6">
                        <div className="flex items-center gap-6">
                            <img src={logo} alt="Logo" className="h-24 w-auto object-contain" />
                        </div>
                        <div className="text-right flex flex-col items-end">
                            <div className="bg-[#3159a6] text-white px-6 py-2 mb-3 rounded-lg">
                                <h2 className="text-lg font-black uppercase tracking-widest text-center">Tax Invoice</h2>
                            </div>
                            <p className="text-sm font-black text-slate-900 uppercase"># {editingInvoiceId || generateNextId()}</p>
                            <p className="text-[11px] font-black text-slate-700 uppercase mt-1 tracking-widest">DATE: {new Date(invoiceDate).toLocaleDateString('en-IN')}</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-8 mb-6">
                        <div className="bg-slate-50 p-4 rounded-2xl border-2 border-slate-100">
                            <h4 className="text-[10px] font-black uppercase text-slate-500 mb-2 border-b-2 border-slate-200 pb-1 tracking-widest">Client Details</h4>
                            <p className="font-black text-xl text-slate-900 uppercase tracking-tight leading-none mb-1">{patient.name}</p>
                            <p className="font-bold text-slate-900 text-sm mb-2">{patient.phone} • {patient.district}, {patient.state}</p>
                            <p className="text-xs text-slate-800 uppercase font-semibold leading-relaxed min-h-[40px]">{patient.address || 'No Address Provided'}</p>
                            
                            <div className="mt-4 pt-3 border-t-2 border-slate-200 flex flex-wrap gap-x-6 gap-y-2">
                                <div><p className="text-[9px] font-black uppercase text-slate-500 tracking-wider">Referred By</p><p className="text-xs font-black text-slate-900 uppercase">{patient.referDoctor || 'Self'}</p></div>
                                <div><p className="text-[9px] font-black uppercase text-slate-500 tracking-wider">Audiologist</p><p className="text-xs font-black text-[#3159a6] uppercase">{patient.audiologist || 'Internal'}</p></div>
                                <div><p className="text-[9px] font-black uppercase text-slate-500 tracking-wider">Staff Code</p><p className="text-xs font-black text-slate-700 uppercase">{entryBy || 'N/A'}</p></div>
                                <div><p className="text-[9px] font-black uppercase text-slate-500 tracking-wider">Sale Type</p><p className={`text-xs font-black uppercase ${isInterState ? 'text-orange-600' : 'text-slate-900'}`}>{isInterState ? 'Inter-State (IGST)' : 'Intra-State'}</p></div>
                                {selectedHospitalId && (
                                    <div>
                                        <p className="text-[9px] font-black uppercase text-slate-500 tracking-wider">Hospital / Clinic</p>
                                        <p className="text-xs font-black text-blue-600 uppercase">
                                            {HOSPITAL_OPTIONS.includes(selectedHospitalId) ? selectedHospitalId : (hospitals.find(h => h.id === selectedHospitalId)?.name || 'Direct')}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="bg-slate-50 p-4 rounded-2xl border-2 border-slate-100 flex flex-col justify-between">
                            <div>
                                <h4 className="text-[10px] font-black uppercase text-slate-500 mb-2 border-b-2 border-slate-200 pb-1 tracking-widest">Billing Info</h4>
                                <p className="font-black text-[12px] text-slate-900 uppercase tracking-tight mb-1">{COMPANY_NAME}</p>
                                <p className="text-[10px] text-slate-800 font-bold uppercase tracking-tight">{COMPANY_ADDRESS}</p>
                                <p className="text-[10px] text-slate-800 font-bold uppercase tracking-tight">PAN: AALCB1534C | PH: {COMPANY_PHONES}</p>
                                <p className="text-[10px] text-slate-800 font-bold uppercase tracking-tight">{COMPANY_EMAIL} | GSTIN: {CLINIC_GSTIN}</p>
                            </div>
                            
                            <div className="mt-4 pt-3 border-t-2 border-slate-200">
                                <h5 className="text-[10px] font-black uppercase text-[#3159a6] tracking-[0.2em] mb-1">Bank Settlement Details:</h5>
                                <div className="grid grid-cols-2 text-[10px] uppercase font-black text-slate-800">
                                    <p>SBI ACC: <span className="text-slate-900">42367906742</span></p>
                                    <p className="text-right">IFSC: SBIN0001357</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="mb-6">
                        <table className="w-full border-collapse border-4 border-slate-900 text-[12px]">
                            <thead className="bg-[#3159a6] text-white uppercase font-black tracking-tight">
                                <tr>
                                    <th className="p-3 text-left border-r-2 border-white/20 w-[30%]">Description of Goods</th>
                                    <th className="p-3 text-center border-r-2 border-white/20 w-[10%]">HSN</th>
                                    <th className="p-3 text-center border-r-2 border-white/20 w-[8%]">Qty</th>
                                    <th className="p-3 text-right border-r-2 border-white/20 w-[15%]">Rate (INR)</th>
                                    <th className="p-3 text-center border-r-2 border-white/20 w-[10%]">GST %</th>
                                    {isInterState ? (
                                        <th className="p-3 text-right border-r-2 border-white/20 w-[12%]">IGST</th>
                                    ) : (
                                        <th className="p-3 text-right border-r-2 border-white/20 w-[12%]">C+S GST</th>
                                    )}
                                    <th className="p-3 text-right w-[15%]">Total</th>
                                </tr>
                            </thead>
                            <tbody className="font-bold text-slate-900">
                                {allInvoiceItems.map(item => (
                                    <tr key={item.hearingAidId} className="border-b-2 border-slate-400 last:border-b-4 last:border-slate-900">
                                        <td className="p-2 border-r-2 border-slate-900">
                                            <p className="font-black text-slate-900 uppercase text-[12px] tracking-tight">{item.brand ? `${item.brand} ` : ''}{item.model}</p>
                                            <p className="text-[10px] text-[#3159a6] font-black uppercase tracking-[0.3em] mt-1">
                                                {item.serialNumber === 'N/A' ? '' : `S/N: ${item.serialNumber}`}
                                            </p>
                                        </td>
                                        <td className="p-2 text-center border-r-2 border-slate-900 font-mono text-[10px]">{item.hsnCode || '90214090'}</td>
                                        <td className="p-2 text-center border-r-2 border-slate-900">{item.qty || 1}</td>
                                        <td className="p-2 text-right border-r-2 border-slate-900 font-mono">₹{item.price.toLocaleString()}</td>
                                        <td className="p-2 text-center border-r-2 border-slate-900">{item.gstRate}%</td>
                                        <td className="p-2 text-right border-r-2 border-slate-900 text-slate-500">
                                            {isInterState ? `₹${item.igstAmount.toFixed(2)}` : `₹${(item.cgstAmount + item.sgstAmount).toFixed(2)}`}
                                        </td>
                                        <td className="p-2 text-right font-black bg-slate-50/50">₹{item.totalAmount.toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="grid grid-cols-2 gap-8 mb-6 items-start">
                        <div className="space-y-4">
                            <div>
                                <h4 className="text-[10px] font-black uppercase text-[#3159a6] mb-1 tracking-[0.2em]">GST Analysis ({isInterState ? 'Inter-State' : 'Intra-State'})</h4>
                                <table className="w-full border-collapse border-2 border-slate-900 text-[10px] text-center">
                                    <thead className="bg-slate-100 font-black text-slate-800">
                                        <tr className="border-b-2 border-slate-900">
                                            <th className="p-1.5 text-left border-r-2 border-slate-900">Rate</th>
                                            <th className="p-1.5 text-right border-r-2 border-slate-900">Taxable</th>
                                            {isInterState ? (
                                                <th className="p-1.5 text-right">IGST</th>
                                            ) : (
                                                <>
                                                    <th className="p-1.5 text-right border-r-2 border-slate-900">CGST</th>
                                                    <th className="p-1.5 text-right">SGST</th>
                                                </>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="font-bold text-slate-900 uppercase">
                                        {Object.entries(gstSummary).map(([rate, vals]: any) => (
                                            <tr key={rate} className="border-b-2 border-slate-200 last:border-b-0">
                                                <td className="p-1.5 text-left font-black bg-slate-50 border-r-2 border-slate-900">{rate}% GST</td>
                                                <td className="p-1.5 text-right border-r-2 border-slate-900">₹{vals.taxable.toFixed(2)}</td>
                                                {isInterState ? (
                                                    <td className="p-1.5 text-right font-black text-[#3159a6]">₹{vals.igst.toFixed(2)}</td>
                                                ) : (
                                                    <>
                                                        <td className="p-1.5 text-right border-r-2 border-slate-900">₹{vals.cgst.toFixed(2)}</td>
                                                        <td className="p-1.5 text-right">₹{vals.sgst.toFixed(2)}</td>
                                                    </>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            
                            <div className="bg-red-50 p-4 rounded-2xl border-4 border-white shadow-lg text-center">
                                <p className="text-[10px] font-black text-red-700 uppercase tracking-[0.3em] mb-1">Current Outstanding Balance</p>
                                <p className="text-3xl font-black text-red-600 tracking-tighter leading-none">₹{(finalTotal - totalPaidSoFar).toLocaleString()} /-</p>
                                
                                <div className="mt-3 pt-3 border-t-2 border-red-200">
                                    <div className="space-y-1 text-[10px] text-left">
                                        {existingPayments.map(p => (
                                            <div key={p.id} className={`flex justify-between font-bold uppercase ${p.method === 'Advance' ? 'text-[#3159a6]' : 'text-slate-700'}`}>
                                                <span>{p.method} {p.method === 'Advance' ? '(Applied Token)' : `(${new Date(p.date).toLocaleDateString('en-IN')})`}</span>
                                                <span>₹{p.amount.toLocaleString()}</span>
                                            </div>
                                        ))}
                                        {initialPayment > 0 && (
                                            <div className="flex justify-between font-black text-[#3159a6] uppercase border-t border-[#3159a6]/20 pt-1">
                                                <span>{paymentMethod} (Collection)</span>
                                                <span>₹{initialPayment.toLocaleString()}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="bg-slate-50 p-6 rounded-[2rem] border-4 border-white shadow-xl font-bold text-slate-900">
                                <div className="flex justify-between text-[11px] uppercase text-slate-600 mb-1"><span>Gross Subtotal</span><span>₹{totalSubtotal.toLocaleString()}</span></div>
                                <div className="flex justify-between text-[11px] uppercase text-red-600 mb-1"><span>Special Consideration</span><span>-₹{(totalItemDiscounts + totalAdjustment).toLocaleString()}</span></div>
                                <div className="flex justify-between text-[11px] uppercase text-slate-600 mb-1">
                                    <span>Net GST</span>
                                    <span>₹{(runningCGST + runningSGST + runningIGST).toFixed(2)}</span>
                                </div>
                                <div className={`flex justify-between text-[11px] uppercase mb-3 ${roundOffAmount < 0 ? 'text-red-500' : 'text-green-600'}`}>
                                    <span>Round Off</span>
                                    <span>{roundOffAmount >= 0 ? '+' : ''}{roundOffAmount.toFixed(2)}</span>
                                </div>
                                <div className="h-0.5 bg-slate-900 mb-3"></div>
                                <div className="flex justify-between items-center text-slate-900">
                                    <span className="text-xs font-black uppercase tracking-[0.2em]">Net Payable</span>
                                    <span className="text-xl font-black tracking-tighter text-[#3159a6]">₹{Math.round(finalTotal).toLocaleString()}</span>
                                </div>
                            </div>

                            {invoiceNotes && (
                                <div className="bg-blue-50/50 p-4 border-2 border-dashed border-blue-200 rounded-2xl">
                                    <h4 className="text-[10px] font-black uppercase text-[#3159a6] mb-2 border-b border-blue-100 pb-1 tracking-widest">Remarks:</h4>
                                    <p className="text-xs text-slate-800 italic leading-relaxed font-semibold uppercase">"{invoiceNotes}"</p>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="bg-[#3159a6] text-white p-3 rounded-xl text-[10px] font-black uppercase tracking-widest mb-6 text-center shadow-lg">
                        Grand Total in Words: {numberToWords(finalTotal)}
                    </div>

                    {/* Footer Section: Managed for better printing visibility */}
                    <div className="mt-auto pt-10">
                        <div className="flex justify-between items-end">
                            <div className="w-[60%]">
                                <p className="font-black text-[11px] uppercase border-b-4 border-slate-900 inline-block mb-3 tracking-widest text-slate-900">Legal Terms & Conditions</p>
                                <div className="text-[10px] text-slate-800 font-bold space-y-1.5 uppercase leading-tight tracking-tight">
                                    <p>1. Please keep this Invoice safe for future correspondence.</p>
                                    <p>2. Our Udyam Registration Certificate No. UDYAM-WB-18-0032916 (Micro Enterprise)</p>
                                    <p>3. Under the current taxation regime, all healthcare services doctors and hospitals provide are exempt from GST. These exemptions were provided vide Notifications No. 12/2017-Central Tax (Rate) and 9/2017 – Integrated Tax (R) dated 28th June 2017.</p>
                                    <p>4. Hearing aids are classifiable under HSN 9021 40 90 and are exempt from GST by virtue of Sl.No 142 of Notf No 2/2017 CT(Rate) dated 28-06-2017.</p>    
                                    <p>5. Subject to jurisdiction of Courts in Kolkata, WB.</p>
                                </div>
                            </div>
                            <div className="text-center w-64">
                                {signature ? (
                                    <img src={signature} className="h-20 mb-2 mx-auto mix-blend-multiply transition-all hover:scale-110" />
                                ) : (
                                    <div className="h-16 w-full border-b-4 border-dashed border-slate-200 mb-2"></div>
                                )}
                                <p className="text-xs font-black uppercase tracking-[0.3em] text-slate-900 border-t-4 border-slate-900 pt-2">Authorized Signatory</p>
                            </div>
                        </div>

                        <div className="mt-12 text-center opacity-30 pointer-events-none pb-4 print:opacity-10">
                            <p className="text-[9px] font-black uppercase tracking-[0.7em] text-slate-600">BENGAL REHABILITATION & RESEARCH PVT. LTD.</p>
                        </div>
                    </div>
                </div>

                <div className="mt-10 flex flex-wrap gap-4 w-full max-w-[900px] print:hidden">
                    <button 
                        type="button"
                        onClick={handleCloseReview} 
                        className="py-5 px-8 border-4 border-slate-300 hover:border-slate-800 text-slate-700 hover:text-slate-900 rounded-3xl font-black uppercase tracking-widest hover:bg-white text-xs transition-all active:scale-95 flex items-center justify-center gap-2"
                        title="Return to Invoices List"
                    >
                        <ArrowLeft size={16} /> Close & Invoices
                    </button>
                    <button onClick={() => setStep('payment')} className="flex-1 py-5 border-4 border-slate-800 rounded-3xl font-black uppercase tracking-widest hover:bg-white text-xs transition-all active:scale-95">Edit Billing</button>
                    <button onClick={handleSaveInvoice} disabled={isSavingInvoice} className="flex-[2] bg-[#3159a6] text-white py-5 px-12 rounded-3xl font-black uppercase tracking-widest shadow-2xl hover:bg-slate-800 flex items-center justify-center gap-4 text-xs transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"> <Save size={22}/> {isSavingInvoice ? 'SAVING RECORD...' : 'Save Database Record'}</button>
                    <button onClick={() => window.print()} className="p-5 bg-slate-900 text-white rounded-3xl shadow-2xl hover:bg-black transition-all flex items-center justify-center active:scale-90" title="Save as PDF"><Download size={28}/></button>
                </div>
            </div>
        )}
    </div>
  );
};
