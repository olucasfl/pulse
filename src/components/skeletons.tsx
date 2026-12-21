/** Esqueletos de carregamento: aparecem no clique, enquanto a tela nova busca os dados. */
const Head = () => (
  <div className="pt-8 md:pt-12" aria-hidden>
    <div className="skeleton h-3 w-28" />
    <div className="skeleton mt-3 h-10 w-2/3 max-w-md md:h-14" />
    <div className="skeleton mt-3 h-4 w-full max-w-xl" />
  </div>
);

export function GridSkeleton() {
  return (
    <main className="mx-auto max-w-6xl" aria-busy="true" aria-label="Carregando">
      <Head />
      <div className="mt-6 flex gap-2" aria-hidden>{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-10 w-24 !rounded-full" />)}</div>
      <div className="mt-6 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <div className="skeleton aspect-video w-full" />
            <div className="skeleton mt-4 h-5 w-5/6" />
            <div className="skeleton mt-2 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </main>
  );
}

export function ListSkeleton() {
  return (
    <main className="mx-auto max-w-6xl" aria-busy="true" aria-label="Carregando">
      <Head />
      <div className="mt-8 grid gap-3 sm:grid-cols-2" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-20 !rounded-2xl" />)}
      </div>
    </main>
  );
}
