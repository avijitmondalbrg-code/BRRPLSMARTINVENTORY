import React, { useEffect, useState } from 'react';
import { Invoice, PaymentRecord, Patient } from '../types';
import { COMPANY_NAME, COMPANY_TAGLINE, COMPANY_ADDRESS, COMPANY_PHONES, COMPANY_EMAIL, CLINIC_GSTIN } from '../constants';
import { Printer, X, Type } from 'lucide-react';

interface ReceiptProps {
  payment: PaymentRecord;
  invoice: Invoice;
  patient?: Patient;
  onClose: () => void;
  logo: string;
  signature: string | null;
}

const numberToWords = (amount: number): string => {
  const num = Number(amount) || 0;
  if (num === 0) return 'Zero Rupees Only';

  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return a[n];
    return `${b[Math.floor(n / 10)]}${n % 10 ? ' ' + a[n % 10] : ''}`;
  };

  const convertInt = (n: number): string => {
    if (n === 0) return '';
    const str = ('000000000' + n).slice(-9);
    const match = str.match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!match) return n.toLocaleString('en-IN');

    const parts: string[] = [];
    const crore = Number(match[1]);
    const lakh = Number(match[2]);
    const thousand = Number(match[3]);
    const hundred = Number(match[4]);
    const rest = Number(match[5]);

    if (crore > 0) parts.push(`${twoDigits(crore)} Crore`);
    if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
    if (hundred > 0) parts.push(`${a[hundred]} Hundred`);
    if (rest > 0) parts.push(`${parts.length > 0 ? 'and ' : ''}${twoDigits(rest)}`);

    return parts.join(' ').trim();
  };

  const whole = Math.floor(Math.abs(num));
  const paise = Math.round((Math.abs(num) - whole) * 100);

  let result = `${convertInt(whole) || 'Zero'} Rupees`;
  if (paise > 0) {
    result += ` and ${twoDigits(paise)} Paise`;
  }
  return `${result} Only`.replace(/\s+/g, ' ').trim();
};

export const Receipt: React.FC<ReceiptProps> = ({ payment, invoice, onClose, logo, signature }) => {
  const [showAmountInWords, setShowAmountInWords] = useState(true);

  const handlePrint = () => {
    window.print();
  };

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const amountWords = numberToWords(payment.amount);

  return (
    <div className="fixed inset-0 bg-black/80 bg-opacity-75 z-[70] flex items-center justify-center p-4 overflow-y-auto backdrop-blur-sm print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[95vh] overflow-hidden animate-fade-in print:shadow-none print:w-full print:max-w-none print:rounded-none print:max-h-none print:overflow-visible">
        {/* Preview Action Header - Hidden on Print */}
        <div className="bg-[#3159a6] p-4 flex flex-wrap justify-between items-center gap-3 text-white flex-shrink-0 print:hidden">
          <h3 className="font-bold uppercase tracking-widest text-xs ml-2">Digital Receipt Preview</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAmountInWords(prev => !prev)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                showAmountInWords
                  ? 'bg-emerald-500 text-white border-emerald-400 shadow-sm'
                  : 'bg-white/10 text-blue-100 border-white/20 hover:bg-white/20'
              }`}
              title="Show or hide Amount in Words on the receipt"
            >
              <Type size={14} />
              <span>In Words: {showAmountInWords ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="bg-white text-[#3159a6] px-4 py-1.5 rounded-lg text-xs font-black uppercase flex items-center gap-2 hover:bg-blue-50 transition-all shadow-sm active:scale-95 cursor-pointer"
            >
              <Printer size={16} /> Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 hover:bg-white/20 rounded-full transition-all cursor-pointer"
            >
              <X size={24} />
            </button>
          </div>
        </div>

        {/* Printable Area */}
        <div
          id="invoice-printable-area"
          className="p-8 sm:p-10 bg-white overflow-y-auto custom-scrollbar flex-grow print:overflow-visible print:p-6 print:block"
        >
          {/* Receipt Header */}
          <div className="flex justify-between items-start gap-6 border-b-2 border-gray-800 pb-6 mb-8">
            <div className="flex gap-4 sm:gap-5 items-start flex-1 min-w-0">
              <div className="h-20 w-20 shrink-0 flex items-center justify-center border border-gray-200 rounded-2xl p-2 bg-white">
                <img src={logo} alt="Logo" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-lg sm:text-xl font-black text-gray-900 uppercase leading-tight tracking-tight">
                  {COMPANY_NAME}
                </h1>
                <p className="text-[10px] font-black text-gray-700 italic mt-1.5 tracking-tight">
                  {COMPANY_TAGLINE}
                </p>
                <div className="text-[9.5px] text-gray-800 mt-2.5 leading-relaxed">
                  <p>{COMPANY_ADDRESS}</p>
                  <p className="font-bold mt-1 text-gray-900">
                    Ph: {COMPANY_PHONES} | Email: {COMPANY_EMAIL}
                  </p>
                  <p className="mt-0.5 uppercase font-bold text-gray-600">GSTIN: {CLINIC_GSTIN}</p>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="bg-[#3159a6] text-white px-4 py-2 inline-block mb-3 rounded-lg shadow-sm whitespace-nowrap">
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-[0.2em]">Money Receipt</h2>
              </div>
              <p className="text-[10px] font-bold text-gray-800 uppercase tracking-wider whitespace-nowrap">
                No: {payment.id}
              </p>
              <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider mt-1 whitespace-nowrap">
                Date: {new Date(payment.date).toLocaleDateString('en-IN')}
              </p>
            </div>
          </div>

          {/* Receipt Body */}
          <div className="space-y-8 text-sm sm:text-base leading-loose text-gray-900 font-medium py-2">
            <div className="flex flex-wrap gap-2 items-baseline">
              <span className="whitespace-nowrap">Received with thanks from Mr./Mrs./Ms.</span>
              <span className="border-b border-dotted border-gray-600 flex-grow px-2 font-black text-gray-900 text-lg uppercase tracking-tight">
                {invoice.patientName}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 items-baseline">
              <span className="whitespace-nowrap">The sum of Rupees</span>
              <span className="border-b border-dotted border-gray-600 flex-grow px-2 font-black text-[#3159a6] text-xl">
                ₹ {payment.amount.toLocaleString('en-IN')} /-
              </span>
            </div>

            {showAmountInWords && (
              <div className="flex flex-wrap gap-2 items-baseline">
                <span className="whitespace-nowrap">Amount in Words</span>
                <span className="border-b border-dotted border-gray-600 flex-grow px-2 font-bold text-gray-900 italic">
                  {amountWords}
                </span>
              </div>
            )}

            <div className="flex flex-wrap gap-2 items-baseline">
              <span className="whitespace-nowrap">By</span>
              <span className="border-b border-dotted border-gray-600 flex-grow px-2 font-bold text-gray-800 uppercase italic">
                {payment.method} {payment.bankDetails ? `(Settled at ${payment.bankDetails})` : ''}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 items-baseline">
              <span className="whitespace-nowrap">Against Invoice No.</span>
              <span className="border-b border-dotted border-gray-600 px-2 font-black text-gray-900 uppercase">
                {invoice.id}
              </span>
              <span>dated</span>
              <span className="border-b border-dotted border-gray-600 px-2 font-bold text-gray-900">
                {new Date(invoice.date).toLocaleDateString('en-IN')}
              </span>
            </div>
          </div>

          {/* Total Box & Signature */}
          <div className="mt-16 flex flex-row justify-between items-end gap-8">
            <div className="border-4 border-[#3159a6] p-5 sm:p-6 rounded-2xl bg-blue-50/50 text-center flex flex-col gap-1 shadow-inner min-w-[200px]">
              <p className="text-[10px] uppercase font-black text-[#3159a6] opacity-70 tracking-[0.3em]">
                Total Received
              </p>
              <p className="text-3xl sm:text-4xl font-black text-[#3159a6] tracking-tighter">
                ₹ {payment.amount.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="text-center">
              {signature ? (
                <div className="h-16 mb-2 flex items-end justify-center">
                  <img
                    src={signature}
                    alt="Sign"
                    className="max-h-full object-contain mix-blend-multiply transition-transform hover:scale-110"
                  />
                </div>
              ) : (
                <div className="h-16 w-56 border-b-2 border-dashed border-gray-300 mb-2"></div>
              )}
              <p className="text-[10px] font-black uppercase text-gray-900 tracking-[0.4em] border-t-2 border-gray-900 pt-2">
                Authorized Signatory
              </p>
            </div>
          </div>

          <div className="mt-14 pt-5 border-t border-gray-100 text-[9px] text-gray-400 text-center uppercase tracking-[0.4em] font-black">
            Bengal Rehabilitation & Research Pvt. Ltd.
          </div>
        </div>
      </div>
    </div>
  );
};
