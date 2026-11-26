# Configuração do Supabase (passo a passo)

## 1. Criar o projeto
1. Crie conta em https://supabase.com e um projeto novo (plano Free).
2. Em **Project Settings > API**, copie a **Project URL** e a chave **anon public**.
3. Cole os dois valores em `src/environments/environment.ts`.
   Nunca use a chave `service_role` no front.

## 2. Fechar o cadastro público
Em **Authentication > Sign In / Providers** (ou *Settings*), desative **Allow new users to sign up**.
Assim só o admin cria usuários.

## 3. Criar as tabelas
Em **SQL Editor > New query**, cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.

## 4. Criar o primeiro admin
1. **Authentication > Users > Add user > Create new user**.
   - Email: `admin@amargemrecords.app`
   - Password: uma senha forte (não use a do protótipo)
   - Marque **Auto Confirm User**.
2. No **SQL Editor**, rode:

```sql
insert into public.profiles (id, username, role)
select id, 'admin', 'admin' from auth.users where email = 'admin@amargemrecords.app';
```

## 5. Publicar a Edge Function
Opção A (painel): **Edge Functions > Deploy a new function**, nome `admin-users`,
cole o conteúdo de `supabase/functions/admin-users/index.ts` e faça o deploy.

Opção B (CLI):
```
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase functions deploy admin-users
```
As variáveis `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` já existem
dentro das Edge Functions, não precisa configurar nada.

## 6. Rodar
`npm start`, entre com usuário `admin` e a senha definida no passo 4.
Os demais usuários são criados na tela **Usuários**.
