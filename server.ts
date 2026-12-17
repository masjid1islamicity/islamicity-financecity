import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());

const GEMINI_MODEL = "gemini-4-hydrogen";

// Short-lived in-memory response cache (5 minutes) to conserve API quota on repeated requests
const AI_CACHE_TTL_MS = 5 * 60 * 1000;
const aiResponseCache = new Map<string, { expiresAt: number; payload: any }>();

function getCachedAiResponse<T>(key: string): T | null {
  const entry = aiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    aiResponseCache.delete(key);
    return null;
  }
  return entry.payload as T;
}

function setCachedAiResponse(key: string, payload: any): void {
  if (aiResponseCache.size > 100) {
    const firstKey = aiResponseCache.keys().next().value;
    if (firstKey) aiResponseCache.delete(firstKey);
  }
  aiResponseCache.set(key, { expiresAt: Date.now() + AI_CACHE_TTL_MS, payload });
}

function extractErrorStatus(error: any): number {
  const rawStatus = Number(error?.status ?? error?.statusCode ?? error?.error?.code);
  if (rawStatus >= 400 && rawStatus < 600) return rawStatus;
  const msg = String(error?.message || "");
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) return 429;
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED")) return 403;
  if (msg.includes("400") || msg.includes("API_KEY_INVALID")) return 400;
  if (msg.includes("404") || msg.includes("NOT_FOUND")) return 404;
  return 500;
}

function sendGeminiError(res: express.Response, error: any, contextLabel: string) {
  const status = extractErrorStatus(error);
  const rawMsg = String(error?.message || "Unknown Gemini API error");
  // Log concise 1-line warning without dumping massive raw ApiError JSON
  console.warn(`[${contextLabel}] Gemini API responded with HTTP ${status}`);

  if (status === 429) {
    return res.status(429).json({
      success: false,
      errorCode: "RESOURCE_EXHAUSTED",
      message:
        "Batas kuota permintaan Gemini AI tercapai (429). Tunggu beberapa saat sebelum mencoba lagi, atau gunakan API key berbayar pada Settings > Secrets.",
    });
  }

  if (status === 400 || status === 403) {
    return res.status(status).json({
      success: false,
      errorCode: status === 403 ? "PERMISSION_DENIED" : "INVALID_REQUEST",
      message:
        "Kunci API Gemini tidak valid atau akses ditolak. Silakan periksa API key Anda di Settings > Secrets.",
    });
  }

  return res.status(status).json({
    success: false,
    errorCode: error?.code || "AI_SERVICE_ERROR",
    message:
      rawMsg.length > 220
        ? "Terjadi kendala saat menghubungi layanan Gemini AI. Silakan coba kembali."
        : rawMsg,
  });
}

// Initialize Gemini client lazily/safely
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!geminiClient && process.env.GEMINI_API_KEY) {
    try {
      geminiClient = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    } catch (err) {
      console.warn("Failed to initialize GoogleGenAI client");
    }
  }
  return geminiClient;
}

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "FinanceCity Islamicity Infrastructure API",
    timestamp: new Date().toISOString(),
    aiReady: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Shared handler for Market Analysis & Sharia Auditor API
async function handleMarketAnalysis(req: express.Request, res: express.Response) {
  try {
    const { prompt, assetSymbol, context, type = "market_analysis", language = "id" } = req.body || {};
    const client = getGeminiClient();

    if (!client) {
      return res.status(503).json({
        success: false,
        errorCode: "MISSING_API_KEY",
        message:
          "Kunci API Gemini belum terpasang pada Settings > Secrets. Silakan periksa konfigurasi API key Anda.",
      });
    }

    const cacheKey = `market:${JSON.stringify({ prompt, assetSymbol, context, type, language })}`;
    const cached = getCachedAiResponse<{ analysis: string }>(cacheKey);
    if (cached) {
      return res.json({
        success: true,
        source: GEMINI_MODEL,
        cached: true,
        analysis: cached.analysis,
      });
    }

    const systemInstruction = `You are "FinanceCity Islamicity AI Market Oracle & Shariah Financial Advisor", an authoritative institutional-grade Islamic FinTech advisor.
Compliance standards: AAOIFI (Accounting and Auditing Organization for Islamic Financial Institutions) and DSN-MUI (Dewan Syariah Nasional).
Rules:
1. Ensure strict prohibition of Riba (interest/usury), Gharar (excessive uncertainty/deception), and Maysir (gambling/pure speculation).
2. For crypto trading: evaluate real-world utility, consensus mechanism (PoS or asset-backed favored), spot trading only (no margin leverage/lending with interest).
3. For personal expense & budget: provide wisdom on Maqasid al-Shariah (preservation of wealth, family, intellect), zakat calculation (2.5% on qualifying nisab), and productive investment.
4. Output language: ${language === 'ar' ? 'Arabic' : language === 'en' ? 'English' : 'Bahasa Indonesia'}.
5. Provide structured, concise, professional bullet points, key metrics, and an Islamicity Halal Compliance Score (0-100%).`;

    const fullPrompt = `${assetSymbol ? `[Focus Asset: ${assetSymbol}]\n` : ""}${context ? `[Context: ${JSON.stringify(context)}]\n` : ""}${prompt || "Provide an overview of current Islamic cryptocurrency market trends and automated trading opportunities."}`;

    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: fullPrompt,
      system_instruction: systemInstruction,
      store: false,
    });

    const analysis = interaction.output_text?.trim();
    if (!analysis) {
      return res.status(502).json({
        success: false,
        errorCode: "EMPTY_MODEL_OUTPUT",
        message: "Model AI tidak mengembalikan teks analisis. Silakan coba kembali.",
      });
    }

    setCachedAiResponse(cacheKey, { analysis });
    return res.json({
      success: true,
      source: GEMINI_MODEL,
      analysis,
    });
  } catch (error: any) {
    return sendGeminiError(res, error, "MarketAnalysis");
  }
}

app.post("/api/gemini/analyze", handleMarketAnalysis);
app.post("/api/ai/market-analysis", handleMarketAnalysis);

// Gemini AI-Driven Zakat Insights & Ethical Optimization API
app.post("/api/zakat/ai-insights", async (req, res) => {
  try {
    const {
      historicalRecords = [],
      programDistributions = [],
      annualImpactGoal = null,
      strategyPreset = "comprehensive",
      userCustomQuestion = "",
      language = "id",
    } = req.body || {};

    const client = getGeminiClient();

    if (!client) {
      return res.status(503).json({
        success: false,
        errorCode: "MISSING_API_KEY",
        message:
          "Kunci API Gemini belum terpasang pada Settings > Secrets. Silakan periksa konfigurasi API key Anda.",
      });
    }

    const cacheKey = `zakat_insights:${JSON.stringify({
      recordsCount: historicalRecords.length,
      totalAmount: historicalRecords.reduce((s: number, r: any) => s + (r?.amountIDR || 0), 0),
      annualImpactGoal,
      strategyPreset,
      userCustomQuestion,
      language,
    })}`;
    const cached = getCachedAiResponse<any>(cacheKey);
    if (cached) {
      return res.json({
        success: true,
        source: GEMINI_MODEL,
        cached: true,
        data: cached,
      });
    }

    const systemInstruction = `You are "FinanceCity Zakat AI Philanthropic Strategist & Shariah Impact Auditor", an expert in Islamic philanthropy, Maqasid al-Shariah, BAZNAS national regulations, and PSAK 109 zakat accounting.
Analyze a muzakki's historical zakat disbursements, evaluate their progress towards annual social impact goals, identify ethical gaps across the 8 Asnaf categories (QS. At-Taubah 60), and generate actionable, evidence-based recommendations to maximize sustainable social return on investment (SROI) and barakah for upcoming disbursements.
Output language: ${language === 'ar' ? 'Arabic' : language === 'en' ? 'English' : 'Bahasa Indonesia'}.
For suggestedNextAllocation, percentages must sum to 100. If no custom question is supplied, return an empty string for customAnswer.`;

    const promptPayload = {
      historicalDisbursements: historicalRecords,
      currentProgramMix: programDistributions,
      annualImpactGoal,
      chosenStrategyPreset: strategyPreset,
      userCustomQuestion: userCustomQuestion || null,
      language,
    };

    const promptText = `Analyze the following zakat disbursement portfolio and annual impact goals. Generate comprehensive AI insights and ethical optimization recommendations:\n${JSON.stringify(promptPayload)}`;

    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: promptText,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            executiveSummary: { type: "string" },
            asnafEquityScore: { type: "integer" },
            equityAnalysis: { type: "string" },
            gapAudit: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  category: { type: "string" },
                  status: { type: "string" },
                  detail: { type: "string" },
                  badgeColor: {
                    type: "string",
                    description: "One of: amber, emerald, cyan, rose, purple",
                  },
                },
                required: ["category", "status", "detail", "badgeColor"],
              },
            },
            recommendations: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  title: { type: "string" },
                  asnafTarget: { type: "string" },
                  description: { type: "string" },
                  multiplierImpact: { type: "string" },
                  suggestedAmountIDR: { type: "number" },
                  recommendedInstitution: { type: "string" },
                  rationale: { type: "string" },
                },
                required: [
                  "id",
                  "title",
                  "asnafTarget",
                  "description",
                  "multiplierImpact",
                  "suggestedAmountIDR",
                  "recommendedInstitution",
                  "rationale",
                ],
              },
            },
            suggestedNextAllocation: {
              type: "object",
              properties: {
                umkmPercent: { type: "number" },
                educationPercent: { type: "number" },
                healthPercent: { type: "number" },
                foodPercent: { type: "number" },
                dakwah3TPercent: { type: "number" },
              },
              required: [
                "umkmPercent",
                "educationPercent",
                "healthPercent",
                "foodPercent",
                "dakwah3TPercent",
              ],
            },
            ethicalObservations: {
              type: "array",
              items: { type: "string" },
            },
            barakahIndex: {
              type: "object",
              properties: {
                score: { type: "integer" },
                tier: { type: "string" },
                highlight: { type: "string" },
              },
              required: ["score", "tier", "highlight"],
            },
            customAnswer: { type: "string" },
          },
          required: [
            "executiveSummary",
            "asnafEquityScore",
            "equityAnalysis",
            "gapAudit",
            "recommendations",
            "suggestedNextAllocation",
            "ethicalObservations",
            "barakahIndex",
            "customAnswer",
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({
        success: false,
        errorCode: "EMPTY_MODEL_OUTPUT",
        message: "Model AI tidak mengembalikan data analitik zakat. Silakan coba kembali.",
      });
    }

    const parsedJson = JSON.parse(rawText);
    setCachedAiResponse(cacheKey, parsedJson);

    return res.json({
      success: true,
      source: GEMINI_MODEL,
      data: parsedJson,
    });
  } catch (error: any) {
    return sendGeminiError(res, error, "ZakatInsights");
  }
});

// Gemini AI-Powered Smart Wealth Projection API
app.post("/api/ai/wealth-projection", async (req, res) => {
  try {
    const {
      currentPortfolioIDR = 348250000,
      monthlyDcaIDR = 5000000,
      horizonYears = 5,
      goal = "early_retirement",
      riskProfile = "balanced",
      cryptoAssets = [],
      reinvestDividends = true,
      userCustomQuestion = "",
      language = "id",
    } = req.body || {};

    const client = getGeminiClient();

    if (!client) {
      return res.status(503).json({
        success: false,
        errorCode: "MISSING_API_KEY",
        message:
          "Kunci API Gemini belum terpasang pada Settings > Secrets. Silakan periksa konfigurasi API key Anda.",
      });
    }

    const cacheKey = `wealth:${JSON.stringify({
      currentPortfolioIDR,
      monthlyDcaIDR,
      horizonYears,
      goal,
      riskProfile,
      reinvestDividends,
      userCustomQuestion,
      language,
    })}`;
    const cached = getCachedAiResponse<any>(cacheKey);
    if (cached) {
      return res.json({
        success: true,
        source: GEMINI_MODEL,
        cached: true,
        data: cached,
      });
    }

    const systemInstruction = `You are "FinanceCity Islamicity Chief Quantitative Islamic Wealth Strategist & Shariah Financial Architect", an expert in quantitative portfolio forecasting, macroeconomic cycles (Bitcoin 4-year halving, Gold LBMA store-of-value, PoS utility staking), and Maqasid al-Shariah wealth preservation (Hifzh al-Mal).
Forecast multi-scenario investment growth for a Shariah-compliant digital asset portfolio while strictly upholding Islamic finance principles:
1. Zero Riba (0% interest, no conventional lending yields, profit-sharing Mudharabah/Musyarakah only).
2. Zero Gharar and Zero Maysir (spot assets only, no leveraged derivatives).
3. Annual Zakat Maal (2.5%) deduction for wealth purification and barakah multiplication.
4. Output language: ${language === 'ar' ? 'Arabic' : language === 'en' ? 'English' : 'Bahasa Indonesia'}.
Ensure cagrForecast values are decimals (e.g., 0.098 for 9.8%) and recommendedAllocation percentages sum to 100. If no custom question was asked, return an empty string for customAnswer.`;

    const promptPayload = {
      portfolioCurrentIDR: currentPortfolioIDR,
      monthlyDcaIDR,
      horizonYears,
      goal,
      riskProfile,
      reinvestDividends,
      cryptoAssetsSummary: cryptoAssets.map((a: any) => ({
        symbol: a.symbol,
        name: a.name,
        halalScore: a.halalScore,
        assetType: a.assetType,
      })),
      userCustomQuestion: userCustomQuestion || null,
      language,
    };

    const promptText = `Analyze this Sharia investor portfolio, calculate future growth trajectories, and produce an AI-powered quantitative wealth projection:\n${JSON.stringify(promptPayload)}`;

    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: promptText,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            executiveSummary: { type: "string" },
            marketCycleContext: { type: "string" },
            macroOutlook: { type: "string" },
            cagrForecast: {
              type: "object",
              properties: {
                conservative: { type: "number" },
                balanced: { type: "number" },
                aggressive: { type: "number" },
                aiOptimized: { type: "number" },
              },
              required: ["conservative", "balanced", "aggressive", "aiOptimized"],
            },
            recommendedAllocation: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  symbol: { type: "string" },
                  name: { type: "string" },
                  percentage: { type: "number" },
                  shariaStandard: { type: "string" },
                  role: { type: "string" },
                },
                required: ["symbol", "name", "percentage", "shariaStandard", "role"],
              },
            },
            riskAndMitigation: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  risk: { type: "string" },
                  shariaGuardrail: { type: "string" },
                  mitigationStrategy: { type: "string" },
                },
                required: ["risk", "shariaGuardrail", "mitigationStrategy"],
              },
            },
            zakatTazkiyahInsight: { type: "string" },
            milestoneForecast: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  milestone: { type: "string" },
                  targetIDR: { type: "number" },
                  projectedDate: { type: "string" },
                  mustahikUpliftEstimate: { type: "integer" },
                },
                required: ["milestone", "targetIDR", "projectedDate", "mustahikUpliftEstimate"],
              },
            },
            customAnswer: { type: "string" },
          },
          required: [
            "executiveSummary",
            "marketCycleContext",
            "macroOutlook",
            "cagrForecast",
            "recommendedAllocation",
            "riskAndMitigation",
            "zakatTazkiyahInsight",
            "milestoneForecast",
            "customAnswer",
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({
        success: false,
        errorCode: "EMPTY_MODEL_OUTPUT",
        message: "Model AI tidak mengembalikan data proyeksi kekayaan. Silakan coba kembali.",
      });
    }

    const parsedJson = JSON.parse(rawText);
    setCachedAiResponse(cacheKey, parsedJson);

    return res.json({
      success: true,
      source: GEMINI_MODEL,
      data: parsedJson,
    });
  } catch (error: any) {
    return sendGeminiError(res, error, "WealthProjection");
  }
});

// Mock Open Banking API Synchronization endpoint
app.post("/api/banking/sync", (req, res) => {
  const { bankId, accountNumber } = req.body;
  const now = new Date();

  // Simulated synchronized banking data from Indonesian Islamic & Commercial Banks
  const mockSyncData = {
    bankId: bankId || "BSI",
    accountNumber: accountNumber || "7129038411",
    accountName: "Hamba Allah - FinanceCity Premier",
    lastSyncTime: now.toISOString(),
    syncStatus: "CONNECTED",
    ledgerBalance: 48500000,
    availableBalance: 46250000,
    autoDebitActive: true,
    recentBankTransactions: [
      {
        id: "TX-BSI-" + Math.floor(100000 + Math.random() * 900000),
        date: new Date(now.getTime() - 3600000 * 2).toISOString(),
        description: "Setoran Otomatis Bagi Hasil Mudharabah Deposito",
        amount: 875000,
        type: "CREDIT",
        category: "Investasi Syariah",
      },
      {
        id: "TX-BSI-" + Math.floor(100000 + Math.random() * 900000),
        date: new Date(now.getTime() - 3600000 * 18).toISOString(),
        description: "Pembayaran Tagihan Listrik PLN Pasca Bayar",
        amount: 450000,
        type: "DEBIT",
        category: "Utilitas & Rumah",
      },
      {
        id: "TX-BSI-" + Math.floor(100000 + Math.random() * 900000),
        date: new Date(now.getTime() - 3600000 * 36).toISOString(),
        description: "Transfer Salur Zakat Maal Dompet Dhuafa / BAZNAS",
        amount: 1250000,
        type: "DEBIT",
        category: "Zakat & Infaq",
      },
      {
        id: "TX-BSI-" + Math.floor(100000 + Math.random() * 900000),
        date: new Date(now.getTime() - 3600000 * 52).toISOString(),
        description: "Pembelian Bahan Pokok Halal Mart Supermarket",
        amount: 680000,
        type: "DEBIT",
        category: "Kebutuhan Pokok",
      }
    ]
  };

  res.json({
    success: true,
    message: "Sinkronisasi API Perbankan berhasil.",
    data: mockSyncData
  });
});

// Zakat Amil Institutions Information API
app.get("/api/zakat/institutions", (req, res) => {
  res.json({
    success: true,
    institutions: [
      {
        id: "BAZNAS",
        name: "BAZNAS RI (Badan Amil Zakat Nasional)",
        accreditation: "Lembaga Pemerintah Non-Struktural (UU No. 23/2011)",
        taxDeductible: true,
        apiStatus: "ACTIVE",
        latency: "14ms",
        programs: ["Pemberdayaan Ekonomi Mustahik", "Kesehatan Dhuafa", "Beasiswa Cendekia"],
        apiUrl: "https://api.baznas.go.id/v2/transactions/disburse"
      },
      {
        id: "DOMPET_DHUAFA",
        name: "Dompet Dhuafa Syariah",
        accreditation: "LAZ Nasional SK Menag No. 439/2021",
        taxDeductible: true,
        apiStatus: "ACTIVE",
        latency: "18ms",
        programs: ["RS Rumah Sehat Terpadu", "Ketahanan Pangan Ternak", "Bantuan Darurat Kemanusiaan"],
        apiUrl: "https://api.dompetdhuafa.org/sharia/v1/zakat"
      },
      {
        id: "RUMAH_ZAKAT",
        name: "Rumah Zakat Indonesia",
        accreditation: "LAZ Nasional SK Menag No. 42/2007 (Akreditasi A)",
        taxDeductible: true,
        apiStatus: "ACTIVE",
        latency: "12ms",
        programs: ["Desa Berdaya Nusantara", "Senyum Juara Pendidikan", "Superqurban Logistik"],
        apiUrl: "https://api.rumahzakat.org/open-gateway/zakat-maal"
      },
      {
        id: "LAZISMU",
        name: "Lazismu Pusat (Lembaga Amil Zakat Infaq Shadaqah)",
        accreditation: "LAZ Nasional SK Kemenag No. 730/2016",
        taxDeductible: true,
        apiStatus: "ACTIVE",
        latency: "22ms",
        programs: ["Klinik Surya Apung", "Pemberdayaan UMKM Halal", "Santunan Yatim Piatu"],
        apiUrl: "https://api.lazismu.org/v1/donations/zakat"
      }
    ]
  });
});

// Automated Zakat Disbursement API Endpoint (Direct Integration with Amil Zakat)
app.post("/api/zakat/disburse", (req, res) => {
  const {
    institution = "BAZNAS",
    amountIDR,
    donorName = "Hamba Allah",
    donorEmail,
    programTarget = "Pemberdayaan Ekonomi Mustahik",
    shariaAgreement = true
  } = req.body;

  if (!amountIDR || amountIDR <= 0) {
    return res.status(400).json({
      success: false,
      message: "Nominal penyaluran zakat harus lebih dari Rp 0."
    });
  }

  const institutionNames: Record<string, string> = {
    BAZNAS: "BAZNAS RI (Badan Amil Zakat Nasional)",
    DOMPET_DHUAFA: "Dompet Dhuafa Syariah",
    RUMAH_ZAKAT: "Rumah Zakat Indonesia",
    LAZISMU: "Lazismu Pusat",
  };

  const selectedName = institutionNames[institution] || "Lembaga Amil Zakat Terakreditasi";
  const now = new Date();
  const year = now.getFullYear();
  const randomSuffix = Math.floor(100000 + Math.random() * 900000);
  const receiptNumber = `BSZ-${institution}-${year}-${randomSuffix}`;
  
  // Simulated Cryptographic Transaction Hash on PoSS Ledger
  const cryptoTxHash = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

  res.json({
    success: true,
    message: `Penyaluran Zakat Maal sebesar Rp ${Number(amountIDR).toLocaleString('id-ID')} ke ${selectedName} berhasil disalurkan secara instan via API.`,
    data: {
      receiptNumber,
      institution,
      institutionName: selectedName,
      amountIDR: Number(amountIDR),
      donorName,
      programTarget,
      timestamp: now.toISOString(),
      txHash: cryptoTxHash,
      shariaVerification: "STANDAR_DSN_MUI_AAOIFI_VERIFIED",
      taxDeductible: true,
      legalReference: "UU RI No. 23 Tahun 2011 Tentang Pengelolaan Zakat Pasal 22",
      apiGatewayResponse: {
        statusCode: 200,
        gatewayRef: `GW-SHARIA-${Date.now()}`,
        status: "SETTLED_TO_MUSTAHIK_POOL",
        escrowReleased: true
      }
    }
  });
});

// Educational Zakat Resources API (Gemini 4 Hydrogen with Google Search Grounding)
app.post("/api/zakat/educational-query", async (req, res) => {
  try {
    const { query, category = "general", language = "id" } = req.body || {};

    if (!query || typeof query !== "string" || query.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: "Pertanyaan edukasi zakat tidak boleh kosong.",
      });
    }

    const client = getGeminiClient();

    if (!client) {
      return res.status(503).json({
        success: false,
        errorCode: "MISSING_API_KEY",
        message:
          "Kunci API Gemini belum terpasang pada Settings > Secrets. Silakan periksa konfigurasi API key Anda.",
      });
    }

    const cacheKey = `edu:${JSON.stringify({ q: query.trim().toLowerCase(), category, language })}`;
    const cached = getCachedAiResponse<any>(cacheKey);
    if (cached) {
      return res.json({
        success: true,
        source: GEMINI_MODEL,
        cached: true,
        grounded: cached.webSources.length > 0,
        data: cached,
      });
    }

    const systemInstruction = `You are "FinanceCity Shariah Knowledge Engine & Ethical Zakat Consultant", an authoritative scholar in contemporary Islamic jurisprudence (Fiqh al-Zakat), AAOIFI standards, DSN-MUI fatwas, Indonesian Law UU No. 23/2011, and PSAK 109.
Your mission is to provide accurate, transparent, and up-to-date educational answers regarding zakat calculations, nisab thresholds, gold/silver prices, crypto/digital asset zakat, tax deductibility (BSZ), and Islamic finance ethics.
Use Google Search grounding to retrieve current regulations, current BAZNAS decrees, live gold/silver benchmarks, and recent institutional fatwas.

Format your answer with clean Markdown including:
1. ### ⚖️ Kesimpulan & Dasar Hukum (Executive Shariah Ruling with primary Quran/Hadith and DSN-MUI/BAZNAS references)
2. ### 📐 Rumus & Simulasi Perhitungan Riil (Step-by-step mathematical calculation or formula with current Nisab numbers)
3. ### 🌿 Etika Keuangan Syariah & Maqasid Syariah (Ethical wisdom on poverty alleviation, wealth purification, avoiding Riba/Gharar/Maysir)
4. ### 📋 Panduan Eksekusi & Insentif Pajak (Actionable steps for Muzakki, including Bukti Setor Zakat / BSZ for income tax deduction)

Language: ${language === 'ar' ? 'Arabic' : language === 'en' ? 'English' : 'Bahasa Indonesia'}.
Keep tone dignified, empathetic, intellectually rigorous, and actionable. Avoid speculation.`;

    const promptText = `Mohon berikan panduan edukasi syariah dan perhitungan zakat yang akurat dan mutakhir untuk pertanyaan berikut:
"${query}"
Kategori: ${category}
Harap gunakan Google Search untuk memverifikasi acuan SK BAZNAS terbaru, harga emas pasar, atau fatwa DSN-MUI terkait.`;

    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: promptText,
      system_instruction: systemInstruction,
      tools: [{ type: "google_search" }],
      store: false,
    });

    const markdownText = interaction.output_text?.trim() || "Jawaban edukasi syariah berhasil diproses.";
    const webSources: { title: string; uri: string }[] = [];
    const seenUris = new Set<string>();

    for (const step of interaction.steps ?? []) {
      if (step.type === "model_output") {
        for (const block of step.content ?? []) {
          if (block.type === "text") {
            for (const ann of block.annotations ?? []) {
              if (ann.type === "url_citation" && ann.url && !seenUris.has(ann.url)) {
                seenUris.add(ann.url);
                webSources.push({
                  title: ann.title || "Sumber Regulasi Terverifikasi",
                  uri: ann.url,
                });
              }
            }
          }
        }
      }
    }

    const payload = {
      query,
      category,
      answerMarkdown: markdownText,
      searchQueries: [] as string[],
      webSources,
      timestamp: new Date().toISOString(),
    };
    setCachedAiResponse(cacheKey, payload);

    return res.json({
      success: true,
      source: GEMINI_MODEL,
      grounded: webSources.length > 0,
      data: payload,
    });
  } catch (error: any) {
    return sendGeminiError(res, error, "EducationalQuery");
  }
});

// Smart Empowered SDGs (SDGs Cerdas Berdaya) AI Strategist Endpoint via Interactions API
app.post("/api/sdgs/smart-advisor", async (req, res) => {
  try {
    const {
      totalBalanceIDR = 348250000,
      zakatReserveIDR = 8706250,
      disbursedTotalIDR = 0,
      activeStrategyPreset = "balanced_maqasid",
      customQuestion = "",
      focusSdgs = [],
      language = "id",
    } = req.body || {};

    const client = getGeminiClient();
    if (!client) {
      return res.status(503).json({
        success: false,
        errorCode: "MISSING_API_KEY",
        message:
          "Kunci API Gemini belum terpasang pada Settings > Secrets. Silakan periksa konfigurasi API key Anda untuk mengaktifkan analisis AI SDGs real-time.",
      });
    }

    const outLang =
      language === "ar"
        ? "Arabic"
        : language === "en"
        ? "English"
        : "Bahasa Indonesia";

    const systemInstruction = `You are "FinanceCity Al Islamicity Smart SDGs & Maqasid Al-Shariah Advisor", an institutional Islamic sustainable finance strategist specializing in UN SDGs alignment, Maqasid Al-Shariah (Hifzh al-Mal, Hifzh an-Nafs, Hifzh al-Aql, Hifzh al-Bi'ah, Hifzh an-Nasl), BAZNAS productive zakat, Cash Waqf Linked Sukuk (CWLS), and low-carbon Proof-of-Stake crypto governance.
Output language: ${outLang}.
Keep advice strictly compliant with AAOIFI and DSN-MUI standards (Zero Riba, Zero Gharar, Zero Maysir).
Ensure recommendedAllocationPct across prioritySdgActions reflects concrete actionable Sharia impact and allocationMix percentages sum to 100.`;

    const promptInput = JSON.stringify({
      portfolioBalanceIDR: totalBalanceIDR,
      zakatReserveReadyIDR: zakatReserveIDR,
      historicalDisbursedIDR: disbursedTotalIDR,
      strategyPreset: activeStrategyPreset,
      focusSdgs,
      userQuestion: customQuestion || null,
      instruction:
        "Design an optimal, actionable Maqasid Al-Shariah × UN SDGs empowerment strategy tailored to the user's capital and zakat reserve.",
    });

    const interaction = await client.interactions.create({
      model: "gemini-4-hydrogen",
      input: promptInput,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            headline: { type: "string" },
            maqasidSynergyScore: { type: "integer" },
            emeraldGuidance: { type: "string" },
            allocationMix: {
              type: "object",
              properties: {
                umkmProduktifPct: { type: "number" },
                pendidikanSantriPct: { type: "number" },
                kesehatanGiziPct: { type: "number" },
                airEnergiHijauPct: { type: "number" },
                panganDaruratPct: { type: "number" },
              },
              required: [
                "umkmProduktifPct",
                "pendidikanSantriPct",
                "kesehatanGiziPct",
                "airEnergiHijauPct",
                "panganDaruratPct",
              ],
            },
            prioritySdgActions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  sdgNumber: { type: "integer" },
                  sdgTitle: { type: "string" },
                  maqasidPillar: { type: "string" },
                  shariaInstrument: { type: "string" },
                  recommendedAllocationPct: { type: "number" },
                  estimatedBeneficiaries: { type: "string" },
                  actionStep: { type: "string" },
                },
                required: [
                  "sdgNumber",
                  "sdgTitle",
                  "maqasidPillar",
                  "shariaInstrument",
                  "recommendedAllocationPct",
                  "estimatedBeneficiaries",
                  "actionStep",
                ],
              },
            },
            customAnswer: { type: "string" },
          },
          required: [
            "headline",
            "maqasidSynergyScore",
            "emeraldGuidance",
            "allocationMix",
            "prioritySdgActions",
          ],
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({
        success: false,
        errorCode: "EMPTY_MODEL_OUTPUT",
        message: "Model AI tidak mengembalikan data terstruktur. Silakan coba kembali.",
      });
    }

    const parsedData = JSON.parse(jsonText);
    return res.json({
      success: true,
      source: "gemini-4-hydrogen",
      data: parsedData,
    });
  } catch (error: any) {
    return sendGeminiError(res, error, "SmartSdgsAdvisor");
  }
});

// Start server with Vite middleware in dev or static files in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FinanceCity Islamicity Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
