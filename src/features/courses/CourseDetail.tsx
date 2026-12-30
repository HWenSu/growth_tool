import { lazy, Suspense, useState } from 'react';
import { COURSE_STATUSES, findCourseByUrl, setCourseStatus } from '@/core/services/courses';
import { useCourses } from '@/core/store';
import type { Course } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { LinkList } from '@/ui/LinkList';
import { Segmented } from '@/ui/Segmented';
import { RelatedItems } from '@/ui/RelatedItems';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { UrlField } from '@/ui/UrlField';
import { Chapters } from './Chapters';

const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function CourseDetail({ course, onDone }: { course: Course; onDone: () => void }) {
  const [error, setError] = useState('');
  const { update, remove, restore } = useCourses.getState();
  const report = (e: Error) => setError(e.message);

  const checkUrl = (url: string) => {
    const same = findCourseByUrl(useCourses.getState().items.filter((c) => c.id !== course.id), url);
    return same ? `「${same.title}」已經使用這個網址，目前保留原本的內容。` : '';
  };

  const removeCourse = async () => {
    try {
      await remove(course.id);
      onDone();
      showToast(`已刪除「${course.title}」`, { label: '復原', run: () => restore(course.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="課程名稱" value={course.title} onSave={(title) => update(course.id, { title })} />
      <UrlField value={course.url} openLabel="前往課程" check={checkUrl} onSave={(url) => update(course.id, { url })} />
      <section>
        <h3 className="text-sm">狀態</h3>
        <Segmented
          label="狀態"
          options={COURSE_STATUSES}
          value={course.status}
          onChange={(status) => void setCourseStatus(course.id, status).catch(report)}
        />
        {course.status === 'done' && (
          <div className="mt-3 flex">
            <DateField label="學完日" value={course.finishedOn} onChange={(finishedOn) => update(course.id, { finishedOn }).catch(report)} />
          </div>
        )}
      </section>
      <Chapters course={course} />
      <LinkList title="學習筆記連結" links={course.links} onSave={(links) => update(course.id, { links })} read={() => useCourses.getState().items.find((x) => x.id === course.id)?.links} />
      <Suspense fallback={<div className="h-48 text-sm text-muted">筆記載入中…</div>}>
        <RichText label="筆記" value={course.noteHtml} onSave={(noteHtml) => update(course.id, { noteHtml })} />
      </Suspense>
      <TagField value={course.tagIds} onChange={(tagIds) => update(course.id, { tagIds }).catch(report)} />
      <RelatedItems item={course} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeCourse}>刪除課程</Button>
    </div>
  );
}
