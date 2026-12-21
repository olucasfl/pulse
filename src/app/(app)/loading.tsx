export default function Loading() {
  return (
    <main className="mx-auto max-w-7xl" aria-busy="true" aria-label="Carregando">
      <div className="skeleton mt-3 h-[27rem] !rounded-[2rem] md:h-[36rem]" />
      <div className="skeleton mt-10 h-6 w-48" />
      <div className="mt-3 flex gap-4 overflow-hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="w-[17rem] flex-none md:w-[19rem]">
            <div className="skeleton aspect-video w-full" />
            <div className="skeleton mt-3 h-4 w-5/6" />
            <div className="skeleton mt-2 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </main>
  );
}
