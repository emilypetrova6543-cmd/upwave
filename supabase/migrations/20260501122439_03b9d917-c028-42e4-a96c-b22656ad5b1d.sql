-- Profiles
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  membership TEXT NOT NULL DEFAULT 'normal',
  balance NUMERIC NOT NULL DEFAULT 0,
  credit_score INTEGER NOT NULL DEFAULT 100,
  referred_by TEXT DEFAULT '',
  invitation_code TEXT NOT NULL UNIQUE,
  location TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  transaction_password TEXT NOT NULL DEFAULT '',
  avatar_url TEXT DEFAULT '',
  is_training BOOLEAN NOT NULL DEFAULT false,
  on_hold_balance numeric NOT NULL DEFAULT 0,
  negative_cleared boolean NOT NULL DEFAULT false,
  role text NOT NULL DEFAULT 'user',
  referral_commission_enabled boolean NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Anon can lookup profiles by username" ON public.profiles FOR SELECT TO anon USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Authenticated users can delete profiles" ON public.profiles FOR DELETE TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, name, username, email, invitation_code, transaction_password, balance, credit_score)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'name', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'username', ''),
    NEW.email,
    'SH' || upper(substr(md5(random()::text), 1, 6)),
    COALESCE(NEW.raw_user_meta_data ->> 'transaction_password', ''),
    COALESCE((NEW.raw_user_meta_data ->> 'initial_balance')::numeric, 0),
    100
  );
  RETURN NEW;
END;
$function$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;

-- Transactions
CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'deposit',
  crypto text NOT NULL DEFAULT '',
  amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  tracking text NOT NULL DEFAULT '',
  date text NOT NULL DEFAULT '',
  tx_hash text NOT NULL DEFAULT '',
  proof_image text DEFAULT '',
  wallet_address text DEFAULT '',
  upgrade_to text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view all transactions" ON public.transactions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert transactions" ON public.transactions FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update transactions" ON public.transactions FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete transactions" ON public.transactions FOR DELETE TO authenticated USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;

-- Submissions
CREATE TABLE public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  product_name text NOT NULL DEFAULT '',
  product_image text NOT NULL DEFAULT '',
  cost numeric NOT NULL DEFAULT 0,
  commission numeric NOT NULL DEFAULT 0,
  profit numeric NOT NULL DEFAULT 0,
  rating integer DEFAULT NULL,
  review text DEFAULT '',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  "group" text NOT NULL DEFAULT '',
  is_premium boolean NOT NULL DEFAULT false
);
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view all submissions" ON public.submissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert submissions" ON public.submissions FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete submissions" ON public.submissions FOR DELETE TO authenticated USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.submissions;

-- Chat messages
CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id text NOT NULL,
  sender_id text NOT NULL,
  sender_name text NOT NULL DEFAULT '',
  text text NOT NULL DEFAULT '',
  file_url text DEFAULT '',
  file_name text DEFAULT '',
  file_type text DEFAULT '',
  timestamp timestamptz NOT NULL DEFAULT now(),
  read boolean NOT NULL DEFAULT false,
  deleted_for_all boolean NOT NULL DEFAULT false
);
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view chat messages" ON public.chat_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert chat messages" ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update chat messages" ON public.chat_messages FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Anon users can insert chat messages" ON public.chat_messages FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Anon users can read chat messages" ON public.chat_messages FOR SELECT TO anon USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;

-- Upgrade targets / requests
CREATE TABLE public.upgrade_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL UNIQUE,
  target_level text NOT NULL,
  set_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.upgrade_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can manage upgrade targets" ON public.upgrade_targets FOR ALL TO authenticated USING (true) WITH CHECK (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.upgrade_targets;

CREATE TABLE public.upgrade_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  current_level text NOT NULL,
  target_level text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  requested_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.upgrade_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can manage upgrade requests" ON public.upgrade_requests FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Anon users can read upgrade requests" ON public.upgrade_requests FOR SELECT TO anon USING (true);
CREATE POLICY "Anon users can update upgrade requests" ON public.upgrade_requests FOR UPDATE TO anon USING (true);
CREATE POLICY "Anon users can delete upgrade requests" ON public.upgrade_requests FOR DELETE TO anon USING (true);
CREATE POLICY "Anon users can insert upgrade requests" ON public.upgrade_requests FOR INSERT TO anon WITH CHECK (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.upgrade_requests;

-- Platform settings
CREATE TABLE public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read platform settings" ON public.platform_settings FOR SELECT USING (true);
CREATE POLICY "Authenticated users can manage platform settings" ON public.platform_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Anon users can insert platform settings" ON public.platform_settings FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Anon users can update platform settings" ON public.platform_settings FOR UPDATE TO anon USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_settings;

-- Carousel products
CREATE TABLE public.carousel_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level text NOT NULL DEFAULT 'normal',
  title text NOT NULL DEFAULT '',
  price numeric NOT NULL DEFAULT 0,
  image text NOT NULL DEFAULT '',
  brand text NOT NULL DEFAULT '',
  tag text NOT NULL DEFAULT '',
  rating numeric NOT NULL DEFAULT 0,
  reviews integer NOT NULL DEFAULT 0,
  likes integer NOT NULL DEFAULT 0,
  sold integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0
);
ALTER TABLE public.carousel_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read carousel products" ON public.carousel_products FOR SELECT USING (true);
CREATE POLICY "Authenticated can manage carousel products" ON public.carousel_products FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Task assignments
CREATE TABLE public.task_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL UNIQUE,
  user_name text NOT NULL DEFAULT '',
  membership text NOT NULL DEFAULT 'normal',
  max_submissions integer NOT NULL DEFAULT 35,
  premium_tasks integer NOT NULL DEFAULT 0,
  assigned_group text NOT NULL DEFAULT '',
  premium_product jsonb DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view task assignments" ON public.task_assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert task assignments" ON public.task_assignments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update task assignments" ON public.task_assignments FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete task assignments" ON public.task_assignments FOR DELETE TO authenticated USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.task_assignments;

-- Warehouse edits
CREATE TABLE public.warehouse_edits (
  id text PRIMARY KEY,
  level text NOT NULL,
  day integer NOT NULL,
  grp text NOT NULL,
  name text NOT NULL DEFAULT '',
  image text NOT NULL DEFAULT '',
  price numeric NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  commission numeric NOT NULL DEFAULT 0,
  is_deleted boolean NOT NULL DEFAULT false,
  is_added boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.warehouse_edits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can manage warehouse edits" ON public.warehouse_edits FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Anyone can read warehouse edits" ON public.warehouse_edits FOR SELECT TO public USING (true);

-- Pending products
CREATE TABLE public.pending_products (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  product_name TEXT NOT NULL DEFAULT '',
  product_image TEXT NOT NULL DEFAULT '',
  cost NUMERIC NOT NULL DEFAULT 0,
  commission NUMERIC NOT NULL DEFAULT 0,
  profit NUMERIC NOT NULL DEFAULT 0,
  "group" TEXT NOT NULL DEFAULT '',
  is_premium BOOLEAN NOT NULL DEFAULT false,
  product_index INTEGER NOT NULL DEFAULT 0,
  second_product JSONB,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pending_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view pending products" ON public.pending_products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert pending products" ON public.pending_products FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update pending products" ON public.pending_products FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete pending products" ON public.pending_products FOR DELETE TO authenticated USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.pending_products;

-- Event claims / assignments
CREATE TABLE public.event_claims (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT '',
  reward_amount NUMERIC NOT NULL DEFAULT 0,
  claimed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.event_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view event claims" ON public.event_claims FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert event claims" ON public.event_claims FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete event claims" ON public.event_claims FOR DELETE TO authenticated USING (true);
CREATE INDEX idx_event_claims_user_type ON public.event_claims (user_id, event_type);
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_claims;

CREATE TABLE public.event_assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  spin_outcome text,
  spin_count integer NOT NULL DEFAULT 1,
  win_segment_index integer,
  lose_segment_index integer,
  event_position integer,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, event_type)
);
ALTER TABLE public.event_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view event assignments" ON public.event_assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert event assignments" ON public.event_assignments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete event assignments" ON public.event_assignments FOR DELETE TO authenticated USING (true);
CREATE POLICY "Anon users can view event assignments" ON public.event_assignments FOR SELECT TO anon USING (true);
CREATE POLICY "Anon users can insert event assignments" ON public.event_assignments FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Anon users can delete event assignments" ON public.event_assignments FOR DELETE TO anon USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_assignments;

-- Storage buckets
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('platform-assets', 'platform-assets', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('certificates', 'certificates', true) ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view avatars" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Authenticated users can upload avatars" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Authenticated users can update avatars" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'avatars');
CREATE POLICY "Authenticated users can delete avatars" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'avatars');

CREATE POLICY "Anyone can view platform assets" ON storage.objects FOR SELECT USING (bucket_id = 'platform-assets');
CREATE POLICY "Authenticated users can upload platform assets" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'platform-assets');
CREATE POLICY "Authenticated users can update platform assets" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'platform-assets');
CREATE POLICY "Authenticated users can delete platform assets" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'platform-assets');

CREATE POLICY "Anyone can view certificates" ON storage.objects FOR SELECT USING (bucket_id = 'certificates');
CREATE POLICY "Authenticated users can upload certificates" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'certificates');
CREATE POLICY "Authenticated users can delete certificates" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'certificates');