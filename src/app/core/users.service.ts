import { inject, Injectable } from '@angular/core';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Profile, Role } from './auth.service';
import { SupabaseService } from './supabase.service';

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly client = inject(SupabaseService).client;

  async list(): Promise<Profile[]> {
    const { data, error } = await this.client
      .from('profiles')
      .select('id, username, role, active')
      .order('username');
    if (error) throw new Error('Não foi possível carregar os usuários.');
    return data as Profile[];
  }

  create(username: string, password: string, role: Role): Promise<void> {
    return this.call({ action: 'create', username, password, role });
  }

  setRole(id: string, role: Role): Promise<void> {
    return this.call({ action: 'set_role', id, role });
  }

  setPassword(id: string, password: string): Promise<void> {
    return this.call({ action: 'set_password', id, password });
  }

  setActive(id: string, active: boolean): Promise<void> {
    return this.call({ action: 'set_active', id, active });
  }

  /** Lança Error com mensagem amigável quando a função recusa a operação. */
  private async call(body: Record<string, unknown>): Promise<void> {
    const { error } = await this.client.functions.invoke('admin-users', { body });
    if (!error) return;
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null);
      throw new Error(payload?.error ?? 'Operação não permitida.');
    }
    throw new Error('Falha de conexão com o servidor.');
  }
}
