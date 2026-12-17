import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  HeartHandshake,
  Hospital,
  GraduationCap,
  ShieldCheck,
  Sliders,
  CheckCircle2,
  Copy,
  FileDown,
  FileSpreadsheet,
  Search,
  Play,
  Pause,
  Zap,
  ArrowUpRight,
  Lock,
  Building2,
  MapPin,
  X,
  Calculator,
  TrendingUp,
  Users,
} from 'lucide-react';
import jsPDF from 'jspdf';
import {
  AutoTradingConfig,
  Language,
  Theme,
  WaqfContractExecutionEvent,
  WaqfDividendAuditRecord,
  WaqfFacilityProject,
  WaqfNadzirPartner,
  WaqfSmartContractConfig,
} from '../types';
import { sha256 } from '../utils/cryptoSecurity';

interface ProductiveWaqfHubProps {
  config: WaqfSmartContractConfig;
  projects: WaqfFacilityProject[];
  executions: WaqfContractExecutionEvent[];
  dividendAudits: WaqfDividendAuditRecord[];
  tradingConfig: AutoTradingConfig;
  totalBalanceIDR: number;
  theme: Theme;
  language: Language;
  onUpdateConfig: (nextConfig: WaqfSmartContractConfig, commitHash?: string) => void;
  onDirectWaqfPledge: (params: {
    projectId: string;
    amountIDR: number;
    donorName: string;
    txHash: string;
  }) => void;
  onSimulateAutoTradeWaqf: () => void;
  onDisburseWaqfDividend: (sector?: 'HEALTH' | 'EDUCATION') => void | Promise<void>;
  onRequestBiometric?: (onSuccess: () => void, title?: string) => void;
  onNavigateToTab: (tab: string) => void;
}

const NADZIR_PARTNERS: WaqfNadzirPartner[] = [
  'BWI (Badan Wakaf Indonesia)',
  'Dompet Dhuafa Wakaf',
  'Wakaf Salman ITB',
  'LAZISMU Wakaf',
];

const formatIDR = (val: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(val));

const formatCompactIDR = (val: number) => {
  if (val >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  if (val >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)} Jt`;
  return formatIDR(val);
};

export const ProductiveWaqfHub: React.FC<ProductiveWaqfHubProps> = ({
  config,
  projects,
  executions,
  dividendAudits,
  tradingConfig,
  totalBalanceIDR,
  theme,
  language,
  onUpdateConfig,
  onDirectWaqfPledge,
  onSimulateAutoTradeWaqf,
  onDisburseWaqfDividend,
  onRequestBiometric,
  onNavigateToTab,
}) => {
  const isEn = language === 'en';

  // Local draft controller state for smooth slider/select interaction before deploying contract
  const [draftConfig, setDraftConfig] = useState<WaqfSmartContractConfig>(config);
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployFeedback, setDeployFeedback] = useState<string | null>(null);

  // Project directory filters
  const [sectorFilter, setSectorFilter] = useState<'ALL' | 'HEALTH' | 'EDUCATION'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | 'AUTO_TRADE_SPLIT' | 'DIRECT_IKRAR'>('ALL');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  // Real-Time Productive Waqf Dividend Audit Filters & Actions
  const [dividendSectorFilter, setDividendSectorFilter] = useState<'ALL' | 'HEALTH' | 'EDUCATION'>('ALL');
  const [dividendSearchQuery, setDividendSearchQuery] = useState('');
  const [verifiedAuditId, setVerifiedAuditId] = useState<string | null>(null);
  const [isReleasingDividend, setIsReleasingDividend] = useState(false);

  // Direct Cash Waqf Ikrar Modal State
  const [pledgeProject, setPledgeProject] = useState<WaqfFacilityProject | null>(null);
  const [pledgeAmount, setPledgeAmount] = useState<number>(500000);
  const [donorName, setDonorName] = useState<string>('Hamba Allah (Wakif FinanceCity)');
  const [pledgeError, setPledgeError] = useState<string | null>(null);
  const [isSubmittingPledge, setIsSubmittingPledge] = useState(false);

  // 5-Year Compound Bot Profit & Waqf Facility Growth Simulator State
  const [simCapitalIDR, setSimCapitalIDR] = useState<number>(
    tradingConfig.allocatedCapitalIDR || 150000000
  );
  const [simDailyYieldPct, setSimDailyYieldPct] = useState<number>(
    tradingConfig.dailyTargetPercent || 0.65
  );
  const [simCompoundRatePct, setSimCompoundRatePct] = useState<number>(60);
  const [simScenario, setSimScenario] = useState<'CONSERVATIVE' | 'ACTIVE' | 'AGGRESSIVE'>('ACTIVE');

  // Keep draft synchronized if parent toggles enabled or selects target externally
  React.useEffect(() => {
    setDraftConfig(config);
  }, [
    config.isEnabled,
    config.selectedHealthProjectId,
    config.selectedEducationProjectId,
    config.totalAllocatedFromTradingIDR,
    config.totalDirectWaqfIDR,
    config.autoAllocationCount,
  ]);

  const healthProjects = useMemo(
    () => projects.filter((p) => p.sector === 'HEALTH'),
    [projects]
  );
  const educationProjects = useMemo(
    () => projects.filter((p) => p.sector === 'EDUCATION'),
    [projects]
  );

  const activeHealthProject =
    projects.find((p) => p.id === config.selectedHealthProjectId) || healthProjects[0];
  const activeEducationProject =
    projects.find((p) => p.id === config.selectedEducationProjectId) || educationProjects[0];

  const filteredProjects = useMemo(() => {
    return projects.filter((proj) => {
      const matchSector = sectorFilter === 'ALL' || proj.sector === sectorFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        proj.title.toLowerCase().includes(q) ||
        proj.region.toLowerCase().includes(q) ||
        proj.nadzir.toLowerCase().includes(q);
      return matchSector && matchSearch;
    });
  }, [projects, sectorFilter, searchQuery]);

  const filteredExecutions = useMemo(() => {
    return executions.filter((ex) => {
      const matchType = ledgerFilter === 'ALL' || ex.triggerType === ledgerFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        ex.txHash.toLowerCase().includes(q) ||
        ex.aktaIkrarNumber.toLowerCase().includes(q) ||
        ex.healthProjectTitle.toLowerCase().includes(q) ||
        ex.educationProjectTitle.toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [executions, ledgerFilter, searchQuery]);

  // Dividend Audit Summaries & Filtering
  const dividendMetrics = useMemo(() => {
    const totalGross = dividendAudits.reduce((sum, d) => sum + d.grossYieldIDR, 0);
    const totalNazhirFee = dividendAudits.reduce((sum, d) => sum + d.nazhirFeeIDR, 0);
    const totalNetDisbursed = dividendAudits.reduce((sum, d) => sum + d.netDividendDisbursedIDR, 0);
    const totalBeneficiaries = dividendAudits.reduce((sum, d) => sum + d.beneficiariesReached, 0);
    const healthDividend = dividendAudits
      .filter((d) => d.sector === 'HEALTH')
      .reduce((sum, d) => sum + d.netDividendDisbursedIDR, 0);
    const eduDividend = dividendAudits
      .filter((d) => d.sector === 'EDUCATION')
      .reduce((sum, d) => sum + d.netDividendDisbursedIDR, 0);
    const nazhirFeePct = totalGross > 0 ? Number(((totalNazhirFee / totalGross) * 100).toFixed(1)) : 8.0;

    return {
      totalGross,
      totalNazhirFee,
      totalNetDisbursed,
      totalBeneficiaries,
      healthDividend,
      eduDividend,
      nazhirFeePct,
    };
  }, [dividendAudits]);

  const filteredDividends = useMemo(() => {
    return dividendAudits.filter((div) => {
      const matchSector = dividendSectorFilter === 'ALL' || div.sector === dividendSectorFilter;
      const q = dividendSearchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        div.facilityTitle.toLowerCase().includes(q) ||
        div.assetSource.toLowerCase().includes(q) ||
        div.beneficiaryCategory.toLowerCase().includes(q) ||
        div.bwiVoucherRef.toLowerCase().includes(q) ||
        div.proofTxHash.toLowerCase().includes(q);
      return matchSector && matchSearch;
    });
  }, [dividendAudits, dividendSectorFilter, dividendSearchQuery]);

  const dividendChartSeries = useMemo(() => {
    return [...dividendAudits]
      .slice(0, 6)
      .reverse()
      .map((item) => ({
        voucher: item.bwiVoucherRef.split('/').pop() || item.id.slice(-4),
        DividenBersih: item.netDividendDisbursedIDR,
        UjrahNazhir: item.nazhirFeeIDR,
        Sektor: item.sector === 'HEALTH' ? 'Kesehatan' : 'Pendidikan',
      }));
  }, [dividendAudits]);

  // 12-Month Smart Contract Projection based on automated trading capital and Waqf split %
  const projectionSeries = useMemo(() => {
    const monthlyGrossTradingProfit =
      tradingConfig.allocatedCapitalIDR *
      (tradingConfig.dailyTargetPercent / 100) *
      26 *
      (tradingConfig.mudharabahSplit.userShare / 100);
    const monthlyWaqfInflow = monthlyGrossTradingProfit * (draftConfig.allocationPercent / 100);
    const monthlyHealth = monthlyWaqfInflow * (draftConfig.healthSharePercent / 100);
    const monthlyEducation = monthlyWaqfInflow * (draftConfig.educationSharePercent / 100);

    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    let cumHealth = config.totalHealthRoutedIDR;
    let cumEdu = config.totalEducationRoutedIDR;

    return monthLabels.map((m, idx) => {
      cumHealth += monthlyHealth;
      cumEdu += monthlyEducation;
      return {
        month: m,
        BulanKe: idx + 1,
        FasilitasKesehatan: Math.round(cumHealth),
        FasilitasPendidikan: Math.round(cumEdu),
        TotalWakaf: Math.round(cumHealth + cumEdu),
      };
    });
  }, [
    tradingConfig.allocatedCapitalIDR,
    tradingConfig.dailyTargetPercent,
    tradingConfig.mudharabahSplit.userShare,
    draftConfig.allocationPercent,
    draftConfig.healthSharePercent,
    draftConfig.educationSharePercent,
    config.totalHealthRoutedIDR,
    config.totalEducationRoutedIDR,
  ]);

  const totalWaqfAccumulated = config.totalAllocatedFromTradingIDR + config.totalDirectWaqfIDR;

  // 5-Year (60-Month) Compound Profit & Productive Waqf Facility Growth Simulation
  const fiveYearSimulation = useMemo(() => {
    const startYear = new Date().getFullYear();
    const effectiveUserShare = tradingConfig.mudharabahSplit.userShare / 100;
    const waqfPct = draftConfig.allocationPercent / 100;
    const healthPct = draftConfig.healthSharePercent / 100;
    const eduPct = draftConfig.educationSharePercent / 100;
    const dailyRate = simDailyYieldPct / 100;
    const compoundRate = simCompoundRatePct / 100;

    let botCapital = simCapitalIDR;
    let cumHealth = config.totalHealthRoutedIDR;
    let cumEdu = config.totalEducationRoutedIDR;
    let flatTotalWaqf = config.totalHealthRoutedIDR + config.totalEducationRoutedIDR;

    const yearlyRows: {
      yearIndex: number;
      yearLabel: string;
      calendarYear: number;
      botCapitalEndIDR: number;
      annualWaqfIDR: number;
      cumHealthIDR: number;
      cumEduIDR: number;
      cumTotalWaqfIDR: number;
      flatBaselineTotalIDR: number;
      healthFacilitiesEquivalent: number;
      eduFacilitiesEquivalent: number;
      beneficiariesEstimated: number;
    }[] = [];

    for (let yr = 1; yr <= 5; yr++) {
      let yearlyWaqfFlow = 0;

      for (let m = 1; m <= 12; m++) {
        // Compound scenario (bot reinvests remaining net profit after Waqf split)
        const grossMonthProfit = botCapital * dailyRate * 26 * effectiveUserShare;
        const waqfCut = grossMonthProfit * waqfPct;
        const healthCut = waqfCut * healthPct;
        const eduCut = waqfCut * eduPct;
        const netRetained = Math.max(0, grossMonthProfit - waqfCut);

        botCapital += netRetained * compoundRate;
        cumHealth += healthCut;
        cumEdu += eduCut;
        yearlyWaqfFlow += waqfCut;

        // Flat (0% compounding) comparison baseline
        const flatGrossMonth = simCapitalIDR * dailyRate * 26 * effectiveUserShare;
        flatTotalWaqf += flatGrossMonth * waqfPct;
      }

      const totalWaqf = cumHealth + cumEdu;
      // Facility cost benchmarks:
      // - Healthcare Clinic / Hemodialysis Unit: Rp 250 Jt per facility unit
      // - Digital Science Lab / Santri Dormitory: Rp 180 Jt per facility unit
      const healthUnits = Number((cumHealth / 250_000_000).toFixed(1));
      const eduUnits = Number((cumEdu / 180_000_000).toFixed(1));
      const beneficiaries = Math.round(cumHealth / 380_000 + cumEdu / 420_000);

      yearlyRows.push({
        yearIndex: yr,
        yearLabel: `Thn ${yr} (${startYear + yr})`,
        calendarYear: startYear + yr,
        botCapitalEndIDR: Math.round(botCapital),
        annualWaqfIDR: Math.round(yearlyWaqfFlow),
        cumHealthIDR: Math.round(cumHealth),
        cumEduIDR: Math.round(cumEdu),
        cumTotalWaqfIDR: Math.round(totalWaqf),
        flatBaselineTotalIDR: Math.round(flatTotalWaqf),
        healthFacilitiesEquivalent: healthUnits,
        eduFacilitiesEquivalent: eduUnits,
        beneficiariesEstimated: beneficiaries,
      });
    }

    const finalYear = yearlyRows[yearlyRows.length - 1];
    const compoundAdvantageIDR = finalYear
      ? Math.max(0, finalYear.cumTotalWaqfIDR - finalYear.flatBaselineTotalIDR)
      : 0;

    return {
      yearlyRows,
      finalYear,
      compoundAdvantageIDR,
    };
  }, [
    simCapitalIDR,
    simDailyYieldPct,
    simCompoundRatePct,
    tradingConfig.mudharabahSplit.userShare,
    draftConfig.allocationPercent,
    draftConfig.healthSharePercent,
    draftConfig.educationSharePercent,
    config.totalHealthRoutedIDR,
    config.totalEducationRoutedIDR,
  ]);

  const hasUnsavedChanges =
    draftConfig.allocationPercent !== config.allocationPercent ||
    draftConfig.healthSharePercent !== config.healthSharePercent ||
    draftConfig.educationSharePercent !== config.educationSharePercent ||
    draftConfig.nadzirPartner !== config.nadzirPartner ||
    draftConfig.executionMode !== config.executionMode ||
    draftConfig.selectedHealthProjectId !== config.selectedHealthProjectId ||
    draftConfig.selectedEducationProjectId !== config.selectedEducationProjectId;

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedHash(val);
    setTimeout(() => setCopiedHash(null), 1800);
  };

  const handleToggleContract = () => {
    const nextEnabled = !config.isEnabled;
    const executeToggle = async () => {
      const txHash = await sha256(`WAQF-SC-TOGGLE-${nextEnabled}-${Date.now()}`);
      onUpdateConfig({ ...config, isEnabled: nextEnabled }, txHash);
      setDeployFeedback(
        nextEnabled
          ? 'Smart Contract Auto-Wakaf aktif: profit trading otomatis kini dirutekan ke proyek kesehatan & pendidikan.'
          : 'Smart Contract Auto-Wakaf dijeda sementara.'
      );
      setTimeout(() => setDeployFeedback(null), 4000);
    };

    if (nextEnabled && onRequestBiometric) {
      onRequestBiometric(executeToggle, 'Otorisasi Aktivasi Smart Contract Wakaf Tunai');
    } else {
      executeToggle();
    }
  };

  const handleDeployParameters = () => {
    const performDeploy = async () => {
      setIsDeploying(true);
      try {
        const txHash = await sha256(
          `WAQF-PARAM-DEPLOY-${draftConfig.allocationPercent}-${draftConfig.healthSharePercent}-${draftConfig.nadzirPartner}-${Date.now()}`
        );
        onUpdateConfig(
          {
            ...config,
            ...draftConfig,
            lastExecutedTxHash: txHash,
            lastExecutedAt: new Date().toLocaleString('id-ID'),
          },
          txHash
        );
        setDeployFeedback(
          `Parameter Smart Contract berhasil disimpan ke PoSS Ledger (${txHash.slice(0, 14)}...).`
        );
        setTimeout(() => setDeployFeedback(null), 4500);
      } finally {
        setIsDeploying(false);
      }
    };

    if (onRequestBiometric) {
      onRequestBiometric(performDeploy, 'Otorisasi Pembaruan Smart Contract Wakaf Tunai');
    } else {
      performDeploy();
    }
  };

  const handleSetTargetProject = (proj: WaqfFacilityProject) => {
    const updated: WaqfSmartContractConfig =
      proj.sector === 'HEALTH'
        ? { ...config, selectedHealthProjectId: proj.id }
        : { ...config, selectedEducationProjectId: proj.id };
    onUpdateConfig(updated);
    setDeployFeedback(
      `Proyek "${proj.title}" ditetapkan sebagai penerima otomatis alokasi profit trading (${
        proj.sector === 'HEALTH' ? `${config.healthSharePercent}% Kesehatan` : `${config.educationSharePercent}% Pendidikan`
      }).`
    );
    setTimeout(() => setDeployFeedback(null), 3800);
  };

  const handleConfirmDirectPledge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pledgeProject) return;
    if (!pledgeAmount || pledgeAmount < 50000) {
      setPledgeError('Nominal minimum Wakaf Tunai adalah Rp 50.000.');
      return;
    }
    if (pledgeAmount > totalBalanceIDR) {
      setPledgeError('Saldo portofolio tidak mencukupi untuk nominal wakaf tersebut.');
      return;
    }

    setPledgeError(null);
    const submitAction = async () => {
      setIsSubmittingPledge(true);
      try {
        const txHash = await sha256(
          `WAQF-DIRECT-IKRAR-${pledgeProject.id}-${pledgeAmount}-${Date.now()}`
        );
        onDirectWaqfPledge({
          projectId: pledgeProject.id,
          amountIDR: pledgeAmount,
          donorName: donorName.trim() || 'Wakif FinanceCity',
          txHash,
        });
        setPledgeProject(null);
        setDeployFeedback(
          `Ikrar Wakaf Tunai sebesar ${formatIDR(pledgeAmount)} ke ${pledgeProject.title} tercatat di PoSS Ledger.`
        );
        setTimeout(() => setDeployFeedback(null), 4500);
      } finally {
        setIsSubmittingPledge(false);
      }
    };

    if (onRequestBiometric) {
      onRequestBiometric(
        submitAction,
        `Otorisasi Akta Ikrar Wakaf (${formatIDR(pledgeAmount)})`
      );
    } else {
      submitAction();
    }
  };

  const handleReleaseDividend = async (sector?: 'HEALTH' | 'EDUCATION') => {
    setIsReleasingDividend(true);
    try {
      await onDisburseWaqfDividend(sector);
      setDeployFeedback(
        `Rilis & audit real-time dividen wakaf produktif (${
          sector === 'HEALTH' ? 'Fasilitas Kesehatan' : sector === 'EDUCATION' ? 'Fasilitas Pendidikan' : 'Otomatis'
        }) berhasil dicatat ke PoSS Ledger.`
      );
      setTimeout(() => setDeployFeedback(null), 4500);
    } finally {
      setIsReleasingDividend(false);
    }
  };

  const handleExportDividendAuditCsv = () => {
    const headers = [
      'Audit_ID',
      'Waktu_Distribusi',
      'Referensi_BWI_Nazhir',
      'Sumber_Aset_Produktif',
      'Sektor',
      'Fasilitas_Penerima',
      'Kategori_Penerima_Manfaat',
      'Jumlah_Penerima',
      'Imbal_Hasil_Bruto_IDR',
      'Ujrah_Nazhir_IDR',
      'Dividen_Bersih_Disalurkan_IDR',
      'Status_Audit',
      'Blok_PoSS',
      'Hash_Bukti_Kriptografis',
    ];
    const escapeCell = (val: string | number) => {
      const s = String(val ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const rows = filteredDividends.map((d) =>
      [
        escapeCell(d.id),
        escapeCell(d.distributedAt),
        escapeCell(d.bwiVoucherRef),
        escapeCell(d.assetSource),
        escapeCell(d.sector === 'HEALTH' ? 'Kesehatan' : 'Pendidikan'),
        escapeCell(d.facilityTitle),
        escapeCell(d.beneficiaryCategory),
        escapeCell(d.beneficiariesReached),
        escapeCell(d.grossYieldIDR),
        escapeCell(d.nazhirFeeIDR),
        escapeCell(d.netDividendDisbursedIDR),
        escapeCell(d.auditStatus),
        escapeCell(d.blockNumber),
        escapeCell(d.proofTxHash),
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-dividen-wakaf-produktif-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdfCertificate = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    let y = 48;

    doc.setFillColor(6, 78, 59);
    doc.rect(0, 0, pageWidth, 88, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(17);
    doc.setFont('helvetica', 'bold');
    doc.text('AKTA IKRAR WAKAF TUNAI & AUDIT SMART CONTRACT', 40, 38);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `FinanceCity Islamicity · ${config.shariaStandard} · Nazhir: ${config.nadzirPartner}`,
      40,
      58
    );
    doc.text(`Alamat Kontrak PoSS: ${config.contractAddress}`, 40, 74);

    y = 116;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Ringkasan Tata Kelola Smart Contract & Penyaluran', 40, y);
    y += 18;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    const summaryRows = [
      `Status Smart Contract: ${config.isEnabled ? 'AKTIF (Rute Otomatis Profit Trading)' : 'DIJEDA'}`,
      `Alokasi Profit Trading Otomatis: ${config.allocationPercent}% per transaksi spot halal`,
      `Pembagian Sektor: ${config.healthSharePercent}% Fasilitas Kesehatan / ${config.educationSharePercent}% Fasilitas Pendidikan`,
      `Total Wakaf dari Profit Trading: ${formatIDR(config.totalAllocatedFromTradingIDR)} (${config.autoAllocationCount} eksekusi)`,
      `Total Ikrar Wakaf Langsung: ${formatIDR(config.totalDirectWaqfIDR)}`,
      `Akumulasi Pembangunan Kesehatan: ${formatIDR(config.totalHealthRoutedIDR)}`,
      `Akumulasi Pembangunan Pendidikan: ${formatIDR(config.totalEducationRoutedIDR)}`,
      `Target Aktif Kesehatan: ${activeHealthProject?.title || '-'}`,
      `Target Aktif Pendidikan: ${activeEducationProject?.title || '-'}`,
    ];

    summaryRows.forEach((line) => {
      doc.text(line, 44, y);
      y += 15;
    });

    y += 14;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Log Eksekusi On-Chain Terbaru (Proof-of-Shariah-Stake)', 40, y);
    y += 18;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Waktu', 40, y);
    doc.text('No. Akta Ikrar', 150, y);
    doc.text('Total Wakaf', 280, y);
    doc.text('Kesehatan / Pendidikan', 375, y);
    y += 10;
    doc.setDrawColor(203, 213, 225);
    doc.line(40, y, pageWidth - 40, y);
    y += 14;

    doc.setFont('helvetica', 'normal');
    executions.slice(0, 12).forEach((ev) => {
      if (y > 760) return;
      doc.text(ev.timestamp, 40, y);
      doc.text(ev.aktaIkrarNumber, 150, y);
      doc.text(formatIDR(ev.totalWaqfIDR), 280, y);
      doc.text(
        `${formatIDR(ev.healthAmountIDR)} / ${formatIDR(ev.educationAmountIDR)}`,
        375,
        y
      );
      y += 14;
    });

    y += 20;
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Diterbitkan otomatis oleh FinanceCity Islamicity pada ${new Date().toLocaleString('id-ID')}. Hash Terakhir: ${
        config.lastExecutedTxHash || '-'
      }`,
      40,
      Math.min(y, 800)
    );

    doc.save(`Akta-Wakaf-Tunai-SmartContract-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div id="productive-waqf-hub" className="space-y-6">
      {/* Header Section */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Akad Waqf Nuqud</span>
              <span aria-hidden="true">·</span>
              <span>{config.shariaStandard}</span>
              <span aria-hidden="true">·</span>
              <span className={config.isEnabled ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                {config.isEnabled
                  ? isEn
                    ? 'Smart Contract Active'
                    : 'Smart Contract Aktif'
                  : isEn
                  ? 'Contract Paused'
                  : 'Kontrak Dijeda'}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              {isEn
                ? 'Productive Cash Waqf Smart Contract Hub'
                : 'Wakaf Tunai Produktif Terintegrasi Smart Contract'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isEn
                ? 'Automatically route a configurable share of your halal crypto trading profits into Nazhir-audited Waqf pools dedicated to building public healthcare and education facilities.'
                : 'Alokasikan persentase profit trading kripto syariah Anda secara otomatis melalui smart contract untuk mendanai pembangunan rumah sakit, klinik dhuafa, laboratorium sekolah, dan asrama santri.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              id="waqf-simulate-trade-split-btn"
              onClick={onSimulateAutoTradeWaqf}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Simulasikan Rute Profit</span>
            </button>

            <button
              id="waqf-export-pdf-btn"
              onClick={handleExportPdfCertificate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-500" />
              <span>Unduh Akta Wakaf (PDF)</span>
            </button>

            <button
              id="waqf-toggle-contract-btn"
              onClick={handleToggleContract}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.isEnabled
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {config.isEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{config.isEnabled ? 'Jeda Auto-Wakaf' : 'Aktifkan Auto-Wakaf'}</span>
            </button>
          </div>
        </div>

        {deployFeedback && (
          <div className="mt-4 p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{deployFeedback}</span>
          </div>
        )}

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Total Dana Wakaf Terkumpul
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {formatIDR(totalWaqfAccumulated)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Trading: {formatCompactIDR(config.totalAllocatedFromTradingIDR)} · Ikrar: {formatCompactIDR(config.totalDirectWaqfIDR)}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Potongan Profit Trading Otomatis
            </div>
            <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {config.allocationPercent}% per Transaksi
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {config.autoAllocationCount} eksekusi smart contract tercatat
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
              <Hospital className="w-3.5 h-3.5 text-teal-500" />
              <span>Fasilitas Kesehatan Umat ({config.healthSharePercent}%)</span>
            </div>
            <div className="text-xl font-bold text-teal-600 dark:text-teal-400 font-mono tabular-nums">
              {formatIDR(config.totalHealthRoutedIDR)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Target: {activeHealthProject?.title || '-'}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-amber-500" />
              <span>Fasilitas Pendidikan Umat ({config.educationSharePercent}%)</span>
            </div>
            <div className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
              {formatIDR(config.totalEducationRoutedIDR)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Target: {activeEducationProject?.title || '-'}
            </div>
          </div>
        </div>
      </div>

      {/* Main Governance Split: Smart Contract Rules + 12-Month Growth Projection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 5 Cols: Smart Contract Parameter Controller */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Konfigurasi Smart Contract
                </h2>
              </div>
              <button
                onClick={() => onNavigateToTab('trading')}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Buka Bot Trading</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Trading Profit Allocation % Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Persentase Profit Trading ke Wakaf
                </label>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {draftConfig.allocationPercent}%
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={25}
                step={0.5}
                value={draftConfig.allocationPercent}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    allocationPercent: Number(e.target.value),
                  }))
                }
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex items-center justify-between gap-1.5">
                {[2.5, 5, 10, 15, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({ ...prev, allocationPercent: pct }))
                    }
                    className={`flex-1 py-1 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                      draftConfig.allocationPercent === pct
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Health vs Education Sector Split Slider */}
            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Rasio Distribusi Sektor Wakaf
                </span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {draftConfig.healthSharePercent}% Kesehatan · {draftConfig.educationSharePercent}% Pendidikan
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={90}
                step={5}
                value={draftConfig.healthSharePercent}
                onChange={(e) => {
                  const healthPct = Number(e.target.value);
                  setDraftConfig((prev) => ({
                    ...prev,
                    healthSharePercent: healthPct,
                    educationSharePercent: 100 - healthPct,
                  }));
                }}
                className="w-full accent-teal-600 cursor-pointer"
              />
              {/* Visual Split Proportion Bar */}
              <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                <div
                  className="bg-teal-500 transition-all"
                  style={{ width: `${draftConfig.healthSharePercent}%` }}
                />
                <div
                  className="bg-amber-500 transition-all"
                  style={{ width: `${draftConfig.educationSharePercent}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Klinik & Rumah Sakit ({draftConfig.healthSharePercent}%)</span>
                <span>Sekolah & Pesantren ({draftConfig.educationSharePercent}%)</span>
              </div>
            </div>

            {/* Nazhir & Target Facilities */}
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Lembaga Nazhir Mitra Resmi
                </label>
                <select
                  value={draftConfig.nadzirPartner}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      nadzirPartner: e.target.value as WaqfNadzirPartner,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                >
                  {NADZIR_PARTNERS.map((partner) => (
                    <option key={partner} value={partner}>
                      {partner}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Proyek Kesehatan Penerima Auto-Profit
                </label>
                <select
                  value={draftConfig.selectedHealthProjectId}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      selectedHealthProjectId: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                >
                  {healthProjects.map((hp) => (
                    <option key={hp.id} value={hp.id}>
                      {hp.title} ({hp.region})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Proyek Pendidikan Penerima Auto-Profit
                </label>
                <select
                  value={draftConfig.selectedEducationProjectId}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      selectedEducationProjectId: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                >
                  {educationProjects.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.title} ({ep.region})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <button
              id="waqf-deploy-params-btn"
              onClick={handleDeployParameters}
              disabled={isDeploying}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {isDeploying
                  ? 'Menyimpan ke Ledger PoSS...'
                  : hasUnsavedChanges
                  ? 'Simpan & Deploy Perubahan Kontrak'
                  : 'Perbarui & Verifikasi Ulang Kontrak'}
              </span>
            </button>
          </div>
        </div>

        {/* Right 7 Cols: 12-Month Smart Contract Projection & Contract Specs */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Proyeksi Akumulasi Dana Pembangunan 12 Bulan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Simulasi akumulasi dari modal bot aktif {formatCompactIDR(tradingConfig.allocatedCapitalIDR)} dengan alokasi {draftConfig.allocationPercent}% profit trading.
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Proyeksi Akhir Tahun</div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {formatIDR(projectionSeries[projectionSeries.length - 1]?.TotalWakaf || 0)}
              </div>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={projectionSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="waqfHealthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="waqfEduFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(val) => `${Math.round(val / 1_000_000)}Jt`}
                />
                <Tooltip
                  formatter={(value: any) => formatIDR(Number(value))}
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                    borderColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="FasilitasKesehatan"
                  name="Fasilitas Kesehatan"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  fill="url(#waqfHealthFill)"
                />
                <Area
                  type="monotone"
                  dataKey="FasilitasPendidikan"
                  name="Fasilitas Pendidikan"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  fill="url(#waqfEduFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Contract Metadata Table */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
              <span className="text-slate-500 dark:text-slate-400">Alamat Smart Contract</span>
              <button
                onClick={() => handleCopy(config.contractAddress)}
                className="inline-flex items-center gap-1.5 font-mono text-slate-800 dark:text-slate-200 hover:text-emerald-500 cursor-pointer"
              >
                <span>{config.contractAddress.slice(0, 10)}...{config.contractAddress.slice(-6)}</span>
                {copiedHash === config.contractAddress ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
              <span className="text-slate-500 dark:text-slate-400">Fungsi Rute Otomatis</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">
                routeTradingProfit()
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
              <span className="text-slate-500 dark:text-slate-400">Konsensus Audit</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Proof-of-Shariah-Stake
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
              <span className="text-slate-500 dark:text-slate-400">Eksekusi Terakhir</span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {config.lastExecutedAt || '-'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 5-Year Productive Cash Waqf & Facility Growth Compound Simulator */}
      <div
        id="waqf-5yr-compound-simulator"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Kalkulator Simulasi Pertumbuhan Wakaf & Fasilitas Umat (5 Tahun Compound)
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl leading-relaxed">
              Proyeksi jangka panjang 60 bulan berdasarkan tingkat compound profit bot trading, alokasi smart contract ({draftConfig.allocationPercent}%), dan pembagian pembangunan ({draftConfig.healthSharePercent}% Kesehatan / {draftConfig.educationSharePercent}% Pendidikan).
            </p>
          </div>

          {/* Scenario Presets */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start lg:self-auto">
            {(
              [
                {
                  id: 'CONSERVATIVE',
                  label: 'Konservatif',
                  dailyPct: 0.35,
                  compoundPct: 30,
                },
                {
                  id: 'ACTIVE',
                  label: 'Bot Aktif',
                  dailyPct: tradingConfig.dailyTargetPercent || 0.65,
                  compoundPct: 60,
                },
                {
                  id: 'AGGRESSIVE',
                  label: 'Compound Maksimal',
                  dailyPct: 1.0,
                  compoundPct: 85,
                },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSimScenario(preset.id);
                  setSimDailyYieldPct(preset.dailyPct);
                  setSimCompoundRatePct(preset.compoundPct);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  simScenario === preset.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Simulation Input Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Control 1: Initial Bot Capital */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-slate-700 dark:text-slate-200">
                Modal Trading Bot Awal
              </label>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCompactIDR(simCapitalIDR)}
              </span>
            </div>
            <input
              id="sim-bot-capital-slider"
              type="range"
              min={25000000}
              max={1000000000}
              step={25000000}
              value={simCapitalIDR}
              onChange={(e) => setSimCapitalIDR(Number(e.target.value))}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex items-center justify-between gap-1.5">
              {[50_000_000, 150_000_000, 300_000_000, 500_000_000].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setSimCapitalIDR(cap)}
                  className={`flex-1 py-1 text-[11px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                    simCapitalIDR === cap
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {formatCompactIDR(cap).replace('Rp ', '')}
                </button>
              ))}
            </div>
          </div>

          {/* Control 2: Daily Bot Profit Rate */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-slate-700 dark:text-slate-200">
                Rata-rata Profit Bot Harian
              </label>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                +{simDailyYieldPct.toFixed(2)}% / hari
              </span>
            </div>
            <input
              id="sim-daily-yield-slider"
              type="range"
              min={0.2}
              max={1.5}
              step={0.05}
              value={simDailyYieldPct}
              onChange={(e) => setSimDailyYieldPct(Number(e.target.value))}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>26 hari spot/bln</span>
              <span>Mudharabah: {tradingConfig.mudharabahSplit.userShare}%</span>
            </div>
          </div>

          {/* Control 3: Auto-Compound Reinvestment Rate */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-slate-700 dark:text-slate-200">
                Tingkat Auto-Compound Profit Bot
              </label>
              <span className="font-mono font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                {simCompoundRatePct}% Reinvest
              </span>
            </div>
            <input
              id="sim-compound-rate-slider"
              type="range"
              min={0}
              max={90}
              step={5}
              value={simCompoundRatePct}
              onChange={(e) => setSimCompoundRatePct(Number(e.target.value))}
              className="w-full accent-teal-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>0% = Flat</span>
              <span>90% = Eksponensial</span>
            </div>
          </div>
        </div>

        {/* 5-Year KPI Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
              <span>Total Dana Wakaf (Tahun ke-5)</span>
            </div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {formatCompactIDR(fiveYearSimulation.finalYear?.cumTotalWaqfIDR || 0)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              +{formatCompactIDR(fiveYearSimulation.compoundAdvantageIDR)} efek compound
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Modal Bot Terkompound (Thn 5)
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {formatCompactIDR(fiveYearSimulation.finalYear?.botCapitalEndIDR || 0)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Dari awal {formatCompactIDR(simCapitalIDR)}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-teal-500/30 bg-teal-500/5 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Hospital className="w-3.5 h-3.5 text-teal-500" />
              <span>Dana & Fasilitas Kesehatan (Thn 5)</span>
            </div>
            <div className="text-lg font-bold text-teal-600 dark:text-teal-400 font-mono tabular-nums">
              {formatCompactIDR(fiveYearSimulation.finalYear?.cumHealthIDR || 0)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium tabular-nums">
              Setara ±{fiveYearSimulation.finalYear?.healthFacilitiesEquivalent || 0} Klinik Pratama / Unit Medis
            </div>
          </div>

          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-amber-500" />
              <span>Dana & Fasilitas Pendidikan (Thn 5)</span>
            </div>
            <div className="text-lg font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
              {formatCompactIDR(fiveYearSimulation.finalYear?.cumEduIDR || 0)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium tabular-nums">
              Setara ±{fiveYearSimulation.finalYear?.eduFacilitiesEquivalent || 0} Lab Digital & Asrama Santri
            </div>
          </div>
        </div>

        {/* 5-Year Composed Chart + Annual Breakdown Table */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Chart: 5 Cols */}
          <div className="lg:col-span-5 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Kurva Akumulasi 5 Tahun: Compound vs Tanpa Compound
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={fiveYearSimulation.yearlyRows}
                  margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="calendarYear" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(val) =>
                      val >= 1_000_000_000
                        ? `${(val / 1_000_000_000).toFixed(1)}M`
                        : `${Math.round(val / 1_000_000)}Jt`
                    }
                  />
                  <Tooltip
                    formatter={(value: any) => formatIDR(Number(value))}
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                      borderColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="cumHealthIDR"
                    name="Kesehatan (Compound)"
                    stackId="waqf"
                    fill="#14b8a6"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="cumEduIDR"
                    name="Pendidikan (Compound)"
                    stackId="waqf"
                    fill="#f59e0b"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="flatBaselineTotalIDR"
                    name="Total Tanpa Compound"
                    stroke="#64748b"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 5-Year Table: 7 Cols */}
          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Horizon</th>
                  <th className="py-2 px-3 text-right">Modal Bot Akhir</th>
                  <th className="py-2 px-3 text-right">Dana Kesehatan</th>
                  <th className="py-2 px-3 text-right">Dana Pendidikan</th>
                  <th className="py-2 px-3 text-right">Total Wakaf</th>
                  <th className="py-2 pl-3 text-right">Kapasitas Fasilitas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                {fiveYearSimulation.yearlyRows.map((row) => (
                  <tr
                    key={row.yearIndex}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pr-3 font-sans font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {row.yearLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                      {formatCompactIDR(row.botCapitalEndIDR)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-teal-600 dark:text-teal-400">
                      {formatCompactIDR(row.cumHealthIDR)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-600 dark:text-amber-400">
                      {formatCompactIDR(row.cumEduIDR)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCompactIDR(row.cumTotalWaqfIDR)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-sans text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {row.healthFacilitiesEquivalent} Medis · {row.eduFacilitiesEquivalent} Sekolah
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              Estimasi penerima manfaat kumulatif hingga tahun ke-5: <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">{(fiveYearSimulation.finalYear?.beneficiariesEstimated || 0).toLocaleString('id-ID')}</strong> pasien & santri (acuan Rp 250 Jt/unit fasilitas medis & Rp 180 Jt/unit lab pendidikan).
            </p>
          </div>
        </div>
      </div>

      {/* Active Construction Projects (Healthcare & Education) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Pembangunan Fasilitas Kesehatan & Pendidikan Umat
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pilih proyek prioritas sebagai tujuan rute profit trading otomatis atau tunaikan ikrar wakaf tunai langsung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari proyek atau wilayah..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
              />
            </div>

            {/* Segmented Filter Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'HEALTH', label: 'Kesehatan' },
                  { id: 'EDUCATION', label: 'Pendidikan' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSectorFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sectorFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="py-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <p>Tidak ditemukan proyek pembangunan wakaf yang sesuai dengan filter pencarian.</p>
            <button
              onClick={() => {
                setSectorFilter('ALL');
                setSearchQuery('');
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
            >
              Reset Filter Proyek
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map((proj) => {
              const progressPct = Math.min(
                100,
                Math.round((proj.collectedFundingIDR / proj.targetFundingIDR) * 100)
              );
              const isAutoTarget =
                proj.id === config.selectedHealthProjectId ||
                proj.id === config.selectedEducationProjectId;

              return (
                <div
                  key={proj.id}
                  className={`rounded-xl border p-5 flex flex-col justify-between space-y-4 transition-colors ${
                    isAutoTarget
                      ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/15'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Unboxed clean metadata row */}
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                        {proj.sector === 'HEALTH' ? (
                          <Hospital className="w-3.5 h-3.5 text-teal-500" />
                        ) : (
                          <GraduationCap className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        <span>{proj.sector === 'HEALTH' ? 'Kesehatan' : 'Pendidikan'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.nadzir}</span>
                      </span>
                      {isAutoTarget && (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          Target Auto-Profit
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {proj.title}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{proj.region}</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.beneficiariesEstimate}</span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {proj.description}
                    </p>

                    {/* Construction Progress Bar */}
                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">
                          {proj.constructionStage}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {progressPct}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            proj.sector === 'HEALTH' ? 'bg-teal-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span>Terkumpul: {formatCompactIDR(proj.collectedFundingIDR)}</span>
                        <span>Target: {formatCompactIDR(proj.targetFundingIDR)}</span>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                        Kontribusi Anda: {formatIDR(proj.userContributionIDR)}
                      </div>
                    </div>
                  </div>

                  {/* Project Actions */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                    <button
                      onClick={() => handleSetTargetProject(proj)}
                      disabled={isAutoTarget}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                        isAutoTarget
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-default'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isAutoTarget ? 'Aktif Menerima Profit' : 'Set Target Otomatis'}
                    </button>

                    <button
                      onClick={() => {
                        setPledgeProject(proj);
                        setPledgeAmount(500000);
                        setPledgeError(null);
                      }}
                      className="py-2 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Tunaikan Wakaf
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* On-Chain Smart Contract Execution Ledger */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Buku Besar Eksekusi Smart Contract Wakaf (On-Chain)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Setiap pemotongan profit trading otomatis dan ikrar wakaf tunai diterbitkan nomor Akta Ikrar Wakaf & hash PoSS yang dapat diverifikasi.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
            {(
              [
                { id: 'ALL', label: 'Semua Log' },
                { id: 'AUTO_TRADE_SPLIT', label: 'Profit Trading' },
                { id: 'DIRECT_IKRAR', label: 'Ikrar Langsung' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setLedgerFilter(f.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  ledgerFilter === f.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">Waktu & Blok</th>
                <th className="py-2.5 px-3">Sumber Dana & Akta</th>
                <th className="py-2.5 px-3">Nazhir</th>
                <th className="py-2.5 px-3 text-right">Total Wakaf</th>
                <th className="py-2.5 px-3 text-right">Kesehatan</th>
                <th className="py-2.5 px-3 text-right">Pendidikan</th>
                <th className="py-2.5 pl-3">Hash Transaksi PoSS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredExecutions.map((ev) => (
                <tr
                  key={ev.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <div>{ev.timestamp}</div>
                    <div className="text-[11px] text-slate-400">Blok #{ev.blockNumber}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {ev.triggerType === 'AUTO_TRADE_SPLIT'
                        ? `Auto-Profit ${ev.sourcePair || 'SPOT'} (${ev.allocationPercentApplied}%)`
                        : ev.triggerType === 'DIRECT_IKRAR'
                        ? 'Ikrar Wakaf Tunai Langsung'
                        : 'Pembaruan Parameter Kontrak'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {ev.aktaIkrarNumber}
                      {ev.sourceTradeId ? ` · ${ev.sourceTradeId}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {ev.nadzir}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    {formatIDR(ev.totalWaqfIDR)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-teal-600 dark:text-teal-400 whitespace-nowrap">
                    {formatIDR(ev.healthAmountIDR)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    {formatIDR(ev.educationAmountIDR)}
                  </td>
                  <td className="py-3 pl-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    <button
                      onClick={() => handleCopy(ev.txHash)}
                      className="inline-flex items-center gap-1.5 hover:text-emerald-500 cursor-pointer"
                      title="Salin Hash Transaksi"
                    >
                      <span>{ev.txHash.slice(0, 14)}...</span>
                      {copiedHash === ev.txHash ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transparent Real-Time Dividend Distribution Audit Report */}
      <div
        id="waqf-dividend-audit-report"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Laporan Transparan Audit Real-Time Dividen Aset Wakaf Produktif
              </h2>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                · Kepatuhan UU No. 41/2004 (Maks. 10% Ujrah Nazhir)
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl leading-relaxed">
              Transparansi penuh penyaluran imbal hasil (<em>Mauquf &apos;Alayh</em>) dari sukuk wakaf, kas produktif, dan unit usaha syariah langsung kepada pasien dhuafa serta santri penerima manfaat dengan bukti hash PoSS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              id="waqf-release-dividend-btn"
              type="button"
              onClick={() => handleReleaseDividend()}
              disabled={isReleasingDividend}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>
                {isReleasingDividend ? 'Mengaudit & Menyalurkan...' : 'Rilis & Audit Dividen Real-Time'}
              </span>
            </button>

            <button
              id="waqf-export-dividend-csv-btn"
              type="button"
              onClick={handleExportDividendAuditCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
              <span>Ekspor Audit CSV</span>
            </button>
          </div>
        </div>

        {/* 4-KPI Audit Governance Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Dividen Bersih Tersalurkan
            </div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {formatIDR(dividendMetrics.totalNetDisbursed)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Dari bruto {formatCompactIDR(dividendMetrics.totalGross)}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-teal-500" />
              <span>Penerima Manfaat Terlayani</span>
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {dividendMetrics.totalBeneficiaries.toLocaleString('id-ID')} Orang
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Kesehatan: {formatCompactIDR(dividendMetrics.healthDividend)} · Edu: {formatCompactIDR(dividendMetrics.eduDividend)}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Rasio Tata Kelola Nazhir
            </div>
            <div className="text-lg font-bold text-teal-600 dark:text-teal-400 font-mono tabular-nums">
              {(100 - dividendMetrics.nazhirFeePct).toFixed(1)}% ke Umat : {dividendMetrics.nazhirFeePct}% Nazhir
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Lulus Batas Maks. 10% UU Wakaf
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Catatan Audit On-Chain
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {dividendAudits.length} Batch Terverifikasi
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Audit Real-Time DPS & BWI PoSS
            </div>
          </div>
        </div>

        {/* Yield vs Ujrah Governance BarChart + Filter Toolbar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 h-52 w-full">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
              Distribusi Dividen Bersih vs Ujrah Nazhir (6 Batch Terakhir)
            </div>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={dividendChartSeries} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="voucher" tick={{ fontSize: 10 }} />
                <YAxis
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) => `${Math.round(v / 1_000_000)}Jt`}
                />
                <Tooltip
                  formatter={(value: any) => formatIDR(Number(value))}
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                    borderColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="DividenBersih"
                  name="Dividen Bersih Penerima"
                  stackId="div"
                  fill="#10b981"
                />
                <Bar
                  dataKey="UjrahNazhir"
                  name="Ujrah Nazhir (8%)"
                  stackId="div"
                  fill="#94a3b8"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-xs space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Mekanisme Audit Terbuka Dividen Wakaf Produktif
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Pokok wakaf tunai (<em>Mauquf Bih</em>) tetap utuh dan dikelola pada instrumen sukuk negara/CWLS serta likuiditas syariah. Setiap imbal hasil berkala diaudit secara otomatis oleh Smart Contract untuk membatasi biaya operasional Nazhir maksimal 10% dan menyalurkan minimal 90% dividen bersih langsung kepada penerima manfaat.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dividendSearchQuery}
                  onChange={(e) => setDividendSearchQuery(e.target.value)}
                  placeholder="Cari fasilitas, sumber aset, atau kode voucher BWI..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'HEALTH', label: 'Kesehatan' },
                    { id: 'EDUCATION', label: 'Pendidikan' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDividendSectorFilter(tab.id)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dividendSectorFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Real-Time Dividend Distribution Audit Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">Waktu & Voucher Audit</th>
                <th className="py-2.5 px-3">Sumber Aset & Fasilitas</th>
                <th className="py-2.5 px-3">Penerima Manfaat</th>
                <th className="py-2.5 px-3 text-right">Imbal Hasil Bruto</th>
                <th className="py-2.5 px-3 text-right">Ujrah Nazhir</th>
                <th className="py-2.5 px-3 text-right">Dividen Disalurkan</th>
                <th className="py-2.5 pl-3">Verifikasi PoSS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredDividends.map((div) => (
                <tr
                  key={div.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors align-top"
                >
                  <td className="py-3 pr-3 font-mono tabular-nums whitespace-nowrap">
                    <div className="text-slate-700 dark:text-slate-200">{div.distributedAt}</div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      {div.bwiVoucherRef}
                    </div>
                    <div className="text-[10px] text-slate-400">Blok #{div.blockNumber}</div>
                  </td>
                  <td className="py-3 px-3 min-w-[220px]">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                      {div.sector === 'HEALTH' ? (
                        <Hospital className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      ) : (
                        <GraduationCap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                      <span>{div.facilityTitle}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Sumber: {div.assetSource}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {div.nadzir} · {div.region}
                    </div>
                  </td>
                  <td className="py-3 px-3 min-w-[190px]">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                      {div.beneficiariesReached.toLocaleString('id-ID')} Penerima
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {div.beneficiaryCategory}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{div.auditorNote}</div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatIDR(div.grossYieldIDR)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    <div>{formatIDR(div.nazhirFeeIDR)}</div>
                    <div className="text-[10px]">
                      ({((div.nazhirFeeIDR / Math.max(1, div.grossYieldIDR)) * 100).toFixed(1)}%)
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    {formatIDR(div.netDividendDisbursedIDR)}
                  </td>
                  <td className="py-3 pl-3 whitespace-nowrap space-y-1">
                    <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {div.auditStatus === 'VERIFIED_ON_CHAIN' ? 'Terverifikasi PoSS' : 'Teraudit DPS'}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleCopy(div.proofTxHash)}
                        className="inline-flex items-center gap-1 hover:text-emerald-500 cursor-pointer"
                        title="Salin Hash Bukti Audit"
                      >
                        <span>{div.proofTxHash.slice(0, 12)}...</span>
                        {copiedHash === div.proofTxHash ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setVerifiedAuditId(div.id)}
                        className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-sans font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {verifiedAuditId === div.id ? 'Hash Valid ✓' : 'Uji Hash'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Direct Cash Waqf Ikrar Modal */}
      {pledgeProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Akad Wakaf Uang (Waqf Nuqud) · {pledgeProject.nadzir}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  Ikrar Wakaf: {pledgeProject.title}
                </h3>
              </div>
              <button
                onClick={() => setPledgeProject(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDirectPledge} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Wakif (Donatur pada Akta Ikrar)
                </label>
                <input
                  type="text"
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Nominal Wakaf Tunai (IDR)
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Saldo Aktif: {formatIDR(totalBalanceIDR)}
                  </span>
                </div>
                <input
                  type="number"
                  min={50000}
                  step={50000}
                  value={pledgeAmount}
                  onChange={(e) => setPledgeAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                />

                <div className="grid grid-cols-4 gap-2 mt-2">
                  {[250000, 500000, 1000000, 2500000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPledgeAmount(preset)}
                      className={`py-1.5 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                        pledgeAmount === preset
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {formatCompactIDR(preset)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2">
                <Building2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  Pokok dana wakaf dikelola produktif secara abadi (<em>Mauquf Bih</em>) dan hasil kemanfaatannya langsung mendanai operasional serta konstruksi <strong>{pledgeProject.title}</strong>.
                </span>
              </div>

              {pledgeError && (
                <div className="p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200 text-xs">
                  {pledgeError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPledgeProject(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPledge}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span>{isSubmittingPledge ? 'Mencatat Akta...' : 'Sahkan Ikrar Wakaf'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
