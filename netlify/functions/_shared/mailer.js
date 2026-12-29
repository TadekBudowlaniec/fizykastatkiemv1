// netlify/functions/_shared/mailer.js
// Silnik mailingu na Resend (zastępuje Brevo). CommonJS, używany przez
// subscribe.js (Dzień 1 od razu), send-sequence.js (Dni 2-5 z crona) oraz
// send-campaign*.js (jednorazowe kampanie do całej bazy, stała CAMPAIGNS).
//
// Założenia deliverability (cel: skrzynka „Główne", nie „Oferty"):
//  - wysyłka 1:1 przez Resend, bez plakietki, bez pixela śledzącego,
//  - lekki HTML: czarny tekst, jeden CTA, brak obrazków,
//  - wersja tekstowa (text/plain) obok HTML,
//  - nagłówek List-Unsubscribe + widoczny link „wypisz się" (RODO + Gmail).
//
// Formatowanie treści: w paragrafach można używać **pogrubienia**. Cudzysłowy
// polskie „ ". Świadomie NIE używamy długich myślników.

const crypto = require('crypto');

const RESEND_API_KEY = process.env.RESEND_API_KEY;
// „Nazwa <adres>" — nazwa jak od człowieka pomaga trafić do Primary.
const EMAIL_FROM = process.env.EMAIL_FROM || 'Czarek z FizykaStatkiem <hej@fizykastatkiem.pl>';
const REPLY_TO = process.env.EMAIL_REPLY_TO || 'hej@fizykastatkiem.pl';
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://fizykastatkiem.pl').replace(/\/$/, '');
const UNSUB_SECRET = process.env.UNSUB_SECRET || '';
// Data matury z fizyki (do placeholdera {{dni}}). Zgodna z MATURA w lib/kurs.ts;
// po maturze 2027 podbić razem z nią.
const MATURA_DATE = process.env.MATURA_DATE || '2027-05-19';

// ── Treść sekwencji (źródło prawdy) ──────────────────────────────────────────
// paragraphs → akapity; cta → jedyny link (przycisk); outro → zakończenie + podpis.
const SEQUENCE = [
    {
        day: 1,
        subject: 'Twój planer nauki jest gotowy',
        preheader: 'Zajrzyj do środka i zobacz, od czego zacząć w tym tygodniu.',
        paragraphs: [
            'Cześć!',
            'Gotowe. Twój **darmowy planer nauki do matury z fizyki** czeka w środku: spersonalizowany plan dzień po dniu, aż do egzaminu.',
            'Zanim zaczniesz, jedna rada, która naprawdę dużo zmienia. **Nie ucz się wszystkiego naraz.** Ucz się tego, co planer pokazuje na dany dzień.',
            'Jak z niego korzystać w trzech krokach:',
            '1. Wejdź do planera i **zaznacz działy, które już ogarniasz**. Resztą zajmiemy się my.',
            '2. Otwórz sekcję **„Dziś w planie”**. To Twoje jedyne zadanie na dzisiaj. Tyle, nic więcej.',
            '3. Odhaczaj kolejne kroki. Pasek postępu zrobi swoje, a matura przestanie być „ogromem” i zamieni się w listę małych, wykonalnych rzeczy.',
        ],
        cta: { label: 'Otwórz swój planer', url: `${FRONTEND_URL}/planer` },
        outro: [
            'Jutro napiszę Ci, dlaczego fizyka wydaje się trudniejsza, niż jest w rzeczywistości (i co z tym zrobić).',
            'Do jutra,\n**Czarek**\nFizykaStatkiem',
        ],
    },
    {
        day: 2,
        subject: 'Fizyka nie jest trudna. Jest źle tłumaczona.',
        preheader: 'Prawdziwy powód, dla którego „nie rozumiesz”, i jak to odwrócić.',
        paragraphs: [
            'Cześć!',
            'Powiem Ci coś, czego nie usłyszysz w szkole. Jeśli „nie rozumiesz fizyki”, to **prawie nigdy nie jest kwestia zdolności**. To kwestia tego, że ktoś pokazał Ci wzór, zanim wyjaśnił, o co w ogóle chodzi.',
            'Fizyka to nie jest zbiór dwustu wzorów do wykucia. To garść prostych zasad, które **powtarzają się w każdym dziale**. Kto raz zobaczy je „od środka”, przestaje uczyć się na pamięć i zaczyna rozumieć.',
            'Przykład? Ten sam sposób myślenia o sile z dynamiki wraca w ruchu drgającym, w polu grawitacyjnym i w prądzie. **Jedna intuicja, a cztery działy z głowy.**',
            'Dlatego mój kurs nie zaczyna się od wzorów, tylko od **„dlaczego”**. A wzory? Wtedy same wchodzą do głowy.',
        ],
        cta: { label: 'Zobacz moduł „Tutaj zacznij” (za darmo)', url: `${FRONTEND_URL}/kurs/0` },
        outro: [
            'Jutro pokażę Ci historię kogoś, kto był dokładnie tam, gdzie Ty jesteś teraz.',
            '**Czarek**\nFizykaStatkiem',
        ],
    },
    {
        day: 3,
        subject: '„Byłam pewna, że obleję”. Skończyło się inaczej.',
        preheader: 'Historia Nadii i to, co konkretnie zmieniła.',
        paragraphs: [
            'Cześć!',
            'Nadia napisała do mnie w lutym. Trzy miesiące do matury, w głowie chaos, a w dzienniku oceny, na które „lepiej nie patrzeć”.',
            'Nie była leniwa, wręcz przeciwnie: uczyła się dużo. Tylko **bez planu**. Raz kinematyka, raz elektryczność, wszystko po łebkach, nic do końca.',
            'Zmieniła dwie rzeczy.',
            'Po pierwsze, **przestała skakać po działach**. Zaczęła brać tematy po kolei, jeden po drugim, dokładnie tak, jak układa to planer.',
            'Po drugie, **zaczęła od zrozumienia, a nie od zadań**. Najpierw „dlaczego”, potem liczby.',
            'Efekt? Z „na pewno obleję” zrobiło się spokojne wejście na maturę i wynik, którego sama się nie spodziewała. Nie dlatego, że nagle stała się geniuszem, tylko dlatego, że zaczęła uczyć się **systemem, a nie zrywami**.',
            'Ta sama zasada działa u każdego: **plan i zrozumienie znaczą więcej niż godziny wkuwania**.',
            'Plan już masz: czeka w Twoim planerze. Brakuje tylko materiału, który tłumaczy „dlaczego”. O tym jutro. Dorzucę Ci wtedy kawałek za darmo.',
        ],
        cta: { label: 'Wróć do planera i zrób dzisiejszy krok', url: `${FRONTEND_URL}/planer` },
        outro: ['**Czarek**\nFizykaStatkiem'],
    },
    {
        day: 4,
        subject: 'Cała kinematyka w jednej zasadzie',
        preheader: 'Zrozum to raz, a zadania z ruchu przestaną być problemem.',
        paragraphs: [
            'Cześć!',
            'Obiecana pigułka. Bez sprzedaży, po prostu weź i korzystaj.',
            'Kinematyka w jednym zdaniu? Każde zadanie z ruchu to odpowiedź na trzy pytania: gdzie jest ciało, jak szybko się porusza i jak ta prędkość się zmienia. Położenie, prędkość, przyspieszenie. Tyle. Reszta to warianty tej samej historii.',
            'Mała zmiana myślenia, która pozwala uniknąć mnóstwa błędów: zanim cokolwiek wstawisz do wzoru, **narysuj sytuację i zaznacz zwroty** (co jest dodatnie, a co ujemne). Osiemdziesiąt procent pomyłek w kinematyce nie wynika ze złego wzoru, tylko ze złego znaku.',
            'Tak właśnie uczę w kursie: **najpierw obraz i intuicja, dopiero potem rachunki**.',
        ],
        cta: { label: 'Zobacz darmowy moduł „Tutaj zacznij”', url: `${FRONTEND_URL}/kurs/0` },
        outro: [
            'Jutro ostatni mail z tej serii. Pokażę Ci, jak przejść od „rozumiem pojedyncze tematy” do „mam ogarnięty cały materiał na maturę”.',
            '**Czarek**\nFizykaStatkiem',
        ],
    },
    {
        day: 5,
        subject: 'Masz plan. Czas na resztę mapy.',
        preheader: 'Kurs Pełny z Gwarancją Dobrego Wyniku, czyli nauka bez ryzyka.',
        paragraphs: [
            'Cześć!',
            'W ostatnich dniach wysłałem Ci plan i kawałek metody. To działa, ale to wciąż tylko fragment.',
            '**Kurs Pełny** to cały materiał maturalny z fizyki, poukładany tak, jak układa go Twój planer: dział po dziale, od „dlaczego” aż po zadania maturalne z rozwiązaniami krok po kroku.',
            'Co dostajesz:',
            '• Wszystkie działy, od kinematyki po fizykę jądrową, w jednej spójnej metodzie.',
            '• Wideo, materiały PDF i zadania z pełnymi rozwiązaniami.',
            '• Planer, który prowadzi Cię przez to wszystko aż do matury.',
            'Cena: **828 zł** za komplet. To mniej niż kilka godzin korepetycji, a kurs zostaje z Tobą do samego egzaminu.',
            'Najważniejsze: **Gwarancja Dobrego Wyniku**. Uczysz się według planu, a jeśli kurs Ci nie pomoże, masz jasne zasady zwrotu. Ryzyko jest po mojej stronie, nie Twojej. Twoje jedyne zadanie to robić dzienny krok z planera.',
        ],
        cta: { label: 'Zobacz Kurs Pełny', url: `${FRONTEND_URL}/cennik` },
        outro: [
            'Masz plan. Masz metodę. Zostało tylko zacząć.',
            'Trzymam kciuki za Twoją maturę,\n**Czarek**\nFizykaStatkiem',
            'PS Jeśli wolisz zacząć od pojedynczego działu, żeby sprawdzić, jak uczę, też możesz. Ale komplet z gwarancją to najspokojniejsza droga do wyniku, na którym Ci zależy.',
        ],
    },
];

const TOTAL_DAYS = SEQUENCE.length;

function getEmailForDay(day) {
    return SEQUENCE.find((e) => e.day === day) || null;
}

// ── Kampanie jednorazowe (do całej bazy leadów) ─────────────────────────────
// Ten sam format co SEQUENCE, ale zamiast `day` jest `slug` (klucz w tabeli
// email_campaign_sends, dzięki któremu nikt nie dostanie kampanii dwa razy).
// Placeholdery {{dni}} / {{tygodnie}} podstawiane są w momencie wysyłki.
// Wysyłka: send-campaign.js (podgląd/test) i send-campaign-background.js (baza).
const CAMPAIGNS = [
    {
        slug: 'odliczanie-2027-1',
        subject: 'Do matury z fizyki zostało {{dni}} dni. Jak Ci idzie?',
        preheader: 'Krótki check-in od Czarka i jedna rzecz, którą warto zrobić w tym tygodniu.',
        paragraphs: [
            'Cześć!',
            'Jakiś czas temu odebrałeś ode mnie planer nauki do matury z fizyki albo założyłeś konto na FizykaStatkiem. Dziś piszę krótko, bo chcę Cię o coś zapytać.',
            'Do matury z fizyki zostało **{{dni}} dni**. Brzmi jak dużo, ale w praktyce to {{tygodnie}} tygodni, a w nich szkoła, inne przedmioty i zwykłe życie. Na fizykę realnie zostaje kilka godzin w tygodniu.',
            'Dobra wiadomość: przy 16 działach to wciąż wystarcza, **jeśli idziesz po kolei i wiesz, co robić dziś**. Po to jest planer. Gorsza wiadomość: każdy tydzień zwlekania zabiera z tego zapasu kawałek, którego potem nie da się odzyskać.',
            'Więc pytanie: **na czym stoisz?** Odpisz mi jednym zdaniem, który dział sprawia Ci najwięcej problemu. Czytam każdą odpowiedź i odpisuję, czasem z krótkim materiałem, który pomaga odblokować temat.',
            'A jeśli czujesz, że sam planer to za mało i brakuje Ci kogoś, kto wytłumaczy „dlaczego” zamiast podać wzór, to po to jest **Kurs Pełny**: wszystkie 16 działów, ponad 30 godzin wideo, zadania z rozwiązaniami krok po kroku i ten sam planer, który prowadzi Cię do egzaminu. Cena: **828 zł** jednorazowo, z **Gwarancją Dobrego Wyniku**. Jeśli kurs Ci nie pomoże, masz jasne zasady zwrotu.',
        ],
        cta: { label: 'Zobacz Kurs Pełny', url: `${FRONTEND_URL}/cennik` },
        outro: [
            'Nawet jeśli nic nie kupisz, zrób dziś jedną rzecz: otwórz planer i odhacz pierwszy krok. Na start to naprawdę wystarczy.',
            'Trzymam kciuki,\n**Czarek**\nFizykaStatkiem',
            'PS Odpowiedz po prostu na tego maila. Odpowiedzi trafiają prosto do mnie.',
        ],
    },
    {
        // Prośba o ocenę kursu. audience 'students' = TYLKO kursanci z dostępem
        // (odwrotnie niż kampanie sprzedażowe, patrz resolveRecipients w campaign.js).
        // rating zamiast cta: w mailu 5 gwiazdek, każda prowadzi na /ocena/, gdzie
        // kursant zatwierdza ocenę i dopisuje, co poprawić (zapis: feedback.js).
        slug: 'ocena-kursu-2026-12',
        audience: 'students',
        subject: 'Jak oceniasz kurs? Wystarczy jedno kliknięcie',
        preheader: 'Kliknij od 1 do 5 gwiazdek i napisz, co mam poprawić.',
        paragraphs: [
            'Cześć!',
            'Piszę, bo masz dostęp do kursu na FizykaStatkiem, a ja chcę go jeszcze poprawić przed maturą 2027. Do egzaminu zostało {{dni}} dni, więc to dobry moment.',
            'Mam jedną prośbę: **oceń kurs od 1 do 5 gwiazdek**. Kliknij gwiazdkę poniżej, a otworzy się krótka strona, na której możesz dopisać, **co poprawić, czego brakuje albo co nie działa**.',
            'Liczy się szczera ocena, także niska. Każdy komentarz czytam sam, a rzeczy zgłaszane najczęściej poprawiam w pierwszej kolejności.',
        ],
        rating: {
            question: 'Jak oceniasz kurs FizykaStatkiem?',
            low: '1 = słabo',
            high: '5 = świetnie',
        },
        outro: [
            'Dzięki, że płyniesz ze mną,\n**Czarek**\nFizykaStatkiem',
            'PS Wolisz napisać więcej? Po prostu odpowiedz na tego maila. Odpowiedzi trafiają prosto do mnie.',
        ],
    },
];

function getCampaign(slug) {
    return CAMPAIGNS.find((c) => c.slug === slug) || null;
}

// ── Wypis (unsubscribe) ──────────────────────────────────────────────────────
// Token = base64url(email).hmacSHA256(email, UNSUB_SECRET). Bez sekretu nie da
// się podrobić linku wypisującego cudzy adres.
function unsubToken(email) {
    const e = String(email).trim().toLowerCase();
    const b = Buffer.from(e).toString('base64url');
    const sig = crypto.createHmac('sha256', UNSUB_SECRET).update(e).digest('base64url');
    return `${b}.${sig}`;
}

function verifyUnsubToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [b, sig] = token.split('.');
    let email;
    try {
        email = Buffer.from(b, 'base64url').toString('utf8').trim().toLowerCase();
    } catch {
        return null;
    }
    const expected = crypto.createHmac('sha256', UNSUB_SECRET).update(email).digest('base64url');
    // porównanie w stałym czasie
    const a = Buffer.from(sig || '');
    const c = Buffer.from(expected);
    if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return null;
    return email;
}

function unsubUrl(email) {
    return `${FRONTEND_URL}/.netlify/functions/unsubscribe?t=${encodeURIComponent(unsubToken(email))}`;
}

// ── Ocena kursu (link z gwiazdki w mailu) ────────────────────────────────────
// Token = base64url(email).base64url(slug).hmacSHA256('feedback:' + slug + ':' + email).
// Inny prefiks niż wypis, więc tokenu z linku „wypisz się" nie da się użyć do
// oceny (i odwrotnie). Ocenić można tylko kampanię, do której token był wydany.
function feedbackSig(email, slug) {
    return crypto.createHmac('sha256', UNSUB_SECRET).update(`feedback:${slug}:${email}`).digest('base64url');
}

function feedbackToken(email, slug) {
    const e = String(email).trim().toLowerCase();
    const s = String(slug);
    return `${Buffer.from(e).toString('base64url')}.${Buffer.from(s).toString('base64url')}.${feedbackSig(e, s)}`;
}

// Zwraca { email, campaign } albo null.
function verifyFeedbackToken(token) {
    if (!UNSUB_SECRET || !token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    let email;
    let slug;
    try {
        email = Buffer.from(parts[0], 'base64url').toString('utf8').trim().toLowerCase();
        slug = Buffer.from(parts[1], 'base64url').toString('utf8');
    } catch {
        return null;
    }
    if (!email || !getCampaign(slug)) return null;
    const a = Buffer.from(parts[2] || '');
    const c = Buffer.from(feedbackSig(email, slug));
    if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return null;
    return { email, campaign: slug };
}

function feedbackUrl(email, slug, stars) {
    return `${FRONTEND_URL}/ocena/?t=${encodeURIComponent(feedbackToken(email, slug))}&s=${stars}`;
}

// ── Render ───────────────────────────────────────────────────────────────────
function esc(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Escape + zamiana **pogrubienia** na <strong> (esc nie rusza gwiazdek).
function inlineHtml(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function inlineText(s) {
    return String(s).replace(/\*\*(.+?)\*\*/g, '$1');
}

function ctaWithUtm(url, utmCampaign, utmContent) {
    const u = new URL(url);
    u.searchParams.set('utm_source', 'resend');
    u.searchParams.set('utm_medium', 'email');
    u.searchParams.set('utm_campaign', utmCampaign);
    u.searchParams.set('utm_content', utmContent);
    return u.toString();
}

// Placeholdery w treści (podstawiane w momencie wysyłki, nie w definicji):
//   {{dni}}      liczba dni do matury z fizyki (wg MATURA_DATE),
//   {{tygodnie}} to samo w pełnych tygodniach.
function daysToMatura(now = Date.now()) {
    const target = new Date(`${MATURA_DATE}T00:00:00+02:00`).getTime();
    return Math.max(0, Math.ceil((target - now) / (24 * 60 * 60 * 1000)));
}

function fillPlaceholders(s, vars) {
    return String(s).replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// Zwraca kopię definicji maila z podstawionymi placeholderami.
function materialize(def, now = Date.now()) {
    const dni = daysToMatura(now);
    const vars = { dni, tygodnie: Math.floor(dni / 7) };
    const f = (s) => fillPlaceholders(s, vars);
    return {
        ...def,
        subject: f(def.subject),
        preheader: f(def.preheader),
        paragraphs: def.paragraphs.map(f),
        outro: (def.outro || []).map(f),
        cta: def.cta ? { ...def.cta, label: f(def.cta.label) } : null,
    };
}

// Skąd mamy adres: stopka musi mówić prawdę (RODO). 'lead' = zapis po planer
// (email_subscribers), 'account' = konto na platformie bez kupionego kursu.
const REASON = {
    lead: 'Dostajesz tego maila, bo Twój adres został zapisany przy pobieraniu planera nauki na fizykastatkiem.pl.',
    account: 'Dostajesz tego maila, bo masz konto na fizykastatkiem.pl.',
    student: 'Dostajesz tego maila, bo masz dostęp do kursu na fizykastatkiem.pl.',
};
const reasonFor = (source) => REASON[source] || REASON.lead;
// Kampania tylko do kursantów zawsze ma stopkę „masz dostęp do kursu" (także w
// podglądzie i teście z panelu, które nie znają źródła adresu).
const sourceFor = (email, source) => (email && email.audience === 'students' ? 'student' : source);

// Blok gwiazdek (kampanie z `rating`): 5 osobnych linków, tabela zamiast flexa,
// bo klienci pocztowi (Outlook, Gmail) różnie renderują CSS.
function ratingHtml(email, recipientEmail) {
    const cells = [1, 2, 3, 4, 5]
        .map((n) => {
            const url = feedbackUrl(recipientEmail, email.slug, n);
            return (
                `<td align="center" style="padding:0 3px">` +
                `<a href="${esc(url)}" title="${n} na 5" style="display:block;text-decoration:none;color:#f5a623;` +
                `font-size:38px;line-height:44px">&#9733;</a>` +
                `<a href="${esc(url)}" style="display:block;text-decoration:none;color:#6b6b76;font-size:13px;font-weight:700">${n}</a>` +
                `</td>`
            );
        })
        .join('');
    return (
        `<div style="margin:26px 0;padding:18px 12px;border:1px solid #ececf1;border-radius:16px;text-align:center">` +
        `<p style="margin:0 0 10px;font-weight:700">${esc(email.rating.question)}</p>` +
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto"><tr>${cells}</tr></table>` +
        `<p style="margin:8px 0 0;font-size:12px;color:#9a9aa5">${esc(email.rating.low)} &middot; ${esc(email.rating.high)}</p>` +
        `</div>`
    );
}

// Lekki, „ludzki" HTML: systemowy font, czarny tekst, jeden przycisk CTA
// (albo blok gwiazdek, gdy kampania ma `rating`).
function buildHtml(email, unsub, source, recipientEmail) {
    const paras = email.paragraphs
        .map((p) => `<p style="margin:0 0 16px">${inlineHtml(p)}</p>`)
        .join('\n');
    const outro = (email.outro || [])
        .map((p) => `<p style="margin:0 0 16px">${inlineHtml(p).replace(/\n/g, '<br>')}</p>`)
        .join('\n');
    const cta = email.rating
        ? ratingHtml(email, recipientEmail)
        : `<p style="margin:26px 0">` +
          `<a href="${esc(ctaWithUtm(email.cta.url, email.utm.campaign, email.utm.content))}" style="display:inline-block;background:#6b4df6;color:#ffffff;` +
          `text-decoration:none;font-weight:700;font-size:16px;padding:13px 24px;border-radius:9999px">` +
          `${esc(email.cta.label)} &rarr;</a></p>`;

    return `<!doctype html>
<html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;background:#ffffff}</style></head>
<body>
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden">${esc(email.preheader)}</span>
<div style="max-width:560px;margin:0 auto;padding:28px 22px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.65;color:#1a1a1a">
${paras}
${cta}
${outro}
<hr style="border:none;border-top:1px solid #ececf1;margin:28px 0 14px">
<p style="margin:0;font-size:12px;line-height:1.5;color:#9a9aa5">${esc(reasonFor(source))}<br>
Nie chcesz więcej wiadomości? <a href="${esc(unsub)}" style="color:#9a9aa5">Wypisz się</a>.</p>
</div>
</body></html>`;
}

function buildText(email, unsub, source, recipientEmail) {
    const action = email.rating
        ? [
              `${email.rating.question} (${email.rating.low}, ${email.rating.high})`,
              ...[5, 4, 3, 2, 1].map((n) => `${'★'.repeat(n)} (${n}): ${feedbackUrl(recipientEmail, email.slug, n)}`),
          ].join('\n')
        : `${email.cta.label}: ${ctaWithUtm(email.cta.url, email.utm.campaign, email.utm.content)}`;
    const parts = [
        ...email.paragraphs.map(inlineText),
        action,
        ...(email.outro || []).map(inlineText),
        '',
        '---',
        reasonFor(source),
        `Wypisz się: ${unsub}`,
    ];
    return parts.join('\n\n');
}

// Gotowy do renderu mail: definicja + placeholdery + UTM.
function prepareSequenceEmail(day, now = Date.now()) {
    const def = getEmailForDay(day);
    if (!def) return null;
    return { ...materialize(def, now), utm: { campaign: 'welcome', content: `dzien${day}` } };
}

function prepareCampaignEmail(slug, now = Date.now()) {
    const def = getCampaign(slug);
    if (!def) return null;
    return { ...materialize(def, now), utm: { campaign: slug, content: 'broadcast' } };
}

// Podgląd (HTML + text + temat) bez wysyłki. Do test-sequence / send-campaign.
// source: 'lead' (domyślnie) | 'account' - patrz REASON.
function renderEmail(email, recipientEmail, source = 'lead') {
    source = sourceFor(email, source);
    const unsub = unsubUrl(recipientEmail);
    return {
        subject: email.subject,
        html: buildHtml(email, unsub, source, recipientEmail),
        text: buildText(email, unsub, source, recipientEmail),
    };
}

// ── Wysyłka przez Resend ─────────────────────────────────────────────────────
// Zwraca { ok, id?, status?, error? }. Nie rzuca — błąd tylko zwracany.
async function sendSequenceEmail(recipientEmail, day) {
    const email = prepareSequenceEmail(day);
    if (!email) return { ok: false, error: `no email for day ${day}` };
    return sendEmail(recipientEmail, email);
}

async function sendCampaignEmail(recipientEmail, slug, source = 'lead') {
    const email = prepareCampaignEmail(slug);
    if (!email) return { ok: false, error: `no campaign ${slug}` };
    return sendEmail(recipientEmail, email, source);
}

async function sendEmail(recipientEmail, email, source = 'lead') {
    if (!RESEND_API_KEY) return { ok: false, error: 'RESEND_API_KEY missing' };
    source = sourceFor(email, source);

    const unsub = unsubUrl(recipientEmail);
    const body = {
        from: EMAIL_FROM,
        to: [recipientEmail],
        reply_to: REPLY_TO,
        subject: email.subject,
        html: buildHtml(email, unsub, source, recipientEmail),
        text: buildText(email, unsub, source, recipientEmail),
        headers: {
            'List-Unsubscribe': `<${unsub}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
    };

    try {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${RESEND_API_KEY}`,
            },
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) return { ok: true, id: data.id };
        return { ok: false, status: res.status, error: data && data.message ? data.message : `HTTP ${res.status}` };
    } catch (e) {
        return { ok: false, error: String(e && e.message ? e.message : e) };
    }
}

module.exports = {
    SEQUENCE,
    TOTAL_DAYS,
    CAMPAIGNS,
    MATURA_DATE,
    getEmailForDay,
    getCampaign,
    daysToMatura,
    prepareSequenceEmail,
    prepareCampaignEmail,
    renderEmail,
    sendSequenceEmail,
    sendCampaignEmail,
    unsubToken,
    verifyUnsubToken,
    unsubUrl,
    feedbackToken,
    verifyFeedbackToken,
    feedbackUrl,
};
