-- Agregar campos de banco a la tabla clientes
ALTER TABLE public.clientes
ADD COLUMN IF NOT EXISTS numero_cuenta TEXT,
ADD COLUMN IF NOT EXISTS forma_cobro TEXT,
ADD COLUMN IF NOT EXISTS notas_banco TEXT;

-- Agregar campos de asesoría
ALTER TABLE public.clientes
ADD COLUMN IF NOT EXISTS email_asesoria TEXT,
ADD COLUMN IF NOT EXISTS horario_asesoria TEXT;

