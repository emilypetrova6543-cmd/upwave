CREATE OR REPLACE FUNCTION public.is_admin_or_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = _user_id
      AND role IN ('admin', 'super_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin_or_super_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_or_super_admin(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Admins can insert landing images" ON public.landing_images;
CREATE POLICY "Admins can insert landing images"
  ON public.landing_images FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can update landing images" ON public.landing_images;
CREATE POLICY "Admins can update landing images"
  ON public.landing_images FOR UPDATE TO authenticated
  USING (public.is_admin_or_super_admin(auth.uid()))
  WITH CHECK (public.is_admin_or_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can delete landing images" ON public.landing_images;
CREATE POLICY "Admins can delete landing images"
  ON public.landing_images FOR DELETE TO authenticated
  USING (public.is_admin_or_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can upload landing assets" ON storage.objects;
CREATE POLICY "Admins can upload landing assets"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'platform-assets'
    AND (storage.foldername(name))[1] = 'landing'
    AND public.is_admin_or_super_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update landing assets" ON storage.objects;
CREATE POLICY "Admins can update landing assets"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'platform-assets'
    AND (storage.foldername(name))[1] = 'landing'
    AND public.is_admin_or_super_admin(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'platform-assets'
    AND (storage.foldername(name))[1] = 'landing'
    AND public.is_admin_or_super_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Admins can delete landing assets" ON storage.objects;
CREATE POLICY "Admins can delete landing assets"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'platform-assets'
    AND (storage.foldername(name))[1] = 'landing'
    AND public.is_admin_or_super_admin(auth.uid())
  );
