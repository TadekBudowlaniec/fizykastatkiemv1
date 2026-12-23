-- ============================================================================
-- course-feedback.sql — oceny kursu od kursantów (kampania „ocena kursu").
-- Uruchom RAZ na żywej bazie (SQL Editor w Supabase). Idempotentne.
--
-- Mail z kampanii (audience: 'students' w CAMPAIGNS, _shared/mailer.js) ma 5
-- gwiazdek. Każda prowadzi na /ocena/?t=<token>&s=<1-5>, gdzie kursant zatwierdza
-- ocenę i może dopisać, co poprawić. Zapis robi netlify/functions/feedback.js.
-- Jeden wiersz = ostatnia ocena danej osoby w danej kampanii (ponowne wysłanie
-- formularza nadpisuje ocenę i komentarz).
-- ============================================================================

create table if not exists public.course_feedback (
    campaign    text        not null,                 -- slug kampanii z CAMPAIGNS
    email       text        not null,                 -- lowercase, z podpisanego tokenu
    rating      smallint    not null check (rating between 1 and 5),
    comment     text        check (comment is null or char_length(comment) <= 4000),
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    primary key (campaign, email)
);

create index if not exists course_feedback_updated_idx
    on public.course_feedback (updated_at desc);

-- RLS ON, zero polityk => tylko service_role (funkcje Netlify), jak email_subscribers.
alter table public.course_feedback enable row level security;

-- Podgląd:
--   select campaign, count(*), round(avg(rating), 2) from public.course_feedback group by campaign;
