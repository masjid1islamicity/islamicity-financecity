import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Globe2,
  Sprout,
  Compass,
  SlidersHorizontal,
  Sparkles,
  FileDown,
  ShieldCheck,
  ArrowUpRight,
  Search,
  CheckCircle2,
  Lock,
  HeartHandshake,
  AlertCircle,
  Loader2,
  Send,
  Layers,
  MapPin,
} from 'lucide-react';
import jsPDF from 'jspdf';
import {
  CryptoAsset,
  AutoTradingConfig,
  ZakatSummaryRecord,
  ZakatDisbursementData,
  SmartSdgGoalItem,
  SdgEmpowermentProgram,
  AiSdgAdvisorResponse,
  Theme,
  Language,
  ShariaFinancialGoal,
} from '../types';
import { encryptDataE2E } from '../utils/cryptoSecurity';
import { CorporateSdgEsgPdfModal } from './CorporateSdgEsgPdfModal';

interface SmartSdgsHubProps {
  assets: CryptoAsset[];
  totalBalanceIDR: number;
  zakatReserveIDR: number;
  disbursedRecords: ZakatSummaryRecord[];
  tradingConfig: AutoTradingConfig;
  theme: Theme;
  language: Language;
  onDisburseZakat: (data: ZakatDisbursementData) => void;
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
  onNavigateToTab: (tab: string) => void;
}

type SdgSubView = 'matrix' | 'simulator' | 'ai_advisor' | 'programs';
type ProgramCategoryFilter = 'all' | 'economic' | 'education' | 'health' | 'environment' | 'food';

const CURATED_PROGRAMS: SdgEmpowermentProgram[] = [
  {
    id: 'prog-sdg8-umkm',
    title: 'Gerobak UMKM Halal & Modal Kerja Bergulir Bebas Riba',
    sdgNumber: 8,
    sdgLabel: 'SDG 8 · Pekerjaan Layak',
    maqasidPillar: 'Hifzh al-Mal (Perlindungan Harta)',
    partnerAmil: 'BAZNAS RI',
    region: 'Surabaya & Gresik, Jawa Timur',
    category: 'economic',
    targetFundingIDR: 175000000,
    collectedFundingIDR: 136500000,
    beneficiariesTarget: '50 Kepala Keluarga Dhuafa Mandiri',
    costPerUnitIDR: 3500000,
    unitName: 'Unit Usaha Mandiri',
    shariaVerificationCode: 'DSN-MUI/ZKT-PRD/2026-08',
    expectedSroiMultiplier: '3.4x Pendapatan Keluarga',
  },
  {
    id: 'prog-sdg4-santri',
    title: 'Beasiswa Santri Tahfidz & Literasi Digital Daerah 3T',
    sdgNumber: 4,
    sdgLabel: 'SDG 4 · Pendidikan Berkualitas',
    maqasidPillar: 'Hifzh al-Aql (Perlindungan Akal)',
    partnerAmil: 'Rumah Zakat',
    region: 'Kupang & Alor, Nusa Tenggara Timur',
    category: 'education',
    targetFundingIDR: 120000000,
    collectedFundingIDR: 88200000,
    beneficiariesTarget: '80 Santri Prasejahtera Berprestasi',
    costPerUnitIDR: 1500000,
    unitName: 'Beasiswa Semester',
    shariaVerificationCode: 'PSAK-109/FSB-3T/2026-04',
    expectedSroiMultiplier: '4.1x Mobilitas Sosial',
  },
  {
    id: 'prog-sdg6-water-solar',
    title: 'Sumur Bor Tenaga Surya & Filtrasi Air Minum Pesisir',
    sdgNumber: 6,
    sdgLabel: 'SDG 6 & 7 · Air & Energi Bersih',
    maqasidPillar: "Hifzh al-Bi'ah (Kelestarian Alam)",
    partnerAmil: 'Wakaf Salman',
    region: 'Sumba Timur, Nusa Tenggara Timur',
    category: 'environment',
    targetFundingIDR: 210000000,
    collectedFundingIDR: 159600000,
    beneficiariesTarget: '420 Kepala Keluarga Desa Kering',
    costPerUnitIDR: 12500000,
    unitName: 'Titik Pompa Surya',
    shariaVerificationCode: 'BWI-CWLS/GREEN-2026-06',
    expectedSroiMultiplier: '18.500 Liter / Hari',
  },
  {
    id: 'prog-sdg3-stunting',
    title: 'Klinik Ibu-Anak & Intervensi Gizi Zero-Stunting Balita',
    sdgNumber: 3,
    sdgLabel: 'SDG 3 · Kesehatan Sejahtera',
    maqasidPillar: 'Hifzh an-Nafs (Perlindungan Jiwa)',
    partnerAmil: 'Dompet Dhuafa',
    region: 'Lombok Tengah, NTB',
    category: 'health',
    targetFundingIDR: 96000000,
    collectedFundingIDR: 74400000,
    beneficiariesTarget: '240 Balita & Ibu Hamil Dhuafa',
    costPerUnitIDR: 400000,
    unitName: 'Paket Medis & MPASI',
    shariaVerificationCode: 'LKC-DD/NF-2026-03',
    expectedSroiMultiplier: '94% Pemulihan Gizi',
  },
  {
    id: 'prog-sdg2-pangan',
    title: 'Lumbung Pangan Wakaf Produktif & Sembako Lansia',
    sdgNumber: 2,
    sdgLabel: 'SDG 2 · Tanpa Kelaparan',
    maqasidPillar: 'Hifzh an-Nasl (Keluarga & Generasi)',
    partnerAmil: 'LAZISMU',
    region: 'Kebumen & Banyumas, Jawa Tengah',
    category: 'food',
    targetFundingIDR: 85000000,
    collectedFundingIDR: 67150000,
    beneficiariesTarget: '340 Keluarga Lansia & Yatim',
    costPerUnitIDR: 250000,
    unitName: 'Paket Pangan Bulanan',
    shariaVerificationCode: 'LZ-MU/PG-2026-02',
    expectedSroiMultiplier: '100% Ketahanan Kalori',
  },
];

export const SmartSdgsHub: React.FC<SmartSdgsHubProps> = ({
  assets,
  totalBalanceIDR,
  zakatReserveIDR,
  disbursedRecords,
  tradingConfig,
  theme,
  language,
  onDisburseZakat,
  onRequestBiometric,
  onRecordCommitToBlockchain,
  onNavigateToTab,
}) => {
  const [activeView, setActiveView] = useState<SdgSubView>('matrix');
  const [selectedSdgId, setSelectedSdgId] = useState<string>('sdg-1');

  // Simulator State
  const [extraInfaqPct, setExtraInfaqPct] = useState<number>(2.5); // Optional extra auto-infaq above mandatory 2.5% zakat
  const [oneTimeEndowmentIDR, setOneTimeEndowmentIDR] = useState<number>(2500000);
  const [mixUmkm, setMixUmkm] = useState<number>(35);
  const [mixEdu, setMixEdu] = useState<number>(25);
  const [mixHealth, setMixHealth] = useState<number>(15);
  const [mixGreen, setMixGreen] = useState<number>(15);
  const [mixFood, setMixFood] = useState<number>(10);

  // Programs Filter & Disburse State
  const [programFilter, setProgramFilter] = useState<ProgramCategoryFilter>('all');
  const [programSearch, setProgramSearch] = useState<string>('');
  const [fundedProgramsMap, setFundedProgramsMap] = useState<Record<string, number>>({});
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isRecordingBlockchain, setIsRecordingBlockchain] = useState<boolean>(false);
  const [isCorporatePdfModalOpen, setIsCorporatePdfModalOpen] = useState<boolean>(false);

  // AI Advisor State
  const [strategyPreset, setStrategyPreset] = useState<string>('balanced_maqasid');
  const [customAiQuestion, setCustomAiQuestion] = useState<string>('');
  const [aiResponse, setAiResponse] = useState<AiSdgAdvisorResponse | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const isDark = theme === 'dark';

  const formatIDR = (val: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(val);

  const formatCompactIDR = (val: number) => {
    if (val >= 1000000000) return `Rp ${(val / 1000000000).toFixed(2)} M`;
    if (val >= 1000000) return `Rp ${(val / 1000000).toFixed(1)} Jt`;
    return formatIDR(val);
  };

  // Real baseline data derived from user portfolio & zakat history
  const totalHistoricalDisbursed = useMemo(
    () => disbursedRecords.reduce((sum, r) => sum + r.amountIDR, 0),
    [disbursedRecords]
  );

  // Estimate PoS green asset share from assets list
  const posGreenAssetsCount = useMemo(
    () => assets.filter((a) => a.assetType === 'pos-utility').length,
    [assets]
  );

  const annualEstimatedBotProfitIDR = useMemo(() => {
    const dailyRate = tradingConfig.dailyTargetPercent / 100;
    return Math.round(tradingConfig.allocatedCapitalIDR * dailyRate * 260); // 260 active trading days
  }, [tradingConfig]);

  // Normalized simulator percentages so ratios always sum nicely
  const mixSum = Math.max(1, mixUmkm + mixEdu + mixHealth + mixGreen + mixFood);
  const normMix = useMemo(
    () => ({
      umkm: mixUmkm / mixSum,
      edu: mixEdu / mixSum,
      health: mixHealth / mixSum,
      green: mixGreen / mixSum,
      food: mixFood / mixSum,
    }),
    [mixUmkm, mixEdu, mixHealth, mixGreen, mixFood, mixSum]
  );

  const projectedAnnualSdgCapitalIDR = useMemo(() => {
    const zakatMandatoryAnnual = Math.round(totalBalanceIDR * 0.025);
    const botExtraAnnual = Math.round(annualEstimatedBotProfitIDR * (extraInfaqPct / 100));
    return zakatReserveIDR + zakatMandatoryAnnual + botExtraAnnual + oneTimeEndowmentIDR;
  }, [totalBalanceIDR, zakatReserveIDR, annualEstimatedBotProfitIDR, extraInfaqPct, oneTimeEndowmentIDR]);

  // Quantified real-world SDG metrics
  const simulatorOutcomes = useMemo(() => {
    const umkmCapital = projectedAnnualSdgCapitalIDR * normMix.umkm;
    const eduCapital = projectedAnnualSdgCapitalIDR * normMix.edu;
    const healthCapital = projectedAnnualSdgCapitalIDR * normMix.health;
    const greenCapital = projectedAnnualSdgCapitalIDR * normMix.green;
    const foodCapital = projectedAnnualSdgCapitalIDR * normMix.food;

    const umkmUnits = Number((umkmCapital / 3500000).toFixed(1));
    const scholarshipCount = Math.round(eduCapital / 1500000);
    const healthPackages = Math.round(healthCapital / 400000);
    const cleanWaterLiters = Math.round((greenCapital / 10000) * 45);
    const foodPackages = Math.round(foodCapital / 250000);
    const totalPeopleImpacted =
      Math.round(umkmUnits * 4) +
      scholarshipCount +
      healthPackages +
      Math.round(cleanWaterLiters / 180) +
      Math.round(foodPackages * 2);

    // Carbon savings from holding energy-efficient PoS assets instead of PoW mining equivalents
    const carbonOffsetKg = Math.round((totalBalanceIDR * 0.16) / 100000) + Math.round(greenCapital / 22000);

    return {
      umkmUnits,
      scholarshipCount,
      healthPackages,
      cleanWaterLiters,
      foodPackages,
      totalPeopleImpacted,
      carbonOffsetKg,
    };
  }, [projectedAnnualSdgCapitalIDR, normMix, totalBalanceIDR]);

  // 6 Core SDG Alignment Matrix
  const sdgGoalsMatrix: SmartSdgGoalItem[] = useMemo(
    () => [
      {
        id: 'sdg-1',
        sdgNumber: 1,
        sdgCode: 'SDG 1',
        title: 'Pengentasan Kemiskinan Ekstrem',
        englishTitle: 'No Poverty',
        maqasidPillar: 'Hifzh al-Mal (Perlindungan Harta)',
        shariaInstrument: 'Zakat Maal Produktif & Dana Cadangan 2.5%',
        accentHex: '#e11d48',
        portfolioCoveragePct: Math.min(98, Math.round(58 + normMix.umkm * 100)),
        communityBenchmarkPct: 68,
        allocatedAnnualIDR: Math.round(projectedAnnualSdgCapitalIDR * (normMix.umkm * 0.65 + normMix.food * 0.35)),
        unitLabel: 'Jiwa Terlindungi',
        userImpactUnits: Math.max(1, Math.round((projectedAnnualSdgCapitalIDR * 0.28) / 625000)),
        description:
          'Redistribusi kekayaan bersih yang telah mencapai nishab 85g emas untuk memastikan keluarga fakir dan miskin memenuhi kebutuhan primer (Hadil Kifayah).',
        targetIndicator: 'Target TPB 1.2 · Pengurangan separuh penduduk miskin multidimensi',
      },
      {
        id: 'sdg-8',
        sdgNumber: 8,
        sdgCode: 'SDG 8',
        title: 'Kemandirian UMKM & Pekerjaan Layak',
        englishTitle: 'Decent Work & Economic Growth',
        maqasidPillar: 'Hifzh al-Mal (Perlindungan Harta)',
        shariaInstrument: 'Modal Kerja Bergulir Tanpa Riba & Qardhul Hasan',
        accentHex: '#059669',
        portfolioCoveragePct: Math.min(99, Math.round(52 + normMix.umkm * 115)),
        communityBenchmarkPct: 64,
        allocatedAnnualIDR: Math.round(projectedAnnualSdgCapitalIDR * normMix.umkm),
        unitLabel: 'Unit UMKM',
        userImpactUnits: simulatorOutcomes.umkmUnits,
        description:
          'Transformasi mustahik menjadi munfiq berdikari melalui penyediaan gerobak usaha, alat produksi higienis, serta pembiayaan Qardhul Hasan bebas bunga.',
        targetIndicator: 'Target TPB 8.3 · Formalisasi dan pertumbuhan usaha mikro syariah',
      },
      {
        id: 'sdg-4',
        sdgNumber: 4,
        sdgCode: 'SDG 4',
        title: 'Pendidikan Inklusif & Literasi 3T',
        englishTitle: 'Quality Education',
        maqasidPillar: 'Hifzh al-Aql (Perlindungan Akal)',
        shariaInstrument: 'Beasiswa Asnaf Fisabilillah & Wakaf Pendidikan',
        accentHex: '#0284c7',
        portfolioCoveragePct: Math.min(97, Math.round(48 + normMix.edu * 120)),
        communityBenchmarkPct: 61,
        allocatedAnnualIDR: Math.round(projectedAnnualSdgCapitalIDR * normMix.edu),
        unitLabel: 'Santri & Siswa',
        userImpactUnits: simulatorOutcomes.scholarshipCount,
        description:
          'Pembiayaan SPP santri tahfidz, perangkat belajar digital, serta pelatihan literasi keuangan syariah di wilayah Terdepan, Terluar, dan Tertinggal (3T).',
        targetIndicator: 'Target TPB 4.1 · Pendidikan dasar dan menengah bermutu merata',
      },
      {
        id: 'sdg-3',
        sdgNumber: 3,
        sdgCode: 'SDG 3',
        title: 'Kesehatan Ibu-Anak & Zero Stunting',
        englishTitle: 'Good Health & Well-Being',
        maqasidPillar: 'Hifzh an-Nafs (Perlindungan Jiwa)',
        shariaInstrument: 'Layanan Klinik Dhuafa & Paket Gizi Darurat',
        accentHex: '#16a34a',
        portfolioCoveragePct: Math.min(95, Math.round(45 + normMix.health * 130)),
        communityBenchmarkPct: 56,
        allocatedAnnualIDR: Math.round(projectedAnnualSdgCapitalIDR * normMix.health),
        unitLabel: 'Paket Medis',
        userImpactUnits: simulatorOutcomes.healthPackages,
        description:
          'Perlindungan jiwa bagi pasien prasejahtera melalui layanan rumah sehat bebas biaya, imunisasi, dan makanan pendamping ASI untuk mencegah stunting.',
        targetIndicator: 'Target TPB 3.2 · Mengakhiri malnutrisi dan kematian balita',
      },
      {
        id: 'sdg-6-7',
        sdgNumber: 7,
        sdgCode: 'SDG 6·7·13',
        title: 'Air Bersih, Energi Surya & Kripto PoS Hijau',
        englishTitle: 'Clean Water, Renewable Energy & Climate',
        maqasidPillar: "Hifzh al-Bi'ah (Kelestarian Alam)",
        shariaInstrument: `Wakaf Pompa Surya & ${posGreenAssetsCount} Aset Kripto PoS Hemat Energi`,
        accentHex: '#0d9488',
        portfolioCoveragePct: Math.min(99, Math.round(62 + normMix.green * 110)),
        communityBenchmarkPct: 59,
        allocatedAnnualIDR: Math.round(projectedAnnualSdgCapitalIDR * normMix.green),
        unitLabel: 'kg CO2 Dicegah',
        userImpactUnits: simulatorOutcomes.carbonOffsetKg,
        description:
          'Kombinasi pembangunan sumur bor tenaga surya di desa kering dan pemilihan aset kripto Proof-of-Stake (Cardano, Algorand, Ethereum) yang menekan jejak karbon 99%.',
        targetIndicator: 'Target TPB 6.1 & 7.2 · Akses air aman dan energi terbarukan',
      },
      {
        id: 'sdg-2',
        sdgNumber: 2,
        sdgCode: 'SDG 2',
        title: 'Ketahanan Pangan & Lumbung Wakaf',
        englishTitle: 'Zero Hunger',
        maqasidPillar: 'Hifzh an-Nasl (Keluarga & Generasi)',
        shariaInstrument: 'Sembako Rutin & Wakaf Pertanian Organik',
        accentHex: '#d97706',
        portfolioCoveragePct: Math.min(95, Math.round(44 + normMix.food * 140)),
        communityBenchmarkPct: 58,
        allocatedAnnualIDR: Math.round(projectedAnnualSdgCapitalIDR * normMix.food),
        unitLabel: 'Paket Pangan',
        userImpactUnits: simulatorOutcomes.foodPackages,
        description:
          'Menjamin ketahanan gizi keluarga lansia dan yatim piatu melalui distribusi bahan pangan pokok bersumber dari petani lokal binaan amil resmi.',
        targetIndicator: 'Target TPB 2.1 · Akses pangan bergizi sepanjang tahun',
      },
    ],
    [normMix, projectedAnnualSdgCapitalIDR, simulatorOutcomes, posGreenAssetsCount]
  );

  const selectedSdg = useMemo(
    () => sdgGoalsMatrix.find((g) => g.id === selectedSdgId) || sdgGoalsMatrix[0],
    [sdgGoalsMatrix, selectedSdgId]
  );

  const radarChartData = useMemo(
    () =>
      sdgGoalsMatrix.map((g) => ({
        subject: g.sdgCode,
        portofolioAnda: g.portfolioCoveragePct,
        rataKomunitas: g.communityBenchmarkPct,
      })),
    [sdgGoalsMatrix]
  );

  const barChartData = useMemo(
    () => [
      { name: 'UMKM (SDG 8)', danaJuta: Number(((projectedAnnualSdgCapitalIDR * normMix.umkm) / 1000000).toFixed(2)) },
      { name: 'Edukasi (SDG 4)', danaJuta: Number(((projectedAnnualSdgCapitalIDR * normMix.edu) / 1000000).toFixed(2)) },
      { name: 'Medis (SDG 3)', danaJuta: Number(((projectedAnnualSdgCapitalIDR * normMix.health) / 1000000).toFixed(2)) },
      { name: 'Hijau (SDG 6/7)', danaJuta: Number(((projectedAnnualSdgCapitalIDR * normMix.green) / 1000000).toFixed(2)) },
      { name: 'Pangan (SDG 2)', danaJuta: Number(((projectedAnnualSdgCapitalIDR * normMix.food) / 1000000).toFixed(2)) },
    ],
    [projectedAnnualSdgCapitalIDR, normMix]
  );

  const filteredPrograms = useMemo(() => {
    return CURATED_PROGRAMS.filter((p) => {
      const matchCat = programFilter === 'all' || p.category === programFilter;
      const q = programSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.partnerAmil.toLowerCase().includes(q) ||
        p.sdgLabel.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [programFilter, programSearch]);

  const applyPresetMix = (preset: 'balanced' | 'poverty' | 'education' | 'ecology') => {
    if (preset === 'balanced') {
      setMixUmkm(35);
      setMixEdu(25);
      setMixHealth(15);
      setMixGreen(15);
      setMixFood(10);
    } else if (preset === 'poverty') {
      setMixUmkm(45);
      setMixEdu(15);
      setMixHealth(15);
      setMixGreen(5);
      setMixFood(20);
    } else if (preset === 'education') {
      setMixUmkm(20);
      setMixEdu(45);
      setMixHealth(15);
      setMixGreen(10);
      setMixFood(10);
    } else {
      setMixUmkm(20);
      setMixEdu(20);
      setMixHealth(15);
      setMixGreen(35);
      setMixFood(10);
    }
  };

  // Call Gemini Interactions API backend for Smart SDGs Advisory
  const handleRunAiAdvisor = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/sdgs/smart-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalBalanceIDR,
          zakatReserveIDR,
          disbursedTotalIDR: totalHistoricalDisbursed,
          activeStrategyPreset: strategyPreset,
          customQuestion: customAiQuestion.trim(),
          focusSdgs: sdgGoalsMatrix.map((g) => ({
            code: g.sdgCode,
            title: g.title,
            coveragePct: g.portfolioCoveragePct,
          })),
          language,
        }),
      });

      const payload = await res.json();
      if (!res.ok || !payload.success) {
        setAiError(
          payload?.message ||
            `Gagal memuat analisis AI (${res.status}). Periksa kunci API pada Settings > Secrets.`
        );
        return;
      }

      setAiResponse(payload.data as AiSdgAdvisorResponse);
    } catch (err: any) {
      setAiError(err?.message || 'Koneksi ke server penasihat AI SDGs gagal.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiMixToSimulator = () => {
    if (!aiResponse?.allocationMix) return;
    const m = aiResponse.allocationMix;
    setMixUmkm(Math.round(m.umkmProduktifPct));
    setMixEdu(Math.round(m.pendidikanSantriPct));
    setMixHealth(Math.round(m.kesehatanGiziPct));
    setMixGreen(Math.round(m.airEnergiHijauPct));
    setMixFood(Math.round(m.panganDaruratPct));
    setActiveView('simulator');
    setActionFeedback('Rasio alokasi optimal dari Gemini AI telah diterapkan ke Simulator Berdaya.');
    setTimeout(() => setActionFeedback(null), 5000);
  };

  // Record SDG Empowerment Charter to PoSS Blockchain Ledger
  const handleCommitCharterToBlockchain = async () => {
    if (!onRecordCommitToBlockchain) return;
    setIsRecordingBlockchain(true);
    try {
      const charterSummary = `Piagam SDGs Cerdas Berdaya: Target Tahunan ${formatIDR(
        projectedAnnualSdgCapitalIDR
      )} | Dampak ${simulatorOutcomes.totalPeopleImpacted} Jiwa | Rasio UMKM ${Math.round(
        normMix.umkm * 100
      )}% · Edukasi ${Math.round(normMix.edu * 100)}% · Hijau ${Math.round(normMix.green * 100)}%`;

      const encrypted = await encryptDataE2E(charterSummary);
      const pseudoHex = (len: number) =>
        '0x' +
        Array.from(crypto.getRandomValues(new Uint8Array(len / 2)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

      const syntheticGoal: ShariaFinancialGoal = {
        id: 'sdg-charter-' + Date.now(),
        title: `Piagam SDGs Berdaya (${simulatorOutcomes.totalPeopleImpacted} Jiwa)`,
        category: 'waqf_jariyah',
        targetAmountIDR: projectedAnnualSdgCapitalIDR,
        allocatedBalanceIDR: zakatReserveIDR,
        targetDeadlineYear: new Date().getFullYear() + 1,
        monthlyDcaIDR: Math.round(projectedAnnualSdgCapitalIDR / 12),
        expectedAnnualYieldPercent: extraInfaqPct,
        shariaVehicle: 'Zakat Produktif, CWLS Wakaf & Green PoS',
        iconName: 'Globe2',
        description: charterSummary,
      };

      onRecordCommitToBlockchain({
        goal: syntheticGoal,
        projectedDateFormatted: `Desember ${new Date().getFullYear() + 1}`,
        accumulatedFundsIDR: projectedAnnualSdgCapitalIDR,
        cipherText: encrypted.cipher,
        signature: encrypted.sig || pseudoHex(32),
        merkleRoot: pseudoHex(64),
        txHash: pseudoHex(64),
      });

      setActionFeedback(
        'Piagam komitmen SDGs Cerdas Berdaya berhasil dienkripsi (AES-GCM) dan dicatat ke Ledger PoSS.'
      );
      setTimeout(() => setActionFeedback(null), 6000);
    } finally {
      setIsRecordingBlockchain(false);
    }
  };

  // Disburse to a specific curated SDG program
  const handleFundProgram = (prog: SdgEmpowermentProgram) => {
    const unitAmount = prog.costPerUnitIDR;
    const executeDisburse = () => {
      const instCode = prog.partnerAmil.includes('BAZNAS')
        ? 'BAZNAS'
        : prog.partnerAmil.includes('Dompet')
        ? 'DOMPET_DHUAFA'
        : prog.partnerAmil.includes('Rumah')
        ? 'RUMAH_ZAKAT'
        : 'LAZISMU';
      const now = new Date();
      const txHash =
        '0x' +
        Array.from(crypto.getRandomValues(new Uint8Array(32)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

      onDisburseZakat({
        receiptNumber: `BSZ-SDG-${now.getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        institution: instCode,
        institutionName: prog.partnerAmil,
        amountIDR: unitAmount,
        donorName: 'Muzakki FinanceCity Islamicity',
        programTarget: `${prog.sdgLabel} — ${prog.title}`,
        timestamp: now.toISOString(),
        txHash,
        shariaVerification: `${prog.shariaVerificationCode} · ${prog.maqasidPillar}`,
        taxDeductible: true,
        legalReference: 'UU RI No. 23 Tahun 2011 Pasal 22 & PSAK 109',
      });
      setFundedProgramsMap((prev) => ({
        ...prev,
        [prog.id]: (prev[prog.id] || 0) + unitAmount,
      }));
      setActionFeedback(
        `Berhasil menyalurkan ${formatIDR(unitAmount)} (1 ${prog.unitName}) untuk "${prog.title}" via ${prog.partnerAmil}.`
      );
      setTimeout(() => setActionFeedback(null), 6000);
    };

    if (onRequestBiometric) {
      onRequestBiometric(executeDisburse, `Otorisasi Penyaluran ${prog.sdgLabel}`);
    } else {
      executeDisburse();
    }
  };

  // Official SDG Impact Report PDF Export
  const handleDownloadSdgReportPdf = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 38, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('FINANCECITY AL ISLAMICITY — LAPORAN SDGs CERDAS BERDAYA', 14, 17);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      'Penyelarasan Maqasid Al-Shariah × 17 Tujuan Pembangunan Berkelanjutan (TPB / UN SDGs)',
      14,
      25
    );
    doc.text(`Tanggal Terbit: ${new Date().toLocaleDateString('id-ID')} · Standar PSAK 109 & AAOIFI`, 14, 32);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('1. RINGKASAN KAPITAL BERDAYA & PROYEKSI DAMPAK TAHUNAN', 14, 48);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Total Portofolio Aset Syariah: ${formatIDR(totalBalanceIDR)}`, 14, 56);
    doc.text(`Cadangan Zakat Maal Aktif: ${formatIDR(zakatReserveIDR)}`, 14, 62);
    doc.text(`Dana Berdaya Terproyeksi (12 Bulan): ${formatIDR(projectedAnnualSdgCapitalIDR)}`, 14, 68);
    doc.text(
      `Estimasi Penerima Manfaat: ${simulatorOutcomes.totalPeopleImpacted} Jiwa · ${simulatorOutcomes.umkmUnits} Unit UMKM · ${simulatorOutcomes.carbonOffsetKg} kg CO2 Dicegah`,
      14,
      74
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('2. MATRIKS SINERGI MAQASID AL-SHARIAH & UN SDGs', 14, 88);

    let y = 96;
    sdgGoalsMatrix.forEach((item) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(
        `${item.sdgCode} — ${item.title} (${item.portfolioCoveragePct}% Keselarasan)`,
        14,
        y
      );
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Maqasid: ${item.maqasidPillar} · Alokasi: ${formatIDR(item.allocatedAnnualIDR)} · Estimasi: ${item.userImpactUnits} ${item.unitLabel}`,
        18,
        y + 5
      );
      y += 13;
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('3. KOMPOSISI DISTRIBUSI SIMULATOR BERDAYA', 14, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `UMKM Produktif: ${Math.round(normMix.umkm * 100)}% | Pendidikan 3T: ${Math.round(
        normMix.edu * 100
      )}% | Kesehatan & Stunting: ${Math.round(normMix.health * 100)}% | Air & Energi Surya: ${Math.round(
        normMix.green * 100
      )}% | Pangan: ${Math.round(normMix.food * 100)}%`,
      14,
      y + 13
    );

    doc.save(`FinanceCity-SDGs-Cerdas-Berdaya-${Date.now()}.pdf`);
    setActionFeedback('Laporan SDGs Cerdas Berdaya (PDF) berhasil diunduh.');
    setTimeout(() => setActionFeedback(null), 4000);
  };

  return (
    <div id="smart-sdgs-hub" className="space-y-6">
      {/* Top Header */}
      <div
        className={`rounded-xl border p-6 ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mb-1">
              Maqasid Al-Shariah · Tujuan Pembangunan Berkelanjutan · Standar BAZNAS & AAOIFI
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              Pusat SDGs Cerdas Berdaya
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
              Mengubah portofolio aset digital halal, cadangan zakat 2.5%, dan wakaf produktif menjadi dampak sosial
              serta lingkungan yang terukur, teraudit, dan tercatat di ledger PoSS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              id="sdgs-export-corporate-esg-btn"
              onClick={() => setIsCorporatePdfModalOpen(true)}
              className={`px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 ${
                isDark
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
                  : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Laporan ESG Korporat (PDF · PoSS)</span>
            </button>
            <button
              id="sdgs-export-pdf-btn"
              onClick={handleDownloadSdgReportPdf}
              className={`px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 ${
                isDark
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
                  : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800'
              }`}
            >
              <FileDown className="w-4 h-4 text-emerald-500" />
              <span>Ringkasan SDGs PDF</span>
            </button>
            <button
              id="sdgs-go-ai-btn"
              onClick={() => setActiveView('ai_advisor')}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500"
            >
              <Sparkles className="w-4 h-4" />
              <span>Optimasi Strategi AI</span>
            </button>
          </div>
        </div>

        {/* Sub-view Segmented Control */}
        <div
          className={`mt-6 pt-5 border-t flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div
            className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              id="sdg-tab-matrix"
              onClick={() => setActiveView('matrix')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'matrix'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Peta Sinergi Maqasid</span>
            </button>
            <button
              id="sdg-tab-simulator"
              onClick={() => setActiveView('simulator')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'simulator'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Simulator Berdaya</span>
            </button>
            <button
              id="sdg-tab-ai"
              onClick={() => setActiveView('ai_advisor')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'ai_advisor'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Penasihat AI SDGs</span>
            </button>
            <button
              id="sdg-tab-programs"
              onClick={() => setActiveView('programs')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'programs'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sprout className="w-3.5 h-3.5" />
              <span>Program Desa Berdaya 3T</span>
            </button>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Portofolio: {formatCompactIDR(totalBalanceIDR)} · Cadangan Zakat: {formatIDR(zakatReserveIDR)}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {actionFeedback && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium ${
            isDark
              ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
          <button
            onClick={() => setActionFeedback(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className={`rounded-xl border p-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">Dana Berdaya Terproyeksi (12B)</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-2 text-emerald-600 dark:text-emerald-400">
            {formatIDR(projectedAnnualSdgCapitalIDR)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Zakat 2.5% · Infaq Bot {extraInfaqPct}% · Hibah
          </div>
        </div>

        <div
          className={`rounded-xl border p-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">Estimasi Penerima Manfaat</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-2">
            {simulatorOutcomes.totalPeopleImpacted.toLocaleString('id-ID')}{' '}
            <span className="text-sm font-medium text-slate-500">Jiwa</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {simulatorOutcomes.scholarshipCount} Santri · {simulatorOutcomes.healthPackages} Paket Medis
          </div>
        </div>

        <div
          className={`rounded-xl border p-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">UMKM & Ekonomi Produktif</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-2">
            {simulatorOutcomes.umkmUnits}{' '}
            <span className="text-sm font-medium text-slate-500">Unit Berdikari</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            SDG 8 · Modal Qardhul Hasan Bebas Riba
          </div>
        </div>

        <div
          className={`rounded-xl border p-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">Reduksi Emisi & Air Bersih</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-2 text-teal-600 dark:text-teal-400">
            {simulatorOutcomes.carbonOffsetKg.toLocaleString('id-ID')}{' '}
            <span className="text-sm font-medium text-slate-500">kg CO2</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
            {simulatorOutcomes.cleanWaterLiters.toLocaleString('id-ID')} L Air Bersih · {posGreenAssetsCount} Token PoS
          </div>
        </div>
      </div>

      {/* VIEW 1: Peta Sinergi Maqasid × SDGs */}
      {activeView === 'matrix' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left 7 cols: Data Grid Table */}
          <div
            className={`lg:col-span-7 rounded-xl border overflow-hidden flex flex-col ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Matriks Keselarasan Portofolio terhadap SDGs</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pilih salah satu sasaran untuk meninjau dalil Maqasid Syariah dan kontribusi aset Anda.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">6 Pilar Utama</span>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left text-xs">
                <thead
                  className={`border-b ${
                    isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <tr>
                    <th className="py-3 px-4 font-semibold">Tujuan SDGs</th>
                    <th className="py-3 px-4 font-semibold">Pilar Maqasid</th>
                    <th className="py-3 px-4 font-semibold text-right">Alokasi / Tahun</th>
                    <th className="py-3 px-4 font-semibold text-right">Skor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sdgGoalsMatrix.map((goal) => {
                    const isSelected = goal.id === selectedSdg.id;
                    return (
                      <tr
                        key={goal.id}
                        onClick={() => setSelectedSdgId(goal.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? isDark
                              ? 'bg-emerald-950/30'
                              : 'bg-emerald-50/70'
                            : isDark
                            ? 'hover:bg-slate-800/50'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {goal.sdgCode} · {goal.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {goal.shariaInstrument}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          {goal.maqasidPillar.split(' (')[0]}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                          {formatCompactIDR(goal.allocatedAnnualIDR)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                          {goal.portfolioCoveragePct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right 5 cols: Radar Visual + Selected SDG Detail */}
          <div
            className={`lg:col-span-5 rounded-xl border p-5 flex flex-col justify-between ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Perbandingan vs Rata-Rata Komunitas</h3>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  Indeks Maqasid
                </span>
              </div>

              <div className="h-56 w-full mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarChartData}>
                    <PolarGrid stroke={isDark ? '#334155' : '#e2e8f0'} />
                    <PolarAngleAxis
                      dataKey="subject"
                      tick={{ fill: isDark ? '#cbd5e1' : '#475569', fontSize: 11 }}
                    />
                    <PolarRadiusAxis
                      angle={30}
                      domain={[0, 100]}
                      tick={{ fill: isDark ? '#64748b' : '#94a3b8', fontSize: 10 }}
                    />
                    <Radar
                      name="Portofolio Anda"
                      dataKey="portofolioAnda"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.3}
                    />
                    <Radar
                      name="Rata-Rata Komunitas"
                      dataKey="rataKomunitas"
                      stroke="#64748b"
                      fill="#64748b"
                      fillOpacity={0.15}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#1e293b' : '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="pt-4 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                {selectedSdg.sdgCode} · {selectedSdg.maqasidPillar}
              </div>
              <h4 className="text-sm font-bold">{selectedSdg.title}</h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {selectedSdg.description}
              </p>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums pt-1">
                {selectedSdg.targetIndicator} · Estimasi: {selectedSdg.userImpactUnits} {selectedSdg.unitLabel}
              </div>
              <div className="pt-2 flex items-center gap-2">
                <button
                  onClick={() => setActiveView('programs')}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span>Salurkan ke Program Terkait</span>
                </button>
                <button
                  onClick={() => setActiveView('simulator')}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                    isDark
                      ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                      : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  Ubah Bobot Simulator
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: Simulator Alokasi Berdaya */}
      {activeView === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls Left */}
          <div
            className={`lg:col-span-6 rounded-xl border p-6 space-y-5 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold">Konfigurasi Kontribusi & Bobot Dampak</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Atur porsi sedekah otomatis dari imbal hasil bot serta distribusi 5 sektor SDGs.
                </p>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => applyPresetMix('balanced')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                  isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                }`}
              >
                Seimbang Maqasid
              </button>
              <button
                onClick={() => applyPresetMix('poverty')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                  isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                }`}
              >
                Prioritas Entaskan Kemiskinan
              </button>
              <button
                onClick={() => applyPresetMix('education')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                  isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                }`}
              >
                Fokus Pendidikan 3T
              </button>
              <button
                onClick={() => applyPresetMix('ecology')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                  isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                }`}
              >
                Air Bersih & Energi Surya
              </button>
            </div>

            {/* Sliders */}
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>Infaq Otomatis Tambahan dari Profit Bot (di atas Zakat 2.5%)</span>
                  <span className="font-mono tabular-nums text-emerald-500">{extraInfaqPct.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={extraInfaqPct}
                  onChange={(e) => setExtraInfaqPct(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>Tambahan Wakaf Tunai / Hibah Tahunan</span>
                  <span className="font-mono tabular-nums text-emerald-500">{formatIDR(oneTimeEndowmentIDR)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={25000000}
                  step={500000}
                  value={oneTimeEndowmentIDR}
                  onChange={(e) => setOneTimeEndowmentIDR(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Proporsi Penyaluran 5 Sektor (otomatis ternormalisasi ke 100%)
                </div>

                {[
                  { label: 'SDG 8 · UMKM Bebas Riba', value: mixUmkm, setter: setMixUmkm, pct: Math.round(normMix.umkm * 100) },
                  { label: 'SDG 4 · Beasiswa Santri 3T', value: mixEdu, setter: setMixEdu, pct: Math.round(normMix.edu * 100) },
                  { label: 'SDG 3 · Klinik & Cegah Stunting', value: mixHealth, setter: setMixHealth, pct: Math.round(normMix.health * 100) },
                  { label: 'SDG 6·7 · Sumur Surya & Hijau', value: mixGreen, setter: setMixGreen, pct: Math.round(normMix.green * 100) },
                  { label: 'SDG 2 · Ketahanan Pangan', value: mixFood, setter: setMixFood, pct: Math.round(normMix.food * 100) },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span>{row.label}</span>
                      <span className="font-mono tabular-nums font-semibold">{row.pct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={5}
                      value={row.value}
                      onChange={(e) => row.setter(Number(e.target.value))}
                      className="w-full accent-emerald-600"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2.5">
              <button
                id="sdg-commit-ledger-btn"
                onClick={handleCommitCharterToBlockchain}
                disabled={isRecordingBlockchain}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isRecordingBlockchain ? 'Mengenkripsi...' : 'Catat Piagam ke Ledger PoSS'}</span>
              </button>
              <button
                onClick={() => onNavigateToTab('blockchain')}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                  isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                }`}
              >
                Lihat Ledger Blockchain
              </button>
            </div>
          </div>

          {/* Projection Output Right */}
          <div
            className={`lg:col-span-6 rounded-xl border p-6 flex flex-col justify-between ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div>
              <h2 className="text-base font-bold">Proyeksi Alokasi Dana & Output Terukur</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Simulasi realisasi 12 bulan ke depan dalam satuan Juta Rupiah (IDR).
              </p>

              <div className="h-64 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                    <XAxis dataKey="name" tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }} />
                    <YAxis tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: any) => [`Rp ${val} Juta`, 'Alokasi']}
                      contentStyle={{
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#1e293b' : '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="danaJuta" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Gerobak UMKM</div>
                <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                  {simulatorOutcomes.umkmUnits} Unit
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Beasiswa Santri</div>
                <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                  {simulatorOutcomes.scholarshipCount} Anak
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Paket Medis</div>
                <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                  {simulatorOutcomes.healthPackages} Paket
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Air Minum Bersih</div>
                <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                  {simulatorOutcomes.cleanWaterLiters.toLocaleString('id-ID')} L
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Sembako Pangan</div>
                <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                  {simulatorOutcomes.foodPackages} Paket
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Total Terdampak</div>
                <div className="text-base font-bold font-mono tabular-nums text-emerald-500 mt-0.5">
                  {simulatorOutcomes.totalPeopleImpacted} Jiwa
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: Penasihat AI SDGs Syariah (Real Gemini Interactions API) */}
      {activeView === 'ai_advisor' && (
        <div
          className={`rounded-xl border p-6 space-y-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold">Penasihat Strategi SDGs & Maqasid Berbasis AI</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Menghitung komposisi optimal Zakat Produktif, CWLS Wakaf, dan aset PoS hijau sesuai profil harta Anda.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4 space-y-3">
              <label className="block text-xs font-semibold">Fokus Strategi Utama</label>
              <select
                value={strategyPreset}
                onChange={(e) => setStrategyPreset(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-lg border text-xs font-medium ${
                  isDark
                    ? 'bg-slate-950 border-slate-700 text-slate-100'
                    : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              >
                <option value="balanced_maqasid">Keseimbangan 5 Pilar Maqasid Al-Shariah</option>
                <option value="poverty_umkm">Akselerasi Entaskan Kemiskinan & UMKM (SDG 1 & 8)</option>
                <option value="education_3t">Beasiswa Santri & Literasi Daerah 3T (SDG 4)</option>
                <option value="green_climate">Wakaf Energi Surya, Air & Kripto PoS (SDG 6, 7, 13)</option>
              </select>

              <label className="block text-xs font-semibold pt-2">Pertanyaan atau Prioritas Khusus</label>
              <textarea
                rows={4}
                value={customAiQuestion}
                onChange={(e) => setCustomAiQuestion(e.target.value)}
                placeholder="Contoh: Bagaimana mengoptimalkan Rp 8,7 juta cadangan zakat saya agar berdampak maksimal pada UMKM dan santri 3T?"
                className={`w-full p-3 rounded-lg border text-xs leading-relaxed ${
                  isDark
                    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder-slate-500'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
                }`}
              />

              <button
                id="sdg-run-ai-btn"
                onClick={handleRunAiAdvisor}
                disabled={aiLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{aiLoading ? 'Menyusun Rekomendasi...' : 'Buat Strategi SDGs Cerdas'}</span>
              </button>
            </div>

            <div className="md:col-span-8">
              {aiError && (
                <div
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    isDark
                      ? 'bg-rose-950/30 border-rose-800 text-rose-200'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Layanan AI Memerlukan Konfigurasi</span>
                  </div>
                  <p>{aiError}</p>
                </div>
              )}

              {!aiLoading && !aiError && !aiResponse && (
                <div
                  className={`p-6 rounded-xl border text-xs space-y-2 ${
                    isDark ? 'bg-slate-950/50 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Siap Menganalisis Portofolio Anda
                  </div>
                  <p className="leading-relaxed">
                    Klik tombol "Buat Strategi SDGs Cerdas" untuk menghasilkan rencana alokasi Zakat Produktif,
                    Wakaf Tunai, dan portofolio aset halal yang terhubung langsung ke indikator TPB/UN SDGs.
                  </p>
                </div>
              )}

              {aiLoading && (
                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 animate-pulse">
                  <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-3 w-full bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-3 w-5/6 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-24 w-full bg-slate-200 dark:bg-slate-800 rounded mt-3" />
                </div>
              )}

              {aiResponse && !aiLoading && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-emerald-500">
                        Sinergi Maqasid: {aiResponse.maqasidSynergyScore}/100
                      </div>
                      <h3 className="text-base font-bold mt-0.5">{aiResponse.headline}</h3>
                    </div>
                    <button
                      onClick={handleApplyAiMixToSimulator}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Terapkan Rasio AI ke Simulator</span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {aiResponse.emeraldGuidance}
                  </p>

                  {aiResponse.customAnswer && (
                    <div
                      className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
                        isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="font-semibold mb-1">Jawaban Khusus Pertanyaan Anda:</div>
                      <div>{aiResponse.customAnswer}</div>
                    </div>
                  )}

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {aiResponse.prioritySdgActions.map((act, idx) => (
                      <div key={idx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold">
                            SDG {act.sdgNumber} · {act.sdgTitle}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {act.maqasidPillar} · {act.shariaInstrument}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 mt-1">{act.actionStep}</p>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <div className="font-bold text-emerald-500">{act.recommendedAllocationPct}%</div>
                          <div className="text-[11px] text-slate-500">{act.estimatedBeneficiaries}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: Program Desa Berdaya 3T */}
      {activeView === 'programs' && (
        <div
          className={`rounded-xl border p-6 space-y-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold">Portofolio Program Desa Berdaya & Pemberdayaan 3T</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Salurkan dana langsung ke program terverifikasi BAZNAS, Dompet Dhuafa, Rumah Zakat, LAZISMU, dan Wakaf Salman.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={programSearch}
                  onChange={(e) => setProgramSearch(e.target.value)}
                  placeholder="Cari wilayah, lembaga, SDG..."
                  className={`pl-8 pr-3 py-1.5 rounded-lg border text-xs w-52 ${
                    isDark
                      ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder-slate-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Category Buttons */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'Semua Sektor' },
              { id: 'economic', label: 'UMKM & Ekonomi' },
              { id: 'education', label: 'Pendidikan 3T' },
              { id: 'environment', label: 'Air & Energi Surya' },
              { id: 'health', label: 'Kesehatan & Stunting' },
              { id: 'food', label: 'Pangan Wakaf' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setProgramFilter(tab.id as ProgramCategoryFilter)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  programFilter === tab.id
                    ? 'bg-emerald-600 text-white'
                    : isDark
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Program Rows */}
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredPrograms.map((prog) => {
              const extraFunded = fundedProgramsMap[prog.id] || 0;
              const currentTotal = prog.collectedFundingIDR + extraFunded;
              const progressPct = Math.min(100, Math.round((currentTotal / prog.targetFundingIDR) * 100));

              return (
                <div
                  key={prog.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {prog.sdgLabel} · {prog.partnerAmil} · {prog.maqasidPillar}
                    </div>
                    <h3 className="text-sm font-bold">{prog.title}</h3>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {prog.region}
                      </span>
                      <span>·</span>
                      <span>Target: {prog.beneficiariesTarget}</span>
                      <span>·</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        SROI: {prog.expectedSroiMultiplier}
                      </span>
                    </div>

                    <div className="pt-1.5">
                      <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 mb-1">
                        <span>Terkumpul {formatCompactIDR(currentTotal)}</span>
                        <span>
                          {progressPct}% dari {formatCompactIDR(prog.targetFundingIDR)}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-2 shrink-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      1 {prog.unitName}: <strong className="text-slate-900 dark:text-slate-100">{formatIDR(prog.costPerUnitIDR)}</strong>
                    </div>
                    <button
                      id={`fund-program-${prog.id}`}
                      onClick={() => handleFundProgram(prog)}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <HeartHandshake className="w-3.5 h-3.5" />
                      <span>Danai 1 {prog.unitName}</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {filteredPrograms.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Tidak ditemukan program yang sesuai dengan filter atau kata kunci pencarian.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Corporate Auditee Blockchain-Verified SDGs & ESG Report PDF Modal */}
      <CorporateSdgEsgPdfModal
        isOpen={isCorporatePdfModalOpen}
        onClose={() => setIsCorporatePdfModalOpen(false)}
        assets={assets}
        totalBalanceIDR={totalBalanceIDR}
        zakatReserveIDR={zakatReserveIDR}
        projectedAnnualSdgCapitalIDR={projectedAnnualSdgCapitalIDR}
        disbursedRecords={disbursedRecords}
        sdgGoalsMatrix={sdgGoalsMatrix}
        esgMetrics={{
          carbonOffsetKg: simulatorOutcomes.carbonOffsetKg,
          cleanWaterLiters: simulatorOutcomes.cleanWaterLiters,
          totalPeopleImpacted: simulatorOutcomes.totalPeopleImpacted,
          umkmUnits: simulatorOutcomes.umkmUnits,
          scholarshipCount: simulatorOutcomes.scholarshipCount,
        }}
        theme={theme}
        language={language}
        onRequestBiometric={onRequestBiometric}
        onRecordCommitToBlockchain={onRecordCommitToBlockchain}
        onNavigateToTab={onNavigateToTab}
      />
    </div>
  );
};
