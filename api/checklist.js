import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readChecklist, summarizeChecklist } from '../checklist-data.js';
import { RequestError, requireAdmin } from './mystocks-sandbox.js';

export default async function checklist(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET to view the checklist.' });
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets') {
    return res.status(404).json({ error: 'The checklist is available in Kete Preview.' });
  }
  try {
    await requireAdmin(req);
    const markdown = await readFile(join(process.cwd(), 'KETE_FEATURE_CHECKLIST.md'), 'utf8');
    const groups = readChecklist(markdown);
    return res.status(200).json({ groups, summary: summarizeChecklist(groups) });
  } catch (error) {
    return res.status(error instanceof RequestError ? error.status : 502).json({
      error: error instanceof RequestError ? error.message : 'The checklist is temporarily unavailable.'
    });
  }
}
