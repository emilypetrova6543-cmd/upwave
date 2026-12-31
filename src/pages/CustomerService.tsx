import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SupportModal from '@/components/SupportModal';
import { useAuth } from '@/context/AuthContext';
import { isAdminRole } from '@/lib/adminAccess';

export default function CustomerService() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(true);

  const fallbackPath = isAdminRole(user?.role) ? '/admin' : user ? '/dashboard' : '/';

  useEffect(() => {
    if (!open) {
      navigate(fallbackPath, { replace: true });
    }
  }, [fallbackPath, navigate, open]);

  return <SupportModal open={open} onOpenChange={setOpen} />;
}