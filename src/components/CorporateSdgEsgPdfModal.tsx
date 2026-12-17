import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  FileDown,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Copy,
  Check,
  Building2,
  ExternalLink,
  FileText,
} from 'lucide-react';
import {
  CryptoAsset,
  SmartSdgGoalItem,
  ZakatSummaryRecord,
  ShariaFinancialGoal,
  Theme,
  Language,
} from '../types';
import { sha256, calculateMerkleRoot, encryptDataE2E } from '../utils/cryptoSecurity';
import {
  generateCorporateSdgEsgPdf,
  CorporateAuditeeMetadata,
  CorporateEsgCryptoProof,
} from '../utils/corporateSdgEsgPdfGenerator';

interface CorporateSdgEsgPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets: CryptoAsset[];
  totalBalanceIDR: number;
  zakatReserveIDR: number;
  projectedAnnualSdgCapitalIDR: number;
  disbursedRecords: ZakatSummaryRecord[];
  sdgGoalsMatrix: SmartSdgGoalItem[];
  esgMetrics: {
    carbonOffsetKg: number;
    cleanWaterLiters: number;
    totalPeopleImpacted: number;
    umkmUnits: number;
    scholarshipCount: number;
  };
  theme: Theme;
  language: Language;
  onRequestBiometric?: (onSuccess: () => void, title?: string) => void;
  onRecordCommitToBlockchain?: (params: {
    goal: ShariaFinancialGoal;
    projectedDateFormatted: string;
    accumulatedFundsIDR: number;
    cipherText: string;
    signature: string;
    merkleRoot: string;
    txHash: string;
  }) => void;
  onNavigateToTab?: (tab: string) => void;
}

export const CorporateSdgEsgPdfModal: React.FC<CorporateSdgEsgPdfModalProps> = ({
  isOpen,
  onClose,
  assets,
  totalBalanceIDR,
  zakatReserveIDR,
  projectedAnnualSdgCapitalIDR,
  disbursedRecords,
  sdgGoalsMatrix,
  esgMetrics,
  theme,
  onRequestBiometric,
  onRecordCommitToBlockchain,
  onNavigateToTab,
}) => {
  const isDark = theme === 'dark';

  const [activeTab, setActiveTab] = useState<'auditee' | 'proof'>('auditee');
  const [auditee, setAuditee] = useState<CorporateAuditeeMetadata>({
    companyName: 'PT Amanah Nusantara Berkah Tbk',
    registrationId: 'NIB 812039481029 · NPWP 01.842.910.4-011.000',
    sector: 'Keuangan Syariah & Teknologi Berkelanjutan',
    reportingPeriod: 'Tahun Buku 2026 (Q1–Q4)',
    auditorName: 'Drs. Ahmad Fauzan, Ak., CA, SASB',
    standards: {
      gri: true,
      pojk51: true,
      unSdgsMaqasid: true,
      psak109Aaoifi: true,
    },
  });

  const [cryptoProof, setCryptoProof] = useState<CorporateEsgCryptoProof | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isRecordedOnChain, setIsRecordedOnChain] = useState<boolean>(false);
  const [exportedFileName, setExportedFileName] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const formatIDR = (val: number) =>
    'Rp ' + Math.round(val).toLocaleString('id-ID');

  // Compute quantitative E, S, G scores from live portfolio + SDG data
  const esgScores = useMemo(() => {
    const posAssetsCount = assets.filter((a) => a.assetType === 'pos-utility').length;
    const posSharePct = assets.length > 0 ? Math.round((posAssetsCount / assets.length) * 100) : 50;
    const avgCoverage =
      sdgGoalsMatrix.reduce((acc, g) => acc + g.portfolioCoveragePct, 0) /
      Math.max(1, sdgGoalsMatrix.length);

    const environmentalScore = Math.min(99, Math.round(72 + posSharePct * 0.25 + (esgMetrics.carbonOffsetKg > 500 ? 6 : 2)));
    const socialScore = Math.min(99, Math.round(avgCoverage * 0.85 + Math.min(18, disbursedRecords.length * 4)));
    const avgHalal =
      assets.reduce((acc, a) => acc + a.halalScore, 0) / Math.max(1, assets.length);
    const governanceScore = Math.min(99, Math.round(avgHalal));
    const compositeScore = Math.round(
      (environmentalScore + socialScore + governanceScore) / 3
    );

    return {
      environmentalScore,
      socialScore,
      governanceScore,
      compositeScore,
      carbonOffsetKg: esgMetrics.carbonOffsetKg,
      cleanWaterLiters: esgMetrics.cleanWaterLiters,
      totalPeopleImpacted: esgMetrics.totalPeopleImpacted,
      umkmUnits: esgMetrics.umkmUnits,
      scholarshipCount: esgMetrics.scholarshipCount,
      posSharePct,
    };
  }, [assets, sdgGoalsMatrix, disbursedRecords, esgMetrics]);

  // Compute deterministic SHA-256, Merkle Root & E2E Signature whenever metadata changes
  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    async function computeProof() {
      const issuedAtIso = new Date().toISOString();
      const canonicalObj = {
        schema: 'FINANCECITY-CORPORATE-ESG-SDG-v1',
        auditee,
        esgScores,
        totalBalanceIDR,
        zakatReserveIDR,
        projectedAnnualSdgCapitalIDR,
        sdgCount: sdgGoalsMatrix.length,
        disbursedCount: disbursedRecords.length,
        issuedAtIso: issuedAtIso.slice(0, 13),
      };

      const rawJson = JSON.stringify(canonicalObj);
      const documentSha256 = await sha256(rawJson);
      const enc = await encryptDataE2E(rawJson);
      const leafE = await sha256(`E:${esgScores.environmentalScore}:${esgScores.carbonOffsetKg}`);
      const leafS = await sha256(`S:${esgScores.socialScore}:${esgScores.totalPeopleImpacted}`);
      const leafG = await sha256(`G:${esgScores.governanceScore}:${auditee.registrationId}`);
      const merkleRoot = await calculateMerkleRoot([documentSha256, leafE, leafS, leafG]);
      const txHash = await sha256(`POSS-AUDIT-${merkleRoot}-${auditee.companyName}`);
      const serialSuffix = documentSha256.slice(2, 8).toUpperCase();

      if (active) {
        setCryptoProof({
          certificateSerial: `ESG-POSS-${new Date().getFullYear()}-${serialSuffix}`,
          documentSha256,
          merkleRoot,
          txHash,
          signature: enc.sig,
          cipherPreview: enc.cipher,
          blockHeight: 1849312 + disbursedRecords.length,
          issuedAtIso,
          isRecordedOnChain,
        });
      }
    }

    computeProof();
    return () => {
      active = false;
    };
  }, [
    isOpen,
    auditee,
    esgScores,
    totalBalanceIDR,
    zakatReserveIDR,
    projectedAnnualSdgCapitalIDR,
    sdgGoalsMatrix.length,
    disbursedRecords.length,
    isRecordedOnChain,
  ]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  if (!isOpen) return null;

  const handleCopy = (val: string, field: string) => {
    navigator.clipboard.writeText(val);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleRecordOnChain = () => {
    if (!cryptoProof || !onRecordCommitToBlockchain) return;

    const executeRecord = () => {
      setIsRecording(true);
      const corporateGoal: ShariaFinancialGoal = {
        id: 'corp-esg-' + Date.now(),
        title: `Audit ESG & SDGs: ${auditee.companyName}`,
        category: 'waqf_jariyah',
        targetAmountIDR: projectedAnnualSdgCapitalIDR,
        allocatedBalanceIDR: zakatReserveIDR,
        targetDeadlineYear: new Date().getFullYear(),
        monthlyDcaIDR: Math.round(projectedAnnualSdgCapitalIDR / 12),
        expectedAnnualYieldPercent: esgScores.compositeScore,
        shariaVehicle: 'GRI · POJK 51 · UN SDGs · PSAK 109',
        iconName: 'ShieldCheck',
        description: `Segel Blockchain Laporan ESG Korporat ${auditee.companyName} (${cryptoProof.certificateSerial}) · Skor ESG ${esgScores.compositeScore}/100`,
      };

      onRecordCommitToBlockchain({
        goal: corporateGoal,
        projectedDateFormatted: auditee.reportingPeriod,
        accumulatedFundsIDR: projectedAnnualSdgCapitalIDR,
        cipherText: cryptoProof.cipherPreview,
        signature: cryptoProof.signature,
        merkleRoot: cryptoProof.merkleRoot,
        txHash: cryptoProof.txHash,
      });

      setIsRecordedOnChain(true);
      setIsRecording(false);
    };

    if (onRequestBiometric) {
      onRequestBiometric(
        executeRecord,
        `Otorisasi Segel Blockchain Audit ESG (${auditee.companyName})`
      );
    } else {
      executeRecord();
    }
  };

  const handleExportPdf = () => {
    if (!cryptoProof) return;
    if (blobUrl) URL.revokeObjectURL(blobUrl);

    const res = generateCorporateSdgEsgPdf({
      auditee,
      cryptoProof: {
        ...cryptoProof,
        isRecordedOnChain,
      },
      assets,
      totalBalanceIDR,
      zakatReserveIDR,
      projectedAnnualSdgCapitalIDR,
      disbursedRecords,
      sdgGoalsMatrix,
      esgScores,
    });

    setBlobUrl(res.blobUrl);
    setExportedFileName(res.fileName);
  };

  return (
    <div
      id="corporate-esg-pdf-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border p-6 shadow-2xl ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Auditee Korporat · GRI & POJK 51/2017 · Verifikasi Ledger PoSS
            </div>
            <h2 className="text-lg sm:text-xl font-bold mt-0.5">
              Ekspor Laporan Keberlanjutan SDGs & ESG Korporat (PDF)
            </h2>
          </div>
          <button
            id="close-corporate-esg-modal"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
          <div
            className={`inline-flex items-center gap-1 p-1 rounded-lg border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              onClick={() => setActiveTab('auditee')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'auditee'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Profil Auditee & Standar</span>
            </button>
            <button
              onClick={() => setActiveTab('proof')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'proof'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Segel Kriptografis PoSS</span>
            </button>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Skor ESG Komposit: <strong className="text-emerald-500">{esgScores.compositeScore}/100</strong>
          </div>
        </div>

        {/* ESG Score Strip */}
        <div className="grid grid-cols-3 gap-3 mt-4">
          <div
            className={`p-3 rounded-lg border text-xs ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="text-slate-500 dark:text-slate-400">Environmental (E)</div>
            <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-emerald-500">
              {esgScores.environmentalScore}/100
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {esgScores.carbonOffsetKg} kg CO2 dicegah
            </div>
          </div>
          <div
            className={`p-3 rounded-lg border text-xs ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="text-slate-500 dark:text-slate-400">Social Impact (S)</div>
            <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-emerald-500">
              {esgScores.socialScore}/100
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {esgScores.totalPeopleImpacted} jiwa · {esgScores.umkmUnits} UMKM
            </div>
          </div>
          <div
            className={`p-3 rounded-lg border text-xs ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="text-slate-500 dark:text-slate-400">Governance (G)</div>
            <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-emerald-500">
              {esgScores.governanceScore}/100
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              Zakat {formatIDR(zakatReserveIDR)}
            </div>
          </div>
        </div>

        {/* TAB 1: Auditee Corporate Form */}
        {activeTab === 'auditee' && (
          <div className="mt-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold mb-1">Nama Perusahaan / Entitas Auditee</label>
                <input
                  type="text"
                  value={auditee.companyName}
                  onChange={(e) => setAuditee((p) => ({ ...p, companyName: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-lg border ${
                    isDark
                      ? 'bg-slate-950 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nomor NIB / NPWP Korporat</label>
                <input
                  type="text"
                  value={auditee.registrationId}
                  onChange={(e) => setAuditee((p) => ({ ...p, registrationId: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-lg border font-mono ${
                    isDark
                      ? 'bg-slate-950 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Sektor Industri</label>
                <input
                  type="text"
                  value={auditee.sector}
                  onChange={(e) => setAuditee((p) => ({ ...p, sector: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-lg border ${
                    isDark
                      ? 'bg-slate-950 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Periode Audit Keberlanjutan</label>
                <input
                  type="text"
                  value={auditee.reportingPeriod}
                  onChange={(e) => setAuditee((p) => ({ ...p, reportingPeriod: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-lg border ${
                    isDark
                      ? 'bg-slate-950 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Auditor Internal / Penanggung Jawab ESG</label>
              <input
                type="text"
                value={auditee.auditorName}
                onChange={(e) => setAuditee((p) => ({ ...p, auditorName: e.target.value }))}
                className={`w-full px-3 py-2 rounded-lg border ${
                  isDark
                    ? 'bg-slate-950 border-slate-700 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-900'
                }`}
              />
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="font-semibold mb-2">Kerangka Standar Pelaporan yang Disertakan:</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { key: 'gri', label: 'GRI Universal Standards (2021)' },
                  { key: 'pojk51', label: 'OJK POJK No. 51/POJK.03/2017' },
                  { key: 'unSdgsMaqasid', label: 'UN SDGs & Maqasid Al-Shariah' },
                  { key: 'psak109Aaoifi', label: 'PSAK 109 & AAOIFI Governance Std. 7' },
                ].map((item) => {
                  const k = item.key as keyof CorporateAuditeeMetadata['standards'];
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer ${
                        isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={auditee.standards[k]}
                        onChange={(e) =>
                          setAuditee((p) => ({
                            ...p,
                            standards: { ...p.standards, [k]: e.target.checked },
                          }))
                        }
                        className="accent-emerald-600 w-4 h-4"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Blockchain PoSS Cryptographic Seal */}
        {activeTab === 'proof' && cryptoProof && (
          <div className="mt-5 space-y-3.5 text-xs">
            <div
              className={`p-4 rounded-xl border space-y-2.5 font-mono text-[11px] ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              {[
                { label: 'No. Seri Sertifikat', val: cryptoProof.certificateSerial, key: 'serial' },
                { label: 'Document SHA-256', val: cryptoProof.documentSha256, key: 'sha' },
                { label: 'Merkle Root (E·S·G)', val: cryptoProof.merkleRoot, key: 'merkle' },
                { label: 'PoSS Ledger Tx Hash', val: cryptoProof.txHash, key: 'tx' },
                { label: 'E2E Signature', val: cryptoProof.signature, key: 'sig' },
              ].map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 shrink-0">{row.label}:</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-emerald-600 dark:text-emerald-400 font-semibold">
                      {row.val}
                    </span>
                    <button
                      onClick={() => handleCopy(row.val, row.key)}
                      className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 shrink-0"
                      title="Salin"
                    >
                      {copiedField === row.key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Setiap perubahan entitas auditee, periode laporan, atau angka ESG akan memperbarui digest SHA-256 dan Merkle Root
              secara deterministik. Rekam segel ke Ledger PoSS sebelum mengekspor PDF agar status on-chain tersemat pada halaman dokumen.
            </div>
          </div>
        )}

        {/* Export Confirmation Feedback */}
        {exportedFileName && (
          <div
            className={`mt-4 p-3.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
              isDark
                ? 'bg-emerald-950/30 border-emerald-800 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                PDF Laporan ESG & SDGs berhasil diekspor: <strong className="font-mono">{exportedFileName}</strong>
              </span>
            </div>
            {onNavigateToTab && (
              <button
                onClick={() => {
                  onClose();
                  onNavigateToTab('blockchain');
                }}
                className="font-semibold underline flex items-center gap-1"
              >
                <span>Buka Penjelajah Blok PoSS</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium">
            {isRecordedOnChain ? (
              <span className="text-emerald-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Hash Audit Tercatat di Ledger PoSS</span>
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Opsional: Rekam segel hash ke blockchain sebelum ekspor PDF
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isRecordedOnChain && onRecordCommitToBlockchain && (
              <button
                id="corp-esg-record-chain-btn"
                onClick={handleRecordOnChain}
                disabled={isRecording || !cryptoProof}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  isDark
                    ? 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300'
                    : 'border-emerald-600/40 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isRecording ? 'Mencatat...' : 'Verifikasi & Rekam ke Blockchain PoSS'}</span>
              </button>
            )}

            <button
              id="corp-esg-download-pdf-btn"
              onClick={handleExportPdf}
              disabled={!cryptoProof}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4" />
              <span>Ekspor Laporan ESG & SDGs (PDF)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
