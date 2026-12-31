CREATE TABLE public.leadership_photos (
  member_key TEXT PRIMARY KEY,
  photo_url TEXT,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.leadership_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read leadership photos"
  ON public.leadership_photos FOR SELECT
  USING (true);

CREATE POLICY "Authenticated can manage leadership photos"
  ON public.leadership_photos FOR ALL
  TO authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY "Anon can manage leadership photos"
  ON public.leadership_photos FOR ALL
  TO anon
  USING (true) WITH CHECK (true);

INSERT INTO public.leadership_photos (member_key) VALUES
  ('chris-kelly'),
  ('ajey-bhir'),
  ('jess-armstrong'),
  ('george-london'),
  ('jon-stewart'),
  ('kendra-ingram'),
  ('jeremy-obrien')
ON CONFLICT (member_key) DO NOTHING;