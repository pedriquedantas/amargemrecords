import { computed, inject, Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';

export const ROLES = ['admin', 'artista', 'investidor', 'financeiro', 'marketing', 'videomaker'] as const;
export type Role = (typeof ROLES)[number];

export interface Profile {
  id: string;
  username: string;
  role: Role;
  active: boolean;
}

// Login é por nome de usuário; internamente vira um e-mail fictício no Supabase Auth.
export const EMAIL_DOMAIN = 'amargemrecords.app';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly _profile = signal<Profile | null>(null);
  private readonly ready: Promise<void>;

  readonly profile = this._profile.asReadonly();
  readonly role = computed(() => this._profile()?.role ?? null);

  constructor() {
    this.ready = this.restore();
    this.supabase.client.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') this._profile.set(null);
    });
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  isLoggedIn(): boolean {
    return this._profile() !== null;
  }

  /** Retorna null em caso de sucesso, ou a mensagem de erro. */
  async login(username: string, password: string): Promise<string | null> {
    if (!this.supabase.configured) {
      return 'Supabase não configurado. Preencha src/environments/environment.ts.';
    }
    const { data, error } = await this.supabase.client.auth.signInWithPassword({
      email: `${username.trim().toLowerCase()}@${EMAIL_DOMAIN}`,
      password,
    });
    if (error || !data.user) return 'Usuário ou senha inválidos.';

    const profile = await this.loadProfile(data.user.id);
    if (!profile) {
      await this.supabase.client.auth.signOut();
      return 'Usuário ou senha inválidos.';
    }
    this._profile.set(profile);
    return null;
  }

  async logout(): Promise<void> {
    this._profile.set(null);
    await this.supabase.client.auth.signOut();
  }

  private async restore(): Promise<void> {
    if (!this.supabase.configured) return;
    const { data } = await this.supabase.client.auth.getSession();
    const user = data.session?.user;
    if (!user) return;
    const profile = await this.loadProfile(user.id);
    if (profile) this._profile.set(profile);
    else await this.supabase.client.auth.signOut();
  }

  private async loadProfile(id: string): Promise<Profile | null> {
    const { data } = await this.supabase.client
      .from('profiles')
      .select('id, username, role, active')
      .eq('id', id)
      .maybeSingle();
    return data && data.active ? (data as Profile) : null;
  }
}
