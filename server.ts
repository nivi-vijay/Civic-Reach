import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  CitizenProfile,
  IncomeCategory,
  Language,
  OccupationType,
  SchemeChatMessage,
  SchemeItem,
  UserAccount,
} from './src/types/scheme.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
const MODEL_ID = 'gemini-4-hydrogen';

const DATA_DIR = path.resolve(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

interface StoredUser extends UserAccount {
  passwordHash: string;
  passwordSalt: string;
}

interface UsersStore {
  users: StoredUser[];
  sessions: Record<string, string>;
}

const VALID_OCCUPATIONS = new Set<OccupationType>([
  'student',
  'farmer',
  'worker',
  'salaried',
  'business',
  'homemaker',
  'jobseeker',
  'senior',
]);

const VALID_INCOMES = new Set<IncomeCategory>([
  'below_1l',
  '1l_to_2_5l',
  '2_5l_to_5l',
  '5l_to_8l',
  'above_8l',
]);

function readUsersStore(): UsersStore {
  try {
    if (!fs.existsSync(USERS_FILE)) {
      return { users: [], sessions: {} };
    }
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<UsersStore>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
    };
  } catch {
    return { users: [], sessions: {} };
  }
}

function writeUsersStore(store: UsersStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(USERS_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function toPublicUser(user: StoredUser): UserAccount {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    preferredLanguage: user.preferredLanguage,
    profile: user.profile,
    savedSchemes: user.savedSchemes,
    checkedDocs: user.checkedDocs,
    createdAt: user.createdAt,
  };
}

function getBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

function requireAuthUser(req: express.Request): { store: UsersStore; user: StoredUser; token: string } | null {
  const token = getBearerToken(req);
  if (!token) return null;
  const store = readUsersStore();
  const userId = store.sessions[token];
  if (!userId) return null;
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;
  return { store, user, token };
}

const LANGUAGE_PROMPT_NAMES: Record<Language, string> = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  kn: 'Kannada (ಕನ್ನಡ)',
  ml: 'Malayalam (മലയാളം)',
  mr: 'Marathi (मराठी)',
  gu: 'Gujarati (ગુજરાતી)',
  bn: 'Bengali (বাংলা)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
  or: 'Odia (ଓଡ଼ିଆ)',
  as: 'Assamese (অসমীয়া)',
  ur: 'Urdu (اردو)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  ar: 'Arabic (العربية)',
  de: 'German (Deutsch)',
  pt: 'Portuguese (Português)',
  zh: 'Chinese (中文)',
  ja: 'Japanese (日本語)',
};

function sanitizeLanguage(lang: unknown): Language {
  if (typeof lang === 'string' && Object.prototype.hasOwnProperty.call(LANGUAGE_PROMPT_NAMES, lang)) {
    return lang as Language;
  }
  return 'en';
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const shouldRetry = status === 429 || (typeof status === 'number' && status >= 500);
      if (!shouldRetry || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function handleApiError(res: express.Response, err: unknown) {
  console.error('Gemini API error:', err);
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  const status = (err as { status?: number })?.status;

  if (message === 'MISSING_API_KEY') {
    return res.status(500).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
  }
  if (status === 400 || message.includes('API_KEY_INVALID')) {
    return res.status(400).json({
      error: 'Invalid request or API key. Please verify your API key in Settings > Secrets.',
    });
  }
  if (status === 403 || message.includes('PERMISSION_DENIED')) {
    return res.status(403).json({
      error: 'Permission denied by the Gemini API. Please check your API key in Settings > Secrets.',
    });
  }
  if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
    return res.status(429).json({
      error: 'Rate limit reached. Please wait a moment and try again.',
    });
  }
  return res.status(500).json({
    error: 'Could not complete your request right now. Please try again shortly.',
  });
}

function formatIncomeLabel(income: string): string {
  const map: Record<string, string> = {
    below_1l: 'Below ₹1,00,000 per year (BPL / Antyodaya)',
    '1l_to_2_5l': '₹1,00,000 to ₹2,50,000 per year (EWS)',
    '2_5l_to_5l': '₹2,50,000 to ₹5,00,000 per year (Lower Middle)',
    '5l_to_8l': '₹5,00,000 to ₹8,00,000 per year (Middle / Creamy-layer threshold)',
    above_8l: 'Above ₹8,00,000 per year',
  };
  return map[income] || income;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// ==================== Auth & User Endpoints ====================

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, preferredLanguage = 'en' } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    preferredLanguage?: Language;
  };

  const cleanName = typeof name === 'string' ? name.trim().slice(0, 100) : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 150) : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  if (!cleanName) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (cleanPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const store = readUsersStore();
  if (store.users.some((u) => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const { hash, salt } = hashPassword(cleanPassword);
  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    preferredLanguage: sanitizeLanguage(preferredLanguage),
    profile: { age: '', occupation: '', location: '', incomeCategory: '' },
    savedSchemes: [],
    checkedDocs: {},
    createdAt: new Date().toISOString(),
    passwordHash: hash,
    passwordSalt: salt,
  };

  const token = crypto.randomBytes(32).toString('hex');
  store.users.push(newUser);
  store.sessions[token] = newUser.id;
  writeUsersStore(store);

  return res.status(201).json({ token, user: toPublicUser(newUser) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body as {
    email?: string;
    password?: string;
  };

  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  if (!cleanEmail || !cleanPassword) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const store = readUsersStore();
  const user = store.users.find((u) => u.email === cleanEmail);
  if (!user || !verifyPassword(cleanPassword, user.passwordSalt, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  store.sessions[token] = user.id;
  writeUsersStore(store);

  return res.json({ token, user: toPublicUser(user) });
});

app.get('/api/auth/me', (req, res) => {
  const authCtx = requireAuthUser(req);
  if (!authCtx) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return res.json({ user: toPublicUser(authCtx.user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    const store = readUsersStore();
    if (store.sessions[token]) {
      delete store.sessions[token];
      writeUsersStore(store);
    }
  }
  return res.json({ ok: true });
});

app.put('/api/user/profile', (req, res) => {
  const authCtx = requireAuthUser(req);
  if (!authCtx) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { name, preferredLanguage, profile } = req.body as {
    name?: string;
    preferredLanguage?: Language;
    profile?: CitizenProfile;
  };

  if (typeof name === 'string' && name.trim()) {
    authCtx.user.name = name.trim().slice(0, 100);
  }
  if (preferredLanguage !== undefined) {
    authCtx.user.preferredLanguage = sanitizeLanguage(preferredLanguage);
  }
  if (profile && typeof profile === 'object') {
    const rawAge = profile.age;
    const safeAge =
      rawAge === '' || rawAge === null || rawAge === undefined
        ? ''
        : Math.max(1, Math.min(110, Math.round(Number(rawAge) || 1)));
    const safeOcc = VALID_OCCUPATIONS.has(profile.occupation as OccupationType)
      ? (profile.occupation as OccupationType)
      : '';
    const safeLoc = typeof profile.location === 'string' ? profile.location.trim().slice(0, 120) : '';
    const safeInc = VALID_INCOMES.has(profile.incomeCategory as IncomeCategory)
      ? (profile.incomeCategory as IncomeCategory)
      : '';
    authCtx.user.profile = {
      age: safeAge,
      occupation: safeOcc,
      location: safeLoc,
      incomeCategory: safeInc,
    };
  }

  writeUsersStore(authCtx.store);
  return res.json({ user: toPublicUser(authCtx.user) });
});

app.put('/api/user/state', (req, res) => {
  const authCtx = requireAuthUser(req);
  if (!authCtx) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { preferredLanguage, savedSchemes, checkedDocs } = req.body as {
    preferredLanguage?: Language;
    savedSchemes?: SchemeItem[];
    checkedDocs?: Record<string, boolean>;
  };

  if (preferredLanguage !== undefined) {
    authCtx.user.preferredLanguage = sanitizeLanguage(preferredLanguage);
  }
  if (Array.isArray(savedSchemes)) {
    authCtx.user.savedSchemes = savedSchemes.slice(0, 100);
  }
  if (checkedDocs && typeof checkedDocs === 'object') {
    const cleanDocs: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(checkedDocs).slice(0, 200)) {
      if (typeof k === 'string' && typeof v === 'boolean') {
        cleanDocs[k.slice(0, 200)] = v;
      }
    }
    authCtx.user.checkedDocs = cleanDocs;
  }

  writeUsersStore(authCtx.store);
  return res.json({ user: toPublicUser(authCtx.user) });
});

// ==================== AI Scheme Endpoints ====================

app.post('/api/schemes/discover', async (req, res) => {
  try {
    const { profile, language = 'en' } = req.body as {
      profile?: CitizenProfile;
      language?: Language;
    };

    if (
      !profile ||
      typeof profile.age !== 'number' ||
      profile.age < 1 ||
      profile.age > 110 ||
      !profile.location?.trim() ||
      !profile.occupation ||
      !profile.incomeCategory
    ) {
      return res
        .status(400)
        .json({ error: 'Please provide valid age, occupation, location, and income category.' });
    }

    const ai = getGeminiClient();
    const safeLang = sanitizeLanguage(language);
    const langLabel = LANGUAGE_PROMPT_NAMES[safeLang];
    const locationText = profile.location.trim();

    const systemInstruction = `You are Civic Reach, an empathetic, accurate public benefits and government scheme advisor.
Respond in clear, warm, everyday ${langLabel} that common citizens—students, farmers, workers, homemakers, and elders—can easily understand without bureaucratic jargon.
Keep official scheme acronyms or official portal URLs recognizable, and write summary, titles, department names, category names, benefits, simple explanations, eligibility checks, document names, application steps, and offline options in natural ${langLabel}.
Only recommend real, active government welfare schemes relevant to the citizen's location (${locationText}) and profile: if the location is in India, include Central Government ("Central") and State Government ("State") schemes; if outside India, recommend real national ("Central") and state/provincial/regional ("State") public programs for that location. Never invent fictional schemes.`;

    const prompt = `Analyze this citizen profile and recommend 6 to 8 real, high-relevance government welfare schemes (mix of National/Central and State/Regional schemes applicable to ${locationText}):
- Age: ${profile.age} years
- Occupation / Life Stage: ${profile.occupation}
- Location (State / City / District): ${locationText}
- Annual Household Income Category: ${formatIncomeLabel(profile.incomeCategory)}

For each scheme:
1. Classify level strictly as "Central" or "State".
2. Classify categoryKey strictly as one of: "agriculture", "education", "women_child", "healthcare", "housing", "business", "senior", "employment".
3. Classify matchLevel strictly as "Strong Match", "Likely Eligible", or "Verify Criteria" based on how well the citizen's age, income, location, and occupation align with official rules.
4. Provide a concise benefitHeadline (e.g., "₹6,000/year direct support" or "Up to ₹5 Lakh cashless health cover").
5. Provide a simpleExplanation in 2-3 clear, friendly sentences explaining what the citizen actually gets and why it suits them.
6. Provide 3-4 eligibilityBreakdown items comparing official criteria against the citizen's inputs (status: "met", "check", or "info").
7. List 3-6 practical requiredDocuments.
8. Provide 3-4 clear applicationSteps (both online and offline possibilities).
9. Provide the real officialPortalUrl (e.g., https://pmkisan.gov.in or https://www.myscheme.gov.in) and a helpful offlineOption (e.g., Common Service Centre / e-Sevai Maiyam).`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description:
                  'A warm 1-2 sentence overview of the matched schemes in the requested language.',
              },
              schemes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING },
                    department: { type: Type.STRING },
                    level: { type: Type.STRING, enum: ['Central', 'State'] },
                    category: { type: Type.STRING },
                    categoryKey: {
                      type: Type.STRING,
                      enum: [
                        'agriculture',
                        'education',
                        'women_child',
                        'healthcare',
                        'housing',
                        'business',
                        'senior',
                        'employment',
                      ],
                    },
                    matchLevel: {
                      type: Type.STRING,
                      enum: ['Strong Match', 'Likely Eligible', 'Verify Criteria'],
                    },
                    benefitHeadline: { type: Type.STRING },
                    simpleExplanation: { type: Type.STRING },
                    eligibilityBreakdown: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          criterion: { type: Type.STRING },
                          userStatus: { type: Type.STRING },
                          status: { type: Type.STRING, enum: ['met', 'check', 'info'] },
                        },
                        required: ['criterion', 'userStatus', 'status'],
                      },
                    },
                    requiredDocuments: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    applicationSteps: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          stepTitle: { type: Type.STRING },
                          detail: { type: Type.STRING },
                        },
                        required: ['stepTitle', 'detail'],
                      },
                    },
                    officialPortalUrl: { type: Type.STRING },
                    offlineOption: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'name',
                    'department',
                    'level',
                    'category',
                    'categoryKey',
                    'matchLevel',
                    'benefitHeadline',
                    'simpleExplanation',
                    'eligibilityBreakdown',
                    'requiredDocuments',
                    'applicationSteps',
                    'officialPortalUrl',
                    'offlineOption',
                  ],
                },
              },
            },
            required: ['summary', 'schemes'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    return handleApiError(res, err);
  }
});

app.post('/api/schemes/explain', async (req, res) => {
  try {
    const {
      scheme,
      profile,
      language = 'en',
      simplifyLevel = 'standard',
    } = req.body as {
      scheme?: SchemeItem;
      profile?: CitizenProfile;
      language?: Language;
      simplifyLevel?: 'standard' | 'very_simple';
    };

    if (!scheme || !scheme.name) {
      return res.status(400).json({ error: 'Scheme details are required.' });
    }

    const ai = getGeminiClient();
    const safeLang = sanitizeLanguage(language);
    const langLabel = LANGUAGE_PROMPT_NAMES[safeLang];

    const toneNote =
      simplifyLevel === 'very_simple'
        ? 'Explain as if talking kindly to a first-time applicant or elderly grandparent, using very short sentences and everyday examples.'
        : 'Explain clearly in plain, friendly everyday language without bureaucratic jargon.';

    const profileSummary = profile
      ? `- Age: ${profile.age || 'Not specified'}, Location: ${profile.location || 'Not specified'}, Occupation: ${profile.occupation || 'Not specified'}, Income: ${profile.incomeCategory ? formatIncomeLabel(profile.incomeCategory) : 'Not specified'}`
      : 'General citizen';

    const prompt = `Scheme: ${scheme.name} (${scheme.department})
Current Benefit Summary: ${scheme.benefitHeadline}
Official Portal: ${scheme.officialPortalUrl}

Citizen Profile:
${profileSummary}

Task: ${toneNote}
Respond strictly in natural, clear ${langLabel}.
Provide:
1. simpleExplanation (what the scheme provides and how it helps this citizen)
2. eligibilitySummary (1-2 clear sentences on whether this citizen likely qualifies and what to verify)
3. eligibilityBreakdown (3-4 criterion checks matched against the profile)
4. requiredDocuments (practical list of documents needed)
5. applicationSteps (3-4 clear step-by-step instructions)
6. helpfulTip (1 practical tip to avoid rejection or delays, e.g., ID-bank linking or local citizen service center assistance).`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              simpleExplanation: { type: Type.STRING },
              eligibilitySummary: { type: Type.STRING },
              eligibilityBreakdown: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    criterion: { type: Type.STRING },
                    userStatus: { type: Type.STRING },
                    status: { type: Type.STRING, enum: ['met', 'check', 'info'] },
                  },
                  required: ['criterion', 'userStatus', 'status'],
                },
              },
              requiredDocuments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              applicationSteps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepTitle: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['stepTitle', 'detail'],
                },
              },
              helpfulTip: { type: Type.STRING },
            },
            required: [
              'simpleExplanation',
              'eligibilitySummary',
              'eligibilityBreakdown',
              'requiredDocuments',
              'applicationSteps',
              'helpfulTip',
            ],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    return handleApiError(res, err);
  }
});

app.post('/api/schemes/ask', async (req, res) => {
  try {
    const {
      scheme,
      profile,
      question,
      history = [],
      language = 'en',
    } = req.body as {
      scheme?: SchemeItem;
      profile?: CitizenProfile;
      question?: string;
      history?: SchemeChatMessage[];
      language?: Language;
    };

    if (!scheme || !question?.trim()) {
      return res.status(400).json({ error: 'Please enter a question about the scheme.' });
    }

    const ai = getGeminiClient();
    const safeLang = sanitizeLanguage(language);
    const langLabel = LANGUAGE_PROMPT_NAMES[safeLang];

    const historyText = history
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'Citizen' : 'Guide'}: ${m.text}`)
      .join('\n');

    const profileSummary = profile
      ? `Age ${profile.age || 'Not specified'}, Location: ${profile.location || 'Not specified'}, Occupation: ${profile.occupation || 'Not specified'}, Income: ${profile.incomeCategory ? formatIncomeLabel(profile.incomeCategory) : 'Not specified'}`
      : 'Not specified';

    const prompt = `Scheme Context:
- Name: ${scheme.name}
- Department: ${scheme.department}
- Benefit: ${scheme.benefitHeadline}
- Summary: ${scheme.simpleExplanation}
- Documents: ${scheme.requiredDocuments.join(', ')}
- Portal: ${scheme.officialPortalUrl}

Citizen Profile:
${profileSummary}

${historyText ? `Previous conversation:\n${historyText}\n` : ''}
Citizen's Question: ${question.trim()}

Answer clearly, accurately, and kindly in everyday ${langLabel} in 3 to 5 concise sentences. If exact income/deadline rules vary by district or financial year, mention checking the official portal or nearest local citizen service center.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          systemInstruction:
            'You are Civic Reach, a helpful civic scheme guide. Never invent fake URLs or promise guaranteed approval; give practical, accurate, plain-language guidance.',
        },
      })
    );

    return res.json({ answer: (response.text ?? '').trim() });
  } catch (err) {
    return handleApiError(res, err);
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Civic Reach server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
