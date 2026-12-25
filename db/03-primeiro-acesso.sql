-- APP ONE v0.6.4: enforce pending password changes in server-side authorization.
CREATE OR REPLACE FUNCTION app_privado.usuario_ativo()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT auth.uid() IS NOT NULL
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND EXISTS (
  SELECT 1 FROM public.usuarios u JOIN auth.users a ON a.id=u.id
  WHERE u.id=auth.uid() AND u.ativo
  AND coalesce(a.raw_app_meta_data->>'one_password_pending','false') <> 'true'
 )
$function$;
