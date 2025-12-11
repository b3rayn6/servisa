-- Agregar campos faltantes a la tabla profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS direccion TEXT,
ADD COLUMN IF NOT EXISTS notas TEXT;

