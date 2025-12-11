-- Create storage bucket for client documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'client-documents',
  'client-documents',
  true,
  10485760, -- 10MB limit
  ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload documents
CREATE POLICY IF NOT EXISTS "Usuarios autenticados pueden subir documentos"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'client-documents');

-- Allow authenticated users to update their uploaded documents
CREATE POLICY IF NOT EXISTS "Usuarios autenticados pueden actualizar documentos"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'client-documents');

-- Allow everyone to view documents (public bucket)
CREATE POLICY IF NOT EXISTS "Todos pueden ver documentos"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'client-documents');

-- Allow authenticated users to delete documents
CREATE POLICY IF NOT EXISTS "Usuarios autenticados pueden eliminar documentos"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'client-documents');

