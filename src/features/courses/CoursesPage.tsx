import { useState } from 'react';
import { addCourse, chapterProgress, COURSE_STATUSES, nextChapter, sortCourses } from '@/core/services/courses';
import { useCourses, useTags } from '@/core/store';
import type { Course } from '@/core/types';
import { htmlToText, siteName } from '@/core/utils/text';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { Progress } from '@/ui/Progress';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { CourseDetail } from './CourseDetail';

const EMPTY: Record<Course['status'], string> = {
  learning: '目前沒有在學的課程。',
  want: '想學清單是空的。',
  done: '還沒有學完的課程。',
};

export function CoursesPage() {
  const courses = useCourses((s) => s.items);
  const tags = useTags((s) => s.items);
  const by = (status: Course['status']) => courses.filter((c) => c.status === status);
  const [view, setView] = useState<Course['status']>(() => (by('learning').length > 0 ? 'learning' : 'want'));
  const { openId, open, close } = useOpenItem();
  const opened = courses.find((c) => c.id === openId);
  const { filtered, filterKey, isFiltering, bar } = useListFilter(by(view), tags, (c) =>
    [c.title, c.url, htmlToText(c.noteHtml), ...c.chapters.map((x) => x.title), ...c.links.map((l) => l.title)].join('\n'),
  );
  const shown = sortCourses(filtered, view);
  const { visible, more } = useShowMore(shown, `${view} ${filterKey}`);

  const add = async (text: string) => {
    await addCourse(text);
    setView('want'); // 確保看得到剛加入的課程
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">課程</h1>
      <div className="mt-6">
        <QuickAddForm label="課程名稱或網址" onAdd={add} />
      </div>
      {courses.length === 0 ? (
        <p className="mt-8 text-muted">還沒有課程。先加入一門想學的，章節之後再一次貼上。</p>
      ) : (
        <>
          <div className="mt-4">
            <Segmented
              label="課程狀態"
              options={COURSE_STATUSES.map((s) => ({ ...s, count: by(s.value).length }))}
              value={view}
              onChange={setView}
            />
          </div>
          <div className="mt-2">
            <FilterBar label="搜尋課程" {...bar} />
          </div>
          {shown.length === 0 ? (
            <p className="mt-6 text-muted">{isFiltering ? '沒有符合的課程。' : EMPTY[view]}</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {visible.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => open(c.id)} className="block min-h-12 w-full px-4 py-3 text-left">
                      <CourseRow course={c} />
                    </button>
                  </li>
                ))}
              </ul>
              {more}
            </>
          )}
        </>
      )}
      {opened && (
        <Drawer title="課程" onClose={close}>
          <CourseDetail key={opened.id} course={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

function CourseRow({ course }: { course: Course }) {
  const next = course.status === 'learning' ? nextChapter(course) : undefined;
  return (
    <>
      <span className="line-clamp-2 break-words">{course.title}</span>
      <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted empty:hidden">
        {course.url && <span className="min-w-0 truncate">{siteName(course.url)}</span>}
        {course.status === 'want' && course.chapters.length > 0 && <span>{course.chapters.length} 章</span>}
        <TagLabels tagIds={course.tagIds} />
      </span>
      {course.status !== 'want' && course.chapters.length > 0 && <Progress {...chapterProgress(course)} />}
      {next && <span className="mt-1 block truncate text-sm text-muted">下一章：{next.title}</span>}
    </>
  );
}
