import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  /** false enquanto environment.ts ainda tem os valores de exemplo. */
  readonly configured =
    !environment.supabaseUrl.includes('SEU-PROJETO') && !environment.supabaseAnonKey.includes('SUA-CHAVE');

  readonly client: SupabaseClient = createClient(
    this.configured ? environment.supabaseUrl : 'https://placeholder.supabase.co',
    this.configured ? environment.supabaseAnonKey : 'placeholder',
  );
}
