import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { RequireAuth } from "@/components/RequireAuth";
import { AppShell } from "@/components/AppShell";
import { GoalCelebration } from "@/components/GoalCelebration";
import Home from "./pages/Home";
import Field from "./pages/Field";
import Profile from "./pages/Profile";
import AuthPage from "./pages/Auth";
import NotFound from "./pages/NotFound";
import JoinField from "./pages/JoinField";
import FriendsFields from "./pages/FriendsFields";
import PastPlayers from "./pages/PastPlayers";
import FieldHistory from "./pages/FieldHistory";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <GoalCelebration />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<AuthPage />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <AppShell><Home /></AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireAuth>
                  <AppShell><Profile /></AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/field/:id"
              element={<RequireAuth><Field /></RequireAuth>}
            />
            <Route path="/join/:token" element={<JoinField />} />
            <Route
              path="/friends-fields"
              element={
                <RequireAuth>
                  <AppShell><FriendsFields /></AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/past-players"
              element={
                <RequireAuth>
                  <AppShell><PastPlayers /></AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/field-history"
              element={
                <RequireAuth>
                  <AppShell><FieldHistory /></AppShell>
                </RequireAuth>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
