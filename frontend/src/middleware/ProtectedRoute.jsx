import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import RouteLoadingBar from '../components/RouteLoadingBar';

export default function ProtectedRoute({ children, needRole }) {
  const { role, loading } = useAuth();

  if (loading) {
    return <RouteLoadingBar />;
  }

  if (!role) {
    return <Navigate to="/login" replace />;
  }

  if (needRole && role !== needRole) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
