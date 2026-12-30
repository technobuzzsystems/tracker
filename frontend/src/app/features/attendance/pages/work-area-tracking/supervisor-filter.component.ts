import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { SupervisorTeam } from '../../services/work-area-tracking.service';

export const ALL_TEAMS = 'ALL';
const NO_SUPERVISOR = 'NONE';

export function matchesTeam(employee: { supervisor_id?: string | null }, selected: string): boolean {
  return selected === ALL_TEAMS || (employee.supervisor_id || NO_SUPERVISOR) === selected;
}

@Component({
  selector: 'app-supervisor-filter',
  standalone: true,
  imports: [FormsModule],
  template: `
    <label>
      <span>Supervisor</span>
      <select [ngModel]="selected()" (ngModelChange)="changed.emit($event)" aria-label="Supervisor">
        <option value="ALL">All supervisors ({{ sessions().length }})</option>
        @for (team of options(); track team.id) {
          <option [value]="team.id">{{ team.label }} ({{ team.count }})</option>
        }
      </select>
    </label>
  `,
  styles: [`
    :host { display: block; max-width: 100%; }
    label { display: flex; gap: 10px; align-items: center; color: #304559; font: 600 13px/1.4 Inter, sans-serif; }
    select { min-width: 0; width: 232px; flex: 1; background: white; border: 1px solid #bdcdd7;
      color: #123b39; font: inherit; padding: 9px 10px; border-radius: 9px; cursor: pointer; }
    select:focus-visible { outline: 2px solid #008876; outline-offset: 1px; }
    @media (max-width: 600px) { :host { width: 100%; } select { width: auto; } }
  `]
})
export class SupervisorFilterComponent {
  readonly supervisors = input<SupervisorTeam[]>([]);
  readonly sessions = input<SupervisorTeam[]>([]);
  readonly selected = input<string>(ALL_TEAMS);
  readonly changed = output<string>();

  readonly options = computed(() => {
    const names = new Map<string, string>();
    const counts = new Map<string, number>();
    const remember = (team: SupervisorTeam) => {
      const id = team.supervisor_id || NO_SUPERVISOR;
      names.set(id, team.supervisor_id ? team.supervisor_name || 'Admin' : 'No supervisor');
      return id;
    };
    for (const team of this.supervisors()) remember(team);
    for (const session of this.sessions()) {
      const id = remember(session);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    // If a team disappears on refresh, never silently switch back to all teams.
    const selected = this.selected();
    if (selected !== ALL_TEAMS && !names.has(selected)) names.set(selected, 'Team unavailable');
    const occurrences = new Map<string, number>();
    for (const name of names.values()) occurrences.set(name, (occurrences.get(name) || 0) + 1);
    return [...names].map(([id, name]) => ({
      id,
      label: occurrences.get(name)! > 1 ? name + ' · ' + id.slice(0, 6) : name,
      count: counts.get(id) || 0
    })).sort((a, b) => a.label.localeCompare(b.label));
  });
}
