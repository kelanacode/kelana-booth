-- Default print frame and default GIF frame, with an auto-select switch each.
--
-- The admin stars one frame (Frames) and one GIF frame (GIF Frames) as the
-- default. Each kind has a global switch on the booth_settings row:
--   auto_select_* = false: guests still pick, but the default is pre-selected
--                          (frame selection opens on it, the GIF frame is on).
--   auto_select_* = true:  the picker is skipped and the default is used.
-- A default that is deleted is cleared (on delete set null); one that is hidden
-- is ignored by the booths, so guests pick as usual.

alter table public.booth_settings
  add column if not exists default_frame_id text references public.frame_templates (id) on delete set null,
  add column if not exists auto_select_frame boolean not null default false,
  add column if not exists default_gif_frame_id uuid references public.gif_frames (id) on delete set null,
  add column if not exists auto_select_gif_frame boolean not null default false;

comment on column public.booth_settings.default_frame_id is
  'Default print frame: pre-selected on frame selection, or used directly while auto_select_frame is on.';
comment on column public.booth_settings.auto_select_frame is
  'Skip frame selection and use default_frame_id (booth, organize page, and the queue phone picker).';
comment on column public.booth_settings.default_gif_frame_id is
  'Default GIF frame: pre-selected on the effects step, or used directly while auto_select_gif_frame is on.';
comment on column public.booth_settings.auto_select_gif_frame is
  'Skip the GIF frame choice and use default_gif_frame_id.';

notify pgrst, 'reload schema';
