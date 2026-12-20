"use client";

/** Falha em uma página: mostra o erro no lugar do conteúdo (a navegação continua) e deixa tentar de novo. */
export default function ErrorState({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-md place-items-center gap-3 py-24 text-center" role="alert">
      <h1 className="text-xl font-semibold">Não deu para carregar agora</h1>
      <p className="text-mu">Pode ser a conexão ou uma falha momentânea. Seus dados estão salvos.</p>
      <button onClick={reset} className="btn-primary mt-2">Tentar de novo</button>
    </main>
  );
}
