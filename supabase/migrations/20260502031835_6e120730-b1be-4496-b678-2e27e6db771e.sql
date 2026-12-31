
-- Replace landing_images policies with permissive ones (matches other admin tables in this project)
DROP POLICY IF EXISTS "Admins can insert landing images" ON public.landing_images;
DROP POLICY IF EXISTS "Admins can update landing images" ON public.landing_images;
DROP POLICY IF EXISTS "Admins can delete landing images" ON public.landing_images;

CREATE POLICY "Authenticated can manage landing images"
  ON public.landing_images FOR ALL
  TO authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY "Anon can manage landing images"
  ON public.landing_images FOR ALL
  TO anon
  USING (true) WITH CHECK (true);

-- Replace storage policies for the landing/ folder with the same permissive model
DROP POLICY IF EXISTS "Admins can upload landing assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update landing assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete landing assets" ON storage.objects;

CREATE POLICY "Anyone can upload landing assets"
  ON storage.objects FOR INSERT
  TO authenticated, anon
  WITH CHECK (bucket_id = 'platform-assets' AND (storage.foldername(name))[1] = 'landing');

CREATE POLICY "Anyone can update landing assets"
  ON storage.objects FOR UPDATE
  TO authenticated, anon
  USING (bucket_id = 'platform-assets' AND (storage.foldername(name))[1] = 'landing')
  WITH CHECK (bucket_id = 'platform-assets' AND (storage.foldername(name))[1] = 'landing');

CREATE POLICY "Anyone can delete landing assets"
  ON storage.objects FOR DELETE
  TO authenticated, anon
  USING (bucket_id = 'platform-assets' AND (storage.foldername(name))[1] = 'landing');
