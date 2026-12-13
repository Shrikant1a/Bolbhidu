import { AuthProvider } from '@/contexts/AuthContext';
import { DashboardClient } from '@/components/dashboard/DashboardClient';

export default function HomePage() {
  return (
    <AuthProvider>
      <DashboardClient />
    </AuthProvider>
  );
}
