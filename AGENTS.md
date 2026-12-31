# Project rules

- Keep crawler-facing brand metadata in the static HTML head and reference a share-sized CDN asset with an absolute public URL, so social crawlers receive the same brand preview without executing JavaScript.
- Derive browser icons and social preview artwork from existing brand assets; keep root favicon files for automatic browser discovery.
- Authorize administrator actions using verified sessions and protected `public.user_roles` through the shared edge authorization helper; never use embedded passwords, profile emails, or browser storage for permissions.
- Treat `profiles.role` as a legacy display mirror synchronized by a protected trigger, not an authorization source, so existing account-management screens remain compatible.
- Persist announcement and training edits successfully before displaying confirmation, so administrators never mistake a rejected change for a saved one.