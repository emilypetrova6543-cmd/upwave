CREATE TABLE public.user_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'user',
 UNIQUE(user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
INSERT INTO public.user_roles(user_id, role) SELECT user_id, 'admin' FROM public.profiles WHERE role = 'admin' ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
REVOKE ALL ON FUNCTION public.has_role(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,text) TO authenticated, service_role;
CREATE POLICY "Read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE OR REPLACE FUNCTION public.sync_protected_admin_role() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF NEW.role <> 'user' AND auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 ELSE
  IF NEW.role IS NOT DISTINCT FROM OLD.role THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 END IF;
 IF NEW.role = 'admin' THEN INSERT INTO public.user_roles(user_id, role) VALUES (NEW.user_id,'admin') ON CONFLICT DO NOTHING;
 ELSE DELETE FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'admin'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_and_sync_admin_role AFTER INSERT OR UPDATE OF role ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.sync_protected_admin_role();
COMMENT ON COLUMN public.profiles.role IS 'Deprecated as an authorization source; legacy display field synchronized to protected user_roles.';
CREATE POLICY "Administrators update profiles" ON public.profiles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO anon;
GRANT ALL ON public.profiles TO service_role;
DROP POLICY IF EXISTS "Authenticated users can manage platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Anon users can insert platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Anon users can update platform settings" ON public.platform_settings;
CREATE POLICY "Administrators manage platform settings" ON public.platform_settings FOR ALL TO authenticated USING(public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Authenticated users can manage warehouse edits" ON public.warehouse_edits;
CREATE POLICY "Administrators manage warehouse" ON public.warehouse_edits FOR ALL TO authenticated USING(public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_role(auth.uid(),'admin'));
GRANT SELECT ON public.platform_settings, public.warehouse_edits, public.carousel_products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_settings, public.warehouse_edits, public.carousel_products, public.chat_messages, public.task_assignments, public.transactions, public.submissions, public.pending_products, public.event_assignments, public.event_claims, public.upgrade_requests, public.upgrade_targets, public.landing_images, public.leadership_photos TO authenticated;
GRANT ALL ON public.platform_settings, public.warehouse_edits, public.carousel_products, public.chat_messages, public.task_assignments, public.transactions, public.submissions, public.pending_products, public.event_assignments, public.event_claims, public.upgrade_requests, public.upgrade_targets, public.landing_images, public.leadership_photos TO service_role;