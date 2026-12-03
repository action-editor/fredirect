CREATE FUNCTION public.increment_clicks(_slug text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.links SET clicks = clicks + 1
  WHERE slug = _slug
  RETURNING url;
$$;