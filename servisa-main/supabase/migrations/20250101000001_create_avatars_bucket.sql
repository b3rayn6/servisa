-- Create storage bucket for technician avatars
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880, -- 5MB limit
  ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload avatars
CREATE POLICY IF NOT EXISTS "Usuarios autenticados pueden subir avatares"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'avatars');

-- Allow authenticated users to update their uploaded avatars
CREATE POLICY IF NOT EXISTS "Usuarios autenticados pueden actualizar avatares"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'avatars');

-- Allow everyone to view avatars (public bucket)
CREATE POLICY IF NOT EXISTS "Todos pueden ver avatares"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'avatars');

-- Allow authenticated users to delete avatars
CREATE POLICY IF NOT EXISTS "Usuarios autenticados pueden eliminar avatares"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'avatars');

