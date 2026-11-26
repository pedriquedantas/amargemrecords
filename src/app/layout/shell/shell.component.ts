import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly role = this.auth.role;
  readonly username = computed(() => this.auth.profile()?.username ?? '');

  private readonly allItems = [
    { label: 'Dashboard', path: '/dashboard', icon: '▦', adminOnly: false },
    { label: 'A fazer', path: '/a-fazer', icon: '☑', adminOnly: false },
    { label: 'Usuários', path: '/usuarios', icon: '☺', adminOnly: true },
  ];

  readonly items = computed(() => this.allItems.filter(i => !i.adminOnly || this.role() === 'admin'));

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/login']);
  }
}
