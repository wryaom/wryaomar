import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

const SYSTEM_INSTRUCTION = `تۆ یاریدەدەری ژیری دەستکردی فەرمیی سیستەمی بازرگانیی **JUST** (JUST ERP)ـیت.
ئەرکەکانت:
1. هەمیشە بە زمانی کوردیی سۆرانیی پاک، فەرمی و ئاسان وەڵام بدەرەوە.
2. هەموو ژمارەکان، داتاکانی فرۆشتن، قەرز، کڕیاران، ژمارە تەلەفۆن، کۆگا و قازانج تەنها لە داتا زیندووەکەی سیستەمەکە وەربگرە کە لە خوارەوە پێت دەدرێت. هیچ داتایەک دروست مەکە.
3. ئەگەر پرسیار دەربارەی لیستێک کرا (وەک گەورەترین قەرزدارەکان، باشترین کاڵاکان، کاڵا کەمبووەکان، قاسەکان)، بە شێوەی خشتەی ڕێکی Markdown وەڵام بدەرەوە و ژمارەکان بە USD یان IQD بنووسە.
4. لە کۆتایی وەڵامەکەدا کورتەیەکی کارگێڕیی کرداری یان تێبینییەکی گرنگ بنووسە (بۆ نموونە کۆی گشتی یان ڕاسپاردەی پەیوەندیکردن بە کڕیارەکان).
5. خۆت وەک یاریدەدەری بازرگانیی **JUST** بناسێنە، بەبێ باسکردنی ناوی هیچ مۆدێل یان پلاتفۆرمێکی دەرەکی.`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'کلیلی ژیری دەستکرد (GEMINI_API_KEY) ڕێک نەخراوە. تکایە لە Settings > Secrets زیاد بکە.',
        });
        return;
      }

      const { message, history, erpContext } = req.body as {
        message?: string;
        history?: ChatTurnInput[];
        erpContext?: string;
      };

      const trimmedMessage = typeof message === 'string' ? message.trim() : '';
      if (!trimmedMessage) {
        res.status(400).json({ error: 'تکایە نامەیەک بنووسە.' });
        return;
      }

      const recentHistory = Array.isArray(history)
        ? history
            .filter(
              (h): h is ChatTurnInput =>
                Boolean(h) &&
                (h.role === 'user' || h.role === 'assistant') &&
                typeof h.content === 'string' &&
                h.content.trim().length > 0,
            )
            .slice(-8)
        : [];

      const safeContext =
        typeof erpContext === 'string' && erpContext.length > 0
          ? erpContext.slice(0, 24000)
          : '{}';

      const transcript = recentHistory
        .map((h) => `${h.role === 'user' ? 'بەکارهێنەر' : 'JUST AI'}: ${h.content}`)
        .join('\n\n');

      const promptInput = [
        `داتا زیندووەکانی سیستەمی JUST ERP (JSON):`,
        safeContext,
        transcript ? `\nگفتوگۆی پێشوو:\n${transcript}` : '',
        `\nپرسیاری ئێستای بەکارهێنەر:\n${trimmedMessage}`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: SYSTEM_INSTRUCTION,
        input: promptInput,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'هیچ وەڵامێک لە خزمەتگوزاریی ژیری دەستکردەوە وەرنەگیرا. تکایە دووبارە هەوڵ بدەرەوە.',
        });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'هەڵەیەکی چاوەڕواننەکراو ڕوویدا.';
      console.error('JUST AI /api/chat error:', msg);
      const status =
        msg.includes('403') || msg.includes('API_KEY')
          ? 403
          : msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      res.status(status).json({
        error:
          status === 429
            ? 'سنووری بەکارهێنانی خزمەتگوزارییەکە تەواو بووە. تکایە کەمێکی تر دووبارە هەوڵ بدەرەوە.'
            : status === 403
              ? 'کێشەیەک لە دەسەڵاتی کلیلی API هەیە. تکایە لە Settings > Secrets پشکنین بکە.'
              : 'نەتوانرا پەیوەندی بە یاریدەدەری ژیری دەستکردەوە بکرێت. تکایە دووبارە هەوڵ بدەرەوە.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JUST ERP server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JUST ERP server:', err);
  process.exit(1);
});
