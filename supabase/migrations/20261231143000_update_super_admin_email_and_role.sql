DO $$
DECLARE
  v_admin_id uuid;
  v_target_id uuid;
BEGIN
  SELECT id INTO v_admin_id
  FROM auth.users
  WHERE lower(email) = 'admin@mail.com'
  FOR UPDATE;

  SELECT id INTO v_target_id
  FROM auth.users
  WHERE lower(email) = 'admin@upwave.com'
  FOR UPDATE;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Existing Super Admin auth account was not found; refusing to promote by email alone';
  END IF;

  IF v_target_id IS NOT NULL AND v_target_id <> v_admin_id THEN
    RAISE EXCEPTION 'The target admin email belongs to a different auth account';
  END IF;

  UPDATE auth.users
  SET email = 'admin@upwave.com',
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      updated_at = now()
  WHERE id = v_admin_id;

  UPDATE auth.identities
  SET identity_data = jsonb_set(
    COALESCE(identity_data, '{}'::jsonb),
    '{email}',
    to_jsonb('admin@upwave.com'::text),
    true
  ),
  updated_at = now()
  WHERE user_id = v_admin_id
    AND provider = 'email';

  UPDATE public.profiles
  SET email = 'admin@upwave.com',
      role = 'admin',
      updated_at = now()
  WHERE user_id = v_admin_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Super Admin profile was not found for the existing auth account';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_admin_id, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;
END
$$;
