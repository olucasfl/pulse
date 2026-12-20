export const metadata = { title: "Sem conexão · Pulse" };

export default function OfflinePage() {
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-3 px-6 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Sem conexão</h1>
      <p className="text-mu">Esta página não foi guardada no aparelho. Antes de uma viagem, abra a Biblioteca e toque em &ldquo;Preparar para voo&rdquo; para levar seus salvos.</p>
      <a href="/library" className="mx-auto mt-2 inline-flex min-h-11 items-center rounded-full bg-tx px-6 font-semibold text-bg">Ir para a Biblioteca</a>
    </main>
  );
}
