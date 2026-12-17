# BilingualPDF Studio

A web app for creating publication-ready **Bilingual (English + Hindi) Question Bank PDFs** with:
- Custom Cover Page (Designer Cover or Custom A4 Image Upload)
- Auto Table of Contents (Index) with **clickable `Click Here >` links** that jump directly to each chapter in the exported PDF
- Separate English & Hindi PDF/DOCX uploads OR **Google Drive / Direct URL** import (powered by Vercel Serverless `/api/fetch-file`)
- Optional **AI Smart OCR (Gemini Vision)** for legacy-font Hindi & Math PDFs
- Smart option merging (identical options shown once; different options shown as `English / Hindi` or `English (Hindi)`)
- Automatic Answer Key mapping right next to each question (`Correct Ans: C`)
- Toggle between **Questions + Options + Answer Key ONLY** vs **With Detailed Solutions**
- Full color customization for every font, badge, banner, index, and footer element
- Repeating **Text or Logo Watermark** with adjustable opacity, size, and angle
- Repeating **Footer with multiple clickable links** (Telegram, YouTube, App, Website, etc.)

## Deploy on Vercel (Zero Config)
1. Push this folder to a GitHub repository.
2. Go to [vercel.com](https://vercel.com), click **Add New Project**, and import your GitHub repository.
3. Click **Deploy** — Vercel automatically detects Vite + `/api/fetch-file.js` and builds it live!
