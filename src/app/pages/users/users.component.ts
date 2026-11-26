import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService, Profile, Role, ROLES } from '../../core/auth.service';
import { UsersService } from '../../core/users.service';

type Dialog = { kind: 'create' } | { kind: 'password'; user: Profile } | null;

@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
})
export class UsersComponent {
  private readonly fb = inject(FormBuilder);
  private readonly users = inject(UsersService);
  private readonly auth = inject(AuthService);

  readonly roles = ROLES;
  readonly me = this.auth.profile;

  readonly list = signal<Profile[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly message = signal('');
  readonly dialog = signal<Dialog>(null);
  readonly dialogError = signal('');

  readonly createForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^[a-z0-9._-]{3,30}$/)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
    role: ['artista' as Role, Validators.required],
  });

  readonly passwordForm = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
  });

  constructor() {
    void this.reload();
  }

  async reload(): Promise<void> {
    this.loading.set(true);
    try {
      this.list.set(await this.users.list());
    } catch (e) {
      this.message.set((e as Error).message);
    }
    this.loading.set(false);
  }

  openCreate(): void {
    this.createForm.reset({ username: '', password: '', role: 'artista' });
    this.dialogError.set('');
    this.dialog.set({ kind: 'create' });
  }

  openPassword(user: Profile): void {
    this.passwordForm.reset({ password: '' });
    this.dialogError.set('');
    this.dialog.set({ kind: 'password', user });
  }

  closeDialog(): void {
    this.dialog.set(null);
  }

  async create(): Promise<void> {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const { username, password, role } = this.createForm.getRawValue();
    await this.run(() => this.users.create(username.trim().toLowerCase(), password, role), 'Usuário criado.');
  }

  async savePassword(): Promise<void> {
    const dialog = this.dialog();
    if (this.passwordForm.invalid || dialog?.kind !== 'password') {
      this.passwordForm.markAllAsTouched();
      return;
    }
    await this.run(
      () => this.users.setPassword(dialog.user.id, this.passwordForm.getRawValue().password),
      `Senha de ${dialog.user.username} redefinida.`,
    );
  }

  async changeRole(user: Profile, role: string): Promise<void> {
    await this.run(() => this.users.setRole(user.id, role as Role), 'Permissão atualizada.');
  }

  async toggleActive(user: Profile): Promise<void> {
    const verb = user.active ? 'Desativar' : 'Reativar';
    if (!confirm(`${verb} o usuário "${user.username}"?`)) return;
    await this.run(
      () => this.users.setActive(user.id, !user.active),
      user.active ? 'Usuário desativado.' : 'Usuário reativado.',
    );
  }

  isMe(user: Profile): boolean {
    return user.id === this.me()?.id;
  }

  private async run(action: () => Promise<void>, success: string): Promise<void> {
    this.saving.set(true);
    this.dialogError.set('');
    this.message.set('');
    try {
      await action();
      this.dialog.set(null);
      this.message.set(success);
    } catch (e) {
      const text = (e as Error).message;
      if (this.dialog()) this.dialogError.set(text);
      else this.message.set(text);
    }
    this.saving.set(false);
    await this.reload();
  }
}
