CREATE POLICY "Anyone can upload leadership photos"
ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id = 'platform-assets' AND (storage.foldername(name))[1] = 'leadership');

CREATE POLICY "Anyone can update leadership photos"
ON storage.objects FOR UPDATE TO anon, authenticated
USING (bucket_id = 'platform-assets' AND (storage.foldername(name))[1] = 'leadership');

CREATE POLICY "Anyone can delete leadership photos"
ON storage.objects FOR DELETE TO anon, authenticated
USING (bucket_id = 'platform-assets' AND (storage.foldername(name))[1] = 'leadership');