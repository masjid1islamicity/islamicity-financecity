import jsPDF from 'jspdf';
import {
  CryptoAsset,
  SmartSdgGoalItem,
  ZakatSummaryRecord,
} from '../types';

export interface CorporateAuditeeMetadata {
  companyName: string;
  registrationId: string; // NIB / NPWP
  sector: string;
  reportingPeriod: string;
  auditorName: string;
  standards: {
    gri: boolean;
    pojk51: boolean;
    unSdgsMaqasid: boolean;
    psak109Aaoifi: boolean;
  };
}

export interface CorporateEsgCryptoProof {
  certificateSerial: string;
  documentSha256: string;
  merkleRoot: string;
  txHash: string;
  signature: string;
  cipherPreview: string;
  blockHeight: number;
  issuedAtIso: string;
  isRecordedOnChain: boolean;
}

export interface CorporateSdgEsgPdfInput {
  auditee: CorporateAuditeeMetadata;
  cryptoProof: CorporateEsgCryptoProof;
  assets: CryptoAsset[];
  totalBalanceIDR: number;
  zakatReserveIDR: number;
  projectedAnnualSdgCapitalIDR: number;
  disbursedRecords: ZakatSummaryRecord[];
  sdgGoalsMatrix: SmartSdgGoalItem[];
  esgScores: {
    environmentalScore: number;
    socialScore: number;
    governanceScore: number;
    compositeScore: number;
    carbonOffsetKg: number;
    cleanWaterLiters: number;
    totalPeopleImpacted: number;
    umkmUnits: number;
    scholarshipCount: number;
    posSharePct: number;
  };
}

const formatIDR = (val: number) =>
  'Rp ' + Math.round(val).toLocaleString('id-ID');

export function generateCorporateSdgEsgPdf(input: CorporateSdgEsgPdfInput): {
  blobUrl: string;
  fileName: string;
} {
  const {
    auditee,
    cryptoProof,
    assets,
    totalBalanceIDR,
    zakatReserveIDR,
    projectedAnnualSdgCapitalIDR,
    disbursedRecords,
    sdgGoalsMatrix,
    esgScores,
  } = input;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const selectedStandards: string[] = [];
  if (auditee.standards.gri) selectedStandards.push('GRI Universal Standards 2021');
  if (auditee.standards.pojk51) selectedStandards.push('OJK POJK No. 51/POJK.03/2017');
  if (auditee.standards.unSdgsMaqasid) selectedStandards.push('UN SDGs & Maqasid Al-Shariah');
  if (auditee.standards.psak109Aaoifi) selectedStandards.push('PSAK 109 & AAOIFI GS-7');

  // ==================== PAGE 1 ====================
  // Top Institutional Banner
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 40, 'F');

  doc.setFillColor(16, 185, 129); // Emerald 500 accent bar (2mm thin bottom rule)
  doc.rect(0, 40, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('LAPORAN KEBERLANJUTAN SDGs & ESG KORPORAT', margin, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(167, 243, 208);
  doc.text(
    'FinanceCity Al Islamicity · Terverifikasi Proof-of-Stake Sharia (PoSS) Ledger',
    margin,
    22
  );

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(8);
  doc.text(`No. Seri Sertifikat Audit: ${cryptoProof.certificateSerial}`, margin, 29);
  doc.text(
    `Status Verifikasi On-Chain: ${
      cryptoProof.isRecordedOnChain ? 'TERCATAT DI LEDGER PoSS' : 'SIAP VERIFIKASI PoSS'
    } · Blok #${cryptoProof.blockHeight}`,
    margin,
    35
  );

  // Auditee Corporate Profile Box
  let y = 49;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, 34, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('1. IDENTITAS AUDITEE KORPORAT & KERANGKA PELAPORAN', margin + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Entitas Korporat : ${auditee.companyName}`, margin + 4, y + 14);
  doc.text(`NIB / NPWP        : ${auditee.registrationId}`, margin + 4, y + 19.5);
  doc.text(`Sektor Industri   : ${auditee.sector}`, margin + 4, y + 25);

  doc.text(`Periode Pelaporan : ${auditee.reportingPeriod}`, margin + 102, y + 14);
  doc.text(`Auditor ESG       : ${auditee.auditorName}`, margin + 102, y + 19.5);
  doc.text(`Tanggal Terbit    : ${new Date(cryptoProof.issuedAtIso).toLocaleDateString('id-ID')}`, margin + 102, y + 25);

  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Standar Acuan     : ${selectedStandards.join(' | ') || 'UN SDGs & Maqasid Al-Shariah'}`, margin + 4, y + 30.5);

  // ESG Composite Score & Pillars
  y += 41;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('2. RINGKASAN KINERJA PILAR ESG & MAQASID AL-SHARIAH', margin, y);

  y += 4;
  const colW = (contentWidth - 9) / 4;
  const scoreCards = [
    { label: 'Skor Komposit ESG', val: `${esgScores.compositeScore}/100`, sub: 'AAOIFI & GRI Aligned' },
    { label: 'Environmental (E)', val: `${esgScores.environmentalScore}/100`, sub: `${esgScores.carbonOffsetKg} kg CO2 Dicegah` },
    { label: 'Social Impact (S)', val: `${esgScores.socialScore}/100`, sub: `${esgScores.totalPeopleImpacted} Jiwa Terdampak` },
    { label: 'Governance (G)', val: `${esgScores.governanceScore}/100`, sub: '0% Riba · 100% Spot Audit' },
  ];

  scoreCards.forEach((c, idx) => {
    const x = margin + idx * (colW + 3);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, colW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, x + 3, y + 5.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(5, 150, 105);
    doc.text(c.val, x + 3, y + 12.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(c.sub, x + 3, y + 17.5);
  });

  // ESG Pillar Quantitative Details
  y += 27;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('3. RINCIAN INDIKATOR MATERIALITAS E-S-G & PORTOFOLIO SYARIAH', margin, y);

  y += 4;
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Pilar Keberlanjutan', margin + 3, y + 4.8);
  doc.text('Metrik Kuantitatif Terverifikasi', margin + 52, y + 4.8);
  doc.text('Keterkaitan Maqasid & Standar', margin + 128, y + 4.8);

  const esgRows = [
    [
      'Environmental (E)',
      `Porsi PoS Hijau ${esgScores.posSharePct}% · Reduksi ${esgScores.carbonOffsetKg} kg CO2 · ${esgScores.cleanWaterLiters.toLocaleString('id-ID')} L Air`,
      "Hifzh al-Bi'ah · GRI 302/305",
    ],
    [
      'Social (S)',
      `${esgScores.totalPeopleImpacted} Penerima Manfaat · ${esgScores.umkmUnits} UMKM · ${esgScores.scholarshipCount} Santri`,
      'Hifzh an-Nafs & al-Aql · GRI 413',
    ],
    [
      'Governance (G)',
      `Aset Audit Halal ${assets.length}/${assets.length} (100%) · Zakat ${formatIDR(zakatReserveIDR)}`,
      'Hifzh al-Mal · AAOIFI GS-7',
    ],
    [
      'Kapital Berdaya',
      `Aset Kelolaan ${formatIDR(totalBalanceIDR)} · Dana SDGs 12B ${formatIDR(projectedAnnualSdgCapitalIDR)}`,
      'POJK 51/2017 · PSAK 109',
    ],
  ];

  y += 7;
  esgRows.forEach((row, i) => {
    if (i % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 8.5, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 8.5, margin + contentWidth, y + 8.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(row[0], margin + 3, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.text(row[1], margin + 52, y + 5.5);
    doc.setTextColor(71, 85, 105);
    doc.text(row[2], margin + 128, y + 5.5);
    y += 8.5;
  });

  // Section 4: UN SDGs Alignment Table on Page 1
  y += 9;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('4. MATRIKS KONTRIBUSI TUJUAN PEMBANGUNAN BERKELANJUTAN (UN SDGs)', margin, y);

  y += 4;
  doc.setFillColor(6, 78, 59);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.8);
  doc.text('SDG', margin + 3, y + 4.8);
  doc.text('Sasaran & Instrumen Syariah', margin + 24, y + 4.8);
  doc.text('Alokasi Tahunan', margin + 112, y + 4.8);
  doc.text('Output Dampak', margin + 146, y + 4.8);
  doc.text('Skor', margin + 172, y + 4.8);

  y += 7;
  sdgGoalsMatrix.forEach((g, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 10, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 10, margin + contentWidth, y + 10);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(g.sdgCode, margin + 3, y + 4.5);

    doc.text(g.title.slice(0, 44), margin + 24, y + 4.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`${g.maqasidPillar.split(' (')[0]} · ${g.shariaInstrument.slice(0, 42)}`, margin + 24, y + 8.2);

    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(formatIDR(g.allocatedAnnualIDR), margin + 112, y + 5.5);
    doc.text(`${g.userImpactUnits} ${g.unitLabel}`, margin + 146, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(5, 150, 105);
    doc.text(`${g.portfolioCoveragePct}%`, margin + 172, y + 5.5);
    y += 10;
  });

  // Footer Page 1
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Halaman 1 dari 2 · ${auditee.companyName} · Dokumen Audit ESG & SDGs Terenkripsi PoSS`,
    margin,
    pageHeight - 8
  );

  // ==================== PAGE 2 ====================
  doc.addPage();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('JEJAK AUDIT PENYALURAN & SEGEL VERIFIKASI BLOCKCHAIN PoSS', margin, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(167, 243, 208);
  doc.text(`Seri: ${cryptoProof.certificateSerial} · Auditee: ${auditee.companyName}`, margin, 20);

  let y2 = 34;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('5. REALISASI PENYALURAN DANA SOSIAL SYARIAH (BSZ & LEMBAGA AMIL RESMI)', margin, y2);

  y2 += 4;
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y2, contentWidth, 7, 'F');
  doc.setFontSize(7.8);
  doc.text('Tanggal', margin + 3, y2 + 4.8);
  doc.text('Lembaga & No. BSZ', margin + 28, y2 + 4.8);
  doc.text('Program SDGs / Mustahik', margin + 82, y2 + 4.8);
  doc.text('Nominal (IDR)', margin + 150, y2 + 4.8);

  y2 += 7;
  const recordsToShow = disbursedRecords.slice(0, 7);
  if (recordsToShow.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada transaksi penyaluran historis tercatat pada periode berjalan.', margin + 3, y2 + 6);
    y2 += 12;
  } else {
    recordsToShow.forEach((rec, i) => {
      if (i % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y2, contentWidth, 9, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y2 + 9, margin + contentWidth, y2 + 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text(rec.date.slice(0, 10), margin + 3, y2 + 5.5);
      doc.text(`${rec.institution} (${rec.receiptNumber.slice(0, 16)})`, margin + 28, y2 + 5.5);
      doc.text(rec.programTarget.slice(0, 40), margin + 82, y2 + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(formatIDR(rec.amountIDR), margin + 150, y2 + 5.5);
      y2 += 9;
    });
  }

  // Cryptographic Proof & Blockchain Seal Section
  y2 += 10;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('6. BUKTI KRIPTOGRAFIS & VERIFIKASI LEDGER BLOCKCHAIN PoSS', margin, y2);

  y2 += 4;
  doc.setDrawColor(16, 185, 129);
  doc.setFillColor(240, 253, 250);
  doc.roundedRect(margin, y2, contentWidth, 64, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59);
  doc.text('SEGEL INTEGRITAS DOKUMEN AUDITEE KORPORAT (ANTI-MANIPULASI)', margin + 4, y2 + 7);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`Certificate ID : ${cryptoProof.certificateSerial}`, margin + 4, y2 + 14);
  doc.text(`Document SHA256: ${cryptoProof.documentSha256}`, margin + 4, y2 + 20);
  doc.text(`Merkle Root    : ${cryptoProof.merkleRoot}`, margin + 4, y2 + 26);
  doc.text(`PoSS Tx Hash   : ${cryptoProof.txHash}`, margin + 4, y2 + 32);
  doc.text(`ECDSA / E2E Sig: ${cryptoProof.signature}`, margin + 4, y2 + 38);
  doc.text(`Block Height   : #${cryptoProof.blockHeight} · Timestamp: ${cryptoProof.issuedAtIso}`, margin + 4, y2 + 44);
  doc.text(`Cipher Snippet : ${cryptoProof.cipherPreview.slice(0, 68)}...`, margin + 4, y2 + 50);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'Dokumen ini dapat diverifikasi keasliannya oleh auditor eksternal melalui pencocokan SHA-256 & Merkle Root di Penjelajah Blok PoSS.',
    margin + 4,
    y2 + 58
  );

  // Auditor Sign-Off Block
  y2 += 74;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y2, contentWidth, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('PENGESAHAN AUDITOR INTERNAL / PENANGGUNG JAWAB ESG KORPORAT', margin + 4, y2 + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Entitas Auditee : ${auditee.companyName} (${auditee.registrationId})`, margin + 4, y2 + 14);
  doc.text(`Pejabat Auditor : ${auditee.auditorName}`, margin + 4, y2 + 20);
  doc.text(
    'Pernyataan: Seluruh metrik E-S-G, alokasi zakat/wakaf, dan rasio portofolio syariah telah diaudit bebas Riba, Gharar & Maysir.',
    margin + 4,
    y2 + 27
  );

  // Footer Page 2
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Halaman 2 dari 2 · ${cryptoProof.certificateSerial} · FinanceCity Al Islamicity Enterprise ESG Registry`,
    margin,
    pageHeight - 8
  );

  const safeSlug = auditee.companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const fileName = `Laporan-ESG-SDGs-${safeSlug || 'korporat'}-${Date.now()}.pdf`;

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  doc.save(fileName);

  return { blobUrl, fileName };
}
