DROP POLICY IF EXISTS "studio settings read" ON public.studio_settings;

CREATE POLICY "studio settings read" ON public.studio_settings
FOR SELECT TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR EXISTS (
    SELECT 1 FROM public.invoices i
    WHERE i.status <> 'borrador'
      AND public.can_access_wedding(i.budget_id)
  )
);