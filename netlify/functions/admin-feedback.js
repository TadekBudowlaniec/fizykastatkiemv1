// netlify/functions/admin-feedback.js
// Oceny kursu w panelu admina (tabela course_feedback, zapis: feedback.js).
// Dostęp WYŁĄCZNIE dla users.is_admin = true. POST JSON { action, ... }:
//
//   list                         wszystkie oceny (najnowsze najpierw) + podsumowanie per kampania
//   delete { campaign, email }   usuwa jedną ocenę (np. test z własnego adresu)

const { createClient } = require('@supabase/supabase-js');
const { requireAdmin, json } = require('./_shared/admin-auth');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const PAGE = 1000;

async function listAll() {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
            .from('course_feedback')
            .select('campaign, email, rating, comment, created_at, updated_at')
            .order('updated_at', { ascending: false })
            .range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        rows.push(...(data || []));
        if (!data || data.length < PAGE) break;
    }
    return rows;
}

function summarize(rows) {
    const by = new Map();
    for (const r of rows) {
        if (!by.has(r.campaign)) by.set(r.campaign, { campaign: r.campaign, count: 0, sum: 0, comments: 0, dist: [0, 0, 0, 0, 0] });
        const s = by.get(r.campaign);
        s.count++;
        s.sum += r.rating;
        s.dist[r.rating - 1]++;
        if (r.comment) s.comments++;
    }
    return [...by.values()].map(({ sum, ...s }) => ({ ...s, avg: s.count ? Math.round((sum / s.count) * 100) / 100 : null }));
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
        const action = String(body.action || 'list');

        if (action === 'delete') {
            const campaign = String(body.campaign || '');
            const email = String(body.email || '').trim().toLowerCase();
            if (!campaign || !email) return json(400, { error: 'Brak oceny do usunięcia.' });
            const { error } = await supabase.from('course_feedback').delete().eq('campaign', campaign).eq('email', email);
            if (error) throw new Error(error.message);
        } else if (action !== 'list') {
            return json(400, { error: 'Nieznana akcja.' });
        }

        const rows = await listAll();
        return json(200, { rows, summary: summarize(rows) });
    } catch (err) {
        console.error('admin-feedback error:', err);
        // Brak tabeli = nie uruchomiono jeszcze supabase/course-feedback.sql.
        const missing = /course_feedback/.test(String(err && err.message)) && /does not exist|schema cache/.test(String(err && err.message));
        return json(500, { error: missing ? 'Brak tabeli course_feedback: uruchom supabase/course-feedback.sql w Supabase.' : 'Wystąpił błąd serwera.' });
    }
};
