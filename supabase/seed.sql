-- Fontes padrao. Os enderecos nao foram testados a partir daqui: a coleta
-- grava o erro de cada fonte em sources.last_error para corrigir depois.
insert into public.sources (kind, title, feed_url, category, is_default) values
  ('news', 'Vatican News (PT)', 'https://www.vaticannews.va/pt.rss.xml', 'Igreja', true),
  ('news', 'BBC News Brasil', 'https://feeds.bbci.co.uk/portuguese/rss.xml', 'Mundo', true),
  ('news', 'g1', 'https://g1.globo.com/rss/g1/', 'Brasil', true),
  ('news', 'Agência Brasil', 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml', 'Brasil', true),
  ('news', 'Hacker News', 'https://hnrss.org/frontpage', 'Tecnologia', true),
  ('podcast', 'NerdCast', 'https://jovemnerd.com.br/feed-nerdcast/', 'Cultura', true),
  ('video', 'Kurzgesagt', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCsXVk37bltHxD1rDPwtNM8Q', 'Ciência', true),
  ('video', 'Veritasium', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCHnyfMqiRRG1u-2MsSQLbXA', 'Ciência', true),
  ('video', 'Fireship', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA', 'Tecnologia', true)
on conflict (feed_url) do nothing;
