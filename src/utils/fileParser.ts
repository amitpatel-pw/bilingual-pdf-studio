import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { QuestionItem, QuestionMediaBlock } from '../types';

// Dynamic worker URL matching installed pdfjs-dist version (prevents API/Worker mismatch)
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

export interface ParsedPassage {
  title: string;
  text: string;
  imageDataUrl?: string;
  images?: string[];
}

export interface ParsedSingleLang {
  titleGuess: string;
  questionOrder: number[];
  questions: Record<
    number,
    {
      text: string;
      options: {
        A: { text: string; imageDataUrl?: string };
        B: { text: string; imageDataUrl?: string };
        C: { text: string; imageDataUrl?: string };
        D: { text: string; imageDataUrl?: string };
      };
      imageDataUrl?: string;
      images?: string[];
      mediaSegments?: { label: string; imageDataUrl?: string }[];
      tables?: string[][][];
    }
  >;
  passages: Record<number, ParsedPassage>;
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
 * Convert Word Office Math (OMML <m:oMath>) XML nodes into KaTeX-ready LaTeX
 */
const MATH_SYMBOL_MAP: Record<string, string> = {
  '△': '\\triangle ',
  'Δ': '\\Delta ',
  '≅': '\\cong ',
  '≈': '\\approx ',
  '≠': '\\neq ',
  '≤': '\\le ',
  '≥': '\\ge ',
  '∠': '\\angle ',
  '°': '^\\circ',
  '×': '\\times ',
  '÷': '\\div ',
  '±': '\\pm ',
  '∓': '\\mp ',
  '∞': '\\infty ',
  'π': '\\pi ',
  'θ': '\\theta ',
  'α': '\\alpha ',
  'β': '\\beta ',
  'γ': '\\gamma ',
  'δ': '\\delta ',
  'λ': '\\lambda ',
  'μ': '\\mu ',
  'σ': '\\sigma ',
  'ω': '\\omega ',
  '√': '\\sqrt',
  '∑': '\\sum ',
  '∫': '\\int ',
  '→': '\\rightarrow ',
  '⇒': '\\Rightarrow ',
  '⇔': '\\Leftrightarrow ',
  '∈': '\\in ',
  '∉': '\\notin ',
  '⊂': '\\subset ',
  '⊆': '\\subseteq ',
  '∪': '\\cup ',
  '∩': '\\cap ',
  '⊥': '\\perp ',
  '∥': '\\parallel ',
  '∴': '\\therefore ',
  '∵': '\\because ',
  '−': '-',
  '–': '-',
  '%': '\\%',
  '&': '\\&',
  '#': '\\#',
  '$': '\\$',
};

function mapMathChars(s: string): string {
  let out = '';
  for (const ch of s) {
    out += MATH_SYMBOL_MAP[ch] ?? ch;
  }
  return out;
}

function getDirectChildByLocalName(el: Element, localName: string): Element | null {
  for (let i = 0; i < el.childNodes.length; i++) {
    const n = el.childNodes[i];
    if (n.nodeType === Node.ELEMENT_NODE && (n as Element).localName === localName) {
      return n as Element;
    }
  }
  return null;
}

function ommlNodeToLatex(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return mapMathChars(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as Element;
  const name = el.localName;

  if (name === 't') {
    return mapMathChars(el.textContent || '');
  }

  // Fraction: <m:f><m:num>...</m:num><m:den>...</m:den></m:f>
  if (name === 'f') {
    const num = getDirectChildByLocalName(el, 'num');
    const den = getDirectChildByLocalName(el, 'den');
    const numTex = num ? ommlChildrenToLatex(num) : '';
    const denTex = den ? ommlChildrenToLatex(den) : '';
    return `\\frac{${numTex}}{${denTex}}`;
  }

  // Radical / Square root: <m:rad><m:deg>...</m:deg><m:e>...</m:e></m:rad>
  if (name === 'rad') {
    const deg = getDirectChildByLocalName(el, 'deg');
    const base = getDirectChildByLocalName(el, 'e');
    const degTex = deg ? ommlChildrenToLatex(deg).trim() : '';
    const baseTex = base ? ommlChildrenToLatex(base) : '';
    return degTex ? `\\sqrt[${degTex}]{${baseTex}}` : `\\sqrt{${baseTex}}`;
  }

  // Superscript: <m:sSup><m:e>...</m:e><m:sup>...</m:sup></m:sSup>
  if (name === 'sSup') {
    const base = getDirectChildByLocalName(el, 'e');
    const sup = getDirectChildByLocalName(el, 'sup');
    let supTex = sup ? ommlChildrenToLatex(sup).trim() : '';
    // Avoid double caret when degree symbol ° is already inside <m:sup>
    if (supTex === '^\\circ' || supTex === '°') supTex = '\\circ';
    return `{${base ? ommlChildrenToLatex(base) : ''}}^{${supTex}}`;
  }

  // Subscript: <m:sSub><m:e>...</m:e><m:sub>...</m:sub></m:sSub>
  if (name === 'sSub') {
    const base = getDirectChildByLocalName(el, 'e');
    const sub = getDirectChildByLocalName(el, 'sub');
    return `{${base ? ommlChildrenToLatex(base) : ''}}_{${sub ? ommlChildrenToLatex(sub) : ''}}`;
  }

  // Sub + Sup: <m:sSubSup>
  if (name === 'sSubSup') {
    const base = getDirectChildByLocalName(el, 'e');
    const sub = getDirectChildByLocalName(el, 'sub');
    const sup = getDirectChildByLocalName(el, 'sup');
    return `{${base ? ommlChildrenToLatex(base) : ''}}_{${sub ? ommlChildrenToLatex(sub) : ''}}^{${sup ? ommlChildrenToLatex(sup) : ''}}`;
  }

  // Delimiters (parentheses, brackets): <m:d>
  if (name === 'd') {
    const dPr = getDirectChildByLocalName(el, 'dPr');
    const begChr = dPr ? getDirectChildByLocalName(dPr, 'begChr')?.getAttribute('m:val') || getDirectChildByLocalName(dPr, 'begChr')?.getAttribute('val') || '(' : '(';
    const endChr = dPr ? getDirectChildByLocalName(dPr, 'endChr')?.getAttribute('m:val') || getDirectChildByLocalName(dPr, 'endChr')?.getAttribute('val') || ')' : ')';
    const eParts: string[] = [];
    for (let i = 0; i < el.childNodes.length; i++) {
      const c = el.childNodes[i];
      if (c.nodeType === Node.ELEMENT_NODE && (c as Element).localName === 'e') {
        eParts.push(ommlChildrenToLatex(c as Element));
      }
    }
    return `${begChr}${eParts.join(', ')}${endChr}`;
  }

  // N-ary operator (sum, integral): <m:nary>
  if (name === 'nary') {
    const naryPr = getDirectChildByLocalName(el, 'naryPr');
    const chr = naryPr ? getDirectChildByLocalName(naryPr, 'chr')?.getAttribute('m:val') || getDirectChildByLocalName(naryPr, 'chr')?.getAttribute('val') || '∑' : '∑';
    const sub = getDirectChildByLocalName(el, 'sub');
    const sup = getDirectChildByLocalName(el, 'sup');
    const base = getDirectChildByLocalName(el, 'e');
    const subTex = sub ? `_{${ommlChildrenToLatex(sub)}}` : '';
    const supTex = sup ? `^{${ommlChildrenToLatex(sup)}}` : '';
    return `${mapMathChars(chr)}${subTex}${supTex}${base ? ommlChildrenToLatex(base) : ''}`;
  }

  // Bar / Overline (recurring decimals like 0.4\overline{7}): <m:bar>
  if (name === 'bar') {
    const base = getDirectChildByLocalName(el, 'e');
    return `\\overline{${base ? ommlChildrenToLatex(base) : ''}}`;
  }

  // Skip property-only nodes so their metadata doesn't leak as text
  if (name.endsWith('Pr')) {
    return '';
  }

  return ommlChildrenToLatex(el);
}

function ommlChildrenToLatex(el: Element): string {
  let out = '';
  for (let i = 0; i < el.childNodes.length; i++) {
    out += ommlNodeToLatex(el.childNodes[i]);
  }
  return out;
}

/**
 * Extract text + Word Equations (OMML <m:oMath> -> LaTeX) + MathType/DI images + tables from DOCX
 */
export async function extractTextFromDocx(buffer: ArrayBuffer): Promise<string> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const docXmlFile = zip.file('word/document.xml');
    if (!docXmlFile) {
      const raw = await mammoth.extractRawText({ arrayBuffer: buffer });
      return raw.value || '';
    }

    // 1. Load image relationships (word/_rels/document.xml.rels) for DI graphs, option images & MathType previews
    const relMap: Record<string, string> = {};
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
      const relsXml = await relsFile.async('text');
      const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
      const relNodes = relsDoc.getElementsByTagName('Relationship');
      for (let i = 0; i < relNodes.length; i++) {
        const r = relNodes[i];
        const id = r.getAttribute('Id') || '';
        const target = r.getAttribute('Target') || '';
        if (id && target && /media\//i.test(target)) {
          const cleanPath = target.startsWith('/') ? target.slice(1) : `word/${target.replace(/^\.\.\//, '')}`;
          const mediaFile = zip.file(cleanPath);
          if (mediaFile) {
            const ext = cleanPath.split('.').pop()?.toLowerCase() || '';
            const mimeMap: Record<string, string> = {
              png: 'image/png',
              jpg: 'image/jpeg',
              jpeg: 'image/jpeg',
              gif: 'image/gif',
              webp: 'image/webp',
              svg: 'image/svg+xml',
            };
            const mime = mimeMap[ext];
            if (mime) {
              const b64 = await mediaFile.async('base64');
              relMap[id] = `data:${mime};base64,${b64}`;
            }
          }
        }
      }
    }

    // 2. Parse word/document.xml
    const xmlStr = await docXmlFile.async('text');
    const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');

    const extractRunOrMath = (node: Node): string => {
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as Element;
      const name = el.localName;

      // Word OMML Equation (<m:oMath> or <m:oMathPara>)
      if (name === 'oMath' || name === 'oMathPara') {
        const latex = ommlChildrenToLatex(el).replace(/\s+/g, ' ').trim();
        return latex ? ` $${latex}$ ` : '';
      }

      // Word run <w:r>: check for superscript / subscript formatting
      if (name === 'r') {
        let vertAlign = '';
        const rPr = getDirectChildByLocalName(el, 'rPr');
        if (rPr) {
          const va = getDirectChildByLocalName(rPr, 'vertAlign');
          if (va) {
            vertAlign = va.getAttribute('w:val') || va.getAttribute('val') || '';
          }
        }
        let runContent = '';
        for (let i = 0; i < el.childNodes.length; i++) {
          runContent += extractRunOrMath(el.childNodes[i]);
        }
        if (!runContent) return '';
        if (vertAlign === 'superscript' && !runContent.includes('[[IMG:')) {
          return `<sup>${runContent}</sup>`;
        }
        if (vertAlign === 'subscript' && !runContent.includes('[[IMG:')) {
          return `<sub>${runContent}</sub>`;
        }
        return runContent;
      }

      // Text run <w:t>
      if (name === 't') {
        return el.textContent || '';
      }

      if (name === 'tab') {
        return '\t';
      }

      if (name === 'br') {
        return '\n';
      }

      // Embedded image (<a:blip r:embed="rIdX"/> or <v:imagedata r:id="rIdX"/>)
      if (name === 'blip' || name === 'imagedata') {
        const rId =
          el.getAttribute('r:embed') ||
          el.getAttribute('r:id') ||
          el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
          el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
          '';
        if (rId && relMap[rId]) {
          return `\n[[IMG:${relMap[rId]}]]\n`;
        }
        return '';
      }

      // Skip non-content property nodes
      if (name === 'pPr' || name === 'rPr' || name === 'tblPr' || name === 'tcPr') {
        return '';
      }

      let out = '';
      for (let i = 0; i < el.childNodes.length; i++) {
        out += extractRunOrMath(el.childNodes[i]);
      }
      return out;
    };

    const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0];
    if (!body) {
      const raw = await mammoth.extractRawText({ arrayBuffer: buffer });
      return raw.value || '';
    }

    const lines: string[] = [];
    for (let i = 0; i < body.childNodes.length; i++) {
      const child = body.childNodes[i];
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;

      if (el.localName === 'p') {
        lines.push(extractRunOrMath(el));
      } else if (el.localName === 'tbl') {
        const rows = el.getElementsByTagNameNS('*', 'tr');
        const tableData: string[][] = [];
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].getElementsByTagNameNS('*', 'tc');
          const cellTexts: string[] = [];
          for (let c = 0; c < cells.length; c++) {
            cellTexts.push(extractRunOrMath(cells[c]).replace(/\s+/g, ' ').trim());
          }
          if (cellTexts.some((ct) => ct.length > 0)) {
            tableData.push(cellTexts);
          }
        }
        if (tableData.length > 0) {
          lines.push(`[[TBL:${encodeURIComponent(JSON.stringify(tableData))}]]`);
        }
      }
    }

    return lines.join('\n');
  } catch {
    const raw = await mammoth.extractRawText({ arrayBuffer: buffer });
    return raw.value || '';
  }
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

  const combined = pageTexts.join('\n').trim();
  if (combined.length < 30) {
    throw new Error(
      'Ye PDF scanned / image-based hai (is me selectable text nahi hai). Neeche "AI Smart OCR" checkbox ON karke apni Gemini API Key se import karein — saare passages aur questions automatic extract ho jayenge.'
    );
  }
  return combined;
}

/**
 * Gemini Vision AI OCR (Batched for multi-page PDFs up to 40 pages).
 * Extracts Passages (Comprehension / Cloze Test / Puzzles / DI), Questions, Options, Answer Keys & Solutions.
 */
export async function extractQuestionsWithGeminiOcr(
  buffer: ArrayBuffer,
  apiKey: string,
  lang: 'en' | 'hi',
  onProgress?: (msg: string) => void
): Promise<ParsedSingleLang> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const totalPages = Math.min(pdf.numPages, 40);
  const BATCH_SIZE = 5;

  const allQuestions: ParsedSingleLang['questions'] = {};
  const allPassages: ParsedSingleLang['passages'] = {};
  const allAnswers: Record<number, string> = {};
  const allSolutions: Record<number, string> = {};
  let titleGuess = 'Untitled Chapter';

  for (let startPage = 1; startPage <= totalPages; startPage += BATCH_SIZE) {
    const endPage = Math.min(startPage + BATCH_SIZE - 1, totalPages);
    onProgress?.(
      `AI Smart OCR (${lang.toUpperCase()}): scanning pages ${startPage}-${endPage} of ${totalPages}...`
    );

    const images: { mime_type: string; data: string }[] = [];
    for (let p = startPage; p <= endPage; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.4 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      await page.render({ canvasContext: ctx, viewport }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      images.push({
        mime_type: 'image/jpeg',
        data: dataUrl.split(',')[1],
      });
    }

    const prompt = `Extract ALL passages/directions (Comprehension, Cloze Test, Puzzle, Seating Arrangement, Data Interpretation tables/descriptions), questions, options (A, B, C, D), Answer Key, and Solutions (if present) from these ${
      lang === 'hi' ? 'Hindi' : 'English'
    } exam question paper pages.
Use clean Unicode ${lang === 'hi' ? 'Devanagari Hindi' : 'English'} and wrap mathematical formulas/symbols in $...$ LaTeX.
IMPORTANT:
- Whenever a "Directions (X-Y)" / "निर्देश (X-Y)" passage, cloze test paragraph, puzzle, or DI data appears before question X, put it in "passages" keyed by the FIRST question number "X" (e.g., "1", "5", "10").
- Do NOT put the next passage inside the previous question's option (D).
Return STRICT JSON ONLY with this exact schema (no markdown fences):
{
  "titleGuess": "Chapter Name",
  "passages": {
    "1": { "title": "Directions (1-5): Read the following passage...", "text": "Full passage / puzzle / DI text..." }
  },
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

    if (startPage === 1 && parsed.titleGuess) {
      titleGuess = parsed.titleGuess;
    }

    for (const [k, v] of Object.entries(parsed.passages || {})) {
      const num = Number(k);
      if (!Number.isNaN(num) && v && typeof v === 'object') {
        const pv = v as { title?: string; text?: string };
        allPassages[num] = {
          title: pv.title || '',
          text: pv.text || '',
        };
      }
    }

    for (const [k, v] of Object.entries(parsed.questions || {})) {
      const num = Number(k);
      if (!Number.isNaN(num) && v && typeof v === 'object') {
        const qv = v as { text?: string; options?: Record<string, string> };
        allQuestions[num] = {
          text: qv.text || '',
          options: {
            A: { text: qv.options?.A || '' },
            B: { text: qv.options?.B || '' },
            C: { text: qv.options?.C || '' },
            D: { text: qv.options?.D || '' },
          },
        };
      }
    }

    for (const [k, v] of Object.entries(parsed.answers || {})) {
      const num = Number(k);
      if (!Number.isNaN(num) && typeof v === 'string') {
        allAnswers[num] = v.replace(/[^A-Da-d]/g, '').toUpperCase();
      }
    }

    for (const [k, v] of Object.entries(parsed.solutions || {})) {
      const num = Number(k);
      if (!Number.isNaN(num) && typeof v === 'string') {
        allSolutions[num] = v;
      }
    }
  }

  return {
    titleGuess,
    questionOrder: Object.keys(allQuestions).map(Number),
    questions: allQuestions,
    passages: allPassages,
    answers: allAnswers,
    solutions: allSolutions,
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
 * Helper to extract ALL embedded [[IMG:data:image/...]] images and [[TBL:...]] tables from a block
 */
function extractEmbeddedMedia(block: string): {
  text: string;
  imageDataUrl?: string;
  images: string[];
  tables: string[][][];
} {
  const images: string[] = [];
  const imgRegex = /\[\[IMG:(data:image\/[^\]]+)\]\]/g;
  let im: RegExpExecArray | null;
  while ((im = imgRegex.exec(block)) !== null) {
    images.push(im[1]);
  }

  const tables: string[][][] = [];
  const tblRegex = /\[\[TBL:([^\]]+)\]\]/g;
  let tm: RegExpExecArray | null;
  while ((tm = tblRegex.exec(block)) !== null) {
    try {
      const parsed = JSON.parse(decodeURIComponent(tm[1]));
      if (Array.isArray(parsed) && parsed.length > 0) {
        tables.push(parsed);
      }
    } catch {
      // ignore malformed table
    }
  }

  const text = block
    .replace(/\[\[IMG:data:image\/[^\]]+\]\]/g, '')
    .replace(/\[\[TBL:[^\]]+\]\]/g, '')
    .trim();

  return { text, imageDataUrl: images[0], images, tables };
}

/**
 * Splits a question body containing 1 or more [[IMG:...]] markers into:
 * - mainText: the question prompt before the first figure label
 * - segments: ordered list of { label, imageDataUrl } so "Figure(X):" stays above Img1
 *   and "Alternative figures:" stays above Img2.
 */
function splitQuestionMediaInOrder(rawBlock: string): {
  mainText: string;
  segments: { label: string; imageDataUrl?: string }[];
  images: string[];
  tables: string[][][];
} {
  // First extract tables cleanly
  const tables: string[][][] = [];
  const tblRegex = /\[\[TBL:([^\]]+)\]\]/g;
  let tm: RegExpExecArray | null;
  while ((tm = tblRegex.exec(rawBlock)) !== null) {
    try {
      const parsed = JSON.parse(decodeURIComponent(tm[1]));
      if (Array.isArray(parsed) && parsed.length > 0) tables.push(parsed);
    } catch {
      // ignore
    }
  }
  const noTables = rawBlock.replace(/\[\[TBL:[^\]]+\]\]/g, '').trim();

  const imgRegex = /\[\[IMG:(data:image\/[^\]]+)\]\]/g;
  const imgMatches = [...noTables.matchAll(imgRegex)];

  if (imgMatches.length === 0) {
    const clean = noTables
      .split(/\n+/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
    return { mainText: clean, segments: [], images: [], tables };
  }

  const images: string[] = [];
  const textParts: string[] = [];
  let cursor = 0;

  for (const m of imgMatches) {
    const start = m.index ?? 0;
    textParts.push(noTables.slice(cursor, start).trim());
    images.push(m[1]);
    cursor = start + m[0].length;
  }
  textParts.push(noTables.slice(cursor).trim());

  // Separate main question text from the short label immediately preceding Image 1 (e.g., "Figure(X):" / "आकृति (X):")
  const firstLines = textParts[0]
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let mainText = '';
  let firstLabel = '';

  if (firstLines.length >= 2) {
    const lastLine = firstLines[firstLines.length - 1];
    const looksLikeFigLabel =
      lastLine.length <= 55 &&
      /(?:fig|figure|question|problem|pattern|आकृति|प्रश्न|चित्र|उत्तर|विकल्प|:)$/i.test(
        lastLine.replace(/\s*\(?X\)?\s*:?$/i, 'fig')
      );
    if (looksLikeFigLabel || lastLine.endsWith(':')) {
      firstLabel = lastLine;
      mainText = firstLines.slice(0, -1).join('\n');
    } else {
      mainText = firstLines.join('\n');
    }
  } else {
    mainText = firstLines.join('\n');
  }

  const segments: { label: string; imageDataUrl?: string }[] = [];
  for (let i = 0; i < images.length; i++) {
    const lbl =
      i === 0
        ? firstLabel
        : textParts[i]
            .split(/\n+/)
            .map((l) => l.replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .join('\n');
    segments.push({ label: lbl, imageDataUrl: images[i] });
  }

  // If there is trailing text after the last image, keep it as a final text-only segment
  const trailing = textParts[images.length]
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  if (trailing) {
    segments.push({ label: trailing });
  }

  return { mainText, segments, images, tables };
}


/**
 * Parse raw extracted text (PDF or DOCX) into Passages, Questions, Answer Key, and Solutions.
 * Supports:
 *  - Comprehension / Cloze Test / Reasoning Puzzle / Seating Arrangement / DI Passages:
 *    "Directions (1-5) ...", "Direction (10) ...", "निर्देश (1-5) ...", "Directions for Q. 1-5:", "Passage:", "गद्यांश:"
 *  - Embedded DOCX images (DI graphs / charts / diagrams)
 *  - Numbered questions with or without space/tab: "1. Text", "1.\tText", "1.Text", "Q1 Text", "Q9Why"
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
        !/^Q\.?\s*1\b/i.test(l) &&
        !/^(?:Directions?|निर्देश|Passage|गद्यांश)/i.test(l) &&
        !l.includes('[[IMG:')
    ) || 'New Chapter';

  // 1. Detect Solution section (explicit heading OR first "1. Text Solution:" / "Q1 Text Solution:")
  const solHeading = text.match(
    /(?:Hints\s*&\s*S\s*olutions|Hints\s+and\s+Solutions|Detailed\s+Solutions|Solutions\s*:|संकेत\s*(?:और|एवं|&)\s*हल|विस्तृत\s*हल|उत्तर\s*(?:एवं|और)\s*व्याख्या)/i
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
  const ansHeading = beforeSol.match(
    /(?:Ans\s*w\s*er\s*K\s*e\s*y|Answer\s+Key|उत्तर\s*कुंजिका|उत्तर\s*कुंजी|उत्तर\s*माला)/i
  );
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

  // 5. Tokenize qPart into Passage/Direction blocks AND Question blocks
  const tokenRegex =
    /(?:^|\n)\s*(?:((?:Directions?|निर्देश)\s*(?:for\s*)?(?:\(\s*(?:Q\.?\s*|प्र\.?\s*)?\d+(?:\s*[-–—toसे]+\s*(?:Q\.?\s*|प्र\.?\s*)?\d+)?\s*\)|(?:Q\.?\s*)?\d+\s*[-–—toसे]+\s*(?:Q\.?\s*)?\d+)\s*[:.\-]?|(?:Directions?|निर्देश|Comprehension|Passage|Cloze\s*Test|गद्यांश|अनुच्छेद|Data\s+Interpretation)\s*(?:\([^)\n]*\)|\d+)?\s*[:.\-]?|(?:Read\s+the\s+(?:following\s+)?passage|Study\s+the\s+(?:following\s+)?(?:passage|graph|table|chart|information|data)|Complete\s+the\s+following\s+passage|In\s+the\s+(?:following\s+)?passage|निम्नलिखित\s+(?:गद्यांश|अनुच्छेद|जानकारी|तालिका|ग्राफ)|दिए\s+गए\s+(?:गद्यांश|अनुच्छेद|जानकारी|तालिका|ग्राफ)|नीचे\s+दिए\s+गए\s+(?:गद्यांश|अनुच्छेद|जानकारी))[^:\n.]{0,120}[:.]?)|(?:Q\.?\s*(\d+)(?=\s|[.:)]|[A-Za-z\u0900-\u097FΔ])|(\d+)[.)](?=\s+|[A-Za-z\u0900-\u097FΔ])))/gi;

  const rawMatches = [...qPart.matchAll(tokenRegex)];

  // Filter out numbered sub-statements (e.g. "1. Rigveda...", "2. Dholavira...", "3. Ashvamedha...")
  // that appear INSIDE a question before its (A)/(B)/(C)/(D) options.
  const matches: RegExpMatchArray[] = [];
  let lastAcceptedQNum: number | null = null;
  let lastAcceptedQEnd = 0;

  for (const m of rawMatches) {
    if (m[1]) {
      // Direction / Passage header: always keep
      matches.push(m);
      continue;
    }
    const isExplicitQ = Boolean(m[2]);
    const qnum = Number(m[2] || m[3]);
    const matchStart = m.index ?? 0;

    if (lastAcceptedQNum !== null) {
      const textSinceLastQ = qPart.slice(lastAcceptedQEnd, matchStart);
      const prevHasOptions = /(?:\(A\)|\bA\))\s*/.test(textSinceLastQ);

      // Rule 1: If qnum <= lastAcceptedQNum (e.g. "1., 2., 3." inside Q35), it's a sub-statement, NOT a new question
      if (qnum <= lastAcceptedQNum) {
        continue;
      }
      // Rule 2: If previous question hasn't even reached Option (A) yet and this isn't an explicit "Q2" marker,
      // then "2.", "3." are sub-statements inside Q1
      if (!prevHasOptions && !isExplicitQ) {
        continue;
      }
    }

    matches.push(m);
    lastAcceptedQNum = qnum;
    lastAcceptedQEnd = matchStart + m[0].length;
  }

  const questionOrder: number[] = [];
  const questions: ParsedSingleLang['questions'] = {};
  const passages: Record<number, ParsedPassage> = {};
  let pendingPassage: ParsedPassage | null = null;

  // If there is a substantial leading passage/paragraph BEFORE the first question (even with NO heading),
  // capture it as the passage for the first question!
  if (matches.length > 0 && !matches[0][1]) {
    const leadingRaw = qPart.slice(0, matches[0].index ?? 0).trim();
    if (leadingRaw) {
      const { text: leadText, imageDataUrl: leadImg, images: leadImgs } = extractEmbeddedMedia(leadingRaw);
      const leadLines = leadText.split('\n').map((l) => l.trim()).filter(Boolean);
      if (leadText.length > 80 || leadImgs.length > 0 || leadLines.length >= 2) {
        pendingPassage = {
          title: 'Passage / Directions',
          text: leadLines.join('\n'),
          imageDataUrl: leadImg,
          images: leadImgs.length ? leadImgs : undefined,
        };
      }
    }
  }

  for (let idx = 0; idx < matches.length; idx++) {
    const m = matches[idx];
    const start = (m.index ?? 0) + m[0].length;
    const end = idx + 1 < matches.length ? (matches[idx + 1].index ?? qPart.length) : qPart.length;
    const rawContent = qPart.slice(start, end).trim();

    if (m[1]) {
      // Direction / Passage / Comprehension / Puzzle / DI block
      const dirHeader = m[1].trim();
      const { text: cleanPassageBlock, imageDataUrl, images: passageImages } = extractEmbeddedMedia(rawContent);
      const lines = cleanPassageBlock.split('\n').map((l) => l.trim()).filter(Boolean);
      const titleParts = [dirHeader];
      let bodyStart = 0;

      while (bodyStart < lines.length && bodyStart < 2) {
        const ln = lines[bodyStart];
        // Never treat a long passage paragraph (> 120 chars) as part of the header title
        if (ln.length <= 120 && (
          /^(?:Read|Study|Complete|Answer|Comprehension|for\s+Questions?|निम्नलिखित|दिए\s*गए|नीचे)/i.test(ln) ||
          ln.endsWith('questions.')
        )) {
          titleParts.push(ln);
          bodyStart++;
          if (ln.endsWith('questions.') || ln.endsWith(':')) break;
        } else {
          break;
        }
      }

      const newTitle = titleParts.join(' ').replace(/\s+/g, ' ').trim();
      const newBody = lines.slice(bodyStart).join('\n').trim();

      if (pendingPassage) {
        // Merge consecutive passage headers/paragraphs (e.g. "Directions (1-5)" followed by "Comprehension (Q. 88-92)")
        const mergedTitle = pendingPassage.title
          ? `${pendingPassage.title} — ${newTitle}`
          : newTitle;
        const mergedText = [pendingPassage.text, newBody].filter(Boolean).join('\n');
        const mergedImages = [...(pendingPassage.images || []), ...passageImages];
        pendingPassage = {
          title: mergedTitle,
          text: mergedText,
          imageDataUrl: mergedImages[0] || pendingPassage.imageDataUrl || imageDataUrl,
          images: mergedImages.length ? mergedImages : undefined,
        };
      } else {
        pendingPassage = {
          title: newTitle,
          text: newBody,
          imageDataUrl,
          images: passageImages.length ? passageImages : undefined,
        };
      }
    } else {
      const qnum = Number(m[2] || m[3]);
      if (pendingPassage) {
        passages[qnum] = pendingPassage;
        pendingPassage = null;
      }

      let body = rawContent;

      const inlineAns = body.match(/Correct\s*Ans\s*:\s*\(?([A-Da-d])\)?/i);
      if (inlineAns) {
        answers[qnum] = inlineAns[1].toUpperCase();
        body = body.replace(inlineAns[0], '').trim();
      }

      // Prioritize explicit "(A)" so math expressions like "(90° - A)" never get misread as Option A
      const optAMatch = body.match(/\(A\)\s*/) || body.match(/(?:^|\n)\s*A\)\s*/);
      let qTextRaw = body;
      const opts: {
        A: { text: string; imageDataUrl?: string };
        B: { text: string; imageDataUrl?: string };
        C: { text: string; imageDataUrl?: string };
        D: { text: string; imageDataUrl?: string };
      } = {
        A: { text: '' },
        B: { text: '' },
        C: { text: '' },
        D: { text: '' },
      };

      if (optAMatch && optAMatch.index !== undefined) {
        qTextRaw = body.slice(0, optAMatch.index).trim();
        const optsStr = body.slice(optAMatch.index);
        const hasParenOpts = /\(A\)/.test(optsStr);
        const optMatches = hasParenOpts
          ? [...optsStr.matchAll(/\(([A-D])\)\s*/g)]
          : [...optsStr.matchAll(/(?:^|\n|\s)([A-D])\)\s*/g)];
        for (let i = 0; i < optMatches.length; i++) {
          const key = (optMatches[i][1] || optMatches[i][2]) as 'A' | 'B' | 'C' | 'D';
          const s = (optMatches[i].index ?? 0) + optMatches[i][0].length;
          const e =
            i + 1 < optMatches.length ? (optMatches[i + 1].index ?? optsStr.length) : optsStr.length;
          const rawOpt = optsStr.slice(s, e);
          const { text: optText, imageDataUrl: optImg } = extractEmbeddedMedia(rawOpt);
          opts[key] = {
            text: optText.replace(/\s+/g, ' ').trim(),
            imageDataUrl: optImg,
          };
        }
      }

      const {
        mainText: formattedQText,
        segments: mediaSegments,
        images: qImages,
        tables: qTables,
      } = splitQuestionMediaInOrder(qTextRaw);

      if (!(qnum in questions)) {
        questionOrder.push(qnum);
      }
      questions[qnum] = {
        text: formattedQText,
        options: opts,
        imageDataUrl: qImages[0],
        images: qImages.length ? qImages : undefined,
        mediaSegments: mediaSegments.length ? mediaSegments : undefined,
        tables: qTables.length ? qTables : undefined,
      };
    }
  }

  return { titleGuess, questionOrder, questions, passages, answers, solutions };
}

/**
 * Merge parsed English and Hindi papers (including Passages, DI graphs & Solutions)
 */
export function mergeBilingualPapers(
  enData: ParsedSingleLang | null,
  hiData: ParsedSingleLang | null
): QuestionItem[] {
  const orderedNums: number[] = [];
  const seen = new Set<number>();
  const addNum = (n: number) => {
    if (!seen.has(n)) {
      seen.add(n);
      orderedNums.push(n);
    }
  };

  if (enData) {
    const enOrder = enData.questionOrder?.length
      ? enData.questionOrder
      : Object.keys(enData.questions).map(Number);
    enOrder.forEach(addNum);
  }
  if (hiData) {
    const hiOrder = hiData.questionOrder?.length
      ? hiData.questionOrder
      : Object.keys(hiData.questions).map(Number);
    hiOrder.forEach(addNum);
  }

  return orderedNums.map((num, idx) => {
    const enQ = enData?.questions[num];
    const hiQ = hiData?.questions[num];
    const enP = enData?.passages?.[num];
    const hiP = hiData?.passages?.[num];
    const ans = enData?.answers[num] || hiData?.answers[num] || '';
    const solEn = enData?.solutions[num] || '';
    const solHi = hiData?.solutions[num] || '';

    const passageTitle =
      enP?.title && hiP?.title && enP.title !== hiP.title
        ? `${enP.title} / ${hiP.title}`
        : enP?.title || hiP?.title || '';

    return {
      id: `q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      number: num,
      passageTitle: passageTitle || undefined,
      passageEn: enP?.text || undefined,
      passageHi: hiP?.text || undefined,
      passageImageDataUrl: enP?.imageDataUrl || hiP?.imageDataUrl || undefined,
      passageImages: enP?.images?.length ? enP.images : hiP?.images?.length ? hiP.images : undefined,
      questionImageDataUrl: enQ?.imageDataUrl || hiQ?.imageDataUrl || undefined,
      questionImages: enQ?.images?.length ? enQ.images : hiQ?.images?.length ? hiQ.images : undefined,
      mediaBlocks: (() => {
        const enSegs = enQ?.mediaSegments || [];
        const hiSegs = hiQ?.mediaSegments || [];
        const len = Math.max(enSegs.length, hiSegs.length);
        if (len === 0) return undefined;
        const blocks: QuestionMediaBlock[] = [];
        for (let i = 0; i < len; i++) {
          blocks.push({
            labelEn: enSegs[i]?.label || undefined,
            labelHi: hiSegs[i]?.label || undefined,
            imageDataUrl: enSegs[i]?.imageDataUrl || hiSegs[i]?.imageDataUrl || undefined,
          });
        }
        return blocks;
      })(),
      enTables: enQ?.tables?.length ? enQ.tables : undefined,
      hiTables: hiQ?.tables?.length ? hiQ.tables : undefined,
      enText: enQ?.text || '',
      hiText: hiQ?.text || '',
      options: {
        A: {
          en: enQ?.options.A.text || '',
          hi: hiQ?.options.A.text || '',
          imageDataUrl: enQ?.options.A.imageDataUrl || hiQ?.options.A.imageDataUrl,
        },
        B: {
          en: enQ?.options.B.text || '',
          hi: hiQ?.options.B.text || '',
          imageDataUrl: enQ?.options.B.imageDataUrl || hiQ?.options.B.imageDataUrl,
        },
        C: {
          en: enQ?.options.C.text || '',
          hi: hiQ?.options.C.text || '',
          imageDataUrl: enQ?.options.C.imageDataUrl || hiQ?.options.C.imageDataUrl,
        },
        D: {
          en: enQ?.options.D.text || '',
          hi: hiQ?.options.D.text || '',
          imageDataUrl: enQ?.options.D.imageDataUrl || hiQ?.options.D.imageDataUrl,
        },
      },
      correctAns: ans,
      examTag: '',
      solutionEn: solEn,
      solutionHi: solHi,
    };
  });
}
