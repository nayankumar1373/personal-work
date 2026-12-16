'use strict';
const { ok, created, noContent } = require('../../core/http');
const { E } = require('../../core/errors');
const { parse, parseId, parsePagination, paged, z } = require('../../core/validate');
const { buildChunks } = require('../../ai/text');
const { fetchWebText } = require('../../utils/webtext');
const { createGateway } = require('../../ai/gateway');

const url = z.string({ required_error: 'url is required' }).trim().max(2000).url('Enter a valid URL')
  .refine((v) => /^https?:\/\//i.test(v), 'URL must start with http or https');
const title = z.string().trim().min(1, 'Title is required').max(200, 'Title is too long');

const bodyText = z.string().max(400_000, 'Text is too long (maximum 400,000 characters)');
const pages = z.array(z.object({ page: z.number().int().min(1).max(5000), text: z.string().max(100_000) })).max(1000);

const schemas = {
  upload: z.object({
    text: bodyText.optional(),
    pages: pages.optional(),
    file_base64: z.string().max(4_500_000).optional(),
    mime_type: z.string().max(100).optional(),
    title,
    source_type: z.enum(['pdf', 'image'], { errorMap: () => ({ message: 'source_type must be pdf or image' }) }),
    storage_url: z.string().trim().min(1, 'storage_url is required').max(1000),
    file_size_kb: z.number({ required_error: 'file_size_kb is required' }).int().min(1, 'File is empty').max(1_000_000),
  }),
  link: z.object({ url, title: title.optional(), text: bodyText.optional(), fetch: z.boolean().optional() }),
  rename: z.object({ title }),
  list: z.object({ type: z.enum(['pdf', 'youtube', 'web', 'image']).optional() }),
};

const COLUMNS = `document_id, title, source_type, storage_url, source_url, file_size_kb, status, uploaded_at`;

function youtubeId(link) {
  let u;
  try { u = new URL(link); } catch { return null; }
  const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '');
  if (host === 'youtu.be') return /^[\w-]{11}$/.test(u.pathname.slice(1)) ? u.pathname.slice(1) : null;
  if (host === 'youtube.com' && u.pathname === '/watch') {
    const v = u.searchParams.get('v');
    return v && /^[\w-]{11}$/.test(v) ? v : null;
  }
  return null;
}

module.exports = function documentRoutes(router, { db, config, shared, auth }) {
  const ai = createGateway({ config, db });

  async function insert(userId, values) {
    const chunks = buildChunks({ text: values.text, pages: values.pages });
    return db.transaction(async (q) => {
      const { rows } = await q(
        `INSERT INTO documents (user_id, title, source_type, storage_url, source_url, file_size_kb, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
        [userId, values.title, values.source_type, values.storage_url ?? null, values.source_url ?? null, values.file_size_kb ?? null,
          chunks.length ? 'ready' : 'processing'],
      );
      if (chunks.length) {
        await q(
          `INSERT INTO document_chunks (document_id, chunk_index, content, page_number)
           SELECT $1::uuid, t.i - 1, t.c, NULLIF(t.p, '')::int
             FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS t(c, p, i)`,
          [rows[0].document_id, chunks.map((c) => c.content), chunks.map((c) => (c.page ? String(c.page) : ''))],
        );
      }
      await shared.logActivity(q, userId, 'document_added', rows[0].document_id);
      return { ...rows[0], chunk_count: chunks.length };
    });
  }

  // POST /api/documents/upload (Supports PDF, Scanned PDF OCR, Images OCR, DOCX, PPTX, TXT, MD, CSV)
  router.post('/api/documents/upload', auth, async (ctx) => {
    const input = parse(schemas.upload, ctx.body);
    const plan = await shared.getPlan(ctx.user.id);
    if (input.file_size_kb > plan.max_file_mb * 1024) {
      throw E.tooLarge('FILE_TOO_LARGE', `The ${plan.plan_name} plan allows files up to ${plan.max_file_mb} MB`);
    }

    let finalText = input.text || '';
    const hasPages = Array.isArray(input.pages) && input.pages.some((p) => p.text && p.text.trim().length > 0);

    if (!hasPages && finalText.trim().length < 20 && input.file_base64) {
      const buffer = Buffer.from(input.file_base64, 'base64');
      const mimeType = input.mime_type || (input.source_type === 'image' ? 'image/jpeg' : 'application/pdf');
      const extracted = await ai.extractTextFromFile({ userId: ctx.user.id, buffer, mimeType });
      if (extracted && extracted.trim().length >= 5) {
        finalText = extracted.trim();
      } else {
        throw E.unprocessable('NO_READABLE_TEXT', 'Could not extract readable text from this file. Please try a clearer image or document.');
      }
    }

    return created(await insert(ctx.user.id, { ...input, text: finalText }));
  });

  // POST /api/documents/youtube
  router.post('/api/documents/youtube', auth, async (ctx) => {
    const input = parse(schemas.link, ctx.body);
    const id = youtubeId(input.url);
    if (!id) throw E.validation([{ field: 'url', message: 'Enter a valid YouTube video link' }]);
    return created(await insert(ctx.user.id, {
      title: input.title || `YouTube video ${id}`, source_type: 'youtube', source_url: input.url, text: input.text,
    }));
  });

  // POST /api/documents/web
  router.post('/api/documents/web', auth, async (ctx) => {
    const input = parse(schemas.link, ctx.body);
    let text = input.text;
    if (!text && input.fetch) {
      try { text = await fetchWebText(input.url); } catch (err) {
        throw E.unprocessable('PAGE_NOT_READABLE', `Could not read this page (${err.message}). Paste the text instead`);
      }
    }
    return created(await insert(ctx.user.id, {
      title: input.title || new URL(input.url).hostname, source_type: 'web', source_url: input.url, text,
    }));
  });

  // GET /api/documents
  router.get('/api/documents', auth, async (ctx) => {
    const { type } = parse(schemas.list, ctx.query);
    const pg = parsePagination(ctx.query);
    const where = 'user_id = $1 AND ($2::text IS NULL OR source_type = $2)';
    const [rows, total] = await Promise.all([
      db.query(`SELECT ${COLUMNS} FROM documents WHERE ${where} ORDER BY uploaded_at DESC LIMIT $3 OFFSET $4`,
        [ctx.user.id, type ?? null, pg.limit, pg.offset]),
      db.query(`SELECT count(*) AS n FROM documents WHERE ${where}`, [ctx.user.id, type ?? null]),
    ]);
    return ok(paged(rows.rows, total.rows[0].n, pg));
  });

  // GET /api/documents/:id
  router.get('/api/documents/:id', auth, async (ctx) => {
    const { rows } = await db.query(
      `SELECT ${COLUMNS}, (SELECT count(*) FROM document_chunks c WHERE c.document_id = d.document_id) AS chunk_count
         FROM documents d WHERE document_id = $1 AND user_id = $2`,
      [parseId(ctx.params.id), ctx.user.id],
    );
    if (!rows[0]) throw E.notFound('Document');
    return ok(rows[0]);
  });

  // GET /api/documents/:id/chunks
  router.get('/api/documents/:id/chunks', auth, async (ctx) => {
    const id = parseId(ctx.params.id);
    const own = await db.query('SELECT 1 FROM documents WHERE document_id = $1 AND user_id = $2', [id, ctx.user.id]);
    if (!own.rowCount) throw E.notFound('Document');
    const { rows } = await db.query(
      'SELECT chunk_index, page_number, content FROM document_chunks WHERE document_id = $1 ORDER BY chunk_index LIMIT 60', [id]);
    return ok({ data: rows });
  });

  // PATCH /api/documents/:id
  router.patch('/api/documents/:id', auth, async (ctx) => {
    const { title: newTitle } = parse(schemas.rename, ctx.body);
    const { rows } = await db.query(
      `UPDATE documents SET title = $1 WHERE document_id = $2 AND user_id = $3 RETURNING ${COLUMNS}`,
      [newTitle, parseId(ctx.params.id), ctx.user.id],
    );
    if (!rows[0]) throw E.notFound('Document');
    return ok(rows[0]);
  });

  // DELETE /api/documents/:id
  router.delete('/api/documents/:id', auth, async (ctx) => {
    const { rowCount } = await db.query('DELETE FROM documents WHERE document_id = $1 AND user_id = $2',
      [parseId(ctx.params.id), ctx.user.id]);
    if (!rowCount) throw E.notFound('Document');
    return noContent();
  });
};