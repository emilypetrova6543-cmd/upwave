## Goal

Let admins replace the four images shown on the public Landing page (Logo, Hero Dashboards, Pillars, Brand Trio) directly from the admin panel — no code edits or redeploys needed.

## Approach

Store admin-uploaded overrides in the existing public `platform-assets` Cloud storage bucket. The Landing page reads from a small `landing_images` table (with one row per image slot) and falls back to the bundled assets when no override exists. Admins upload a new file from a new "Landing Images" admin page, which uploads to storage and updates the table row.

## Steps

1. **Database migration**
   - Create `public.landing_images` table with columns: `slot` (text PK — one of `logo`, `hero`, `pillars`, `brand_trio`), `image_url` (text), `updated_at`.
   - Enable RLS:
     - Public can read all rows (so the Landing page works for anonymous visitors).
     - Only users with the `admin` role (via existing `has_role` check) can insert/update.
   - Seed the four slot rows with `image_url = NULL`.

2. **Storage policies**
   - Add RLS on `storage.objects` for bucket `platform-assets`: admins can `insert`/`update`/`delete` files under the `landing/` prefix; public read already works since the bucket is public.

3. **Landing page update** (`src/pages/Landing.tsx`)
   - Fetch the `landing_images` rows on mount; for each `<img>` use the override URL if present, otherwise the bundled fallback import.

4. **New admin page** (`src/pages/admin/LandingImages.tsx`)
   - Card per slot showing current image preview + "Upload new image" button.
   - On file pick: upload to `platform-assets/landing/{slot}-{timestamp}.{ext}`, get public URL, upsert into `landing_images`.
   - Toast on success/failure; refresh preview.

5. **Wire admin route + sidebar**
   - Register `/admin/landing-images` in `src/App.tsx`.
   - Add menu entry in `src/components/AdminLayout.tsx` (icon: `Image`).

## Technical Details

- Image fetch on Landing uses `supabase.from('landing_images').select()`; rendered as plain `<img>` tags (no auth needed — public read).
- Upload path on client uses the standard browser `supabase.storage.from('platform-assets').upload(...)` — admin's authenticated session combined with the storage RLS policy gates writes.
- Existing fallbacks (`@/assets/logo.png`, etc.) stay in the bundle for default look and offline-safety.
- Slot keys are constants — no free-form admin input that could break the page.

## Out of Scope

- Cropping / resizing UI (admin uploads at intended dimensions).
- Versioning / rollback (latest upload wins; old files remain in storage).
- Editing the CTA banner background or footer.
