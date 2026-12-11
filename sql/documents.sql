-- ============================================================================
-- Business Documents Feature: Quotations, Billing Notes, Receipts
-- Run this script in Supabase SQL Editor
-- ============================================================================

-- 1. Extend public.profiles for Individual / Company Business Settings
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS entity_type text NOT NULL DEFAULT 'individual' CHECK (entity_type IN ('individual', 'company')),
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS branch_name text,
  ADD COLUMN IF NOT EXISTS tax_id text,
  ADD COLUMN IF NOT EXISTS is_vat_registered boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS business_phone text,
  ADD COLUMN IF NOT EXISTS business_email text,
  ADD COLUMN IF NOT EXISTS business_address text,
  ADD COLUMN IF NOT EXISTS business_logo_url text,
  ADD COLUMN IF NOT EXISTS signature_url text,
  ADD COLUMN IF NOT EXISTS signer_name text,
  ADD COLUMN IF NOT EXISTS signer_position text,
  ADD COLUMN IF NOT EXISTS bank_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS default_vat_rate numeric(5,2) NOT NULL DEFAULT 7.00,
  ADD COLUMN IF NOT EXISTS default_wht_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS default_notes text,
  ADD COLUMN IF NOT EXISTS qt_prefix text NOT NULL DEFAULT 'QT',
  ADD COLUMN IF NOT EXISTS bl_prefix text NOT NULL DEFAULT 'BL',
  ADD COLUMN IF NOT EXISTS rc_prefix text NOT NULL DEFAULT 'RC';

-- 2. Customers Table
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type text NOT NULL DEFAULT 'individual' CHECK (entity_type IN ('individual', 'company')),
  name text NOT NULL,
  branch_name text,
  tax_id text,
  address text,
  phone text,
  email text,
  contact_person text,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT customers_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_customers_user_id ON public.customers(user_id);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own customers" ON public.customers;
CREATE POLICY "Users can manage own customers"
  ON public.customers
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Documents Table (Quotation / Billing Note / Receipt)
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  project_name text,
  parent_document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  doc_type text NOT NULL CHECK (doc_type IN ('quotation', 'billing_note', 'receipt')),
  doc_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  issue_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Bangkok')::date,
  due_date date,
  template_id text NOT NULL DEFAULT 'standard',
  theme_color text NOT NULL DEFAULT '#0f172a',
  issuer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  signature_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  subtotal numeric(14,2) NOT NULL DEFAULT 0.00,
  discount_type text NOT NULL DEFAULT 'amount' CHECK (discount_type IN ('amount', 'percent')),
  discount_value numeric(14,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  vat_mode text NOT NULL DEFAULT 'none' CHECK (vat_mode IN ('none', 'exclude', 'include')),
  vat_rate numeric(5,2) NOT NULL DEFAULT 7.00,
  vat_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  wht_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  wht_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(14,2) NOT NULL DEFAULT 0.00,
  net_payable numeric(14,2) NOT NULL DEFAULT 0.00,
  notes text,
  terms text,
  is_shared boolean NOT NULL DEFAULT false,
  share_token text UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT documents_pkey PRIMARY KEY (id),
  CONSTRAINT documents_user_doc_number_unique UNIQUE (user_id, doc_number)
);

CREATE INDEX IF NOT EXISTS idx_documents_user_type ON public.documents(user_id, doc_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_project_id ON public.documents(project_id);
CREATE INDEX IF NOT EXISTS idx_documents_share_token ON public.documents(share_token);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own documents" ON public.documents;
CREATE POLICY "Users can manage own documents"
  ON public.documents
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public can view shared documents" ON public.documents;
CREATE POLICY "Public can view shared documents"
  ON public.documents
  FOR SELECT
  USING (is_shared = true AND share_token IS NOT NULL);

-- 4. Document Line Items Table
CREATE TABLE IF NOT EXISTS public.document_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  name text NOT NULL,
  description text,
  quantity numeric(14,2) NOT NULL DEFAULT 1.00,
  unit text DEFAULT 'งาน',
  unit_price numeric(14,2) NOT NULL DEFAULT 0.00,
  discount_type text NOT NULL DEFAULT 'amount' CHECK (discount_type IN ('amount', 'percent')),
  discount_value numeric(14,2) NOT NULL DEFAULT 0.00,
  line_total numeric(14,2) NOT NULL DEFAULT 0.00,
  is_vat_exempt boolean NOT NULL DEFAULT false,
  CONSTRAINT document_items_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_document_items_document_id ON public.document_items(document_id, sort_order);

ALTER TABLE public.document_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own document items" ON public.document_items;
CREATE POLICY "Users can manage own document items"
  ON public.document_items
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_items.document_id AND d.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_items.document_id AND d.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Public can view shared document items" ON public.document_items;
CREATE POLICY "Public can view shared document items"
  ON public.document_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_items.document_id
        AND d.is_shared = true
        AND d.share_token IS NOT NULL
    )
  );

-- 5. Atomic Document Sequences Table & RPC
CREATE TABLE IF NOT EXISTS public.document_sequences (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('quotation', 'billing_note', 'receipt')),
  period_key text NOT NULL,
  last_number integer NOT NULL DEFAULT 0,
  CONSTRAINT document_sequences_pkey PRIMARY KEY (user_id, doc_type, period_key)
);

ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own document sequences" ON public.document_sequences;
CREATE POLICY "Users can view own document sequences"
  ON public.document_sequences
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.next_document_number(
  p_user_id uuid,
  p_doc_type text,
  p_period_key text,
  p_prefix text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next integer;
  v_clean_prefix text;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  v_clean_prefix := COALESCE(NULLIF(TRIM(p_prefix), ''),
    CASE p_doc_type
      WHEN 'quotation' THEN 'QT'
      WHEN 'billing_note' THEN 'BL'
      ELSE 'RC'
    END
  );

  INSERT INTO public.document_sequences (user_id, doc_type, period_key, last_number)
  VALUES (p_user_id, p_doc_type, p_period_key, 1)
  ON CONFLICT (user_id, doc_type, period_key)
  DO UPDATE SET last_number = document_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN v_clean_prefix || '-' || p_period_key || '-' || LPAD(v_next::text, 4, '0');
END;
$$;

-- 6. Daily Usage Quota Triggers (uses enforce_daily_quota from sql/daily_usage_quotas.sql)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'enforce_daily_quota') THEN
    DROP TRIGGER IF EXISTS trg_quota_documents ON public.documents;
    CREATE TRIGGER trg_quota_documents
      BEFORE INSERT ON public.documents
      FOR EACH ROW
      EXECUTE FUNCTION public.enforce_daily_quota('documents', '500');

    DROP TRIGGER IF EXISTS trg_quota_document_customers ON public.customers;
    CREATE TRIGGER trg_quota_document_customers
      BEFORE INSERT ON public.customers
      FOR EACH ROW
      EXECUTE FUNCTION public.enforce_daily_quota('document_customers', '500');
  END IF;
END;
$$;
