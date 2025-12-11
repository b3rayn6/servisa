-- Actualizar tabla de ausencias para incluir más tipos y campos
ALTER TABLE public.ausencias 
  DROP CONSTRAINT IF EXISTS ausencias_tipo_check;

ALTER TABLE public.ausencias
  ADD CONSTRAINT ausencias_tipo_check 
  CHECK (tipo IN ('vacaciones', 'baja', 'permiso', 'dia_libre', 'guardia', 'otro'));

-- Agregar campo de horas si no existe
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'ausencias' 
    AND column_name = 'horas'
  ) THEN
    ALTER TABLE public.ausencias ADD COLUMN horas TEXT;
  END IF;
END $$;

-- Agregar campo de estado (pendiente, aprobado, rechazado)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'ausencias' 
    AND column_name = 'estado'
  ) THEN
    ALTER TABLE public.ausencias ADD COLUMN estado TEXT DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado'));
  END IF;
END $$;

-- Actualizar ausencias existentes para que tengan estado
UPDATE public.ausencias 
SET estado = CASE 
  WHEN aprobado = true THEN 'aprobado'
  ELSE 'pendiente'
END
WHERE estado IS NULL;

-- Agregar campo de aprobado_por si no existe
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'ausencias' 
    AND column_name = 'aprobado_por'
  ) THEN
    ALTER TABLE public.ausencias ADD COLUMN aprobado_por UUID REFERENCES auth.users(id);
  END IF;
END $$;

-- Agregar campo de fecha_aprobacion si no existe
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'ausencias' 
    AND column_name = 'fecha_aprobacion'
  ) THEN
    ALTER TABLE public.ausencias ADD COLUMN fecha_aprobacion TIMESTAMP WITH TIME ZONE;
  END IF;
END $$;

