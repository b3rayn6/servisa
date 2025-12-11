-- Eliminar políticas restrictivas de furgonetas
DROP POLICY IF EXISTS "Solo admins pueden gestionar furgonetas" ON public.furgonetas;
DROP POLICY IF EXISTS "Técnicos pueden ver furgonetas" ON public.furgonetas;
DROP POLICY IF EXISTS "Solo admins pueden gestionar asignaciones" ON public.asignaciones_furgonetas;
DROP POLICY IF EXISTS "Técnicos pueden ver sus asignaciones" ON public.asignaciones_furgonetas;
DROP POLICY IF EXISTS "Solo admins pueden gestionar mantenimientos" ON public.mantenimientos_furgonetas;
DROP POLICY IF EXISTS "Solo admins pueden gestionar material furgonetas" ON public.material_furgonetas;

-- Políticas para furgonetas
-- Todos los usuarios autenticados pueden ver furgonetas
CREATE POLICY "Usuarios autenticados pueden ver furgonetas"
  ON public.furgonetas FOR SELECT
  TO authenticated
  USING (true);

-- Todos los usuarios autenticados pueden insertar furgonetas
CREATE POLICY "Usuarios autenticados pueden insertar furgonetas"
  ON public.furgonetas FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Solo admins pueden actualizar furgonetas
CREATE POLICY "Solo admins pueden actualizar furgonetas"
  ON public.furgonetas FOR UPDATE
  TO authenticated
  USING (is_admin(auth.uid()));

-- Solo admins pueden eliminar furgonetas
CREATE POLICY "Solo admins pueden eliminar furgonetas"
  ON public.furgonetas FOR DELETE
  TO authenticated
  USING (is_admin(auth.uid()));

-- Políticas para asignaciones de furgonetas
-- Todos los usuarios autenticados pueden ver asignaciones
CREATE POLICY "Usuarios autenticados pueden ver asignaciones"
  ON public.asignaciones_furgonetas FOR SELECT
  TO authenticated
  USING (true);

-- Todos los usuarios autenticados pueden crear asignaciones
CREATE POLICY "Usuarios autenticados pueden crear asignaciones"
  ON public.asignaciones_furgonetas FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Solo admins pueden actualizar/eliminar asignaciones
CREATE POLICY "Solo admins pueden actualizar asignaciones"
  ON public.asignaciones_furgonetas FOR UPDATE
  TO authenticated
  USING (is_admin(auth.uid()));

CREATE POLICY "Solo admins pueden eliminar asignaciones"
  ON public.asignaciones_furgonetas FOR DELETE
  TO authenticated
  USING (is_admin(auth.uid()));

-- Políticas para mantenimientos de furgonetas
-- Todos los usuarios autenticados pueden ver mantenimientos
CREATE POLICY "Usuarios autenticados pueden ver mantenimientos"
  ON public.mantenimientos_furgonetas FOR SELECT
  TO authenticated
  USING (true);

-- Todos los usuarios autenticados pueden crear mantenimientos
CREATE POLICY "Usuarios autenticados pueden crear mantenimientos"
  ON public.mantenimientos_furgonetas FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Solo admins pueden actualizar/eliminar mantenimientos
CREATE POLICY "Solo admins pueden actualizar mantenimientos"
  ON public.mantenimientos_furgonetas FOR UPDATE
  TO authenticated
  USING (is_admin(auth.uid()));

CREATE POLICY "Solo admins pueden eliminar mantenimientos"
  ON public.mantenimientos_furgonetas FOR DELETE
  TO authenticated
  USING (is_admin(auth.uid()));

-- Políticas para material de furgonetas
-- Todos los usuarios autenticados pueden ver material
CREATE POLICY "Usuarios autenticados pueden ver material furgonetas"
  ON public.material_furgonetas FOR SELECT
  TO authenticated
  USING (true);

-- Todos los usuarios autenticados pueden gestionar material
CREATE POLICY "Usuarios autenticados pueden gestionar material furgonetas"
  ON public.material_furgonetas FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

