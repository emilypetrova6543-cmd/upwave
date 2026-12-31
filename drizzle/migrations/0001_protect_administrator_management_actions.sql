DROP POLICY IF EXISTS "Authenticated users can delete profiles" ON public.profiles;
CREATE POLICY "Administrators delete profiles" ON public.profiles FOR DELETE TO authenticated USING(public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Authenticated users can insert task assignments" ON public.task_assignments;
DROP POLICY IF EXISTS "Authenticated users can update task assignments" ON public.task_assignments;
DROP POLICY IF EXISTS "Authenticated users can delete task assignments" ON public.task_assignments;
CREATE POLICY "Administrators insert tasks" ON public.task_assignments FOR INSERT TO authenticated WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE POLICY "Administrators update tasks" ON public.task_assignments FOR UPDATE TO authenticated USING(public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE POLICY "Administrators delete tasks" ON public.task_assignments FOR DELETE TO authenticated USING(public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Authenticated can manage carousel products" ON public.carousel_products;
CREATE POLICY "Administrators manage carousel products" ON public.carousel_products FOR ALL TO authenticated USING(public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.protect_chat_deletion() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.deleted_for_all IS DISTINCT FROM OLD.deleted_for_all AND auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_chat_deletion BEFORE UPDATE OF deleted_for_all ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.protect_chat_deletion();