import { StyleGuide } from './StyleGuide';
import { useTheme } from './theme';

// 步驟 1 先顯示設計基準頁；步驟 2 會換成側邊欄版型與路由。
export function App() {
  const { theme, toggleTheme } = useTheme();
  return <StyleGuide theme={theme} onToggleTheme={toggleTheme} />;
}
