// netlify/functions/admin-emails.js
// Skrzynka w panelu admina: maile odebrane (Resend Receiving, MX domeny → Resend)
// i wysłane (Resend Emails API). Nic nie zapisujemy w bazie — źródłem jest Resend.
// Dostęp WYŁĄCZNIE dla users.is_admin = true. POST JSON { action, box, ... }:
//
//   list { box: 'received'|'sent', after? }   strona listy (metadane, bez treści)
//   get  { box, id }                          pełna treść jednego maila (html/text)
//
// Wymaga RESEND_API_KEY z uprawnieniem „Full access” (klucz „Sending access”
// nie może listować maili — wtedy zwracamy czytelny błąd).

const { requireAdmin, json } = require('./_shared/admin-auth');

const RESEND = 'https://api.resend.com';
const LIMIT = 30;
const BOXES = { received: '/emails/receiving', sent: '/emails' };

async function resend(path) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw Object.assign(new Error('Brak RESEND_API_KEY w zmiennych środowiskowych.'), { expose: true });
    const res = await fetch(RESEND + path, { headers: { Authorization: `Bearer ${key}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = String(data.message || data.error || `Resend ${res.status}`);
        if (res.status === 401 || res.status === 403 || /restricted|permission/i.test(msg)) {
            throw Object.assign(
                new Error('Klucz RESEND_API_KEY nie ma uprawnień do odczytu maili (potrzebny „Full access”).'),
                { expose: true }
            );
        }
        if (res.status === 429) throw Object.assign(new Error('Resend: za dużo zapytań, spróbuj za chwilę.'), { expose: true });
        throw new Error(msg);
    }
    return data;
}

const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);

function slimListItem(box, e) {
    return {
        id: e.id,
        from: e.from || '',
        to: arr(e.to),
        subject: e.subject || '',
        created_at: e.created_at,
        status: box === 'sent' ? e.last_event || null : null,
        attachments: box === 'received' ? arr(e.attachments).length : 0,
    };
}

function slimDetail(box, e) {
    return {
        ...slimListItem(box, e),
        cc: arr(e.cc),
        reply_to: arr(e.reply_to),
        html: e.html || null,
        text: e.text || null,
        attachments: arr(e.attachments).map((a) => ({
            filename: a.filename || 'załącznik',
            size: a.size || null,
            content_type: a.content_type || null,
        })),
    };
}

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method Not Allowed' });
    try {
        const gate = await requireAdmin(event);
        if (gate.response) return gate.response;

        let body = {};
        try {
            body = JSON.parse(event.body || '{}');
        } catch {
            return json(400, { error: 'Nieprawidłowe body.' });
        }
        const box = body.box === 'sent' ? 'sent' : 'received';
        const base = BOXES[box];
        const action = String(body.action || 'list');

        if (action === 'list') {
            const qs = new URLSearchParams({ limit: String(LIMIT) });
            if (body.after) qs.set('after', String(body.after));
            const data = await resend(`${base}?${qs}`);
            const items = arr(data.data).map((e) => slimListItem(box, e));
            return json(200, { box, items, hasMore: !!data.has_more });
        }

        if (action === 'get') {
            const id = String(body.id || '');
            if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) return json(400, { error: 'Nieprawidłowe id.' });
            const data = await resend(`${base}/${id}`);
            return json(200, { box, email: slimDetail(box, data) });
        }

        return json(400, { error: 'Nieznana akcja.' });
    } catch (err) {
        console.error('admin-emails error:', err);
        return json(500, { error: err && err.expose ? err.message : 'Nie udało się pobrać maili z Resend.' });
    }
};
