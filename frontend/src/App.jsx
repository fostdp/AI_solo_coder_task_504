import { Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import { ToastProvider } from './components/Toast';
import HomePage from './pages/HomePage';
import WishDetailPage from './pages/WishDetailPage';
import MyWishesPage from './pages/MyWishesPage';

function App() {
  return (
    <ToastProvider>
      <div className="app">
        <Header />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/wish/:id" element={<WishDetailPage />} />
          <Route path="/my-wishes" element={<MyWishesPage />} />
        </Routes>
      </div>
    </ToastProvider>
  );
}

export default App;
