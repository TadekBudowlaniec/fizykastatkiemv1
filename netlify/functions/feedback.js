// netlify/functions/feedback.js
// Ocena kursu z maila (kampania z `rating` w CAMPAIGNS, _shared/mailer.js).
// Publiczna, bez logowania: tożsamość i kampanię niesie podpisany token z linku
// gwiazdki (feedbackToken), więc nikt nie oceni za kogoś innego.
//
// POST JSON:
//   { t }                         -> { ok, rating, comment } dotychczasowa ocena (albo null)
//   { t, rating: 1-5, comment? }  -> zapis (upsert: kolejne wysłanie nadpisuje ocenę)
//
// Zapis dopiero po kliknięciu „Wyślij" na /ocena/, nie przy samym wejściu w link:
// skanery linków w skrzynkach (np. Outlook) otwierają wszystkie 5 gwiazdek
// i wpisywałyby losowe oceny.

const { createClient } = require('@supabase/supabase-js');
const { verifyFeedbackToken } = require('./_shared/mailer');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const MAX_COMMENT = 4000;

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify(body),
    };
}

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method Not Allowed' });

    let body = {};
    try {
        body = JSON.parse(event.body || '{}');
    } catch {
        return json(400, { ok: false, error: 'Nieprawidłowe dane.' });
    }

    const who = verifyFeedbackToken(String(body.t || ''));
    if (!who) return json(400, { ok: false, error: 'Ten link do oceny jest nieprawidłowy albo niekompletny.' });

    try {
        if (body.rating === undefined) {
            const { data, error } = await supabase
                .from('course_feedback')
                .select('rating, comment')
                .eq('campaign', who.campaign)
                .eq('email', who.email)
                .maybeSingle();
            if (error) throw error;
            return json(200, { ok: true, rating: data ? data.rating : null, comment: data ? data.comment : null });
        }

        const rating = Number(body.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return json(400, { ok: false, error: 'Wybierz od 1 do 5 gwiazdek.' });
        }
        const comment = String(body.comment || '').trim().slice(0, MAX_COMMENT) || null;

        const { error } = await supabase.from('course_feedback').upsert(
            {
                campaign: who.campaign,
                email: who.email,
                rating,
                comment,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'campaign,email' }
        );
        if (error) throw error;
        return json(200, { ok: true, rating, comment });
    } catch (e) {
        console.error('feedback error:', e);
        return json(500, { ok: false, error: 'Nie udało się zapisać oceny. Spróbuj za chwilę albo odpisz na maila.' });
    }
};
