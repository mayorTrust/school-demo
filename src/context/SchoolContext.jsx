
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api.js';

const SchoolContext = createContext(null);

export function SchoolProvider({ children }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    try {
      const { data } = await api.get('/public/overview');
      setOverview(data);
    } catch {
      // fallback minimal branding
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const config = overview?.config || {
    schoolName: 'Crestview Academy',
    motto: 'Knowledge, Character, Service',
    email: 'admissions@crestview.sch.ng',
    phone: '+234 803 123 4567',
    address: 'Plot 12, Crestview Road, Ikeja, Lagos State, Nigeria',
    principalName: 'Mr. Justice Chukwuonye',
    principalTitle: 'Principal',
    principalMessage:
      'At Crestview Academy, we raise young Nigerians who are academically strong, well-disciplined and ready to lead.',
  };

  return (
    <SchoolContext.Provider
      value={{
        overview,
        config,
        classes: overview?.classes || [],
        arms: overview?.arms || [],
        subjects: overview?.subjects || [],
        announcements: overview?.announcements || [],
        currentSession: overview?.currentSession || null,
        currentTerm: overview?.currentTerm || null,
        stats: overview?.stats || { students: 0, teachers: 0, classes: 6, subjects: 10 },
        loading,
        reloadSchool: loadOverview,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
}

export function useSchool() {
  return useContext(SchoolContext);
}
