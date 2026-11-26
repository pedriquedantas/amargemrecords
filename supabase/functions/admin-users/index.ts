// Edge Function: gerenciamento de usuários (somente admin).
// Roda no Deno, dentro do Supabase. A service_role fica só aqui, nunca no front.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ROLES = ['admin', 'artista', 'investidor', 'financeiro', 'marketing', 'videomaker'];
const EMAIL_DOMAIN = 'amargemrecords.app';
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function validPassword(p: unknown): string {
  if (typeof p !== 'string' || p.length < 8 || p.length > 72) {
    throw new HttpError(400, 'A senha deve ter entre 8 e 72 caracteres.');
  }
  return p;
}

function validRole(r: unknown): string {
  if (typeof r !== 'string' || !ROLES.includes(r)) throw new HttpError(400, 'Permissão inválida.');
  return r;
}

function validId(id: unknown): string {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Usuário inválido.');
  return id;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Método não permitido.');

    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // 1. Quem está chamando?
    const caller = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: userData, error: userError } = await caller.auth.getUser();
    if (userError || !userData.user) throw new HttpError(401, 'Não autenticado.');
    const callerId = userData.user.id;

    // 2. É admin ativo?
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: me } = await admin.from('profiles').select('role, active').eq('id', callerId).maybeSingle();
    if (!me || me.role !== 'admin' || !me.active) throw new HttpError(403, 'Acesso negado.');

    const body = await req.json().catch(() => ({}));

    switch (body.action) {
      case 'create': {
        const username = String(body.username ?? '').trim().toLowerCase();
        if (!USERNAME_RE.test(username)) {
          throw new HttpError(400, 'Usuário: 3 a 30 caracteres (letras minúsculas, números, ponto, hífen ou _).');
        }
        const password = validPassword(body.password);
        const role = validRole(body.role);

        const { data: created, error } = await admin.auth.admin.createUser({
          email: `${username}@${EMAIL_DOMAIN}`,
          password,
          email_confirm: true,
        });
        if (error || !created.user) {
          const exists = error?.message?.toLowerCase().includes('already');
          throw new HttpError(exists ? 409 : 400, exists ? 'Esse usuário já existe.' : 'Não foi possível criar o usuário.');
        }
        const { error: profileError } = await admin
          .from('profiles')
          .insert({ id: created.user.id, username, role, active: true });
        if (profileError) {
          await admin.auth.admin.deleteUser(created.user.id);
          throw new HttpError(500, 'Não foi possível salvar o perfil do usuário.');
        }
        return json({ ok: true });
      }

      case 'set_role': {
        const id = validId(body.id);
        const role = validRole(body.role);
        if (id === callerId) throw new HttpError(400, 'Você não pode alterar a própria permissão.');
        const { error } = await admin.from('profiles').update({ role }).eq('id', id);
        if (error) throw new HttpError(500, 'Não foi possível alterar a permissão.');
        return json({ ok: true });
      }

      case 'set_password': {
        const id = validId(body.id);
        const password = validPassword(body.password);
        const { error } = await admin.auth.admin.updateUserById(id, { password });
        if (error) throw new HttpError(500, 'Não foi possível redefinir a senha.');
        return json({ ok: true });
      }

      case 'set_active': {
        const id = validId(body.id);
        const active = body.active === true;
        if (id === callerId) throw new HttpError(400, 'Você não pode desativar a própria conta.');
        const { error: banError } = await admin.auth.admin.updateUserById(id, {
          ban_duration: active ? 'none' : '876000h',
        });
        if (banError) throw new HttpError(500, 'Não foi possível atualizar o acesso.');
        const { error } = await admin.from('profiles').update({ active }).eq('id', id);
        if (error) throw new HttpError(500, 'Não foi possível atualizar o usuário.');
        return json({ ok: true });
      }

      default:
        throw new HttpError(400, 'Ação inválida.');
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Erro interno.' }, 500);
  }
});
