-- Allow anon + authenticated to upload to the certificates bucket
CREATE POLICY "Anyone can upload certificates files"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'certificates');

CREATE POLICY "Anyone can update certificates files"
ON storage.objects
FOR UPDATE
TO anon, authenticated
USING (bucket_id = 'certificates')
WITH CHECK (bucket_id = 'certificates');

CREATE POLICY "Anyone can delete certificates files"
ON storage.objects
FOR DELETE
TO anon, authenticated
USING (bucket_id = 'certificates');