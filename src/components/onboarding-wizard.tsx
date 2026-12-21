"use client";

import { Logo } from "@/components/logo";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { finishOnboarding, skipOnboarding } from "@/lib/onboarding-actions";
import { AGE_BANDS, AVOID, FORMATS, GOALS, HOBBIES, INTERESTS, LANGS, SUBS, VOLUMES, suggestInterests, type AgeBand, type Answers, type Goal, type Lang, type Volume } from "@/lib/onboarding";
import type { ItemKind } from "@/lib/ingest/types";

const CHIP =
  "chip cursor-pointer select-none has-[:checked]:border-tx has-[:checked]:bg-tx has-[:checked]:font-semibold has-[:checked]:text-bg has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ac";
const CARD = "wiz-card";

type Step = "intro" | "about" | "interests" | "details" | "hobbies" | "formats" | "lang" | "volume" | "avoid" | "review";
const ALL_STEPS: Step[] = ["intro", "about", "interests", "details", "hobbies", "formats", "lang", "volume", "avoid", "review"];

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Checks({ name, options, value, onChange }: { name: string; options: { key: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.key} className={CHIP}>
          <input type="checkbox" name={name} value={o.key} checked={value.includes(o.key)} onChange={() => onChange(toggle(value, o.key))} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

function Radios({ name, options, value, onChange }: { name: string; options: { key: string; label: string; hint: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid gap-3">
      {options.map((o) => (
        <label key={o.key} className={CARD}>
          <input type="radio" name={name} value={o.key} checked={value === o.key} onChange={() => onChange(o.key)} className="sr-only" />
          <span className="font-semibold">{o.label}</span>
          <span className="text-sm text-mu">{o.hint}</span>
        </label>
      ))}
    </div>
  );
}

const labels = (opts: { key: string; label: string }[], keys: string[]) => keys.map((k) => opts.find((o) => o.key === k)?.label).filter(Boolean).join(", ") || "nenhum";

export function OnboardingWizard({ name, initial, redo }: { name: string | null; initial: Answers; redo: boolean }) {
  const [step, setStep] = useState(redo ? 1 : 0);
  const [a, setA] = useState<Answers>(initial);
  const [suggested, setSuggested] = useState(false);
  // O passo dos recortes só existe se algum assunto escolhido tem recortes.
  const STEPS = ALL_STEPS.filter((x) => x !== "details" || a.interests.some((k) => (SUBS[k] ?? []).length > 0));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const cur = STEPS[step];
  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
  }, [step]);

  const next = () => {
    if (cur === "about" && a.interests.length === 0) {
      const sug = suggestInterests(a.age, a.goals);
      if (sug.length) { set("interests", sug); setSuggested(true); }
    }
    setStep(step + 1);
  };
  const canNext = cur === "interests" ? a.interests.length > 0 : cur === "formats" ? a.formats.length > 0 : true;
  const total = STEPS.length - 1; // sem contar a abertura
  const build = () => { setError(null); start(async () => { const r = await finishOnboarding(a); if (r?.error) setError(r.error); }); };
  const skip = () => { setError(null); start(async () => { const r = await skipOnboarding(); if (r?.error) setError(r.error); }); };

  const title: Record<Exclude<Step, "intro">, [string, string]> = {
    about: ["Conta um pouco sobre você", "Opcional. Serve só para sugerir assuntos no próximo passo, e você pode mudar tudo. A idade fica guardada como faixa, nunca como data."],
    details: ["O que importa dentro de cada assunto?", "Aqui é o filtro de verdade: o que você marcar sobe no seu feed. O resto fica mais para baixo, sem sumir."],
    interests: ["O que você quer acompanhar?", suggested ? "Já deixei marcado o que costuma agradar a quem tem a sua idade e os seus objetivos. É só uma sugestão: desmarque o que não combina." : "Escolha quantos quiser. Cada assunto liga fontes dessa área."],
    hobbies: ["Quais são os seus hobbies?", "Opcional. Ajuda a trazer assuntos que você gosta, mesmo fora das áreas acima."],
    formats: ["Em que formato você prefere?", "Escolha pelo menos um. O briefing do dia respeita isso."],
    lang: ["Em que idioma?", "Isso decide quais fontes entram."],
    volume: ["Quanto conteúdo por dia?", "Você muda isso quando quiser."],
    avoid: ["O que você não quer ver?", "Opcional. Itens com esses assuntos somem do seu feed de vez. Dá para mudar em Conta."],
    review: ["Tudo certo?", "Ao montar, o Pulse escolhe as fontes e já busca as primeiras notícias, vídeos e podcasts."],
  };

  return (
    <div className="canvas"><div className="mx-auto flex min-h-screen max-w-2xl flex-col px-5 py-6 sm:py-10">
      <header className="flex items-center justify-between gap-3">
        <Logo className="text-lg" />
        {redo ? (
          <Link href="/account" className="btn-ghost min-h-11 text-sm">Cancelar</Link>
        ) : (
          <button type="button" onClick={skip} disabled={pending} className="min-h-11 rounded-lg px-3 text-sm text-mu hover:bg-sf2 disabled:opacity-60">Pular e usar o padrão</button>
        )}
      </header>

      <main className="flex flex-1 flex-col justify-start gap-6 py-8 sm:pt-14">
        {cur !== "intro" && (
          <div>
            <p className="kicker mb-2">Passo <b>{step}</b> de {total}</p>
            <div className="wiz-progress" role="progressbar" aria-label="Progresso da pesquisa" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step}>
              {Array.from({ length: total }, (_, n) => <i key={n} className={n < step ? "done" : ""} />)}
            </div>
          </div>
        )}

        {cur === "intro" ? (
          <section key="intro" className="wiz-step grid gap-5">
            <h1 ref={heading} tabIndex={-1} className="text-4xl font-bold leading-tight outline-none sm:text-5xl">{name ? `Oi, ${name}.` : "Oi."} Vamos montar o seu Pulse.</h1>
            <p className="text-lg text-mu">São umas oito perguntas rápidas, em cerca de um minuto e meio. Com as respostas, o Pulse escolhe as fontes certas para você e já busca as primeiras notícias, vídeos e podcasts, para você não abrir o app vazio.</p>
            <ul className="surface grid gap-0 divide-y divide-ln p-1 text-sm" aria-label="Como funciona">
              {[["Você responde", "Assuntos, formatos e idioma."], ["O Pulse escolhe as fontes", "E já busca o primeiro conteúdo."], ["Seu briefing nasce", "Pronto para abrir hoje."]].map(([t, d], n) => (
                <li key={t} className="grid grid-cols-[2rem_1fr] items-baseline gap-2 px-4 py-3"><span className="font-mono text-xs text-ac">0{n + 1}</span><span><b className="font-semibold">{t}</b> <span className="text-mu">{d}</span></span></li>
              ))}
            </ul>
            <p className="text-sm text-mu">Nada fica preso: depois você ajusta tudo em Fontes e em Conta.</p>
          </section>
        ) : (
          <section key={cur} aria-labelledby="pergunta" className="wiz-step grid gap-5">
            <div>
              <h1 id="pergunta" ref={heading} tabIndex={-1} className="text-3xl font-bold leading-tight outline-none sm:text-4xl">{title[cur][0]}</h1>
              <p className="mt-2 text-mu">{title[cur][1]}</p>
            </div>
            {cur === "about" && (
              <div className="grid gap-6">
                <fieldset className="grid gap-2">
                  <legend className="mb-1 font-semibold">Sua faixa de idade</legend>
                  <div className="flex flex-wrap gap-2">
                    {AGE_BANDS.map((b) => (
                      <label key={b.key} className={CHIP}>
                        <input type="radio" name="age" value={b.key} checked={a.age === b.key} onChange={() => set("age", b.key as AgeBand)} className="sr-only" />
                        {b.label}
                      </label>
                    ))}
                    <label className={CHIP}>
                      <input type="radio" name="age" value="" checked={a.age === null} onChange={() => set("age", null)} className="sr-only" />
                      Prefiro não dizer
                    </label>
                  </div>
                </fieldset>
                <fieldset className="grid gap-2">
                  <legend className="mb-1 font-semibold">O que você quer do Pulse? <span className="font-normal text-mu">(escolha quantos quiser)</span></legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {GOALS.map((g) => (
                      <label key={g.key} className={CARD}>
                        <input type="checkbox" name="goals" value={g.key} checked={a.goals.includes(g.key)} onChange={() => set("goals", toggle(a.goals, g.key) as Goal[])} className="sr-only" />
                        <span className="font-semibold">{g.label}</span>
                        <span className="text-sm text-mu">{g.hint}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}
            {cur === "details" && (
              <div className="grid gap-6">
                {INTERESTS.filter((i) => a.interests.includes(i.key) && (SUBS[i.key] ?? []).length > 0).map((i) => (
                  <fieldset key={i.key} className="grid gap-2">
                    <legend className="mb-1 font-semibold">{i.label}</legend>
                    <Checks name={`subs-${i.key}`} options={SUBS[i.key]} value={a.subs} onChange={(v) => set("subs", [...a.subs.filter((x) => !SUBS[i.key].some((y) => y.key === x)), ...v.filter((x) => SUBS[i.key].some((y) => y.key === x))])} />
                  </fieldset>
                ))}
              </div>
            )}
            {cur === "interests" && <Checks name="interests" options={INTERESTS} value={a.interests} onChange={(v) => set("interests", v)} />}
            {cur === "hobbies" && <Checks name="hobbies" options={HOBBIES} value={a.hobbies} onChange={(v) => set("hobbies", v)} />}
            {cur === "formats" && (
              <div className="grid gap-3 sm:grid-cols-2">
                {FORMATS.map((f) => (
                  <label key={f.key} className={CARD}>
                    <input type="checkbox" name="formats" value={f.key} checked={a.formats.includes(f.key)} onChange={() => set("formats", toggle(a.formats, f.key) as ItemKind[])} className="sr-only" />
                    <span className="font-semibold">{f.label}</span>
                    <span className="text-sm text-mu">{f.hint}</span>
                  </label>
                ))}
              </div>
            )}
            {cur === "lang" && <Radios name="lang" options={LANGS} value={a.lang} onChange={(v) => set("lang", v as Lang)} />}
            {cur === "volume" && <Radios name="volume" options={VOLUMES} value={a.volume} onChange={(v) => set("volume", v as Volume)} />}
            {cur === "avoid" && <Checks name="avoid" options={AVOID} value={a.avoid} onChange={(v) => set("avoid", v)} />}
            {cur === "review" && (
              <dl className="surface grid px-5 py-2 text-sm">
                {[
                  ["Sobre você", [a.age ? `${labels(AGE_BANDS, [a.age])} anos` : "", a.goals.length ? labels(GOALS, a.goals) : ""].filter(Boolean).join(" · ") || "não informado"],
                  ["Acompanhar", labels(INTERESTS, a.interests)],
                  ["Recortes", labels(Object.values(SUBS).flat(), a.subs)],
                  ["Hobbies", labels(HOBBIES, a.hobbies)],
                  ["Formatos", labels(FORMATS, a.formats)],
                  ["Idioma", labels(LANGS, [a.lang])],
                  ["Quantidade", labels(VOLUMES, [a.volume])],
                  ["Esconder", labels(AVOID, a.avoid)],
                ].map(([k, v]) => (
                  <div key={k} className="wiz-sum">
                    <dt className="text-mu">{k}</dt>
                    <dd className="font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        {error && <p role="alert" className="text-sm text-warn">{error}</p>}
        {pending && <p role="status" className="text-sm text-mu">Escolhendo as fontes e buscando o primeiro conteúdo. Isso leva até um minuto, não feche a página.</p>}

        <div className="flex flex-wrap items-center gap-3">
          {step > (redo ? 1 : 0) && <button type="button" onClick={() => setStep(step - 1)} disabled={pending} className="btn-ghost">Voltar</button>}
          {cur === "review" ? (
            <button type="button" onClick={build} disabled={pending} className="btn-primary">{pending ? "Montando…" : "Montar meu Pulse"}</button>
          ) : (
            <button type="button" onClick={next} disabled={!canNext} className="btn-primary">{cur === "intro" ? "Começar" : "Continuar"}</button>
          )}
          {!canNext && <span className="text-sm text-mu">Escolha pelo menos uma opção.</span>}
        </div>
      </main>
    </div></div>
  );
}
