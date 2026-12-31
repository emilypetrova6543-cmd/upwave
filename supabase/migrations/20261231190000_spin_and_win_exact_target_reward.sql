CREATE OR REPLACE FUNCTION public.is_admin_or_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'super_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin_or_super_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_or_super_admin(uuid) TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.spin_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submission_position integer,
  forced_mode text NOT NULL DEFAULT 'force_win',
  target_position integer,
  custom_win_amount numeric,
  custom_reward_amount numeric,
  consumed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz
);

ALTER TABLE public.spin_assignments
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS submission_position integer,
  ADD COLUMN IF NOT EXISTS forced_mode text NOT NULL DEFAULT 'force_win',
  ADD COLUMN IF NOT EXISTS target_position integer,
  ADD COLUMN IF NOT EXISTS custom_win_amount numeric,
  ADD COLUMN IF NOT EXISTS custom_reward_amount numeric,
  ADD COLUMN IF NOT EXISTS consumed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS consumed_at timestamptz;

UPDATE public.spin_assignments
SET custom_reward_amount = CASE
  WHEN forced_mode = 'force_lose' THEN 0
  ELSE custom_win_amount
END
WHERE custom_reward_amount IS NULL
  AND (forced_mode = 'force_lose' OR custom_win_amount IS NOT NULL);

ALTER TABLE public.spin_assignments
  DROP CONSTRAINT IF EXISTS spin_assignments_custom_reward_amount_nonnegative;
ALTER TABLE public.spin_assignments
  ADD CONSTRAINT spin_assignments_custom_reward_amount_nonnegative
  CHECK (custom_reward_amount IS NULL OR custom_reward_amount >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS spin_assignments_user_id_uidx
  ON public.spin_assignments (user_id);
CREATE INDEX IF NOT EXISTS spin_assignments_pending_position_idx
  ON public.spin_assignments (user_id, consumed, submission_position);

ALTER TABLE public.spin_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own spin assignment" ON public.spin_assignments;
CREATE POLICY "Users can view their own spin assignment"
  ON public.spin_assignments FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can view all spin assignments" ON public.spin_assignments;
CREATE POLICY "Admins can view all spin assignments"
  ON public.spin_assignments FOR SELECT TO authenticated
  USING (public.is_admin_or_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can insert spin assignments" ON public.spin_assignments;
CREATE POLICY "Admins can insert spin assignments"
  ON public.spin_assignments FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can update spin assignments" ON public.spin_assignments;
CREATE POLICY "Admins can update spin assignments"
  ON public.spin_assignments FOR UPDATE TO authenticated
  USING (public.is_admin_or_super_admin(auth.uid()))
  WITH CHECK (public.is_admin_or_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can delete spin assignments" ON public.spin_assignments;
CREATE POLICY "Admins can delete spin assignments"
  ON public.spin_assignments FOR DELETE TO authenticated
  USING (public.is_admin_or_super_admin(auth.uid()));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'spin_assignments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.spin_assignments;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_spin_assignment()
RETURNS TABLE (
  target_position integer,
  reward_amount numeric,
  segment_label text,
  won boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_assignment public.spin_assignments%ROWTYPE;
  v_config jsonb;
  v_segments jsonb;
  v_target_position integer;
  v_segment jsonb;
  v_configured_amount numeric;
  v_reward_amount numeric;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_assignment
  FROM public.spin_assignments
  WHERE user_id = v_user_id
    AND consumed = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active Spin & Win assignment';
  END IF;

  SELECT value INTO v_config
  FROM public.platform_settings
  WHERE key = 'spin_config';

  IF COALESCE((v_config ->> 'enabled')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Spin & Win is currently disabled';
  END IF;

  v_segments := v_config -> 'segments';
  IF jsonb_typeof(v_segments) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Spin & Win has no configured wheel positions';
  END IF;
  IF jsonb_array_length(v_segments) = 0 THEN
    RAISE EXCEPTION 'Spin & Win has no configured wheel positions';
  END IF;

  v_target_position := v_assignment.target_position;
  IF v_target_position IS NULL AND v_assignment.forced_mode = 'random' THEN
    v_target_position := floor(random() * jsonb_array_length(v_segments))::integer + 1;
  END IF;
  IF v_target_position IS NULL
     OR v_target_position < 1
     OR v_target_position > jsonb_array_length(v_segments) THEN
    RAISE EXCEPTION 'Invalid Spin & Win target position';
  END IF;

  v_segment := v_segments -> (v_target_position - 1);
  v_configured_amount := COALESCE(NULLIF(v_segment ->> 'amount', '')::numeric, 0);
  v_reward_amount := COALESCE(
    v_assignment.custom_reward_amount,
    v_assignment.custom_win_amount,
    CASE WHEN v_assignment.forced_mode = 'force_lose' THEN 0 ELSE v_configured_amount END
  );

  IF v_reward_amount < 0 THEN
    RAISE EXCEPTION 'Spin & Win reward amount cannot be negative';
  END IF;

  UPDATE public.spin_assignments
  SET consumed = true,
      consumed_at = now()
  WHERE id = v_assignment.id
    AND consumed = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Spin & Win assignment was already consumed';
  END IF;

  IF v_reward_amount > 0 THEN
    UPDATE public.profiles
    SET balance = COALESCE(balance, 0) + v_reward_amount
    WHERE user_id = v_user_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'User profile was not found';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'User profile was not found';
  END IF;

  INSERT INTO public.event_claims (user_id, event_type, reward_amount)
  VALUES (v_user_id::text, 'spin', v_reward_amount);

  RETURN QUERY
  SELECT
    v_target_position,
    v_reward_amount,
    CASE WHEN v_reward_amount = 0 THEN 'Lose' ELSE COALESCE(v_segment ->> 'label', '') END,
    v_reward_amount > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_spin_assignment() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_spin_assignment() TO authenticated;

DELETE FROM public.event_assignments
WHERE event_type = 'magic_box';

DELETE FROM public.platform_settings
WHERE key = 'magic_box_config';
