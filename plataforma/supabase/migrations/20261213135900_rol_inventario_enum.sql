-- 1/2: agregar rol inventario (correr solo, antes del otro SQL).
alter type public.app_role add value if not exists 'inventario';
