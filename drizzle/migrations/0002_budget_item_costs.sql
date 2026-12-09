CREATE TABLE public.budget_item_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_item_id uuid NOT NULL REFERENCES public.budget_items(id) ON DELETE CASCADE,
  cost_type text NOT NULL CHECK (cost_type IN ('proveedor', 'horas', 'material')),
  description text NOT NULL,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  unit_label text DEFAULT NULL,
  notes text DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX budget_item_costs_item_idx ON public.budget_item_costs (budget_item_id);
CREATE INDEX budget_item_costs_supplier_idx ON public.budget_item_costs (supplier_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.budget_item_costs TO authenticated;
GRANT ALL ON public.budget_item_costs TO service_role;
ALTER TABLE public.budget_item_costs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage costs" ON public.budget_item_costs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));