import type { ReactElement } from 'react';
import { HashRouter, Route, Routes } from 'react-router';
import { ArticlesPage } from '@/features/articles/ArticlesPage';
import { BooksPage } from '@/features/books/BooksPage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { CoursesPage } from '@/features/courses/CoursesPage';
import { QaPage } from '@/features/qa/QaPage';
import { QuotesPage } from '@/features/quotes/QuotesPage';
import { CardsPage } from '@/features/cards/CardsPage';
import { FocusPage } from '@/features/focus/FocusPage';
import { HabitsPage } from '@/features/habits/HabitsPage';
import { IdeasPage, InboxPage } from '@/features/ideas/IdeaPages';
import { PlanPage } from '@/features/plan/PlanPage';
import { WeeklySetup } from '@/features/plan/WeeklySetup';
import { ProductsPage } from '@/features/products/ProductsPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { TemplatesPage } from '@/features/projects/TemplatesPage';
import { SearchPage } from '@/features/search/SearchPage';
import { TablesPage } from '@/features/tables/TablesPage';
import { TagsPage } from '@/features/tags/TagsPage';
import { TasksPage } from '@/features/tasks/TasksPage';
import { TrashPage } from '@/features/trash/TrashPage';
import { TodayPage } from '@/features/today/TodayPage';
import { Layout } from './Layout';
import { ALL_ITEMS } from './nav';
import { ComingPage, MorePage, NotFoundPage, SettingsPage } from './pages';
import { StyleGuide } from './StyleGuide';

/** 已完成的頁面。做好一個模組就在這裡加一行，其餘會自動顯示「尚未開放」 */
const READY: Record<string, ReactElement> = {
  '/': <TodayPage />,
  '/search': <SearchPage />,
  '/inbox': <InboxPage />,
  '/ideas': <IdeasPage />,
  '/plan': <PlanPage />,
  '/calendar': <CalendarPage />,
  '/projects': <ProjectsPage />,
  '/products': <ProductsPage />,
  '/tasks': <TasksPage />,
  '/focus': <FocusPage />,
  '/habits': <HabitsPage />,
  '/articles': <ArticlesPage />,
  '/books': <BooksPage />,
  '/courses': <CoursesPage />,
  '/qa': <QaPage />,
  '/quotes': <QuotesPage />,
  '/cards': <CardsPage />,
  '/tables': <TablesPage />,
  '/tags': <TagsPage />,
  '/trash': <TrashPage />,
  '/settings': <SettingsPage />,
};

// 使用 HashRouter（網址帶 #）：放到任何靜態空間都能直接開啟內頁，不需要伺服器設定
export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          {ALL_ITEMS.map((item) => (
            <Route key={item.path} path={item.path} element={READY[item.path] ?? <ComingPage item={item} />} />
          ))}
          <Route path="/plan/setup" element={<WeeklySetup />} />
          <Route path="/projects/templates" element={<TemplatesPage />} />
          <Route path="/more" element={<MorePage />} />
          <Route path="/style-guide" element={<StyleGuide />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
