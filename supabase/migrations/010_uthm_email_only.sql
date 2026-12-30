-- CampusCart Migration 010: Restrict New Registrations to UTHM Email Domains
-- Existing accounts (including non-UTHM emails) are unaffected and can still sign in.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(trim(coalesce(new.email, ''))) !~ '^[a-z0-9][a-z0-9._-]{0,63}@(student\.uthm\.edu\.my|uthm\.edu\.my)$' then
    raise exception 'Only @student.uthm.edu.my and @uthm.edu.my email addresses are allowed to register.';
  end if;

  insert into public.profiles (id, full_name, phone, default_college, role, is_shopper, is_active)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'default_college'), ''),
    'customer',
    false,
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
