
-- Landing images table
CREATE TABLE public.landing_images (
  slot text PRIMARY KEY,
  image_url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.landing_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read landing images"
  ON public.landing_images FOR SELECT
  USING (true);

CREATE POLICY "Admins can insert landing images"
  ON public.landing_images FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Admins can update landing images"
  ON public.landing_images FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Admins can delete landing images"
  ON public.landing_images FOR DELETE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin'));

CREATE TRIGGER update_landing_images_updated_at
  BEFORE UPDATE ON public.landing_images
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.landing_images (slot, image_url) VALUES
  ('logo', NULL),
  ('hero', NULL),
  ('pillars', NULL),
  ('brand_trio', NULL);

-- Storage policies for platform-assets/landing/*
CREATE POLICY "Admins can upload landing assets"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'platform-assets'
    AND (storage.foldername(name))[1] = 'landing'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin')
  );

CREATE POLICY "Admins can update landing assets"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'platform-assets'
    AND (storage.foldername(name))[1] = 'landing'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin')
  );

CREATE POLICY "Admins can delete landing assets"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'platform-assets'
    AND (storage.foldername(name))[1] = 'landing'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role = 'admin')
  );
