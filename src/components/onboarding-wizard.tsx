"use client";

import { Logo } from "@/components/logo";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { finishOnboarding, skipOnboarding } from "@/lib/onboarding-actions";
import { AVOID, FORMATS, HOBBIES, INTERESTS, LANGS, VOLUMES, type Answers, type Lang, type Volume } from "@/lib/onboarding";
import type { ItemKind } from "@/lib/ingest/types";

const CHIP =
  "chip cursor-pointer select-none has-[:checked]:border-tx has-[:checked]:bg-tx has-[:checked]:font-semibold has-[:checked]:text-bg has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ac";
const CARD =
  "flex cursor-pointer flex-col gap-1 rounded-xl border border-ln bg-sf p-4 has-[:checked]:border-tx has-[:checked]:bg-sf2 has-[:checked]:ring-1 has-[:checked]:ring-tx has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ac";

type Step = "intro" | "interests" | "hobbies" | "formats" | "lang" | "volume" | "avoid" | "review";
const STEPS: Step[] = ["intro", "interests", "hobbies", "formats", "lang", "volume", "avoid", "review"];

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

  const canNext = cur === "interests" ? a.interests.length > 0 : cur === "formats" ? a.formats.length > 0 : true;
  const total = STEPS.length - 1; // sem contar a abertura
  const build = () => { setError(null); start(async () => { const r = await finishOnboarding(a); if (r?.error) setError(r.error); }); };
  const skip = () => { setError(null); start(async () => { const r = await skipOnboarding(); if (r?.error) setError(r.error); }); };

  const title: Record<Exclude<Step, "intro">, [string, string]> = {
    interests: ["O que você quer acompanhar?", "Escolha quantos quiser. Cada assunto liga fontes dessa área."],
    hobbies: ["Quais são os seus hobbies?", "Opcional. Ajuda a trazer assuntos que você gosta, mesmo fora das áreas acima."],
    formats: ["Em que formato você prefere?", "Escolha pelo menos um. O briefing do dia respeita isso."],
    lang: ["Em que idioma?", "Isso decide quais fontes entram."],
    volume: ["Quanto conteúdo por dia?", "Você muda isso quando quiser."],
    avoid: ["O que você não quer ver?", "Opcional. Itens com esses assuntos somem do seu feed de vez. Dá para mudar em Conta."],
    review: ["Tudo certo?", "Ao montar, o Pulse escolhe as fontes e já busca as primeiras notícias, vídeos e podcasts."],
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-5 py-6 sm:py-10">
      <header className="flex items-center justify-between gap-3">
        <Logo className="text-lg" />
        {redo ? (
          <Link href="/account" className="btn-ghost min-h-11 text-sm">Cancelar</Link>
        ) : (
          <button type="button" onClick={skip} disabled={pending} className="min-h-11 rounded-lg px-3 text-sm text-mu hover:bg-sf2 disabled:opacity-60">Pular e usar o padrão</button>
        )}
      </header>

      <main className="flex flex-1 flex-col justify-center gap-6 py-8">
        {cur !== "intro" && (
          <div>
            <p className="kicker mb-2">Passo <b>{step}</b> de {total}</p>
            <div className="h-1 bg-ln" role="progressbar" aria-label="Progresso da pesquisa" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step}>
              <div className="h-1 bg-ac transition-[width]" style={{ width: `${(step / total) * 100}%` }} />
            </div>
          </div>
        )}

        {cur === "intro" ? (
          <section className="grid gap-4">
            <h1 ref={heading} tabIndex={-1} className="text-4xl font-bold leading-tight outline-none sm:text-5xl">{name ? `Oi, ${name}.` : "Oi."} Vamos montar o seu Pulse.</h1>
            <p className="text-lg text-mu">São umas seis perguntas rápidas, em cerca de um minuto. Com as respostas, o Pulse escolhe as fontes certas para você e já busca as primeiras notícias, vídeos e podcasts, para você não abrir o app vazio.</p>
            <p className="text-sm text-mu">Nada fica preso: depois você ajusta tudo em Fontes e em Conta.</p>
          </section>
        ) : (
          <section aria-labelledby="pergunta" className="grid gap-5">
            <div>
              <h1 id="pergunta" ref={heading} tabIndex={-1} className="text-3xl font-bold leading-tight outline-none sm:text-4xl">{title[cur][0]}</h1>
              <p className="mt-2 text-mu">{title[cur][1]}</p>
            </div>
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
              <dl className="grid gap-3 rounded-xl border border-ln bg-sf p-4 text-sm">
                {[
                  ["Acompanhar", labels(INTERESTS, a.interests)],
                  ["Hobbies", labels(HOBBIES, a.hobbies)],
                  ["Formatos", labels(FORMATS, a.formats)],
                  ["Idioma", labels(LANGS, [a.lang])],
                  ["Quantidade", labels(VOLUMES, [a.volume])],
                  ["Esconder", labels(AVOID, a.avoid)],
                ].map(([k, v]) => (
                  <div key={k} className="grid gap-0.5 sm:grid-cols-[8rem_minmax(0,1fr)]">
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
            <button type="button" onClick={() => setStep(step + 1)} disabled={!canNext} className="btn-primary">{cur === "intro" ? "Começar" : "Continuar"}</button>
          )}
          {!canNext && <span className="text-sm text-mu">Escolha pelo menos uma opção.</span>}
        </div>
      </main>
    </div>
  );
}
