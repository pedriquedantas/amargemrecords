import { inject, Injectable, signal } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { Role } from './auth.service';
import { SupabaseService } from './supabase.service';

export type TaskStatus = 'todo' | 'doing' | 'done';

export const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: 'todo', label: 'A fazer' },
  { id: 'doing', label: 'Em andamento' },
  { id: 'done', label: 'Concluído' },
];

export interface Task {
  id: string;
  title: string;
  description: string;
  role: Role;
  status: TaskStatus;
  position: number;
}

type TaskInput = Pick<Task, 'title' | 'description' | 'role'>;

@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly client = inject(SupabaseService).client;
  private readonly _tasks = signal<Task[]>([]);
  readonly tasks = this._tasks.asReadonly();
  readonly error = signal('');

  private channel?: RealtimeChannel;
  private reloadTimer?: ReturnType<typeof setTimeout>;
  private dragging = false;
  private reloadPending = false;

  /** Escuta mudanças na tabela e recarrega a lista. As regras de acesso (RLS) valem para os avisos. */
  startWatching(): void {
    if (this.channel) return;
    this.channel = this.client
      .channel('tasks-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => this.scheduleReload())
      .subscribe();
  }

  stopWatching(): void {
    if (this.channel) {
      void this.client.removeChannel(this.channel);
      this.channel = undefined;
    }
    clearTimeout(this.reloadTimer);
    this.reloadPending = false;
  }

  /** Evita trocar a lista no meio de um arrastar. */
  setDragging(value: boolean): void {
    this.dragging = value;
    if (!value && this.reloadPending) {
      this.reloadPending = false;
      this.scheduleReload();
    }
  }

  private scheduleReload(): void {
    clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => {
      if (this.dragging) this.reloadPending = true;
      else void this.load();
    }, 300);
  }

  async load(): Promise<void> {
    const { data, error } = await this.client.from('tasks').select('*').order('position');
    if (error) {
      this.error.set('Não foi possível carregar as tarefas.');
      return;
    }
    this.error.set('');
    this._tasks.set(data as Task[]);
  }

  async add(input: TaskInput): Promise<void> {
    const last = this._tasks().filter(t => t.status === 'todo').at(-1);
    const position = last ? last.position + 1 : 0;
    const { data, error } = await this.client
      .from('tasks')
      .insert({ ...input, status: 'todo', position })
      .select()
      .single();
    if (error) return this.fail('Não foi possível criar a tarefa.');
    this.set([...this._tasks(), data as Task]);
  }

  async edit(id: string, input: TaskInput): Promise<void> {
    const { error } = await this.client.from('tasks').update(input).eq('id', id);
    if (error) return this.fail('Não foi possível salvar a tarefa.');
    this.set(this._tasks().map(t => (t.id === id ? { ...t, ...input } : t)));
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.client.from('tasks').delete().eq('id', id);
    if (error) return this.fail('Não foi possível excluir a tarefa.');
    this.set(this._tasks().filter(t => t.id !== id));
  }

  /** Move a tarefa para a coluna e o índice (dentro da coluna, sem contar ela mesma). */
  async move(id: string, status: TaskStatus, index: number): Promise<void> {
    const task = this._tasks().find(t => t.id === id);
    if (!task) return;
    const column = this._tasks().filter(t => t.status === status && t.id !== id);
    const prev = column[index - 1];
    const next = column[index];
    const position = prev && next ? (prev.position + next.position) / 2 : prev ? prev.position + 1 : next ? next.position - 1 : 0;

    this.set(this._tasks().map(t => (t.id === id ? { ...t, status, position } : t)));
    const { error } = await this.client.from('tasks').update({ status, position }).eq('id', id);
    if (error) {
      this.error.set('Não foi possível mover a tarefa.');
      await this.load();
    }
  }

  private set(tasks: Task[]): void {
    this.error.set('');
    this._tasks.set([...tasks].sort((a, b) => a.position - b.position));
  }

  private fail(message: string): void {
    this.error.set(message);
  }
}
