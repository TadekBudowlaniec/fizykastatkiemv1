'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

/**
 * Strona z linku gwiazdki w mailu „ocena kursu": /ocena/?t=<token>&s=<1-5>.
 * Gwiazdka z maila jest wstępnie zaznaczona, ale zapis następuje dopiero po
 * „Wyślij ocenę" (skanery linków w skrzynkach otwierają wszystkie gwiazdki).
 * Backend: netlify/functions/feedback.js.
 */

const ENDPOINT = '/.netlify/functions/feedback';
const LABELS = ['', 'Słabo', 'Tak sobie', 'Dobrze', 'Bardzo dobrze', 'Świetnie'];
const MAX_COMMENT = 4000;

type State = 'loading' | 'ready' | 'saving' | 'saved' | 'invalid';

async function call(body: unknown) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    rating?: number | null;
    comment?: string | null;
  };
  if (!res.ok || !data.ok) throw Object.assign(new Error(data.error || `Błąd ${res.status}`), { status: res.status });
  return data;
}

export function RatingClient() {
  const [token, setToken] = useState('');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState<string | null>(null);
  const [savedBefore, setSavedBefore] = useState(false);

  useEffect(() => {
    const qp = new URLSearchParams(window.location.search);
    const t = qp.get('t') || '';
    const s = Number(qp.get('s'));
    setToken(t);
    if (!t) {
      setState('invalid');
      return;
    }
    if (Number.isInteger(s) && s >= 1 && s <= 5) setRating(s);
    // Wcześniejsza ocena (np. drugie kliknięcie w mail): dopisujemy komentarz,
    // a gwiazdka z bieżącego kliknięcia ma pierwszeństwo.
    call({ t })
      .then((d) => {
        if (d.rating) {
          setSavedBefore(true);
          if (!(s >= 1 && s <= 5)) setRating(d.rating);
        }
        if (d.comment) setComment(d.comment);
        setState('ready');
      })
      .catch((e: Error & { status?: number }) => {
        if (e.status === 400) setState('invalid');
        else {
          setError(e.message);
          setState('ready');
        }
      });
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) {
      setError('Wybierz od 1 do 5 gwiazdek.');
      return;
    }
    setState('saving');
    setError(null);
    try {
      await call({ t: token, rating, comment });
      setState('saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać oceny.');
      setState('ready');
    }
  };

  const shown = hover || rating;

  return (
    <section className="flex min-h-[75vh] items-center justify-center bg-cloud px-5 py-16">
      <div className="w-full max-w-lg rounded-3xl border border-line bg-white p-6 shadow-card sm:p-9">
        {state === 'invalid' ? (
          <>
            <h1 className="font-display text-2xl font-extrabold text-ink">Ten link nie działa</h1>
            <p className="mt-3 text-slate">
              Link do oceny jest nieprawidłowy albo niekompletny. Otwórz go jeszcze raz z maila albo po
              prostu odpisz na maila, a przeczytam Twoją opinię.
            </p>
            <div className="mt-6">
              <Button href="/" variant="outline" size="sm">
                Wróć na stronę główną
              </Button>
            </div>
          </>
        ) : state === 'saved' ? (
          <>
            <div className="text-4xl" aria-hidden>
              🙏
            </div>
            <h1 className="mt-3 font-display text-2xl font-extrabold text-ink">Dziękuję za ocenę!</h1>
            <p className="mt-3 text-slate">
              Zapisałem <strong>{rating} na 5</strong>
              {comment.trim() ? ' razem z Twoim komentarzem' : ''}. Każdą opinię czytam sam, a najczęściej
              zgłaszane rzeczy poprawiam w pierwszej kolejności.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button href="/kurs" variant="gradient" size="sm">
                Wróć do kursu
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setState('ready')}>
                Zmień ocenę
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={submit}>
            <p className="text-xs font-bold uppercase tracking-wider text-muted">FizykaStatkiem</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              Jak oceniasz kurs?
            </h1>
            {savedBefore && (
              <p className="mt-2 text-sm text-muted">
                Masz już zapisaną ocenę. Możesz ją zmienić i dopisać komentarz.
              </p>
            )}

            <div className="mt-6 flex items-center gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Ocena od 1 do 5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} na 5`}
                  onClick={() => setRating(n)}
                  onMouseEnter={() => setHover(n)}
                  className={cn(
                    'text-5xl leading-none transition-transform hover:scale-110 sm:text-6xl',
                    n <= shown ? 'text-[#f5a623]' : 'text-slate-200'
                  )}
                >
                  ★
                </button>
              ))}
            </div>
            <p className="mt-2 h-5 text-sm font-semibold text-ink">
              {shown ? `${shown} na 5 · ${LABELS[shown]}` : 'Kliknij gwiazdkę'}
            </p>

            <label htmlFor="comment" className="mt-6 block text-sm font-bold text-ink">
              Co byś poprawił(a)? Czego brakuje albo co nie działa?
            </label>
            <textarea
              id="comment"
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, MAX_COMMENT))}
              rows={5}
              placeholder="Np. który dział jest niejasny, czego brakuje w materiałach, co przeszkadza w platformie…"
              className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 text-ink outline-none focus:border-brand-500"
            />
            <p className="mt-1 text-xs text-muted">Nieobowiązkowe, ale bardzo pomaga.</p>

            {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

            <Button
              type="submit"
              variant="gradient"
              className="mt-6 w-full"
              disabled={state === 'loading' || state === 'saving' || !rating}
            >
              {state === 'saving' ? 'Zapisuję…' : 'Wyślij ocenę'}
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}
