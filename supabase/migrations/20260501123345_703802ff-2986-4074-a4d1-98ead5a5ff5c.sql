DO $$
DECLARE
  v_user_id uuid;
  v_existing uuid;
BEGIN
  SELECT id INTO v_existing FROM auth.users WHERE email = 'admin@mail.com' LIMIT 1;

  IF v_existing IS NULL THEN
    v_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      'admin@mail.com',
      crypt('Anyone1234', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Super Admin","username":"Superadmin"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_user_id, v_user_id::text,
      jsonb_build_object('sub', v_user_id::text, 'email', 'admin@mail.com', 'email_verified', true),
      'email', now(), now(), now()
    );
  ELSE
    v_user_id := v_existing;
    UPDATE auth.users
       SET encrypted_password = crypt('Anyone1234', gen_salt('bf')),
           email_confirmed_at = COALESCE(email_confirmed_at, now()),
           updated_at = now()
     WHERE id = v_user_id;
  END IF;

  -- Ensure profile exists with admin role and Superadmin username
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_user_id) THEN
    UPDATE public.profiles
       SET username = 'Superadmin',
           name = 'Super Admin',
           email = 'admin@mail.com',
           role = 'admin',
           membership = 'diamond',
           status = 'active',
           updated_at = now()
     WHERE user_id = v_user_id;
  ELSE
    INSERT INTO public.profiles (user_id, name, username, email, invitation_code, transaction_password, balance, credit_score, role, membership, status)
    VALUES (v_user_id, 'Super Admin', 'Superadmin', 'admin@mail.com', 'SHADMIN01', '', 0, 100, 'admin', 'diamond', 'active');
  END IF;
END $$;