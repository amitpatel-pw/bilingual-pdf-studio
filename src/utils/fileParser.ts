import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import { QuestionItem } from '../types';

// Dynamic worker URL matching installed pdfjs-dist version (prevents API/Worker mismatch)
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

export interface ParsedSingleLang {
  titleGuess: string;
  questions: Record<number, { text: string; options: { A: string; B: string; C: string; D: string } }>;
  answers: Record<number, string>;
  solutions: Record<number, string>;
}

/**
 * Fetch remote PDF or DOCX (supports Google Drive share links via /api/fetch-file)
 */
export async function fetchRemoteFileAsArrayBuffer(
  url: string
): Promise<{ buffer: ArrayBuffer; isDocx: boolean; name: string }> {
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
 * and Devanagari spacing / chhoti-i matra cleanup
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

    const midX = viewport.width / 2;
    const leftItems = items.filter((it) => it.x + it.w / 2 < midX - 10);
    const rightItems = items.filter((it) => it.x > midX - 5);
    const isTwoColumn = leftItems.length > 15 && rightItems.length > 15;

    const sortLines = (arr: Item[]) => {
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
        .map((line) => {
          const ordered = line.sort((a, b) => a.x - b.x);
          let out = '';
          for (let i = 0; i < ordered.length; i++) {
            const curr = ordered[i];
            if (i > 0) {
              const prev = ordered[i - 1];
              const gap = curr.x - (prev.x + prev.w);
              if (gap > 2.2) out += ' ';
            }
            out += curr.str;
          }
          // Fix visual chhoti 'ि' matra ordering in Devanagari PDFs
          return out
            .replace(/\u093F([\u0915-\u0939](?:\u094D[\u0915-\u0939])*)/g, '$1\u093F')
            .replace(/\s+/g, ' ')
            .trim();
        })
        .join('\n');
    };

    if (isTwoColumn) {
      const topCutoff = viewport.height * 0.88;
      const header = items.filter((it) => it.y >= topCutoff);
      const bodyLeft = leftItems.filter((it) => it.y < topCutoff);
      const bodyRight = rightItems.filter((it) => it.y < topCutoff);
      pageTexts.push(
        [sortLines(header), sortLines(bodyLeft), sortLines(bodyRight)].filter(Boolean).join('\n')
      );
    } else {
      pageTexts.push(sortLines(items));
    }
  }

  return pageTexts.join('\n');
}

/**
 * Optional Gemini Vision AI OCR for legacy-font Hindi / Math PDFs
 */
export async function extractQuestionsWithGeminiOcr(
  buffer: ArrayBuffer,
  apiKey: string,
  lang: 'en' | 'hi'
): Promise<ParsedSingleLang> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const images: { mime_type: string; data: string }[] = [];
  const maxPages = Math.min(pdf.numPages, 12);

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
        parts: [{ text: prompt }, ...images.map((img) => ({ inline_data: img }))],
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
 * Parse raw extracted text (PDF or DOCX) into Questions, Answer Key, and Solutions.
 * Supports:
 *  - Numbered questions with or without space/tab: "1. Text", "1.\tText", "1.Text", "Q1 Text", "Q4The"
 *  - Answer Key WITH heading ("Answer Key") OR WITHOUT heading (consecutive "1. (C)" lines)
 *  - Solutions WITH heading ("Hints & Solutions") OR WITHOUT heading ("1. Text Solution:" / "Q1 Text Solution:")
 */
export function parseRawPaperText(rawText: string): ParsedSingleLang {
  const text = cleanNoise(rawText);
  const firstLines = text.split('\n').slice(0, 3);
  const titleGuess =
    firstLines.find(
      (l) =>
        l.length > 2 &&
        l.length < 60 &&
        !/^(?:Q\.?\s*)?1[\.\)]/i.test(l) &&
        !/^Q\.?\s*1\b/i.test(l)
    ) || 'New Chapter';

  // 1. Detect Solution section (explicit heading OR first "1. Text Solution:" / "Q1 Text Solution:")
  const solHeading = text.match(
    /(?:Hints\s*&\s*S\s*olutions|Hints\s+and\s+Solutions|Detailed\s+Solutions|Solutions\s*:)/i
  );
  const solFirstItem = text.match(
    /(?:^|\n)\s*(?:Q\.?\s*)?1\s*[\.:\)]?\s*(?:Text\s*)?Solution\s*:/i
  );

  let solIdx = -1;
  let solSkip = 0;
  if (solHeading && solHeading.index !== undefined) {
    solIdx = solHeading.index;
    solSkip = solHeading[0].length;
  } else if (solFirstItem && solFirstItem.index !== undefined) {
    solIdx = solFirstItem.index;
    solSkip = 0;
  }

  const beforeSol = solIdx >= 0 ? text.slice(0, solIdx) : text;
  const solPart = solIdx >= 0 ? text.slice(solIdx + solSkip) : '';

  // 2. Detect Answer Key section (explicit heading OR 3+ consecutive "1. (C)" / "Q1 (C)" lines)
  const ansHeading = beforeSol.match(/(?:Ans\s*w\s*er\s*K\s*e\s*y|Answer\s+Key)/i);
  const ansBlock = beforeSol.match(
    /(?:^|\n)((?:\s*(?:Q\.?\s*)?\d+\s*[\.:\-\)]?\s*\([A-Da-d]\)\s*(?:\n|$)){3,})/
  );

  let qPart = beforeSol;
  let ansPart = '';
  if (ansHeading && ansHeading.index !== undefined) {
    qPart = beforeSol.slice(0, ansHeading.index);
    ansPart = beforeSol.slice(ansHeading.index + ansHeading[0].length);
  } else if (ansBlock && ansBlock.index !== undefined) {
    qPart = beforeSol.slice(0, ansBlock.index);
    ansPart = beforeSol.slice(ansBlock.index);
  }

  // 3. Parse Answer Key
  const answers: Record<number, string> = {};
  const ansRegex = /(?:Q\.?\s*)?(\d+)\s*[\.:\-\)]?\s*\(?([A-Da-d])\)?/g;
  let am: RegExpExecArray | null;
  while ((am = ansRegex.exec(ansPart)) !== null) {
    answers[Number(am[1])] = am[2].toUpperCase();
  }

  // 4. Parse Solutions ("Q1 Text Solution:" OR "1. Text Solution:")
  const solutions: Record<number, string> = {};
  const solBlocks = solPart.split(
    /(?=(?:^|\n)\s*(?:Q\.?\s*\d+|\d+\s*[\.:\)])\s*(?:Text\s*)?Solution\s*:?)/i
  );
  for (const blk of solBlocks) {
    const sm = blk.match(
      /^\s*(?:Q\.?\s*(\d+)|(\d+)\s*[\.:\)])\s*(?:Text\s*)?Solution\s*:?\s*([\s\S]*)/i
    );
    if (sm) {
      solutions[Number(sm[1] || sm[2])] = sm[3].trim();
    }
  }

  // 5. Parse Questions (handles Q1, Q4The, 1. Text, 1.\tText, 1.Text, Hindi start)
  const questions: ParsedSingleLang['questions'] = {};
  const qBlocks = qPart.split(
    /(?=(?:^|\n)\s*(?:Q\.?\s*\d+(?:\s|[\.:\)]|(?=[A-Za-z\u0900-\u097FΔ]))|\d+[\.\)](?:\s+|(?=[A-Za-z\u0900-\u097FΔ]))))/
  );

  for (const blk of qBlocks) {
    const qm = blk.match(/^\s*(?:Q\.?\s*(\d+)|(\d+)[\.\)])[\.:\)]?\s*([\s\S]*)/);
    if (!qm) continue;
    const qnum = Number(qm[1] || qm[2]);
    let body = qm[3].trim();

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
        const end =
          i + 1 < optMatches.length ? (optMatches[i + 1].index ?? optsStr.length) : optsStr.length;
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
