BEGIN;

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
  ADD COLUMN IF NOT EXISTS spun_at timestamptz,
  ADD COLUMN IF NOT EXISTS spun_target_position integer,
  ADD COLUMN IF NOT EXISTS spun_reward_amount numeric,
  ADD COLUMN IF NOT EXISTS spun_segment_label text,
  ADD COLUMN IF NOT EXISTS claimed_balance numeric,
  ADD COLUMN IF NOT EXISTS claimed_on_hold_balance numeric,
  ADD COLUMN IF NOT EXISTS claimed_shortfall numeric;

CREATE UNIQUE INDEX IF NOT EXISTS spin_assignments_user_id_uidx
  ON public.spin_assignments (user_id);

CREATE OR REPLACE FUNCTION public.spin_spin_assignment()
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
  v_segment_label text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_assignment
  FROM public.spin_assignments sa
  WHERE sa.user_id = v_user_id
    AND sa.consumed = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active Spin & Win assignment';
  END IF;

  IF v_assignment.spun_at IS NOT NULL
     AND v_assignment.spun_target_position IS NOT NULL
     AND v_assignment.spun_reward_amount IS NOT NULL THEN
    RETURN QUERY
    SELECT
      v_assignment.spun_target_position,
      v_assignment.spun_reward_amount,
      COALESCE(v_assignment.spun_segment_label, ''),
      v_assignment.spun_reward_amount > 0;
    RETURN;
  END IF;

  SELECT ps.value
  INTO v_config
  FROM public.platform_settings ps
  WHERE ps.key = 'spin_config';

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

  v_segment_label := CASE
    WHEN v_reward_amount = 0 THEN 'Lose'
    ELSE COALESCE(v_segment ->> 'label', '')
  END;

  UPDATE public.spin_assignments sa
  SET spun_at = now(),
      spun_target_position = v_target_position,
      spun_reward_amount = v_reward_amount,
      spun_segment_label = v_segment_label
  WHERE sa.id = v_assignment.id
    AND sa.consumed = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Spin & Win assignment is no longer active';
  END IF;

  RETURN QUERY
  SELECT v_target_position, v_reward_amount, v_segment_label, v_reward_amount > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_spin_assignment()
RETURNS TABLE (
  target_position integer,
  reward_amount numeric,
  segment_label text,
  won boolean,
  balance numeric,
  on_hold_balance numeric,
  shortfall numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_assignment public.spin_assignments%ROWTYPE;
  v_balance numeric;
  v_on_hold_balance numeric;
  v_negative_cleared boolean;
  v_shortfall numeric := 0;
  v_next_balance numeric;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_assignment
  FROM public.spin_assignments sa
  WHERE sa.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No Spin & Win assignment was found';
  END IF;

  IF v_assignment.consumed THEN
    IF v_assignment.claimed_balance IS NULL THEN
      RAISE EXCEPTION 'Spin & Win assignment was already claimed';
    END IF;

    RETURN QUERY
    SELECT
      v_assignment.spun_target_position,
      v_assignment.spun_reward_amount,
      COALESCE(v_assignment.spun_segment_label, ''),
      v_assignment.spun_reward_amount > 0,
      v_assignment.claimed_balance,
      v_assignment.claimed_on_hold_balance,
      COALESCE(v_assignment.claimed_shortfall, 0);
    RETURN;
  END IF;

  IF v_assignment.spun_at IS NULL
     OR v_assignment.spun_target_position IS NULL
     OR v_assignment.spun_reward_amount IS NULL THEN
    RAISE EXCEPTION 'Spin the wheel before claiming the reward';
  END IF;

  SELECT
    COALESCE(p.balance, 0),
    COALESCE(p.on_hold_balance, 0),
    COALESCE(p.negative_cleared, false)
  INTO v_balance, v_on_hold_balance, v_negative_cleared
  FROM public.profiles p
  WHERE p.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile was not found';
  END IF;

  IF v_assignment.spun_reward_amount > v_balance THEN
    v_shortfall := v_assignment.spun_reward_amount - v_balance;
    v_next_balance := -v_shortfall;
    v_negative_cleared := false;
  ELSE
    v_next_balance := v_balance + v_assignment.spun_reward_amount;
  END IF;

  UPDATE public.profiles p
  SET balance = v_next_balance,
      negative_cleared = v_negative_cleared
  WHERE p.user_id = v_user_id;

  UPDATE public.spin_assignments sa
  SET consumed = true,
      consumed_at = now(),
      claimed_balance = v_next_balance,
      claimed_on_hold_balance = v_on_hold_balance,
      claimed_shortfall = v_shortfall
  WHERE sa.id = v_assignment.id
    AND sa.consumed = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Spin & Win assignment was already claimed';
  END IF;

  INSERT INTO public.event_claims (user_id, event_type, reward_amount)
  VALUES (v_user_id::text, 'spin', v_assignment.spun_reward_amount);

  RETURN QUERY
  SELECT
    v_assignment.spun_target_position,
    v_assignment.spun_reward_amount,
    COALESCE(v_assignment.spun_segment_label, ''),
    v_assignment.spun_reward_amount > 0,
    v_next_balance,
    v_on_hold_balance,
    v_shortfall;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_spin_submission_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gate_position integer;
  v_next_submission_position bigint;
BEGIN
  SELECT sa.submission_position
  INTO v_gate_position
  FROM public.spin_assignments sa
  WHERE sa.user_id::text = NEW.user_id
    AND sa.consumed = false;

  IF NOT FOUND OR v_gate_position IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT count(*) + 1
  INTO v_next_submission_position
  FROM public.submissions s
  WHERE s.user_id = NEW.user_id;

  IF v_gate_position <= v_next_submission_position THEN
    RAISE EXCEPTION 'Claim the active Spin & Win reward before submitting this task'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_spin_submission_gate ON public.submissions;
CREATE TRIGGER enforce_spin_submission_gate
  BEFORE INSERT ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_spin_submission_gate();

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
BEGIN
  RETURN QUERY
  SELECT c.target_position, c.reward_amount, c.segment_label, c.won
  FROM public.claim_spin_assignment() c;
END;
$$;

REVOKE ALL ON FUNCTION public.spin_spin_assignment() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_spin_assignment() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.consume_spin_assignment() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spin_spin_assignment() TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_spin_assignment() TO authenticated;
GRANT EXECUTE ON FUNCTION public.consume_spin_assignment() TO authenticated;

COMMIT;
