import type { Project } from '@/core/types';
import { shiftDay, weekDates } from '@/core/utils/date';

export type Milestone = Project['milestones'][number];
export interface ProjectMilestone extends Milestone {
  project: Project;
}

/** 依日期排列；沒有日期的放最後，彼此維持加入的順序 */
export const sortMilestones = <T extends Milestone>(milestones: T[]): T[] =>
  [...milestones].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

export const nextMilestone = (project: Project) => sortMilestones(project.milestones.filter((m) => !m.done))[0];

/** 進行中與規劃中的專案裡，還沒達成的里程碑 */
export const openMilestones = (projects: Project[]) =>
  all(projects.filter((p) => p.status === 'active' || p.status === 'planned')).filter((m) => !m.done);

const all = (projects: Project[]): ProjectMilestone[] =>
  projects.flatMap((project) => project.milestones.map((m) => ({ ...m, project })));

/** 逾期或 7 天內到期、還沒達成的里程碑。暫停、構想與已完成的專案不提醒 */
export const upcomingMilestones = (projects: Project[], today: string) =>
  sortMilestones(
    openMilestones(projects).filter((m) => m.dueDate !== null && m.dueDate <= shiftDay(today, 7)),
  );

/** 某一週的所有里程碑，包含已達成的 */
export function milestonesInWeek(projects: Project[], week: string) {
  const dates = weekDates(week);
  return sortMilestones(all(projects).filter((m) => m.dueDate !== null && dates.includes(m.dueDate)));
}
