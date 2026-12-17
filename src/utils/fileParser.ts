import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import { QuestionItem } from '../types';

// Use CDN worker so Vite/Vercel builds never hit worker bundling issues
pdfjsLib.GlobalWorkerOptions.workerSrc =
  `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

export interface ParsedSingleLang {
  titleGuess: string;
  questions: Record<number, { text: string; options: { A: string; B: string; C: string; D: string } }>;
  answers: Record<number, string>;
  solutions: Record<number, string>;
}

/**
 * Fetch remote PDF or DOCX (supports Google Drive share links via /api/fetch-file)
 */
export async function fetchRemoteFileAsArrayBuffer(url: string): Promise<{ buffer: ArrayBuffer; isDocx: boolean; name: string }> {
  const trimmed = url.trim();
  const apiUrl = `/api/fetch-file?url=${encodeURIComponent(trimmed)}`;
  const res = await fetch(apiUrl);
  if (!res.ok) {
    let msg = `Failed to download (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const contentType = res.headers.get('content-type') || '';
  const buffer = await res.arrayBuffer();
  const isDocx =
    contentType.includes('wordprocessingml') ||
    trimmed.toLowerCase().endsWith('.docx') ||
    trimmed.includes('docs.google.com/document');

  return {
    buffer,
    isDocx,
    name: trimmed.split('/').pop()?.split('?')[0] || (isDocx ? 'remote.docx' : 'remote.pdf'),
  };
}

/**
 * Extract text from a DOCX ArrayBuffer using mammoth
 */
export async function extractTextFromDocx(buffer: ArrayBuffer): Promise<string> {
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return result.value || '';
}

/**
 * Extract text from a PDF ArrayBuffer using pdfjs-dist with smart 2-column detection
 */
export async function extractTextFromPdf(buffer: ArrayBuffer): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    type Item = { str: string; x: number; y: number; w: number };
    const items: Item[] = [];

    for (const raw of content.items) {
      if ('str' in raw && raw.str.trim()) {
        items.push({
          str: raw.str,
          x: raw.transform[4],
          y: raw.transform[5],
          w: raw.width || 0,
        });
      }
    }

    // Detect if page has 2-column layout by checking distribution around horizontal center
    const midX = viewport.width / 2;
    const leftItems = items.filter((it) => it.x + it.w / 2 < midX - 10);
    const rightItems = items.filter((it) => it.x > midX - 5);
    const isTwoColumn = leftItems.length > 15 && rightItems.length > 15;

    const sortLines = (arr: Item[]) => {
      // Group by Y (within 5pt tolerance), descending Y (top to bottom)
      const sorted = [...arr].sort((a, b) => b.y - a.y || a.x - b.x);
      const lines: Item[][] = [];
      for (const it of sorted) {
        const lastLine = lines[lines.length - 1];
        if (lastLine && Math.abs(lastLine[0].y - it.y) < 6) {
          lastLine.push(it);
        } else {
          lines.push([it]);
        }
      }
      return lines
        .map((line) =>
          line
            .sort((a, b) => a.x - b.x)
            .map((it) => it.str)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
        )
        .join('\n');
    };

    if (isTwoColumn) {
      // Header items near top (top 10% of page) go first
      const topCutoff = viewport.height * 0.88;
      const header = items.filter((it) => it.y >= topCutoff);
      const bodyLeft = leftItems.filter((it) => it.y < topCutoff);
      const bodyRight = rightItems.filter((it) => it.y < topCutoff);
      pageTexts.push([sortLines(header), sortLines(bodyLeft), sortLines(bodyRight)].filter(Boolean).join('\n'));
    } else {
      pageTexts.push(sortLines(items));
    }
  }

  return pageTexts.join('\n');
}

/**
 * Optional Gemini Vision AI OCR for legacy-font Hindi / Math PDFs (like PW DPPs)
 */
export async function extractQuestionsWithGeminiOcr(
  buffer: ArrayBuffer,
  apiKey: string,
  lang: 'en' | 'hi'
): Promise<ParsedSingleLang> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const images: { mime_type: string; data: string }[] = [];
  const maxPages = Math.min(pdf.numPages, 12); // Safety cap per single chapter PDF

  for (let p = 1; p <= maxPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    images.push({
      mime_type: 'image/jpeg',
      data: dataUrl.split(',')[1],
    });
  }

  const prompt = `Extract ALL questions, options (A, B, C, D), Answer Key, and Solutions (if present) from these ${
    lang === 'hi' ? 'Hindi' : 'English'
  } exam question paper pages.
Use clean Unicode ${lang === 'hi' ? 'Devanagari Hindi' : 'English'} and wrap mathematical formulas/symbols in $...$ LaTeX.
Return STRICT JSON ONLY with this exact schema (no markdown fences):
{
  "titleGuess": "Chapter Name",
  "questions": {
    "1": { "text": "...", "options": { "A": "...", "B": "...", "C": "...", "D": "..." } }
  },
  "answers": { "1": "C" },
  "solutions": { "1": "..." }
}`;

  const body = {
    contents: [
      {
        parts: [
          { text: prompt },
          ...images.map((img) => ({ inline_data: img })),
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  };

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey.trim()
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Gemini OCR error (${resp.status}): ${txt.slice(0, 180)}`);
  }

  const json = await resp.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);

  const questions: ParsedSingleLang['questions'] = {};
  for (const [k, v] of Object.entries(parsed.questions || {})) {
    const num = Number(k);
    if (!Number.isNaN(num) && v && typeof v === 'object') {
      const qv = v as { text?: string; options?: Record<string, string> };
      questions[num] = {
        text: qv.text || '',
        options: {
          A: qv.options?.A || '',
          B: qv.options?.B || '',
          C: qv.options?.C || '',
          D: qv.options?.D || '',
        },
      };
    }
  }

  const answers: Record<number, string> = {};
  for (const [k, v] of Object.entries(parsed.answers || {})) {
    const num = Number(k);
    if (!Number.isNaN(num) && typeof v === 'string') {
      answers[num] = v.replace(/[^A-Da-d]/g, '').toUpperCase();
    }
  }

  const solutions: Record<number, string> = {};
  for (const [k, v] of Object.entries(parsed.solutions || {})) {
    const num = Number(k);
    if (!Number.isNaN(num) && typeof v === 'string') {
      solutions[num] = v;
    }
  }

  return {
    titleGuess: parsed.titleGuess || 'Untitled Chapter',
    questions,
    answers,
    solutions,
  };
}

/**
 * Clean common coaching/DPP footer noise before regex parsing
 */
function cleanNoise(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((s) => {
      if (!s) return false;
      if (/^S\s*S\s*C$/i.test(s)) return false;
      if (/Android\s+App.*PW\s+Website/i.test(s)) return false;
      if (/^(CUSTOMER|P|W|\||Page\s*\d+\s*(\/\s*\d+)?)$/i.test(s)) return false;
      return true;
    })
    .join('\n');
}

/**
 * Parse raw extracted text into Questions, Answer Key, and Solutions
 */
export function parseRawPaperText(rawText: string): ParsedSingleLang {
  const text = cleanNoise(rawText);
  const firstLines = text.split('\n').slice(0, 3);
  const titleGuess =
    firstLines.find((l) => l.length > 2 && l.length < 60 && !/^Q\.?\s*1/i.test(l) && !/^1\./.test(l)) ||
    'New Chapter';

  const ansMatch = text.match(/(?:Ans\s*w\s*er\s*K\s*e\s*y|Answer\s+Key)/i);
  const solMatch = text.match(/(?:Hints\s*&\s*S\s*olutions|Hints\s+and\s+Solutions|Detailed\s+Solutions|Solutions\s*:)/i);

  let qPart = text;
  let ansPart = '';
  let solPart = '';

  const ansIdx = ansMatch?.index ?? -1;
  const solIdx = solMatch?.index ?? -1;

  if (ansIdx >= 0 && solIdx >= 0) {
    if (ansIdx < solIdx) {
      qPart = text.slice(0, ansIdx);
      ansPart = text.slice(ansIdx + ansMatch![0].length, solIdx);
      solPart = text.slice(solIdx + solMatch![0].length);
    } else {
      qPart = text.slice(0, solIdx);
      solPart = text.slice(solIdx + solMatch![0].length, ansIdx);
      ansPart = text.slice(ansIdx + ansMatch![0].length);
    }
  } else if (ansIdx >= 0) {
    qPart = text.slice(0, ansIdx);
    ansPart = text.slice(ansIdx + ansMatch![0].length);
  } else if (solIdx >= 0) {
    qPart = text.slice(0, solIdx);
    solPart = text.slice(solIdx + solMatch![0].length);
  }

  // Parse Answer Key: Q1 (C), Q1. C, 1. (C), 1) B
  const answers: Record<number, string> = {};
  const ansRegex = /(?:Q\.?\s*)?(\d+)\s*[\.:\-\)]?\s*\(?([A-Da-d])\)?/g;
  let am: RegExpExecArray | null;
  while ((am = ansRegex.exec(ansPart)) !== null) {
    answers[Number(am[1])] = am[2].toUpperCase();
  }

  // Parse Solutions: Q1 Text Solution: ... or Q1. Solution: ...
  const solutions: Record<number, string> = {};
  const solBlocks = solPart.split(/(?=(?:^|\n)\s*Q\.?\s*\d+\s*(?:Text\s*)?Solution\s*:?)/i);
  for (const blk of solBlocks) {
    const sm = blk.match(/^\s*Q\.?\s*(\d+)\s*(?:Text\s*)?Solution\s*:?\s*([\s\S]*)/i);
    if (sm) {
      solutions[Number(sm[1])] = sm[2].trim();
    }
  }

  // Parse Questions: handles Q1, Q1., Q4The (missing space), 1., 1)
  const questions: ParsedSingleLang['questions'] = {};
  const qBlocks = qPart.split(
    /(?=(?:^|\n)\s*(?:Q\.?\s*\d+(?:\s|[\.:\)]|(?=[A-Za-z\u0900-\u097FΔ]))|\d+[\.\)]\s+))/
  );

  for (const blk of qBlocks) {
    const qm = blk.match(/^\s*(?:Q\.?\s*(\d+)|(\d+)[\.\)])[\.:\)]?\s*([\s\S]*)/);
    if (!qm) continue;
    const qnum = Number(qm[1] || qm[2]);
    let body = qm[3].trim();

    // Check inline Correct Ans inside question block too
    const inlineAns = body.match(/Correct\s*Ans\s*:\s*\(?([A-Da-d])\)?/i);
    if (inlineAns) {
      answers[qnum] = inlineAns[1].toUpperCase();
      body = body.replace(inlineAns[0], '').trim();
    }

    const optAMatch = body.match(/(?:\(A\)|\bA\))\s*/);
    let qText = body;
    const opts = { A: '', B: '', C: '', D: '' };

    if (optAMatch && optAMatch.index !== undefined) {
      qText = body.slice(0, optAMatch.index).trim();
      const optsStr = body.slice(optAMatch.index);
      const optMatches = [...optsStr.matchAll(/(?:\(([A-D])\)|\b([A-D])\))\s*/g)];
      for (let i = 0; i < optMatches.length; i++) {
        const key = (optMatches[i][1] || optMatches[i][2]) as 'A' | 'B' | 'C' | 'D';
        const start = (optMatches[i].index ?? 0) + optMatches[i][0].length;
        const end = i + 1 < optMatches.length ? (optMatches[i + 1].index ?? optsStr.length) : optsStr.length;
        opts[key] = optsStr.slice(start, end).replace(/\s+/g, ' ').trim();
      }
    }

    questions[qnum] = {
      text: qText.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim(),
      options: opts,
    };
  }

  return { titleGuess, questions, answers, solutions };
}

/**
 * Merge parsed English and Hindi papers into a unified QuestionItem[] list
 */
export function mergeBilingualPapers(
  enData: ParsedSingleLang | null,
  hiData: ParsedSingleLang | null
): QuestionItem[] {
  const numSet = new Set<number>();
  if (enData) Object.keys(enData.questions).forEach((k) => numSet.add(Number(k)));
  if (hiData) Object.keys(hiData.questions).forEach((k) => numSet.add(Number(k)));

  const sortedNums = Array.from(numSet).sort((a, b) => a - b);

  return sortedNums.map((num, idx) => {
    const enQ = enData?.questions[num];
    const hiQ = hiData?.questions[num];
    const ans = enData?.answers[num] || hiData?.answers[num] || '';
    const solEn = enData?.solutions[num] || '';
    const solHi = hiData?.solutions[num] || '';

    return {
      id: `q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      number: num,
      enText: enQ?.text || '',
      hiText: hiQ?.text || '',
      options: {
        A: { en: enQ?.options.A || '', hi: hiQ?.options.A || '' },
        B: { en: enQ?.options.B || '', hi: hiQ?.options.B || '' },
        C: { en: enQ?.options.C || '', hi: hiQ?.options.C || '' },
        D: { en: enQ?.options.D || '', hi: hiQ?.options.D || '' },
      },
      correctAns: ans,
      examTag: '',
      solutionEn: solEn,
      solutionHi: solHi,
    };
  });
}
