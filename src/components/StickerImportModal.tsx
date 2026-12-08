import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  X,
} from 'lucide-react';
import {
  StickerImportResult,
  downloadStickerExcelTemplate,
  parseStickerSpreadsheet,
} from '../utils/stickerImport';

interface StickerImportModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmImport: (
    rows: Array<{ date: string; count: number }>,
    mode: 'append' | 'replace',
    fileName: string
  ) => void;
}

export const StickerImportModal: React.FC<StickerImportModalProps> = ({
  open,
  onClose,
  onConfirmImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<StickerImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'append' | 'replace'>('append');

  if (!open) return null;

  const handleClose = () => {
    setResult(null);
    setError(null);
    setMode('append');
    onClose();
  };

  const handleFile = async (file: File) => {
    setError(null);
    setResult(null);
    try {
      const parsed = await parseStickerSpreadsheet(file);
      setResult(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse spreadsheet file.');
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleApply = () => {
    if (!result || result.validRows.length === 0) return;
    onConfirmImport(result.validRows, mode, result.fileName);
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sticker-import-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="sticker-import-title" className="text-lg font-bold text-slate-900">
                Import Stickers from Excel / CSV
              </h3>
              <p className="text-xs text-slate-500">
                Supports <span className="font-mono-num">.xlsx</span>,{' '}
                <span className="font-mono-num">.xls</span>, and{' '}
                <span className="font-mono-num">.csv</span> with Date &amp; Stickers columns
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Download Template Banner */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 space-y-0.5">
            <div className="font-semibold text-slate-800">Need a formatted spreadsheet?</div>
            <div>
              2 columns: <span className="font-mono-num">Date</span> (or{' '}
              <span className="font-mono-num">Ngày</span>) &amp;{' '}
              <span className="font-mono-num">Stickers</span> (or{' '}
              <span className="font-mono-num">Số sticker</span>)
            </div>
          </div>
          <button
            type="button"
            onClick={downloadStickerExcelTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-white border border-emerald-200 rounded-xl hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download Sticker Excel Template
          </button>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
            dragging
              ? 'border-emerald-500 bg-emerald-50/70'
              : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            onChange={handleInputChange}
            className="hidden"
          />
          <FileUp className="w-7 h-7 text-slate-400 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-800">
            Drop your Excel or CSV file here
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Accepts <span className="font-mono-num">YYYY-MM-DD</span>,{' '}
            <span className="font-mono-num">DD/MM/YYYY</span>, or Excel date cells
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-3.5 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Choose Spreadsheet File
          </button>
        </div>

        {/* File-level Error */}
        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Preview & Validation Table */}
        {result && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-500 truncate max-w-xs">
                  {result.fileName}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900 mt-0.5">
                  <span className="text-emerald-700 font-mono-num">
                    {result.validRows.length} valid {result.validRows.length === 1 ? 'row' : 'rows'} (+{result.totalStickersInFile} stickers)
                  </span>
                  {result.invalidCount > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-rose-600 font-mono-num">
                        {result.invalidCount} invalid {result.invalidCount === 1 ? 'row' : 'rows'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Append vs Replace Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">Mode:</span>
                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMode('append')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      mode === 'append'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Append
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('replace')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      mode === 'replace'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Replace
                  </button>
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="max-h-60 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold sticky top-0">
                    <tr>
                      <th className="py-2 px-3 w-14">Row</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">Stickers</th>
                      <th className="py-2 px-3">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.rows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.valid ? 'bg-white' : 'bg-rose-50/70'}
                      >
                        <td className="py-2 px-3 font-mono-num text-slate-500">
                          #{row.rowNumber}
                        </td>
                        <td className="py-2 px-3 font-mono-num text-slate-900">
                          {row.valid && row.date ? row.date : row.rawDate}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-num font-bold text-slate-900">
                          {row.valid && row.count !== null ? `+${row.count}` : row.rawStickers}
                        </td>
                        <td className="py-2 px-3">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              Valid
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {row.error}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!result || result.validRows.length === 0}
            onClick={handleApply}
            className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {result && result.validRows.length > 0
              ? `${mode === 'replace' ? 'Replace & ' : ''}Import +${result.totalStickersInFile} Stickers`
              : 'Import Stickers'}
          </button>
        </div>
      </div>
    </div>
  );
};
