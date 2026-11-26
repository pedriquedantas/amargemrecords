import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService, Role, ROLES } from '../../core/auth.service';
import { COLUMNS, Task, TaskService, TaskStatus } from '../../core/task.service';

type RoleFilter = Role | 'todas';

@Component({
  selector: 'app-tasks',
  imports: [DragDropModule, ReactiveFormsModule],
  templateUrl: './tasks.component.html',
  styleUrl: './tasks.component.scss',
})
export class TasksComponent {
  private readonly fb = inject(FormBuilder);
  private readonly taskService = inject(TaskService);
  private readonly auth = inject(AuthService);

  readonly taskError = this.taskService.error;
  readonly roles = ROLES;
  readonly columns = COLUMNS;

  readonly isAdmin = computed(() => this.auth.role() === 'admin');
  private readonly ownRole = (this.auth.role() ?? 'admin') as Role;

  // Filtro só existe para o admin. Os demais perfis veem apenas as tarefas da própria permissão.
  readonly filter = signal<RoleFilter>('todas');
  readonly editingId = signal<string | null>(null);
  readonly formOpen = signal(false);

  readonly visible = computed(() => {
    const tasks = this.taskService.tasks();
    if (!this.isAdmin()) return tasks.filter(t => t.role === this.ownRole);
    const f = this.filter();
    return tasks.filter(t => f === 'todas' || t.role === f);
  });

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    description: ['', Validators.maxLength(500)],
    role: ['admin' as Role, Validators.required],
  });

  constructor() {
    // Recarrega a cada visita à tela, para não mostrar dados de outro usuário logado antes.
    void this.taskService.load();
    this.taskService.startWatching();
    inject(DestroyRef).onDestroy(() => this.taskService.stopWatching());
  }

  onDrag(active: boolean): void {
    this.taskService.setDragging(active);
  }

  byStatus(status: TaskStatus): Task[] {
    return this.visible().filter(t => t.status === status);
  }

  setFilter(value: string): void {
    this.filter.set(value as RoleFilter);
  }

  openNew(): void {
    this.editingId.set(null);
    const f = this.filter();
    const role: Role = this.isAdmin() ? (f === 'todas' ? 'admin' : f) : this.ownRole;
    this.form.reset({ title: '', description: '', role });
    this.formOpen.set(true);
  }

  openEdit(task: Task): void {
    this.editingId.set(task.id);
    this.form.reset({ title: task.title, description: task.description, role: task.role });
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const data = {
      title: raw.title.trim(),
      description: raw.description.trim(),
      role: this.isAdmin() ? raw.role : this.ownRole,
    };
    if (!data.title) {
      this.form.controls.title.setErrors({ required: true });
      return;
    }
    const id = this.editingId();
    if (id) void this.taskService.edit(id, data);
    else void this.taskService.add(data);
    this.closeForm();
  }

  remove(task: Task): void {
    if (confirm(`Excluir a tarefa "${task.title}"?`)) {
      void this.taskService.remove(task.id);
    }
  }

  drop(event: CdkDragDrop<TaskStatus, TaskStatus, Task>, status: TaskStatus): void {
    const task: Task = event.item.data;
    // O índice do drop é relativo à lista filtrada da coluna; converte para a lista completa.
    void this.taskService.move(task.id, status, this.targetIndex(task, status, event.currentIndex));
  }

  private targetIndex(task: Task, status: TaskStatus, visibleIndex: number): number {
    const visibleCol = this.byStatus(status).filter(t => t.id !== task.id);
    const anchor = visibleCol[visibleIndex];
    const full = this.taskService.tasks().filter(t => t.status === status && t.id !== task.id);
    return anchor ? full.indexOf(anchor) : full.length;
  }
}
