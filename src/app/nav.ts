import {
  BookOpen, CalendarDays, CalendarRange, CircleCheckBig, FolderKanban, GraduationCap, House,
  Inbox, Languages, Lightbulb, MessageCircleQuestionMark, Newspaper, Quote, Repeat, Search,
  Settings, Store, Table2, Tag, Timer, Trash2, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** 頁面還沒做好時顯示的說明；做好後改由 App.tsx 的 READY 指定真正的頁面 */
  about: string;
  ready: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

/** 導覽的唯一來源：側邊欄、手機底部導覽、「更多」頁與路由都從這裡產生 */
export const NAV: NavGroup[] = [
  {
    title: '總覽',
    items: [
      { path: '/', label: '今日', icon: House, ready: 'Phase 1・步驟 11', about: '今天的待辦、習慣打卡與蕃茄鐘會集中在這裡。' },
      { path: '/inbox', label: '收件匣', icon: Inbox, ready: 'Phase 1・步驟 6', about: '還沒歸類的靈感會先停在這裡，等你整理。' },
      { path: '/search', label: '搜尋', icon: Search, ready: 'Phase 1・步驟 11', about: '一次搜尋所有模組的內容。' },
    ],
  },
  {
    title: '規劃與執行',
    items: [
      { path: '/plan', label: '計畫', icon: CalendarRange, ready: 'Phase 1・步驟 8', about: '設定週目標，並把待辦排進這一週。' },
      { path: '/calendar', label: '月曆', icon: CalendarDays, ready: '', about: '' },
      { path: '/projects', label: '專案', icon: FolderKanban, ready: 'Phase 1・步驟 6', about: '管理專案狀態，完成率由底下的待辦自動計算。' },
      { path: '/tasks', label: '待辦', icon: CircleCheckBig, ready: 'Phase 1・步驟 7', about: '拖曳排序、設定優先級與截止日，並附上備註、連結和圖片。' },
      { path: '/focus', label: '專注', icon: Timer, ready: 'Phase 1・步驟 9', about: '選一個待辦或專案開始計時，結束後自動累計時數。' },
      { path: '/habits', label: '習慣', icon: Repeat, ready: 'Phase 1・步驟 10', about: '每日或每週打卡，並查看連續紀錄。' },
    ],
  },
  {
    title: '副業',
    items: [{ path: '/products', label: '產品與收入', icon: Store, ready: '', about: '' }],
  },
  {
    title: '學習圖書館',
    items: [
      { path: '/courses', label: '課程', icon: GraduationCap, ready: 'Phase 2', about: '追蹤線上課程的章節進度與筆記。' },
      { path: '/books', label: '閱讀', icon: BookOpen, ready: 'Phase 2', about: '記錄書況、評分與核心摘錄。' },
      { path: '/articles', label: '文章', icon: Newspaper, ready: 'Phase 2', about: '收藏文章，依待讀、精讀、已歸檔整理。' },
      { path: '/cards', label: '語言卡片', icon: Languages, ready: 'Phase 3', about: '建立單字與句型卡片，並在該複習時提醒你。' },
      { path: '/quotes', label: '金句', icon: Quote, ready: 'Phase 3', about: '收藏文學句子、出處與修辭標籤。' },
    ],
  },
  {
    title: '知識庫',
    items: [
      { path: '/ideas', label: '靈感', icon: Lightbulb, ready: 'Phase 1・步驟 6', about: '查看已整理過的靈感，以及它們後來變成了什麼。' },
      { path: '/qa', label: '問答', icon: MessageCircleQuestionMark, ready: 'Phase 2', about: '保存問題、解法與來源，下次遇到直接搜尋。' },
      { path: '/tables', label: '表格', icon: Table2, ready: 'Phase 3', about: '自訂欄位的表格筆記。' },
    ],
  },
  {
    title: '系統',
    items: [
      { path: '/tags', label: '標籤', icon: Tag, ready: 'Phase 1・步驟 5', about: '管理所有模組共用的標籤。' },
      { path: '/trash', label: '最近刪除', icon: Trash2, ready: '', about: '' },
      { path: '/settings', label: '設定', icon: Settings, ready: '', about: '' },
    ],
  },
];

export const ALL_ITEMS = NAV.flatMap((g) => g.items);

const byPath = (path: string) => ALL_ITEMS.find((i) => i.path === path)!;

/** 手機底部導覽：左右各兩格，中間是快速記錄，最後一格是「更多」 */
export const TABS = { left: [byPath('/'), byPath('/tasks')], right: [byPath('/focus')] };

/** 已經在手機底部導覽出現的頁面 */
export const TAB_PATHS = [...TABS.left, ...TABS.right].map((i) => i.path);
