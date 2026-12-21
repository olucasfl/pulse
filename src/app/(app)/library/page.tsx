import { OfflinePack } from "@/components/offline-pack";
import { LibraryView } from "@/components/library-view";
import { PageHeader } from "@/components/page-header";
import { getLibrary } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function LibraryPage() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const { saved, history } = await getLibrary(db, data.user!.id);

  return (
    <main className="mx-auto max-w-[90rem] pt-2">
      <PageHeader kicker="Sua biblioteca" title="O que você guardou" sub="Salvos, curtidos e o que você já abriu, num lugar só. Dá para deixar tudo pronto para ver sem internet." />
      <OfflinePack items={saved} />
      <LibraryView saved={saved} history={history} />
    </main>
  );
}
