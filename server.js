import express from 'express';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle } from 'docx';

dotenv.config();
const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const allowedOrigin = process.env.FRONTEND_ORIGIN || 'https://mathchb.github.io';
app.use(cors({ origin: (origin, cb) => (!origin || origin === allowedOrigin || origin.endsWith('.github.io')) ? cb(null, true) : cb(new Error('مبدأ درخواست مجاز نیست.')) }));
app.use(express.json({ limit: '2mb' }));
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: true, legacyHeaders: false }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => file.mimetype === 'application/pdf' ? cb(null, true) : cb(new Error('فقط فایل PDF پذیرفته می‌شود.')) });

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'دستیار هوشمند آزمون ریاضی', model: MODEL, keyConfigured: Boolean(API_KEY) }));

app.post('/api/analyze', upload.single('file'), async (req, res) => {
  try {
    if (!API_KEY) return res.status(503).json({ detail: 'کلید Gemini هنوز در متغیر GEMINI_API_KEY سرور تنظیم نشده است.' });
    if (!req.file) return res.status(400).json({ detail: 'فایل PDF دریافت نشد.' });
    const grade = String(req.body.grade || 'ریاضی').slice(0, 160);
    const focus = String(req.body.focus || '').slice(0, 2000);
    const mode = req.body.mode === 'answers' ? 'فقط پاسخ‌نامه تشریحی' : 'متن سؤال‌ها همراه پاسخ‌نامه تشریحی';
    const prompt = `نقش تو دبیر متخصص ریاضی و طراح پاسخ‌نامه دقیق است. فایل PDF آزمون را با دقت بررسی کن. همه سؤال‌ها را به ترتیب استخراج کن و هر سؤال را مرحله‌به‌مرحله حل کن. هیچ داده، عدد، علامت، گزینه یا شرطی را حدس نزن. اگر بخشی ناخوانا یا مبهم است، آن را صریحاً در notes گزارش کن و پاسخ قطعی نساز. محاسبات را کنترل کن و پاسخ نهایی را جداگانه بنویس. فرمول‌ها را با نمادهای متنی استاندارد و خوانا بنویس. پایه/درس: ${grade}. نوع خروجی: ${mode}. دستور دبیر: ${focus || 'حل کامل و آموزشی با ذکر مراحل و فرمول‌ها'}. خروجی فقط JSON معتبر با ساختار {"questions":[{"number":"1","question":"متن کامل سؤال","answer":"راه‌حل تشریحی مرحله‌به‌مرحله","final_answer":"پاسخ نهایی"}],"notes":["نکات ابهام یا کیفیت فایل"]} باشد. تمام متن‌ها فارسی باشند مگر نمادهای ریاضی.`;
    const body = { contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'application/pdf', data: req.file.buffer.toString('base64') } }] }], generationConfig: { temperature: 0.15, responseMimeType: 'application/json' } };
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(API_KEY)}`;
    const upstream = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const raw = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const message = raw?.error?.message || `خطای سرویس Gemini (${upstream.status})`;
      return res.status(502).json({ detail: `پاسخ Gemini: ${message}` });
    }
    const text = raw?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    let data;
    try { data = JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
    catch { return res.status(502).json({ detail: 'پاسخ Gemini در قالب JSON قابل‌خواندن نبود. لطفاً دوباره تلاش کنید.' }); }
    if (!Array.isArray(data.questions)) return res.status(502).json({ detail: 'ساختار پاسخ Gemini معتبر نیست.' });
    return res.json({ questions: data.questions, notes: Array.isArray(data.notes) ? data.notes : [], model: MODEL });
  } catch (e) {
    return res.status(500).json({ detail: e.message || 'خطای داخلی سرور' });
  }
});

app.post('/api/docx', async (req, res) => {
  try {
    const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];
    if (!questions.length) return res.status(400).json({ detail: 'پاسخ‌نامه‌ای برای ساخت Word وجود ندارد.' });
    const children = [new Paragraph({ text: 'پاسخ‌نامه تشریحی آزمون ریاضی', heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, bidirectional: true }), new Paragraph({ text: `تعداد سؤال‌ها: ${questions.length}`, alignment: AlignmentType.RIGHT, bidirectional: true }), new Paragraph({ text: '' })];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i] || {};
      children.push(new Paragraph({ text: `سؤال ${q.number || i + 1}`, heading: HeadingLevel.HEADING_1, alignment: AlignmentType.RIGHT, bidirectional: true, spacing: { before: 240, after: 100 } }));
      children.push(new Paragraph({ children: [new TextRun({ text: 'صورت سؤال: ', bold: true }), new TextRun(String(q.question || ''))], alignment: AlignmentType.RIGHT, bidirectional: true, spacing: { after: 120 } }));
      children.push(new Paragraph({ children: [new TextRun({ text: 'پاسخ تشریحی: ', bold: true }), new TextRun(String(q.answer || ''))], alignment: AlignmentType.RIGHT, bidirectional: true, spacing: { after: 120 } }));
      children.push(new Paragraph({ children: [new TextRun({ text: 'پاسخ نهایی: ', bold: true, color: '087E70' }), new TextRun({ text: String(q.final_answer || ''), bold: true })], alignment: AlignmentType.RIGHT, bidirectional: true, border: { bottom: { color: 'D9E2EF', style: BorderStyle.SINGLE, size: 4, space: 8 } }, spacing: { after: 220 } }));
    }
    if (Array.isArray(req.body.notes) && req.body.notes.length) {
      children.push(new Paragraph({ text: 'نکات و موارد نیازمند بازبینی', heading: HeadingLevel.HEADING_1, alignment: AlignmentType.RIGHT, bidirectional: true }));
      req.body.notes.forEach(n => children.push(new Paragraph({ text: String(n), bullet: { indent: 360 }, alignment: AlignmentType.RIGHT, bidirectional: true })));
    }
    const doc = new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, right: 1000, bottom: 1000, left: 1000 } } }, children }], styles: { default: { document: { run: { font: 'B Nazanin', size: 28 } } } } });
    const buffer = await Packer.toBuffer(doc);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''math-answer-key.docx");
    res.send(buffer);
  } catch (e) { res.status(500).json({ detail: e.message || 'ساخت فایل Word ناموفق بود.' }); }
});

app.use((err, _req, res, _next) => res.status(400).json({ detail: err.message || 'درخواست نامعتبر است.' }));
app.listen(PORT, () => console.log(`Math Exam Assistant API listening on ${PORT}`));
