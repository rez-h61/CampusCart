-- CampusCart Milestone 6: Public Storage bucket for Admin-uploaded store photos
-- Safe to re-run: preserves all existing buckets, policies, stores, and orders.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'store-images',
  'store-images',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "store_images_public_read" on storage.objects;
create policy "store_images_public_read"
  on storage.objects for select
  using (bucket_id = 'store-images');

drop policy if exists "store_images_admin_insert" on storage.objects;
create policy "store_images_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'store-images' and public.is_admin());

drop policy if exists "store_images_admin_update" on storage.objects;
create policy "store_images_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'store-images' and public.is_admin());

drop policy if exists "store_images_admin_delete" on storage.objects;
create policy "store_images_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'store-images' and public.is_admin());
