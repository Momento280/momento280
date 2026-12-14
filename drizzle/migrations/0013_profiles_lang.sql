ALTER TABLE public.profiles ADD COLUMN lang text NOT NULL DEFAULT 'es';
ALTER TABLE public.profiles ADD CONSTRAINT profiles_lang_check CHECK (lang IN ('es', 'en'));